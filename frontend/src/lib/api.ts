import { resilientFetch } from './incidents/recovery';
const TOKEN_KEY = 'roundone_auth_token';
const USER_KEY = 'roundone_auth_user';
const ORG_KEY = 'roundone_auth_org';

export function getStoredToken(): string | null {
  try {
    const handle = localStorage.getItem(TOKEN_KEY);
    if (handle?.startsWith('fh-workspace-')) return handle;
    clearStoredSession();
    return null;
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

export function setStoredSession(token: string): void {
  clearDashboardReads();
  localStorage.removeItem('token');
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(ORG_KEY);
  localStorage.setItem(TOKEN_KEY, token);
}
export function clearStoredSession(): void {
  clearDashboardReads();
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('token');
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(ORG_KEY);
  } catch {
    // Ignore storage access errors cleanly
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

export async function apiFetch<T = unknown>(url: string, options: RequestOptions = {}): Promise<T> {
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

  const mutation = !skipAuth && !['GET', 'HEAD'].includes((options.method ?? 'GET').toUpperCase());
  if (mutation) clearDashboardReads();
  const res = await resilientFetch(url, {
    ...rest,
    headers,
    body,
  });

  if (mutation || res.status === 401 || res.status === 403) clearDashboardReads();
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? ((await res.json().catch(() => ({}))) as Record<string, unknown>)
    : ({ message: await res.text().catch(() => '') } as Record<string, unknown>);

  if (!res.ok) {
    if (
      (res.status === 401 || res.status === 403) &&
      url.startsWith('/api/admin/') &&
      tokenOverride
    ) {
      window.dispatchEvent(new CustomEvent('roundone:admin-denied', { detail: tokenOverride }));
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

// Only these small workspace reads can be shared across routes. Never store
// dashboard data in persistent browser storage or a shared HTTP cache.
type DashboardPath = '/jobs' | '/usage' | '/billing/balance' | '/org/responses?view=overview';
const dashboardReads = new Map<DashboardPath, { expires: number; value: Promise<unknown> }>();
let reader: string | null = null;
export function clearDashboardReads() {
  dashboardReads.clear();
  reader = null;
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === TOKEN_KEY || event.key === null) clearDashboardReads();
  });
  window.addEventListener('pagehide', clearDashboardReads);
}

export function dashboardRead<T>(url: DashboardPath, fresh = false): Promise<T> {
  const token = getStoredToken();
  if (reader !== token) clearDashboardReads();
  if (!token) return apiFetch<T>(url);
  reader = token;
  const cached = dashboardReads.get(url);
  if (!fresh && cached && cached.expires > Date.now()) return cached.value as Promise<T>;
  const value = apiFetch<T>(url, { cache: 'no-store' });
  const entry = { expires: Date.now() + 10000, value };
  dashboardReads.set(url, entry);
  const drop = () => {
    if (dashboardReads.get(url) === entry) dashboardReads.delete(url);
  };
  value.catch(drop);
  setTimeout(drop, 10000);
  return value;
}
