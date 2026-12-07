# Local setup
1. Create a free Supabase project. In **SQL Editor** run `db/migrations/001_init.sql`.
2. Copy `backend/.env.example` to `backend/.env` and fill it:
   - `DATABASE_URL` (Supabase → Project Settings → Database), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (Settings → API; **server only**)
   - `JWT_SECRET`: 32+ random characters (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`)
   - `FRONTEND_ORIGIN=http://localhost:5173`, `NODE_ENV=development`
3. Create the Super Admin: set `INITIAL_ADMIN_USERNAME` / `INITIAL_ADMIN_PASSWORD` in `.env`, run `cd backend && npm install && npm run seed`.
   The initial password must be changed at first login (12+ characters). Remove `INITIAL_ADMIN_PASSWORD` from `.env` afterwards.
4. Run: `cd backend && npm start` and, in another terminal, `cd frontend && npm install && npm run dev`.
5. Open http://localhost:5173/admin, log in, change the password, then **Poll Settings → Enable Registration** and **Open Voting**.
   Note: browsers allow the camera on `localhost`; on a phone you need HTTPS (use the deployed site).
Forgot the admin password: `cd backend && INITIAL_ADMIN_PASSWORD=<new> npm run seed -- --reset` (needs server access).
