const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';

export const CUSTOMER_TOKEN_KEY = 'shopsphere_customer_jwt';
export const ADMIN_TOKEN_KEY = 'shopsphere_admin_jwt';
const LEGACY_TOKEN_KEY = 'shopsphere_jwt_token';

export type AuthScope = 'customer' | 'admin';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getCustomerToken(): string | null {
  try {
    return localStorage.getItem(CUSTOMER_TOKEN_KEY) || localStorage.getItem(LEGACY_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setCustomerToken(token: string | null): void {
  try {
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    if (token) {
      localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

export function getAdminToken(): string | null {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAdminToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

function inferScope(path: string, explicitScope?: AuthScope): AuthScope {
  if (explicitScope) return explicitScope;
  if (
    path.startsWith('/api/admin') ||
    path.startsWith('/api/security-lab') ||
    path.startsWith('/api/auth/admin')
  ) {
    return 'admin';
  }
  return 'customer';
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  scope?: AuthScope
): Promise<T> {
  const effectiveScope = inferScope(path, scope);
  const token = effectiveScope === 'admin' ? getAdminToken() : getCustomerToken();

  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = { detail: text || 'Unexpected server response' };
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      token &&
      !path.startsWith('/api/auth/login') &&
      !path.startsWith('/api/auth/admin/login')
    ) {
      window.dispatchEvent(
        new CustomEvent('shopsphere:auth-expired', { detail: { scope: effectiveScope } })
      );
    }
    let msg = 'Request failed';
    if (typeof parsed.detail === 'string') {
      msg = parsed.detail;
    } else if (Array.isArray(parsed.detail) && parsed.detail.length > 0) {
      const first = parsed.detail[0] as { msg?: string };
      msg = first?.msg || msg;
    }
    throw new ApiError(msg, response.status);
  }

  return parsed as T;
}
