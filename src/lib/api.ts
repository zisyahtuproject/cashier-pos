export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

export const AUTH_URL =
  process.env.NEXT_PUBLIC_AUTH_URL || 'http://localhost:3200';

export const SUBSCRIPTION_INACTIVE_CODE = 'SUBSCRIPTION_INACTIVE';

export class ApiError extends Error {
  status: number;
  code?: string;
  reason?: string;
  body?: unknown;
  retryAfter?: string | null;

  constructor(
    message: string,
    status: number,
    opts?: {
      code?: string;
      reason?: string;
      body?: unknown;
      retryAfter?: string | null;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = opts?.code;
    this.reason = opts?.reason;
    this.body = opts?.body;
    this.retryAfter = opts?.retryAfter;
  }
}

export function redirectToAuth(reason?: string) {
  if (typeof window === 'undefined') return;
  const url = new URL(AUTH_URL);
  if (reason) {
    url.searchParams.set('reason', reason);
  }
  window.location.replace(url.toString());
}

export async function logoutToAuth() {
  try {
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Abaikan error jaringan saat logout
  }
  redirectToAuth();
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token =
    typeof window !== 'undefined' ? localStorage.getItem('pos_token') : null;

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    cache: 'no-store',
    ...options,
    credentials: 'include',
    headers,
  });

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    const dataObj =
      body && typeof body === 'object' && typeof body.data === 'object' && body.data !== null
        ? (body.data as Record<string, unknown>)
        : undefined;

    const code = typeof dataObj?.code === 'string' ? dataObj.code : undefined;
    const reason =
      typeof dataObj?.reason === 'string' ? dataObj.reason : undefined;
    const message =
      (body && typeof body.message === 'string' && body.message) ||
      `Terjadi kesalahan (${res.status})`;

    const retryAfter = res.headers.get('Retry-After');

    throw new ApiError(message, res.status, {
      code,
      reason,
      body,
      retryAfter,
    });
  }

  if (body && typeof body === 'object' && 'data' in body) {
    return body.data as T;
  }

  return body as T;
}
