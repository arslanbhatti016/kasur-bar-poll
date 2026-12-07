// Deletes voter face/thumb photos once RETENTION_DAYS (default 30) have passed since the poll was closed.
// Votes and voter records are NOT touched. Run daily (cron) or manually: npm run retention
import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';
import { pool } from './db.js';
const days = Number(process.env.RETENTION_DAYS || 30);
const sb = createClient(config.supabaseUrl, config.serviceKey, { auth: { persistSession: false } });
const due = await pool.query(`select 1 from poll_settings where id=1 and voting_open=false and closed_at is not null
  and closed_at < now() - make_interval(days => $1)`, [days]);
if (!due.rowCount) console.log('Retention period not reached (poll must be closed for ' + days + ' days). Nothing deleted.');
else {
  const rows = (await pool.query('select face_photo_path, thumb_photo_path from voter_photos')).rows;
  const paths = rows.flatMap((r) => [r.face_photo_path, r.thumb_photo_path]);
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await sb.storage.from('voter-photos').remove(paths.slice(i, i + 100));
    if (error) throw error;   // stop before touching the database rows
  }
  await pool.query('delete from voter_photos');
  await pool.query(`insert into audit_logs(action,details) values('retention_photos_deleted',$1)`, [{ photos: paths.length }]);
  console.log('Deleted photos:', paths.length);
}
await pool.end();
