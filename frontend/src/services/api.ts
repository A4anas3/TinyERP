import { resolveApiUrl } from '@/config/env';
import {
  AppError,
  type AuthErrorBody,
  type QueryParams,
  type SchoolErrorBody,
  type SchoolFieldError,
} from '@/types/api';
import type { TokenResponse } from '@/types/auth';

export type RequestMode = 'school' | 'auth' | 'public';

interface TokenState {
  accessToken: string | null;
  refreshToken: string | null;
  expiresAtMs: number | null;
  isDevManualToken: boolean;
}

type SessionListener = (state: TokenState) => void;
type ForceLogoutHandler = (reason?: string) => void;
type IdentityRecheckHandler = () => Promise<void>;

let tokenState: TokenState = {
  accessToken: null,
  refreshToken: null,
  expiresAtMs: null,
  isDevManualToken: false,
};

let sessionEpoch = 0;
let activeRefreshPromise: Promise<boolean> | null = null;
const listeners = new Set<SessionListener>();
let onForceLogout: ForceLogoutHandler | null = null;
let onIdentityRecheck: IdentityRecheckHandler | null = null;
const activeControllers = new Set<AbortController>();

export function getSessionEpoch(): number {
  return sessionEpoch;
}

export function getAccessToken(): string | null {
  return tokenState.accessToken;
}

export function getRefreshToken(): string | null {
  return tokenState.refreshToken;
}

export function isDevManualSession(): boolean {
  return tokenState.isDevManualToken;
}

export function setTokens(tokens: TokenResponse, options?: { isDevManualToken?: boolean }): void {
  const expiresInMs = Math.max(0, (tokens.expiresIn ?? 0) * 1000);
  tokenState = {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresAtMs: expiresInMs > 0 ? Date.now() + expiresInMs : null,
    isDevManualToken: options?.isDevManualToken ?? false,
  };
  emitTokenState();
}

export function setDevAccessToken(accessToken: string): void {
  tokenState = {
    accessToken,
    refreshToken: null,
    expiresAtMs: null,
    isDevManualToken: true,
  };
  emitTokenState();
}

export function clearTokens(): void {
  sessionEpoch += 1;
  tokenState = {
    accessToken: null,
    refreshToken: null,
    expiresAtMs: null,
    isDevManualToken: false,
  };
  activeRefreshPromise = null;
  for (const controller of activeControllers) {
    controller.abort();
  }
  activeControllers.clear();
  emitTokenState();
}

