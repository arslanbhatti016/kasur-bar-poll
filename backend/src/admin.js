import express from 'express';
import ExcelJS from 'exceljs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SORT = { name: 'v.full_name', regno: 'v.registration_number', mobile: 'v.mobile_number', date: 'coalesce(vt.submitted_at, v.created_at)' };
const FROM = `from voters v left join votes vt on vt.voter_id=v.id left join voter_photos ph on ph.voter_id=v.id
  left join candidates cp on cp.id=vt.president_candidate_id left join candidates cg on cg.id=vt.general_secretary_candidate_id`;
const COLS = `v.id, v.full_name, v.father_name, v.registration_number, v.mobile_number, v.email, (ph.voter_id is not null) as has_photos,
  cp.candidate_name as president, cg.candidate_name as general_secretary, vt.submitted_at, vt.reference_no,
  coalesce(vt.status,'incomplete') as status, v.created_at`;
const ACTIONS = {
  open: 'voting_open=true, voting_paused=false, closed_at=null', close: 'voting_open=false, voting_paused=false, closed_at=now()',
  pause: 'voting_paused=true', resume: 'voting_paused=false',
  enable_registration: 'registration_enabled=true', disable_registration: 'registration_enabled=false',
};
// stop spreadsheet formula injection from voter-supplied text
const neutral = (v) => { if (v == null) return ''; const s = v instanceof Date ? v.toISOString() : String(v); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; };

