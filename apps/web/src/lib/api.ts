import axios, { AxiosError } from 'axios';

// Production builds always call the same-origin /api proxy (see vercel.json)
// so the refresh cookie is first-party and not blocked by mobile browsers.
// Local development keeps the configurable absolute API URL.
export const API_URL = import.meta.env.PROD
  ? '/api/v1'
  : (import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1');
export const API_ORIGIN = API_URL.replace(/\/api\/v1\/?$/, '');

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

/** Local uploads are stored as `/uploads/...`; resolve them against the API
 *  origin when it is cross-origin. In production `/api` and `/uploads` are
 *  proxied same-origin, so relative paths stay relative. */
export function resolveMediaUrls<T>(value: T): T {
  if (typeof value === 'string') {
    return (value.startsWith('/uploads/') ? `${API_ORIGIN}${value}` : value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => resolveMediaUrls(item)) as T;
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        resolveMediaUrls(item),
      ]),
    ) as T;
  }
  return value;
}

let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

let refreshPromise: Promise<RefreshOutcome> | null = null;

/** 'ok' = new access token; 'unauthorized' = cookie rejected (session dead);
 *  'transient' = network/429/5xx — caller may retry, session unchanged. */
export type RefreshOutcome = 'ok' | 'unauthorized' | 'transient';

/** Announced when the refresh cookie itself is rejected; authStore flips to
 *  anonymous so the UI redirects instead of showing a logged-in shell whose
 *  every request fails. */
const SESSION_EXPIRED_EVENT = 'recipehub:session-expired';

interface CrossTabLocks {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

/** Refresh tokens are single-use with reuse detection: two tabs refreshing
 *  concurrently would send the same cookie and the loser would revoke the
 *  whole family — signing both tabs out. Web Locks serializes the exchange
 *  across tabs (each tab then reads the rotated cookie from the shared jar). */
function withCrossTabLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined') {
    const locks = (navigator as Navigator & { locks?: CrossTabLocks }).locks;
    if (locks) return locks.request('recipehub-auth-refresh', fn);
  }
  return fn();
}

async function performRefresh(): Promise<RefreshOutcome> {
  const tokenAtStart = accessToken;
  try {
    // keepalive lets the request finish even when the page unloads mid-refresh
    // (F5, Vite HMR reload, tab close): the rotated Set-Cookie still lands in
    // the jar, so the next load never replays a spent token — which would
    // otherwise revoke the whole token family and sign every tab out.
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (res.ok) {
      let data: { accessToken?: string };
      try {
        data = (await res.json()) as { accessToken?: string };
      } catch {
        return 'transient';
      }
      if (data.accessToken) {
        setAccessToken(data.accessToken);
        return 'ok';
      }
      if (accessToken === tokenAtStart) setAccessToken(null);
      return 'unauthorized';
    }
    if (res.status === 401 || res.status === 403) {
      // Only announce the death of the session if a login hasn't already
      // replaced the token while this refresh was in flight.
      if (accessToken === tokenAtStart) {
        setAccessToken(null);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
        }
      }
      return 'unauthorized';
    }
    // 429 / 5xx — keep the token; retries may succeed.
    return 'transient';
  } catch {
    // Network error / CORS — keep the token; retries may succeed.
    return 'transient';
  }
}

/** Single-flight per tab, cross-tab locked, safe to call from anywhere. */
export function refreshSession(): Promise<RefreshOutcome> {
  if (!refreshPromise) {
    refreshPromise = withCrossTabLock(performRefresh).finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (res) => {
    if (res.data !== undefined) res.data = resolveMediaUrls(res.data);
    return res;
  },
  async (error: AxiosError) => {
    const original = error.config;
    const status = error.response?.status;
    const isAuthRoute = original?.url?.includes('/auth/');

    if (status === 401 && original && !original.headers?.['X-Retried'] && !isAuthRoute) {
      const outcome = await refreshSession();
      if (outcome === 'ok') {
        original.headers = original.headers ?? {};
        original.headers['X-Retried'] = '1';
        return api.request(original);
      }
      // 'unauthorized' already dispatched the session-expired event;
      // 'transient' leaves the session alone — just fail this request.
    }
    return Promise.reject(error);
  },
);

export interface ApiError {
  statusCode: number;
  message: string | string[];
  error: string;
  path?: string;
  timestamp?: string;
}

export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError<ApiError>(err)) {
    const msg = err.response?.data?.message;
    if (Array.isArray(msg)) return msg[0];
    if (typeof msg === 'string') return msg;
    return err.message;
  }
  if (err instanceof Error) return err.message;
  return 'Something went wrong';
}
