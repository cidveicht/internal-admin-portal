/**
 * Fetch wrapper. All calls go through here so:
 *  - the Authorization header is always set
 *  - 401s clear the stored token and bounce to login
 *  - error responses get unwrapped to a useful Error
 *
 * Stayed away from axios / react-query intentionally. The data we fetch is
 * mostly small list views and component-level state has been easy enough to
 * manage. Worth revisiting if we start needing cross-view cache invalidation.
 */

const TOKEN_KEY = 'iap.token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: Options['query']): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.append(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

export async function api<T = unknown>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(buildUrl(path, opts.query), {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
  });

  if (res.status === 401 && token) {
    // Token has likely expired. Clear it and let the auth context catch up on
    // the next render. Components reading this will see a regular 401 error.
    setToken(null);
  }

  if (res.status === 204) return undefined as T;

  const contentType = res.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  const data: unknown = isJson ? await res.json() : await res.text();

  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new ApiError(
      res.status,
      err?.code ?? 'http_error',
      err?.message ?? `Request failed (${res.status})`,
      err?.details,
    );
  }
  return data as T;
}

export function exportUrl(path: string, query?: Options['query']): string {
  return buildUrl(path, query);
}

/**
 * Download an authenticated file. Used by export buttons; opens a temporary
 * object URL and clicks an invisible anchor to trigger the save dialog.
 */
export async function downloadAuthed(path: string, query?: Options['query'], filename = 'export'): Promise<void> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(buildUrl(path, query), { headers });
  if (res.status === 401 && token) {
    // Same handling as `api()`: drop the dead token so the next nav lands on
    // the login screen instead of looping through 401 export attempts.
    setToken(null);
  }
  if (!res.ok) {
    throw new ApiError(res.status, 'http_error', `Download failed (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 0);
}
