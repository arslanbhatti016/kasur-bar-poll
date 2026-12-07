# Kasur Bar Association – Online Digital Opinion Poll
Identifiable opinion poll (not a secret ballot) for President and General Secretary.

- `db/migrations/001_init.sql` – PostgreSQL schema, constraints, RLS, private storage bucket, candidate seed
- `backend/` – Node + Express API (public voting, Super Admin auth, admin data, exports, retention job)
- `frontend/` – React + Vite + TypeScript + Tailwind (public poll at `/`, admin panel at `/admin`)
- `SETUP.md`, `DEPLOYMENT.md`, `API.md`, `TESTING.md`

Privacy model: voters never read the database; every request goes through the backend. Photos live in a private
bucket and are shown to the admin only via 60-second signed URLs. There is no public results page.
