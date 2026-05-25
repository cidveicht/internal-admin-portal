/**
 * Pure helpers for the audit middleware. Kept in their own module so unit
 * tests can import them without dragging in the DB pool (and therefore the
 * config loader, which requires `DATABASE_URL` at startup).
 */

const SENSITIVE_KEYS = new Set([
  'password', 'password_hash', 'new_password', 'old_password', 'current_password',
  'secret', 'client_secret', 'token', 'access_token', 'refresh_token',
  'authorization', 'api_key', 'apikey', 'private_key',
]);

export function redact(value: unknown): unknown {
  if (value == null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(redact);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = SENSITIVE_KEYS.has(k.toLowerCase()) ? '[redacted]' : redact(v);
  }
  return out;
}

export function targetFromPath(path: string, params: Record<string, string>): {
  type: string | null;
  id: string | null;
} {
  // Mount path /api/v1 has been stripped by Express, so we expect e.g.:
  //   /clients/42  ->  ('clients', '42')
  //   /clients     ->  ('clients', null)
  // We only treat the second segment as a target id when it's numeric. That
  // keeps non-resource paths like /auth/login from polluting the audit log
  // with target_id='login'.
  const segments = path.replace(/^\/+/, '').split('/');
  const type = segments[0] ?? null;
  const idSeg = segments[1];
  const looksLikeId = typeof idSeg === 'string' && /^\d+$/.test(idSeg);
  const id = params.id ?? (looksLikeId ? idSeg! : null);
  return { type, id };
}
