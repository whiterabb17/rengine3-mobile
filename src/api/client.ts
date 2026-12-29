import {
  AxiosError,
  create,
  isAxiosError,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import { pairedSession, transportAllowed } from '@/auth/pairing';
import { coordinateRefresh, REFRESH_TIMEOUT_MS } from '@/auth/tokenStore';
import { isFeatureRefusal, isProjectLost } from '@/config/features';
import { activeServer } from '@/store/useServerStore';
import { useSessionStore } from '@/store/useSessionStore';
import { ACCESS_COOKIE, REFRESH_COOKIE, clearNativeCookies, extractTokens } from './cookies';
import { apiBase, originOf } from './url';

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
  /** The server this request was addressed to when it was built. */
  _serverId?: string;
}

const pathOf = (url: string | undefined) => (url ?? '').split('?')[0];

const bearerFrom = (auth: unknown): string | undefined =>
  typeof auth === 'string' && auth.startsWith('Bearer ') ? auth.slice(7) : undefined;

// An absolute or protocol-relative path never replaces the base address.
export const api = create({ timeout: REQUEST_TIMEOUT_MS, withCredentials: false, allowAbsoluteUrls: false });

const isAbsolute = (url: string | undefined) => /^\s*([a-z][a-z0-9+.-]*:)?\/\//i.test(url ?? '');

api.interceptors.request.use((config) => {
  const stamped = config as RetryConfig;
  const server = activeServer();
  if (!config.baseURL && !isAbsolute(config.url) && server) {
    if (!transportAllowed(server)) {
      throw new ApiError(
        'This server uses plain http. Sign in again and allow unencrypted http for it, or use an https address.',
        0,
      );
    }
    config.baseURL = apiBase(server.url);
    stamped._serverId = server.id;
  }
  // Sign-in and token calls carry credentials: never follow a redirect to another place with them.
  if (NO_REFRESH.includes(pathOf(config.url))) config.maxRedirects = 0;
  // The session's token goes only to the server it was issued by, and only on paths this client
  // built itself: never to an absolute URL or an explicit base the caller chose.
  const paired = stamped._serverId ? pairedSession() : null;
  const hasAuth = !!config.headers.Authorization;
  if (
    paired &&
    paired.server.id === stamped._serverId &&
    !isAbsolute(config.url) &&
    !hasAuth &&
    !NO_BEARER.includes(pathOf(config.url))
  ) {
    config.headers.set('Authorization', `Bearer ${paired.tokens.access}`);
  }
  config.headers.set('Accept', 'application/json');
  return config;
});

api.interceptors.response.use(
  (response) => {
    // The platform follows redirects on its own. If a credentialed call ended on another origin,
    // its answer is not the server's and its tokens must not be kept.
    const landed = (response.request as { responseURL?: string } | undefined)?.responseURL;
    if (
      originOf(landed) &&
      response.config.baseURL &&
      NO_REFRESH.includes(pathOf(response.config.url)) &&
      originOf(landed) !== originOf(response.config.baseURL)
    ) {
      throw new ApiError('The server redirected this request to another address, so it was ignored.', 0);
    }
    return response;
  },
  async (error: AxiosError) => {
    const config = error.config as RetryConfig | undefined;
    const status = error.response?.status ?? 0;
    // Only requests this client addressed to the active server may rotate and replay its session:
    // a caller-chosen base or an absolute URL was sent without it and is never given it.
    if (
      status === 401 &&
      config &&
      config._serverId &&
      !isAbsolute(config.url) &&
      !config._retried &&
      !NO_REFRESH.includes(pathOf(config.url))
    ) {
      // The user may have switched servers while this request was in flight: never rotate or
      // retry with another server's session.
      if (config._serverId !== useSessionStore.getState().serverId) {
        throw new ApiError('The session changed. Try again.', 0);
      }
      const result = await refreshSession(bearerFrom(config.headers?.Authorization));
      if (result === 'ok') {
        const paired = pairedSession();
        if (!paired || paired.server.id !== config._serverId) {
          throw new ApiError('The session changed. Try again.', 0);
        }
        config._retried = true;
        config.headers.set('Authorization', `Bearer ${paired.tokens.access}`);
        return api.request(config);
      }
      throw new ApiError(
        result === 'expired' ? 'Session expired. Sign in again.' : 'Session not refreshed. Sign in again.',
        result === 'expired' ? 401 : 0,
      );
    }
    const apiError = toApiError(error);
    announce(apiError);
    throw apiError;
  },
);

const featureRefusedListeners = new Set<(message: string) => void>();
const projectLostListeners = new Set<() => void>();

/** A 403 from a feature gate means grants changed since `/auth/me` was read. */
export function onFeatureRefused(listener: (message: string) => void): () => void {
  featureRefusedListeners.add(listener);
  return () => featureRefusedListeners.delete(listener);
}

/** The active project was deleted or the account was removed from it. */
export function onProjectLost(listener: () => void): () => void {
  projectLostListeners.add(listener);
  return () => projectLostListeners.delete(listener);
}

/** Lets code outside axios (native downloads) raise the same refusal and lost-project signals. */
export function reportApiError(error: ApiError) {
  announce(error);
}

function announce(error: ApiError) {
  if (isFeatureRefusal(error.status, error.message)) {
    for (const listener of featureRefusedListeners) listener(error.message);
  } else if (isProjectLost(error.status, error.message)) {
    for (const listener of projectLostListeners) listener();
  }
}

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

/**
 * Rotates the session once across foreground requests, the live stream and background polling.
 * Passing `staleAccess` avoids rotating again if another caller already replaced that token.
 */
export async function refreshSession(staleAccess?: string): Promise<RefreshResult> {
  const paired = pairedSession();
  if (!paired) return 'expired';
  const { server, tokens } = paired;
  const base = apiBase(server.url);

  const outcome = await coordinateRefresh(
    server.id,
    staleAccess ?? tokens.access,
    async (current) => {
      try {
        // A leftover native cookie would otherwise ride along with the one we set by hand.
        await clearNativeCookies();
        const response = await api.post('/auth/refresh', null, {
          baseURL: base,
          timeout: REFRESH_TIMEOUT_MS,
          headers: { Cookie: `${REFRESH_COOKIE}=${current.refresh}` },
        });
        const rotated = await extractTokens(response.headers as Record<string, unknown>, base);
        await clearNativeCookies();
        if (!rotated.access) return { status: 'error' };
        return {
          status: 'ok',
          tokens: {
            access: rotated.access,
            refresh: rotated.refresh ?? current.refresh,
          },
        };
      } catch (e) {
        const status = e instanceof ApiError ? e.status : 0;
        if (status === 401 || status === 403) return { status: 'expired' };
        return { status: 'error' };
      }
    },
  );
  return outcome.status;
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

/** Compare diffs and similar endpoints return plain text, not JSON. */
export async function getText(url: string, config?: AxiosRequestConfig): Promise<string> {
  const response = await api.get<string>(url, {
    ...config,
    responseType: 'text',
    headers: { ...(config?.headers ?? {}), Accept: 'text/plain' },
    transformResponse: [(data) => data],
  });
  return typeof response.data === 'string' ? response.data : String(response.data ?? '');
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