export function adminRouter({ pool, sb, audit }) {
  const r = express.Router();

  function filters(q) {
    const w = [], p = [];
    const add = (sql, val) => { p.push(val); w.push(sql.replace('?', '$' + p.length)); };
    if (q.q) { p.push('%' + String(q.q).toLowerCase().replace(/[\\%_]/g, '\\$&') + '%');
      w.push(`(lower(v.full_name) like $${p.length} or lower(v.registration_number) like $${p.length} or v.mobile_number like $${p.length})`); }
    if (UUID.test(q.president)) add('vt.president_candidate_id = ?', q.president);
    if (UUID.test(q.gs)) add('vt.general_secretary_candidate_id = ?', q.gs);
    if (['submitted', 'incomplete', 'voided'].includes(q.status)) add("coalesce(vt.status,'incomplete') = ?", q.status);
    if (DATE.test(q.from)) add('coalesce(vt.submitted_at, v.created_at) >= ?::date', q.from);
    if (DATE.test(q.to)) add('coalesce(vt.submitted_at, v.created_at) < (?::date + 1)', q.to);
    return { where: w.length ? 'where ' + w.join(' and ') : '', params: p };
  }

  r.get('/stats', async (_req, res) => {
    const [t, c, s] = await Promise.all([
      pool.query(`select (select count(*) from voters) as voters, (select count(*) from votes where status='submitted') as votes,
        (select count(*) from voters v where not exists (select 1 from votes x where x.voter_id=v.id and x.status='submitted')) as incomplete`),
      pool.query(`select c.id, c.position, c.candidate_name, (select count(*) from votes v where v.status='submitted'
        and (v.president_candidate_id=c.id or v.general_secretary_candidate_id=c.id)) as votes
        from candidates c where c.is_active order by c.position, c.candidate_name`),
      pool.query('select * from poll_settings where id=1'),
    ]);
    const st = s.rows[0], closed = !st.voting_open && !!st.closed_at, positions = {};
    for (const pos of ['president', 'general_secretary']) {
      const cs = c.rows.filter((x) => x.position === pos).map((x) => ({ id: x.id, name: x.candidate_name, votes: Number(x.votes) }));
      const total = cs.reduce((a, x) => a + x.votes, 0);
      cs.forEach((x) => { x.pct = total ? Math.round((x.votes / total) * 1000) / 10 : 0; });
      let result = null;   // winner only once the poll is closed
      if (closed && total) { const max = Math.max(...cs.map((x) => x.votes)); const top = cs.filter((x) => x.votes === max); result = top.length > 1 ? 'Tie' : top[0].name; }
      positions[pos] = { total, candidates: cs, result };
    }
    const k = t.rows[0];
    res.json({ voters: Number(k.voters), votes: Number(k.votes), incomplete: Number(k.incomplete), positions,
      settings: { votingOpen: st.voting_open, paused: st.voting_paused, registrationEnabled: st.registration_enabled, closed } });
  });

  r.get('/voters', async (req, res) => {
    const { where, params } = filters(req.query);
    const page = Math.max(1, Number(req.query.page) || 1), size = Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));
    const col = SORT[req.query.sort] || SORT.date, dir = req.query.order === 'asc' ? 'asc' : 'desc';
    const total = (await pool.query(`select count(*) ${FROM} ${where}`, params)).rows[0].count;
    const rows = (await pool.query(`select ${COLS} ${FROM} ${where} order by ${col} ${dir}, v.id limit ${size} offset ${(page - 1) * size}`, params)).rows;
    res.json({ total: Number(total), page, pageSize: size, rows });
  });

  r.get('/voters/export', async (req, res) => {
    const { where, params } = filters(req.query);
    const rows = (await pool.query(`select ${COLS} ${FROM} ${where} order by v.created_at limit 50000`, params)).rows;
    const head = ['Voter ID', 'Full Name', 'Father Name', 'Registration Number', 'Mobile', 'Email', 'President', 'General Secretary', 'Submitted At', 'Reference', 'Status'];
    const data = rows.map((x) => [x.id, x.full_name, x.father_name, x.registration_number, x.mobile_number, x.email, x.president, x.general_secretary, x.submitted_at, x.reference_no, x.status].map(neutral));
    const fmt = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
    await audit(req.admin.id, 'export_records', { format: fmt, count: rows.length }, req.ip);
    if (fmt === 'csv') {
      res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="kba-voters.csv"' });
      return res.send('\ufeff' + [head, ...data].map((l) => l.map((s) => '"' + s.replace(/"/g, '""') + '"').join(',')).join('\r\n'));
    }
    const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Voters');
    ws.addRow(head).font = { bold: true }; data.forEach((d) => ws.addRow(d));
    ws.columns.forEach((c) => { c.width = 22; });
    res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="kba-voters.xlsx"' });
    await wb.xlsx.write(res); res.end();
  });

  r.get('/voters/:id/photo/:kind', async (req, res) => {
    const { id, kind } = req.params;
    if (!UUID.test(id) || !['face', 'thumb'].includes(kind)) return res.status(400).json({ error: 'Bad request' });
    const row = (await pool.query('select face_photo_path, thumb_photo_path from voter_photos where voter_id=$1', [id])).rows[0];
    if (!row) return res.status(404).json({ error: 'No photo' });
    const { data, error } = await sb.storage.from('voter-photos').createSignedUrl(kind === 'face' ? row.face_photo_path : row.thumb_photo_path, 60);
    if (error) throw error;
    await audit(req.admin.id, 'view_photo', { voter_id: id, kind }, req.ip);
    res.json({ url: data.signedUrl });
  });

  // Exceptional correction: remove a registration that never submitted a vote (frees the registration number).
  r.delete('/voters/:id', async (req, res) => {
    if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Bad request' });
    const d = await pool.query('delete from voters where id=$1 and not exists (select 1 from votes where voter_id=$1) returning registration_number', [req.params.id]);
    if (!d.rowCount) return res.status(409).json({ error: 'Only incomplete registrations can be removed.' });
    await sb.storage.from('voter-photos').remove([`${req.params.id}/face.jpg`, `${req.params.id}/thumb.jpg`]);
    await audit(req.admin.id, 'delete_incomplete_registration', { voter_id: req.params.id, registration_number: d.rows[0].registration_number }, req.ip);
    res.json({ ok: true });
  });

  r.post('/settings', async (req, res) => {
    const a = ACTIONS[req.body?.action];
    if (!a) return res.status(400).json({ error: 'Unknown action' });
    await pool.query(`update poll_settings set ${a}, updated_at=now() where id=1`);
    await audit(req.admin.id, 'settings_' + req.body.action, null, req.ip);
    res.json({ ok: true });
  });

  r.get('/audit', async (_req, res) => {
    res.json((await pool.query(`select a.id, a.action, a.details, a.ip, a.created_at, ad.username from audit_logs a
      left join admins ad on ad.id=a.admin_id order by a.id desc limit 200`)).rows);
  });
  return r;
}
