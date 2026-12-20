import {
  AxiosError,
  create,
  isAxiosError,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import { loadTokens } from '@/auth/tokenStore';
import { activeServer } from '@/store/useServerStore';
import { useSessionStore } from '@/store/useSessionStore';
import { ACCESS_COOKIE, REFRESH_COOKIE, clearNativeCookies, extractTokens } from './cookies';
import { apiBase } from './url';

export const REQUEST_TIMEOUT_MS = 60_000;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export type RefreshResult = 'ok' | 'expired' | 'error';

// These answer 401 for bad credentials, not a stale session, so they never trigger a refresh.
const NO_REFRESH = ['/auth/login', '/auth/2fa/login', '/auth/refresh', '/auth/logout'];
const NO_BEARER = ['/auth/login', '/auth/2fa/login', '/auth/refresh'];

interface RetryConfig extends InternalAxiosRequestConfig {
  _retried?: boolean;
}

const pathOf = (url: string | undefined) => (url ?? '').split('?')[0];

export const api = create({ timeout: REQUEST_TIMEOUT_MS, withCredentials: false });

api.interceptors.request.use((config) => {
  const server = activeServer();
  if (!config.baseURL && server) config.baseURL = apiBase(server.url);
  const tokens = useSessionStore.getState().tokens;
  const hasAuth = !!config.headers.Authorization;
  if (tokens && !hasAuth && !NO_BEARER.includes(pathOf(config.url))) {
    config.headers.set('Authorization', `Bearer ${tokens.access}`);
  }
  config.headers.set('Accept', 'application/json');
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetryConfig | undefined;
    const status = error.response?.status ?? 0;
    if (status === 401 && config && !config._retried && !NO_REFRESH.includes(pathOf(config.url))) {
      const result = await refreshSession();
      if (result === 'ok') {
        config._retried = true;
        const tokens = useSessionStore.getState().tokens;
        if (tokens) config.headers.set('Authorization', `Bearer ${tokens.access}`);
        return api.request(config);
      }
      throw new ApiError(
        result === 'expired' ? 'Session expired. Sign in again.' : 'Session not refreshed. Sign in again.',
        result === 'expired' ? 401 : 0,
      );
    }
    throw toApiError(error);
  },
);

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (isAxiosError(error)) {
    if (!error.response) {
      return new ApiError(
        error.code === 'ECONNABORTED'
          ? 'The server took too long to answer.'
          : 'Could not reach the server. Check the address and your connection.',
        0,
      );
    }
    const data = error.response.data as { detail?: unknown } | undefined;
    return new ApiError(extractErrorMessage(data?.detail, error.response.status), error.response.status);
  }
  return new ApiError(error instanceof Error ? error.message : String(error), 0);
}

/** FastAPI validation errors list every failing field; past two, the first stands for the rest. */
export function extractErrorMessage(detail: unknown, status: number): string {
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const msgs = [
      ...new Set(
        detail
          .map((d) =>
            d && typeof d === 'object' && 'msg' in d
              ? String((d as { msg: unknown }).msg).replace(/^Value error, /, '')
              : '',
          )
          .filter(Boolean),
      ),
    ];
    if (msgs.length > 2) return `${msgs[0]} and ${msgs.length - 1} more`;
    if (msgs.length) return msgs.join('. ');
  }
  return `Request failed with status ${status}`;
}

let refreshing: Promise<RefreshResult> | null = null;

/**
 * Rotates the session once for every caller waiting on it. The server revokes every token a
 * user holds when a rotated refresh token is replayed outside its short grace window, so two
 * parallel refreshes would sign the user out everywhere.
 */
export function refreshSession(): Promise<RefreshResult> {
  if (!refreshing) {
    refreshing = performRefresh().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function performRefresh(): Promise<RefreshResult> {
  const session = useSessionStore.getState();
  const server = activeServer();
  if (!session.tokens || !server) return 'expired';
  // The background task may have rotated the pair already; replaying the old refresh token
  // would look like theft to the server.
  const stored = await loadTokens(server.id);
  if (stored && stored.access !== session.tokens.access) {
    useSessionStore.setState({ tokens: stored });
    return 'ok';
  }
  const base = apiBase(server.url);
  try {
    const response = await api.post('/auth/refresh', null, {
      baseURL: base,
      headers: { Cookie: `${REFRESH_COOKIE}=${session.tokens.refresh}` },
    });
    const rotated = await extractTokens(response.headers as Record<string, unknown>, base);
    await clearNativeCookies();
    if (!rotated.access) return 'error';
    await useSessionStore.getState().setTokens({
      access: rotated.access,
      refresh: rotated.refresh ?? session.tokens.refresh,
    });
    return 'ok';
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 0;
    if (status === 401 || status === 403) {
      await useSessionStore.getState().end(true);
      return 'expired';
    }
    return 'error';
  }
}

/** The cookie header that carries both tokens, for endpoints that only read cookies. */
export function sessionCookieHeader(): string | null {
  const tokens = useSessionStore.getState().tokens;
  if (!tokens) return null;
  return `${ACCESS_COOKIE}=${tokens.access}; ${REFRESH_COOKIE}=${tokens.refresh}`;
}

export async function get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  return (await api.get<T>(url, config)).data;
}

export async function post<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  return (await api.post<T>(url, body, config)).data;
}

export async function patch<T>(url: string, body?: unknown): Promise<T> {
  return (await api.patch<T>(url, body)).data;
}

export async function del<T>(url: string): Promise<T> {
  return (await api.delete<T>(url)).data;
}
