// Tiny API client. The access token lives in memory only (safer than localStorage);
// the refresh token is an httpOnly cookie the browser sends to /api/auth automatically.
// On a 401 the client refreshes once and retries, so sessions survive page reloads and expiry.

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'MANAGER' | 'STAFF' | 'CLIENT';
  clientId: string | null;
  permissions: string[];
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: { field: string; message: string }[],
    public requestId?: string,
  ) {
    super(message);
  }
}

let accessToken: string | null = null;
let onSessionChange: (user: SessionUser | null) => void = () => undefined;

export function bindSession(listener: (user: SessionUser | null) => void) {
  onSessionChange = listener;
}

export function setSession(data: { accessToken: string; user: SessionUser } | null) {
  accessToken = data?.accessToken ?? null;
  onSessionChange(data?.user ?? null);
}

let refreshing: Promise<boolean> | null = null;

export function refreshSession(): Promise<boolean> {
  refreshing ??= fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then(async (res) => {
      if (!res.ok) {
        setSession(null);
        return false;
      }
      setSession(await res.json());
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
}

function buildUrl(path: string, query?: Options['query']) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  const qs = params.toString();
  return `${BASE}${path}${qs ? `?${qs}` : ''}`;
}

async function send(path: string, opts: Options, retry = true): Promise<Response> {
  const isForm = opts.body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? 'GET',
      credentials: 'include',
      headers: {
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(opts.body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
      },
      body: opts.body === undefined ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Check your internet connection.');
  }

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refreshSession()) return send(path, opts, false);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const e = body?.error;
    if (res.status >= 502 && !e) throw new ApiError(res.status, 'SERVER_UNAVAILABLE', 'The server is starting or busy. Please retry in a few seconds.');
    throw new ApiError(res.status, e?.code ?? 'ERROR', e?.message ?? `Request failed (${res.status})`, e?.details, e?.requestId);
  }
  return res;
}

export async function api<T = unknown>(path: string, opts: Options = {}): Promise<T> {
  const res = await send(path, opts);
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** Downloads a file response (e.g. Excel export) and saves it with the server's filename. */
export async function download(path: string) {
  const res = await send(path, {});
  const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'download';
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Opens an uploaded file in a new tab using a short-lived signed link. */
export async function openFile(id: string) {
  const tab = window.open('', '_blank'); // open synchronously so popup blockers allow it
  try {
    const { url } = await api<{ url: string }>(`/files/${id}/link`);
    const full = url.startsWith('http') ? url : `${BASE.replace(/\/api$/, '')}${url}`;
    if (tab) tab.location.href = full;
    else window.location.href = full;
  } catch (err) {
    tab?.close();
    throw err;
  }
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}