export function subscribeTokens(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function registerSessionCallbacks(callbacks: {
  onForceLogout: ForceLogoutHandler;
  onIdentityRecheck: IdentityRecheckHandler;
}): () => void {
  onForceLogout = callbacks.onForceLogout;
  onIdentityRecheck = callbacks.onIdentityRecheck;
  return () => {
    if (onForceLogout === callbacks.onForceLogout) onForceLogout = null;
    if (onIdentityRecheck === callbacks.onIdentityRecheck) onIdentityRecheck = null;
  };
}

function emitTokenState(): void {
  const snapshot = { ...tokenState };
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function buildUrl(
  path: string,
  origin: 'school' | 'auth',
  params?: QueryParams,
): string {
  const base = resolveApiUrl(path, origin);
  if (!params) return base;
  const url = new URL(base, window.location.origin);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

function parseRetryAfter(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const dateMs = Date.parse(headerValue);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, Math.ceil((dateMs - Date.now()) / 1000));
  }
  return undefined;
}

function defaultStatusMessage(status: number): string {
  switch (status) {
    case 400:
    case 422:
      return 'Please check the highlighted fields and try again.';
    case 401:
      return 'Your session has expired. Please sign in again.';
    case 403:
      return 'You do not have permission to perform this action.';
    case 404:
      return 'The requested record or link could not be found.';
    case 409:
      return 'This record changed or conflicts with an existing item. Review and try again.';
    case 429:
      return 'Too many requests. Please wait a moment and try again.';
    default:
      return status >= 500
        ? 'Something went wrong on the server. Please try again.'
        : `Request failed with status ${status}.`;
  }
}

async function normalizeError(
  response: Response,
  source: 'school' | 'auth',
): Promise<AppError> {
  const traceIdHeader = response.headers.get('X-Trace-Id') ?? undefined;
  const retryAfterSeconds = parseRetryAfter(response.headers.get('Retry-After'));
  const contentType = response.headers.get('content-type') ?? '';
  let rawText: string;

  try {
    rawText = await response.text();
  } catch {
    rawText = '';
  }

  if (rawText && contentType.includes('json')) {
    try {
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      if (source === 'school') {
        const body = parsed as SchoolErrorBody;
        const fieldErrors: SchoolFieldError[] = Array.isArray(body.fieldErrors)
          ? body.fieldErrors
              .filter(
                (item): item is SchoolFieldError =>
                  Boolean(item) && typeof item.field === 'string' && typeof item.message === 'string',
              )
          : [];
        return new AppError({
          status: response.status,
          code: typeof body.code === 'string' ? body.code : `HTTP_${response.status}`,
          message:
            typeof body.message === 'string' && body.message.trim()
              ? body.message
              : defaultStatusMessage(response.status),
          fieldErrors,
          traceId: typeof body.traceId === 'string' ? body.traceId : traceIdHeader,
          alternativeSlots: Array.isArray(body.alternativeSlots)
            ? body.alternativeSlots.filter((s): s is string => typeof s === 'string')
            : [],
          retryAfterSeconds,
          source: 'school',
        });
      }

      const authBody = parsed as AuthErrorBody;
      const fieldErrors: SchoolFieldError[] = [];
      if (authBody.fieldErrors && typeof authBody.fieldErrors === 'object') {
        for (const [field, message] of Object.entries(authBody.fieldErrors)) {
          if (typeof message === 'string') {
            fieldErrors.push({ field, message });
          }
        }
      }
      return new AppError({
        status: response.status,
        code: typeof authBody.error === 'string' ? authBody.error : `HTTP_${response.status}`,
        message:
          typeof authBody.message === 'string' && authBody.message.trim()
            ? authBody.message
            : defaultStatusMessage(response.status),
        fieldErrors,
        traceId: traceIdHeader,
        retryAfterSeconds,
        source: 'auth',
      });
    } catch {
      // Fall through to plain-text handling
    }
  }

  const plainMessage =
    rawText.trim() && rawText.length < 300 && !rawText.trim().startsWith('<')
      ? rawText.trim()
      : defaultStatusMessage(response.status);

  return new AppError({
    status: response.status,
    code: `HTTP_${response.status}`,
    message: plainMessage,
    traceId: traceIdHeader,
    retryAfterSeconds,
    source,
  });
}

/**
 * Single-flight token refresh shared across all concurrent protected requests.
 * Never runs for dev manual tokens, missing refresh tokens, login, or public routes.
 */
export async function refreshSessionOnce(): Promise<boolean> {
  if (tokenState.isDevManualToken || !tokenState.refreshToken) {
    return false;
  }
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  const epochAtStart = sessionEpoch;
  const currentRefreshToken = tokenState.refreshToken;

  activeRefreshPromise = (async () => {
    try {
      const response = await fetch(resolveApiUrl('/auth/refresh', 'auth'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ refreshToken: currentRefreshToken }),
      });

      if (epochAtStart !== sessionEpoch) {
        return false;
      }

      if (!response.ok) {
        return false;
      }

      const nextTokens = (await response.json()) as TokenResponse;
      if (!nextTokens.accessToken || !nextTokens.refreshToken) {
        return false;
      }

      setTokens(nextTokens, { isDevManualToken: false });

      if (onIdentityRecheck) {
        try {
          await onIdentityRecheck();
        } catch {
          // Identity recheck errors are handled by caller / protected views
        }
      }
      return epochAtStart === sessionEpoch;
    } catch {
      return false;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

function shouldRefreshProactively(): boolean {
  if (tokenState.isDevManualToken || !tokenState.refreshToken || !tokenState.expiresAtMs) {
    return false;
  }
  // Refresh if expiring within 30 seconds
  return tokenState.expiresAtMs - Date.now() <= 30_000;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  mode?: RequestMode;
  params?: QueryParams;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Set false for login/signup/refresh/verify/reset or public endpoints */
  requireAuth?: boolean;
  /** Allow one automatic 401 refresh & replay (defaults true for protected calls) */
  retryOn401?: boolean;
}

export async function request<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const mode: RequestMode = options.mode ?? 'school';
  const method = options.method ?? 'GET';
  const origin: 'school' | 'auth' = mode === 'auth' ? 'auth' : 'school';
  const requireAuth = options.requireAuth ?? mode !== 'public';
  const retryOn401 = options.retryOn401 ?? requireAuth;
  const epochAtStart = sessionEpoch;

  if (requireAuth && shouldRefreshProactively()) {
    await refreshSessionOnce();
    if (epochAtStart !== sessionEpoch) {
      throw new AppError({
        status: 401,
        code: 'SESSION_ENDED',
        message: 'Session ended.',
        source: origin,
      });
    }
  }

  const execute = async (isRetry: boolean): Promise<T> => {
    const controller = new AbortController();
    activeControllers.add(controller);
    const onExternalAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        ...options.headers,
      };
      let bodyPayload: BodyInit | undefined;
      if (options.body !== undefined) {
        if (options.body instanceof FormData || typeof options.body === 'string') {
          bodyPayload = options.body;
        } else {
          headers['Content-Type'] = 'application/json';
          bodyPayload = JSON.stringify(options.body);
        }
      }
      if (requireAuth && tokenState.accessToken) {
        headers['Authorization'] = `Bearer ${tokenState.accessToken}`;
      }

      const url = buildUrl(path, origin, options.params);
      let response: Response;
      try {
        response = await fetch(url, {
          method,
          headers,
          body: bodyPayload,
          signal: controller.signal,
        });
      } catch (err) {
        if (controller.signal.aborted) {
          throw err;
        }
        throw new AppError({
          status: 0,
          code: 'NETWORK_ERROR',
          message: 'Unable to reach the server. Check your connection and try again.',
          source: 'network',
        });
      }

      // Ignore late responses from an older session
      if (requireAuth && epochAtStart !== sessionEpoch) {
        throw new AppError({
          status: 401,
          code: 'STALE_SESSION',
          message: 'Session changed while request was in flight.',
          source: origin,
        });
      }

      if (response.status === 401 && requireAuth && retryOn401 && !isRetry) {
        const refreshed = await refreshSessionOnce();
        if (refreshed) {
          return execute(true);
        }
        onForceLogout?.('Your session has expired. Please sign in again.');
        throw await normalizeError(response, origin);
      }

      if (!response.ok) {
        throw await normalizeError(response, origin);
      }

      if (response.status === 204) {
        return undefined as T;
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (contentType.includes('json')) {
        const text = await response.text();
        if (!text.trim()) {
          return undefined as T;
        }
        return JSON.parse(text) as T;
      }

      const text = await response.text();
      return (text || undefined) as T;
    } finally {
      options.signal?.removeEventListener('abort', onExternalAbort);
      activeControllers.delete(controller);
    }
  };

  return execute(false);
}

/**
 * Convenience helpers for school API (default mode = 'school').
 */
export const schoolApi = {
  get: <T>(path: string, params?: QueryParams, signal?: AbortSignal) =>
    request<T>(path, { method: 'GET', mode: 'school', params, signal }),
  post: <T>(path: string, body?: unknown, params?: QueryParams, signal?: AbortSignal) =>
    request<T>(path, { method: 'POST', mode: 'school', body, params, signal }),
  put: <T>(path: string, body?: unknown, params?: QueryParams, signal?: AbortSignal) =>
    request<T>(path, { method: 'PUT', mode: 'school', body, params, signal }),
  patch: <T>(path: string, body?: unknown, params?: QueryParams, signal?: AbortSignal) =>
    request<T>(path, { method: 'PATCH', mode: 'school', body, params, signal }),
  delete: <T = void>(path: string, params?: QueryParams, signal?: AbortSignal) =>
    request<T>(path, { method: 'DELETE', mode: 'school', params, signal }),
};

/**
 * Unauthenticated public endpoints (enrolment signing form, shared report snapshot).
 * Never sends Authorization header and never triggers token refresh.
 */
export const publicApi = {
  get: <T>(path: string, params?: QueryParams, signal?: AbortSignal) =>
    request<T>(path, {
      method: 'GET',
      mode: 'public',
      params,
      signal,
      requireAuth: false,
      retryOn401: false,
    }),
  post: <T>(path: string, body?: unknown, params?: QueryParams, signal?: AbortSignal) =>
    request<T>(path, {
      method: 'POST',
      mode: 'public',
      body,
      params,
      signal,
      requireAuth: false,
      retryOn401: false,
    }),
};

/**
 * Upload raw bytes directly to a short-lived signed upload URL with exact Content-Type.
 * Does NOT attach Bearer token.
 */
export async function rawUpload(
  signedUrl: string,
  file: Blob,
  contentType: string,
  signal?: AbortSignal,
): Promise<void> {
  const url = resolveApiUrl(signedUrl, 'school');
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
      },
      body: file,
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new AppError({
      status: 0,
      code: 'UPLOAD_NETWORK_ERROR',
      message: 'File upload failed due to a network error.',
      source: 'network',
    });
  }
  if (!response.ok) {
    throw await normalizeError(response, 'school');
  }
}

