export interface ApiEnvelope<T = unknown> {
  success?: boolean;
  data?: T;
  message?: string;
  [key: string]: unknown;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  query?: Record<string, string | number | boolean | null | undefined>;
  signal?: AbortSignal;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function withQuery(
  path: string,
  query?: RequestOptions['query'],
): string {
  const params = new URLSearchParams();
  Object.entries(query ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  });
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

async function request<T = ApiEnvelope>(
  path: string,
  { method = 'GET', body, headers, query, signal }: RequestOptions = {},
): Promise<T> {
  const url = withQuery(`/api/${path.replace(/^\/+/, '')}`, query);
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  let response: Response;

  try {
    response = await fetch(url, {
      method,
      credentials: 'same-origin',
      signal,
      // FormData sets its own multipart Content-Type (with the boundary).
      headers: {
        ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new ApiError('Could not reach Tripzo. Check your connection and try again.');
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof payload === 'object' &&
      payload !== null &&
      'message' in payload &&
      typeof payload.message === 'string'
        ? payload.message
        : `Request failed (${response.status}).`;
    throw new ApiError(message, response.status);
  }

  return (payload ?? {}) as T;
}

export const api = {
  get: <T = ApiEnvelope>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'GET' }),
  post: <T = ApiEnvelope>(
    path: string,
    body: unknown = {},
    options?: Omit<RequestOptions, 'method' | 'body'>,
  ) => request<T>(path, { ...options, method: 'POST', body }),
  put: <T = ApiEnvelope>(
    path: string,
    body: unknown = {},
    options?: Omit<RequestOptions, 'method' | 'body'>,
  ) => request<T>(path, { ...options, method: 'PUT', body }),
  delete: <T = ApiEnvelope>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'DELETE' }),
};

export function errorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export async function retryAfterSessionExpiry<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return call();
    throw error;
  }
}
