import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';
import { pool } from './db.js';
import { adminRouter } from './admin.js';

const sb = createClient(config.supabaseUrl, config.serviceKey, { auth: { persistSession: false } });
const DUP_MSG = 'Our records indicate that a submission has already been recorded for this registration number. Please contact the administrator if you believe this is an error.';
const BAD_LOGIN = 'Invalid username or password. Access denied.';
const DUMMY_HASH = await argon2.hash('dummy-timing-equaliser', { type: argon2.argon2id });

export const app = express();
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { useDefaults: true, directives: { 'img-src': ["'self'", 'data:', 'blob:', 'https://*.supabase.co'] } } }));
app.use(cors({ origin: config.origin, credentials: true }));
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());
// CSRF: state-changing requests need a custom header that cross-site forms cannot send.
app.use((req, res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('x-requested-with') !== 'kba-poll')
    return res.status(403).json({ error: 'Forbidden' });
  next();
});

const limiter = (limit, minutes) => rateLimit({ windowMs: minutes * 60_000, limit, standardHeaders: true,
  legacyHeaders: false, message: { error: 'Too many requests. Please try again later.' } });
const cookieOpts = (maxAgeMs) => ({ httpOnly: true, secure: config.prod, sameSite: config.sameSite, maxAge: maxAgeMs, path: '/' });
const audit = (adminId, action, details, ip) =>
  pool.query('insert into audit_logs(admin_id,action,details,ip) values($1,$2,$3,$4)', [adminId, action, details ?? null, ip ?? null]);
const getSettings = async (q = pool) => (await q.query('select * from poll_settings where id=1')).rows[0];

app.get('/healthz', (_req, res) => res.json({ ok: true }));

// ---------- Public ----------
app.get('/api/public/status', async (_req, res) => {
  const s = await getSettings();
  const c = await pool.query('select id,position,candidate_name from candidates where is_active order by position,candidate_name');
  res.json({ votingOpen: s.voting_open && !s.voting_paused, registrationEnabled: s.registration_enabled, candidates: c.rows });
});

const clean = (s) => s.replace(/[\s-]/g, '');
const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  fatherName: z.string().trim().min(2).max(120),
  registrationNumber: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9\-\/ ]+$/),
  mobile: z.string().transform(clean).pipe(z.string().regex(/^(\+92|0)3\d{9}$/)),
  email: z.string().trim().email().max(160).optional().or(z.literal('')),
  consent: z.literal(true),
});

const requireVoter = (req, res, next) => {
  try { req.voterId = jwt.verify(req.cookies.kba_voter, config.jwtSecret).vid; next(); }
  catch { res.status(401).json({ error: 'Your session expired. Please register again.' }); }
};

app.post('/api/public/register', limiter(10, 15), async (req, res) => {
  const p = registerSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Please check the form fields.', fields: p.error.flatten().fieldErrors });
  if (!(await getSettings()).registration_enabled) return res.status(403).json({ error: 'Registration is currently closed.' });
  const d = p.data;
  try {
    const r = await pool.query(`insert into voters(full_name,father_name,registration_number,mobile_number,email,consent_at)
      values($1,$2,$3,$4,$5,now()) returning id`, [d.fullName, d.fatherName, d.registrationNumber, d.mobile, d.email || null]);
    res.cookie('kba_voter', jwt.sign({ vid: r.rows[0].id }, config.jwtSecret, { expiresIn: '2h' }), cookieOpts(2 * 3600_000));
    res.status(201).json({ ok: true });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: DUP_MSG });
    throw e;
  }
});

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 2 } });
const isJpeg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

app.post('/api/public/photos', requireVoter, limiter(20, 15),
  upload.fields([{ name: 'face', maxCount: 1 }, { name: 'thumb', maxCount: 1 }]), async (req, res) => {
    const face = req.files?.face?.[0], thumb = req.files?.thumb?.[0];
    if (!face || !thumb || !isJpeg(face.buffer) || !isJpeg(thumb.buffer))
      return res.status(400).json({ error: 'Both photos are required as JPEG images under 3 MB.' });
    if ((await pool.query('select 1 from votes where voter_id=$1', [req.voterId])).rowCount)
      return res.status(409).json({ error: DUP_MSG });
    const facePath = `${req.voterId}/face.jpg`, thumbPath = `${req.voterId}/thumb.jpg`;
    for (const [path, f] of [[facePath, face], [thumbPath, thumb]]) {
      const { error } = await sb.storage.from('voter-photos').upload(path, f.buffer, { contentType: 'image/jpeg', upsert: true });
      if (error) throw error;
    }
    await pool.query(`insert into voter_photos(voter_id,face_photo_path,thumb_photo_path) values($1,$2,$3)
      on conflict (voter_id) do update set face_photo_path=$2, thumb_photo_path=$3, uploaded_at=now()`, [req.voterId, facePath, thumbPath]);
    res.status(201).json({ ok: true });
  });

const voteSchema = z.object({ presidentId: z.string().uuid(), generalSecretaryId: z.string().uuid(), consent: z.literal(true) });