export interface DownloadedFile {
  blob: Blob;
  contentType: string;
  fileName: string | null;
}

function parseContentDispositionFileName(header: string | null): string | null {
  if (!header) return null;
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }
  const plainMatch = /filename="?([^";]+)"?/i.exec(header);
  return plainMatch?.[1]?.trim() ?? null;
}

/**
 * Fetch protected binary PDF/XLSX/CSV files with Bearer auth and single 401 retry.
 * Returns a Blob so callers can preview or download and revoke object URLs cleanly.
 */
export async function downloadProtectedFile(
  path: string,
  params?: QueryParams,
  options?: { expectedMimePrefix?: string; signal?: AbortSignal },
): Promise<DownloadedFile> {
  const epochAtStart = sessionEpoch;
  if (shouldRefreshProactively()) {
    await refreshSessionOnce();
  }

  const execute = async (isRetry: boolean): Promise<DownloadedFile> => {
    const headers: Record<string, string> = {};
    if (tokenState.accessToken) {
      headers['Authorization'] = `Bearer ${tokenState.accessToken}`;
    }
    const url = buildUrl(path, 'school', params);
    const response = await fetch(url, {
      method: 'GET',
      headers,
      signal: options?.signal,
    });

    if (epochAtStart !== sessionEpoch) {
      throw new AppError({
        status: 401,
        code: 'STALE_SESSION',
        message: 'Session changed while downloading.',
        source: 'school',
      });
    }

    if (response.status === 401 && !isRetry) {
      const refreshed = await refreshSessionOnce();
      if (refreshed) {
        return execute(true);
      }
      onForceLogout?.('Your session has expired. Please sign in again.');
      throw await normalizeError(response, 'school');
    }

    if (!response.ok) {
      throw await normalizeError(response, 'school');
    }

    const contentType = response.headers.get('content-type') ?? 'application/octet-stream';
    if (options?.expectedMimePrefix && !contentType.includes(options.expectedMimePrefix)) {
      throw new AppError({
        status: 500,
        code: 'UNEXPECTED_CONTENT_TYPE',
        message: 'Received an unexpected file format from the server.',
        source: 'school',
      });
    }

    const blob = await response.blob();
    const fileName = parseContentDispositionFileName(response.headers.get('content-disposition'));
    return { blob, contentType, fileName };
  };

  return execute(false);
}

/**
 * Triggers a browser file download and revokes the temporary object URL after use.
 */
export function triggerBlobDownload(blob: Blob, fallbackName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fallbackName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
}
