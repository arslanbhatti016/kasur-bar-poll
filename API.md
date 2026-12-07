# API (all state-changing requests need header `X-Requested-With: kba-poll`)
Public: `GET /api/public/status` · `POST /api/public/register` · `POST /api/public/photos` (multipart `face`,`thumb`, JPEG ≤3 MB) · `POST /api/public/vote`
Admin auth: `POST /api/admin/login` · `POST /api/admin/logout` · `GET /api/admin/me` · `POST /api/admin/change-password`
Admin data (401 without login, 403 until password changed): `GET /api/admin/stats` · `GET /api/admin/voters?q&president&gs&status&from&to&sort&order&page`
· `GET /api/admin/voters/export?format=csv|xlsx` · `GET /api/admin/voters/:id/photo/:face|thumb` · `DELETE /api/admin/voters/:id` (incomplete only)
· `POST /api/admin/settings {action: open|close|pause|resume|enable_registration|disable_registration}` · `GET /api/admin/audit`
Errors: 400 validation, 401 unauthenticated, 403 forbidden/closed, 409 duplicate, 429 rate limited.
