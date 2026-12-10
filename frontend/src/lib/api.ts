const TOKEN_KEY = 'roundone_auth_token';
const USER_KEY = 'roundone_auth_user';
const ORG_KEY = 'roundone_auth_org';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY) || localStorage.getItem('token');
  } catch {
    return null;
  }
}

export const getAuthToken = getStoredToken;

/** Download a binary/text export endpoint using the workspace bearer token. */
export async function authorizedDownload(url: string, fallbackFilename: string): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error(`Export failed with status ${res.status}`);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fallbackFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}

export function setStoredSession(token: string, user: unknown, org: unknown): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem('token', token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    if (org) localStorage.setItem(ORG_KEY, JSON.stringify(org));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('token');
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(ORG_KEY);
  } catch {
    // Ignore storage access errors cleanly
  }
}

export function readStoredJson<T>(key: 'user' | 'org'): T | null {
  try {
    const raw = localStorage.getItem(key === 'user' ? USER_KEY : ORG_KEY);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  status: number;
  payload: Record<string, unknown>;

  constructor(message: string, status: number, payload: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

interface RequestOptions extends RequestInit {
  tokenOverride?: string | null;
  skipAuth?: boolean;
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestOptions = {},
): Promise<T> {
  const { tokenOverride, skipAuth = false, headers: customHeaders, body, ...rest } = options;

  const headers = new Headers(customHeaders || {});
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (!isFormData && !headers.has('Content-Type') && body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  if (!skipAuth) {
    const authToken = tokenOverride ?? getStoredToken();
    if (authToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${authToken}`);
    }
  }

  const res = await fetch(url, {
    ...rest,
    headers,
    body,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? ((await res.json().catch(() => ({}))) as Record<string, unknown>)
    : ({ message: await res.text().catch(() => '') } as Record<string, unknown>);

  if (!res.ok) {
    if ((res.status === 401 || res.status === 403) && url.startsWith('/api/admin/') && tokenOverride) {
      window.dispatchEvent(new CustomEvent('roundone:admin-denied', {detail: tokenOverride}));
    } else if (res.status === 401 && !skipAuth && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('roundone:unauthorized'));
    }
    const errMsg =
      (typeof data.error === 'string' && data.error) ||
      (typeof data.message === 'string' && data.message) ||
      `Request failed with status ${res.status}`;
    throw new ApiError(errMsg, res.status, data);
  }

  return data as T;
}