app.post('/api/public/vote', requireVoter, limiter(10, 15), async (req, res) => {
  const p = voteSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Select one candidate for each position and accept the consent notice.' });
  const c = await pool.connect();
  try {
    await c.query('begin');
    const s = (await c.query('select voting_open,voting_paused from poll_settings where id=1 for share')).rows[0];
    if (!s.voting_open || s.voting_paused) { await c.query('rollback'); return res.status(403).json({ error: 'Voting is currently closed.' }); }
    if (!(await c.query('select 1 from voter_photos where voter_id=$1', [req.voterId])).rowCount) {
      await c.query('rollback'); return res.status(400).json({ error: 'Please capture your face and thumb photos first.' });
    }
    const ref = 'KBA-' + crypto.randomBytes(5).toString('hex').toUpperCase();
    await c.query(`insert into votes(reference_no,voter_id,president_candidate_id,general_secretary_candidate_id)
      values($1,$2,$3,$4)`, [ref, req.voterId, p.data.presidentId, p.data.generalSecretaryId]);
    await c.query('commit');
    res.clearCookie('kba_voter', cookieOpts(0));
    res.status(201).json({ referenceNo: ref });
  } catch (e) {
    await c.query('rollback').catch(() => {});
    if (e.code === '23505') return res.status(409).json({ error: DUP_MSG });
    if (String(e.message).includes('invalid candidate')) return res.status(400).json({ error: 'Invalid candidate selection.' });
    throw e;
  } finally { c.release(); }
});

// ---------- Admin auth ----------
const signAdmin = (id) => jwt.sign({ sub: id, role: 'super_admin' }, config.jwtSecret, { expiresIn: '2h' });

export const requireAdmin = async (req, res, next) => {
  let t; try { t = jwt.verify(req.cookies.kba_admin, config.jwtSecret); } catch { return res.status(401).json({ error: 'Authentication required.' }); }
  const a = (await pool.query('select id,username,role,must_change_password,updated_at from admins where id=$1', [t.sub])).rows[0];
  // tokens issued before the last password change are invalid
  if (!a || (t.iat + 1) * 1000 < a.updated_at.getTime()) return res.status(401).json({ error: 'Authentication required.' });
  if (a.role !== 'super_admin') return res.status(403).json({ error: 'Forbidden' });
  req.admin = a; next();
};
// Use on every admin data route: blocks access until the initial password is changed.
export const requireReady = (req, res, next) =>
  req.admin.must_change_password ? res.status(403).json({ error: 'Password change required.', code: 'PASSWORD_CHANGE_REQUIRED' }) : next();

app.post('/api/admin/login', limiter(20, 15), async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string' || password.length > 200) return res.status(401).json({ error: BAD_LOGIN });
  const a = (await pool.query('select * from admins where lower(username)=lower($1)', [username])).rows[0];
  const locked = a?.locked_until && a.locked_until > new Date();
  const ok = a && !locked ? await argon2.verify(a.password_hash, password) : (await argon2.verify(DUMMY_HASH, password).catch(() => false), false);
  if (!ok) {
    if (a && !locked) {
      const r = await pool.query(`update admins set failed_attempts=case when failed_attempts+1>=5 then 0 else failed_attempts+1 end,
        locked_until=case when failed_attempts+1>=5 then now()+interval '15 minutes' else locked_until end
        where id=$1 returning locked_until`, [a.id]);
      await audit(a.id, r.rows[0].locked_until > new Date() ? 'login_locked' : 'login_failed', null, req.ip);
    }
    return res.status(401).json({ error: BAD_LOGIN });
  }
  await pool.query('update admins set failed_attempts=0, locked_until=null where id=$1', [a.id]);
  await audit(a.id, 'login', null, req.ip);
  res.cookie('kba_admin', signAdmin(a.id), cookieOpts(2 * 3600_000));
  res.json({ ok: true, mustChangePassword: a.must_change_password });
});

app.post('/api/admin/logout', requireAdmin, async (req, res) => {
  await audit(req.admin.id, 'logout', null, req.ip);
  res.clearCookie('kba_admin', cookieOpts(0)); res.json({ ok: true });
});

app.get('/api/admin/me', requireAdmin, (req, res) =>
  res.json({ username: req.admin.username, role: req.admin.role, mustChangePassword: req.admin.must_change_password }));

const pwSchema = z.object({ currentPassword: z.string().max(200), newPassword: z.string().min(12).max(200) });
app.post('/api/admin/change-password', requireAdmin, limiter(10, 15), async (req, res) => {
  const p = pwSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'New password must be at least 12 characters.' });
  const a = (await pool.query('select password_hash from admins where id=$1', [req.admin.id])).rows[0];
  if (!(await argon2.verify(a.password_hash, p.data.currentPassword))) return res.status(401).json({ error: 'Current password is incorrect.' });
  const np = p.data.newPassword;
  if (np === p.data.currentPassword || np.toLowerCase().includes(req.admin.username.toLowerCase()))
    return res.status(400).json({ error: 'Choose a new password that is different from the old one and does not contain your username.' });
  await pool.query('update admins set password_hash=$2, must_change_password=false, updated_at=now() where id=$1',
    [req.admin.id, await argon2.hash(np, { type: argon2.argon2id })]);
  await audit(req.admin.id, 'password_changed', null, req.ip);
  await new Promise((r) => setTimeout(r, 1100)); // ensure new token iat is after updated_at
  res.cookie('kba_admin', signAdmin(req.admin.id), cookieOpts(2 * 3600_000));
  res.json({ ok: true });
});

// Every route below this line requires a logged-in Super Admin who has changed the initial password.
app.use('/api/admin', requireAdmin, requireReady, adminRouter({ pool, sb, audit }));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
// Serve the built frontend from the same server (one deployment, same-origin cookies).
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
app.use(express.static(dist));
app.get('/{*splat}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.type === 'entity.too.large' ? 413 : 500).json({ error: 'Something went wrong. Please try again.' });
});
