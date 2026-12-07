// Creates the Super Admin (hash is generated here, never in SQL or frontend).
// `npm run seed -- --reset` resets the password (server access required) and forces a change.
import argon2 from 'argon2';
import { pool } from './db.js';
const u = process.env.INITIAL_ADMIN_USERNAME, p = process.env.INITIAL_ADMIN_PASSWORD;
if (!u || !p) { console.error('Set INITIAL_ADMIN_USERNAME and INITIAL_ADMIN_PASSWORD'); process.exit(1); }
const hash = await argon2.hash(p, { type: argon2.argon2id });
if (process.argv.includes('--reset')) {
  const r = await pool.query(`update admins set password_hash=$2, must_change_password=true, failed_attempts=0,
    locked_until=null, updated_at=now() where lower(username)=lower($1) returning id`, [u, hash]);
  if (!r.rowCount) console.error('No such admin');
  else { await pool.query(`insert into audit_logs(admin_id,action,details) values($1,'password_reset_cli',$2)`, [r.rows[0].id, { username: u }]);
    console.log('Password reset. Change is required at next login.'); }
} else {
  const r = await pool.query(`insert into admins(username,password_hash,role,must_change_password)
    values($1,$2,'super_admin',true) on conflict (username) do nothing returning id`, [u, hash]);
  console.log(r.rowCount ? 'Super Admin created.' : 'Admin already exists; unchanged (use --reset).');
}
await pool.end();
