import type { AuthSessionResponse, HealthStatusResponse } from '@estudent/contracts';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';

export class ApiClientError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly errorCode?: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

let inMemoryAccessToken: string | null = null;
let refreshInFlight: Promise<AuthSessionResponse | null> | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  try {
    const body = (await response.json()) as {
      message?: string | string[];
      errorCode?: string;
    };
    const msg = Array.isArray(body.message)
      ? body.message.join(', ')
      : (body.message ?? `Request failed (${String(response.status)})`);
    return new ApiClientError(response.status, msg, body.errorCode);
  } catch {
    return new ApiClientError(response.status, `Request failed (${String(response.status)})`);
  }
}

/**
 * Single-flight refresh helper so concurrent 401 calls share one rotation request
 * and never trigger false refresh-token reuse revocation.
 */
export async function refreshSessionOnce(): Promise<AuthSessionResponse | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({}),
      });

      if (!response.ok) {
        setAccessToken(null);
        return null;
      }

      const data = (await response.json()) as AuthSessionResponse;
      setAccessToken(data.accessToken);
      return data;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  skipAuth?: boolean;
  retryOn401?: boolean;
}

/** Typed HTTP client enforcing no-store caching and automatic single-flight token refresh. */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { method = 'GET', body, skipAuth = false, retryOn401 = true } = options;
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  if (!skipAuth && inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    credentials: 'include',
    cache: 'no-store',
    headers,
    ...(body !== undefined ? { body: isFormData ? body : JSON.stringify(body) } : {}),
  });

  if (response.status === 401 && !skipAuth && retryOn401) {
    const refreshed = await refreshSessionOnce();
    if (refreshed) {
      return apiRequest<T>(path, { ...options, retryOn401: false });
    }
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

/** Fetches public API liveness status for the foundation landing page. */
export async function fetchApiLiveness(): Promise<HealthStatusResponse> {
  return apiRequest<HealthStatusResponse>('/health/live', { skipAuth: true });
}

/** Downloads an authenticated binary document (PDF, CSV, XLSX) with auto refresh fallback. */
export async function downloadAuthenticatedFile(
  path: string,
  fallbackFilename: string,
  retryOn401 = true,
): Promise<void> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers,
  });

  if (response.status === 401 && retryOn401) {
    const refreshed = await refreshSessionOnce();
    if (refreshed) {
      return downloadAuthenticatedFile(path, fallbackFilename, false);
    }
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fallbackFilename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
