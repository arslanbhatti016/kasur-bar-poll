export class ApiError extends Error {
  constructor(message: string, public status: number, public fields?: Record<string, string[]>) { super(message); }
}
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(path, { credentials: 'include', ...init,
    headers: { 'X-Requested-With': 'kba-poll', ...(init.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(j.error || 'Request failed. Please try again.', r.status, j.fields);
  return j as T;
}
