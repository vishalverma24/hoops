import { tokenStore } from '../auth/tokenStore';

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
/** Real API by default. Set VITE_USE_MOCKS=true to run on in-memory sample data without a backend. */
export const USE_MOCKS = (import.meta.env.VITE_USE_MOCKS as string | undefined) === 'true';
/** "test" on the test site (its own API and database); empty in prod. */
export const APP_ENV = ((import.meta.env.VITE_APP_ENV as string | undefined) ?? '').toLowerCase();
export const IS_TEST_SITE = APP_ENV === 'test';
if (IS_TEST_SITE && typeof document !== 'undefined') document.title = `[TEST] ${document.title}`;

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body?: unknown,
  ) {
    super(message);
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface RequestOptions {
  method?: Method;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

/** Thin fetch wrapper: JSON in/out, JWT header, typed errors. 409 = someone else changed it (optimistic lock). */
export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const token = tokenStore.get();
  const res = await fetch(`${API_URL}/api/v1${path}`, {
    method: opts.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...opts.headers,
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    signal: opts.signal,
  });

  if (res.status === 401 && token) {
    tokenStore.clear();
    window.dispatchEvent(new Event('hoops:signed-out')); // AuthContext drops the user
  }
  if (!res.ok) {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      /* no body */
    }
    const message = (body as { message?: string } | undefined)?.message || `${opts.method ?? 'GET'} ${path} failed (${res.status})`;
    throw new ApiError(res.status, message, body);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Live updates via Server-Sent Events: GET /api/v1/public/matches/{id}/live */
export function liveUrl(matchId: string): string {
  return `${API_URL}/api/v1/public/matches/${matchId}/live`;
}
