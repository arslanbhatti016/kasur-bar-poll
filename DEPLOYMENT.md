# Deployment
**1. Database** – Supabase project; run `001_init.sql`. The `voter-photos` bucket is created private; add no storage policies.

**2. Backend (Render / Railway / any Node host)** – root `backend`, build `npm install`, start `npm start`.
Env: everything in `backend/.env.example` with `NODE_ENV=production`, `FRONTEND_ORIGIN=https://<your frontend domain>`, `COOKIE_SAMESITE=strict`.
Run `npm run seed` once (host shell, or locally with production env values). Free tiers may sleep; use a paid or always-on plan on poll day.

**3. Frontend (Vercel)** – root `frontend`, framework Vite. Env: `VITE_ADMIN_CONTACT`, `VITE_RETENTION_DAYS`.
Edit `frontend/vercel.json` and replace `YOUR-BACKEND-URL` with the backend host (no `https://`). The rewrite keeps `/api` same-origin so cookies work.

**4. Domain** – Vercel → Domains → add e.g. `kasurbarpoll.yourdomain.com` and set the DNS record Vercel shows. HTTPS is automatic (required for the camera).
Update backend `FRONTEND_ORIGIN` to the final domain.

**5. Public link** – the frontend URL (`https://<domain>/`). Share only after TESTING.md has passed on the deployed site.
Admin panel: `https://<domain>/admin` (not linked anywhere).

**6. Running the poll** – Admin → Poll Settings: Enable Registration, Open Voting; Pause/Close as needed. Results: Overview tab; records and exports: Voters tab.

**7. Retention** – schedule `npm run retention` daily (Render Cron Job). It deletes photos `RETENTION_DAYS` after the poll is closed; it never deletes votes.
