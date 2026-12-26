import { debugLog, debugPath } from '../debug-log';
export const DEFAULT_API_URL = 'https://trackcrow.in';

/** How the stored token was obtained. Google sessions show the account and revoke on sign-out. */
export type Credentials = { apiUrl: string; token: string } & (
  | { method: 'google'; email: string }
  | { method: 'token' }
);

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly code?: string,
    readonly issues?: unknown,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export function normalizeApiUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('Enter a full server address, such as https://trackcrow.example.');
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Enter a web address without a username, password, ? or #.');
  }
  const loopback = url.hostname === 'localhost' || url.hostname === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(url.hostname);
  if (url.protocol === 'http:' && !loopback && !(typeof __DEV__ !== 'undefined' && __DEV__)) {
    throw new Error('Use an https:// address. http:// only works for a server on this phone.');
  }
  return url.toString().replace(/\/+$/, '');
}

export const OFFLINE_MESSAGE = "Can’t reach TrackCrow. Check your internet connection.";
export const OFFLINE_CONNECTION_MESSAGE =
  "Can’t reach TrackCrow. Check your internet connection and the server address.";
export const TIMEOUT_MESSAGE = 'TrackCrow took too long to reply. Try again.';
export const TIMEOUT_CONNECTION_MESSAGE =
  'TrackCrow took too long to reply. Check your connection and the server address.';
export const FALLBACK_ERROR_MESSAGE = 'Something went wrong. Try again.';

const REQUEST_TIMEOUT_MS = 20_000;

export function isNetworkError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === null && error.code !== 'TIMEOUT';
}

export function isTimeoutError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === null && error.code === 'TIMEOUT';
}

export function formatApiError(error: unknown, options?: { serverUrlHint?: boolean }): string {
  if (error instanceof ApiError) {
    if (options?.serverUrlHint && error.status === null) {
      return error.code === 'TIMEOUT' ? TIMEOUT_CONNECTION_MESSAGE : OFFLINE_CONNECTION_MESSAGE;
    }
    return error.message.trim() || FALLBACK_ERROR_MESSAGE;
  }
  if (error instanceof Error) {
    return error.message.trim() || FALLBACK_ERROR_MESSAGE;
  }
  return FALLBACK_ERROR_MESSAGE;
}

function errorForStatus(status: number): ApiError {
  if (status === 401) return new ApiError('Your sign-in expired. Sign in again.', status);
  if (status === 403) return new ApiError("This sign-in doesn’t have permission for this action.", status);
  if (status === 429) return new ApiError('Too many requests. Wait a moment and try again.', status);
  if (status === 503) return new ApiError('TrackCrow is unavailable right now. Try again in a moment.', status);
  if (status >= 500) return new ApiError('TrackCrow is having trouble right now. Try again in a moment.', status);
  return new ApiError(FALLBACK_ERROR_MESSAGE, status);
}

export async function send(
  url: string,
  init: RequestInit,
  signal?: AbortSignal,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  if (signal?.aborted) controller.abort();
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal, credentials: 'omit' });
    if (!response.ok) debugLog.write('api.error', { status: response.status, path: debugPath(new URL(url).pathname) }, 'error');
    return response;
  } catch (error) {
    if (signal?.aborted) throw error;
    if (timedOut) throw new ApiError(TIMEOUT_MESSAGE, null, 'TIMEOUT');
    throw new ApiError(OFFLINE_MESSAGE, null, 'NETWORK');
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

export async function readJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError('TrackCrow sent a reply this app couldn’t read. Try again.', response.status);
  }
}

type UnauthorizedListener = (credentials: Credentials) => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();
export function subscribeUnauthorized(listener: UnauthorizedListener) {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export async function responseError(response: Response): Promise<ApiError> {
  const fallback = errorForStatus(response.status);
  let body: { message?: unknown; code?: unknown; issues?: unknown; details?: unknown } = {};
  try {
    body = (await response.json()) ?? {};
  } catch {
    /* Empty or non-JSON error. */
  }
  const bodyMessage = typeof body.message === 'string' && body.message.trim() ? body.message.trim() : undefined;
  const useFallback = response.status === 401 || response.status === 403 || response.status >= 500;
  return new ApiError(
    useFallback ? fallback.message : (bodyMessage ?? fallback.message),
    response.status,
    typeof body.code === 'string' ? body.code : undefined,
    body.issues,
    body.details,
  );
}

async function requestJson<T>(
  credentials: Credentials,
  path: string,
  method: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await send(
    `${normalizeApiUrl(credentials.apiUrl)}${path}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${credentials.token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    signal,
  );
  if (!response.ok) {
    if (response.status === 401) unauthorizedListeners.forEach((listener) => listener(credentials));
    throw await responseError(response);
  }
  if (response.status === 204) return undefined as T;
  return readJson<T>(response);
}

export const getJson = <T>(credentials: Credentials, path: string, signal?: AbortSignal) =>
  requestJson<T>(credentials, path, 'GET', undefined, signal);
export const postJson = <T>(credentials: Credentials, path: string, body: unknown, signal?: AbortSignal) =>
  requestJson<T>(credentials, path, 'POST', body, signal);
export const patchJson = <T>(credentials: Credentials, path: string, body: unknown, signal?: AbortSignal) =>
  requestJson<T>(credentials, path, 'PATCH', body, signal);
export const deleteJson = <T = void>(credentials: Credentials, path: string, signal?: AbortSignal) =>
  requestJson<T>(credentials, path, 'DELETE', undefined, signal);

export type Page = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
};
export type UuidResult = { uuid: string };
export function queryString(params: object = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    for (const item of Array.isArray(value) ? value : [value]) query.append(key, String(item));
  });
  return query.size ? `?${query}` : '';
}
