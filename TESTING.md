# Testing report (honest status)
## Done
- Database migration executed on an in-process PostgreSQL (PGlite) with 10 checks, all passing: case/space-insensitive duplicate registration number blocked;
  invalid mobile rejected; one vote per voter enforced; wrong-position candidate rejected; audit log append-only; results counts; voter search + candidate + date filters;
  voted voters cannot be deleted; poll starts closed.
- Frontend: TypeScript check and production build pass. Backend: syntax check passes on all files.
## NOT yet tested (needs your Supabase + a browser/phone)
Real HTTP flow, Supabase storage upload and signed URLs, camera permission/capture on Android/iPhone, rate limiting and lockout, admin login/password change/cookies,
CSV/Excel download, open/close behaviour, audit entries from the app, mobile layout, retention job, deployment. None of these may be assumed working.
## Manual checklist (run on the deployed HTTPS site; tick each)
1 Home loads · 2 mobile layout · 3 form validation · 4 duplicate registration · 5 camera permission denied message · 6 face capture/retake · 7 thumb capture/retake ·
8 photos upload · 9 photos NOT reachable without admin login · 10-11 select both candidates · 12 confirm screen · 13 submit, reference number shown · 14 second submit blocked ·
15 rows appear in Supabase · 16 admin login · 17 forced password change · 18 wrong password message + lockout after 5 tries · 19 `/admin` data not shown logged out ·
20 `/api/admin/stats` returns 401 logged out · 21-23 stats and percentages match records · 24-27 records, search, candidate filter, date filter · 28-29 CSV and Excel open correctly ·
30 close voting → new vote rejected · 31 audit log entries · 32 `npm run build` · 33 deployment env vars set.
