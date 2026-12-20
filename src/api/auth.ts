import { transportAllowed } from '@/auth/pairing';
import { clearTokens, loadTokens } from '@/auth/tokenStore';
import { wipeServerData, wipeSessionCaches } from '@/auth/wipe';
import { isFeatureRefusal } from '@/config/features';
import { useInstanceStore } from '@/store/useInstanceStore';
import { useProjectStore } from '@/store/useProjectStore';
import { activeServer, useServerStore, type Server } from '@/store/useServerStore';
import { useSessionStore } from '@/store/useSessionStore';
import type { About, InstanceSettings, LoginResponse, User } from '@/types/api';
import { ApiError, api, get, sessionCookieHeader } from './client';
import { clearNativeCookies, extractTokens, type SessionTokens } from './cookies';
import { apiBase, isHttps, normalizeServerUrl } from './url';

export type SignInResult =
  | { kind: 'signedIn'; server: Server }
  | { kind: 'mfa'; mfaToken: string };

export interface Credentials {
  serverUrl: string;
  username: string;
  password: string;
  label?: string;
  /** The user confirmed plain http for this server. Ignored for https. */
  allowHttp?: boolean;
}

type SavedCreds = Pick<Credentials, 'serverUrl' | 'username' | 'label' | 'allowHttp'>;

/** The API base for a sign-in, refusing a malformed address or an unconfirmed plain-http one. */
function signInBase(creds: Pick<Credentials, 'serverUrl' | 'allowHttp'>): string {
  const url = normalizeServerUrl(creds.serverUrl);
  if (!url) throw new ApiError('Enter a valid server address.', 0);
  if (!isHttps(url) && !creds.allowHttp) {
    throw new ApiError('Plain http needs your confirmation. Turn on "Allow unencrypted http" or use https.', 0);
  }
  return apiBase(url);
}

async function finish(
  base: string,
  headers: Record<string, unknown>,
  creds: SavedCreds,
): Promise<SignInResult> {
  const found = await extractTokens(headers, base);
  await clearNativeCookies();
  if (!found.access || !found.refresh) {
    throw new ApiError(
      'Signed in, but the server sent no session cookies the app could read. ' +
        'Use an https address, or check that a proxy is not stripping Set-Cookie.',
      0,
    );
  }
  const server = useServerStore.getState().upsert({
    url: creds.serverUrl,
    username: creds.username,
    label: creds.label ?? '',
    allowHttp: creds.allowHttp,
  });
  useServerStore.getState().setActive(server.id);
  await useSessionStore.getState().start(server.id, found as SessionTokens);
  await loadProfile();
  return { kind: 'signedIn', server };
}

export async function signIn(creds: Credentials): Promise<SignInResult> {
  const base = signInBase(creds);
  await clearNativeCookies();
  const response = await api.post<LoginResponse>(
    '/auth/login',
    { username: creds.username, password: creds.password },
    { baseURL: base },
  );
  if (response.data?.mfa_required && response.data.mfa_token) {
    return { kind: 'mfa', mfaToken: response.data.mfa_token };
  }
  return finish(base, response.headers as Record<string, unknown>, creds);
}

export async function verifyTwoFactor(
  creds: SavedCreds,
  mfaToken: string,
  code: string,
): Promise<SignInResult> {
  const base = signInBase(creds);
  await clearNativeCookies();
  const response = await api.post<LoginResponse>(
    '/auth/2fa/login',
    { mfa_token: mfaToken, code: code.replace(/\s+/g, '') },
    { baseURL: base },
  );
  return finish(base, response.headers as Record<string, unknown>, creds);
}

/** Reads the signed-in user and instance facts that gate screens. */
export async function loadProfile(): Promise<User> {
  const serverId = useSessionStore.getState().serverId;
  const user = await get<User>('/auth/me');
  // A switch while the request was in flight leaves this answer belonging to another server.
  if (useSessionStore.getState().serverId !== serverId) return user;
  useSessionStore.getState().setUser(user);
  get<About>('/about')
    .then((about) => {
      if (useSessionStore.getState().serverId === serverId) useSessionStore.getState().setAbout(about);
    })
    .catch(() => undefined);
  void loadInstance();
  return user;
}

/** Instance mode, name and capabilities; every signed-in account may read them. */
export async function loadInstance(): Promise<void> {
  const serverId = useSessionStore.getState().serverId;
  if (!serverId) return;
  try {
    const settings = await get<InstanceSettings>('/instance-settings');
    if (useSessionStore.getState().serverId === serverId) {
      useInstanceStore.getState().set(serverId, settings);
    }
  } catch {
    // Older servers or a transient failure: screens fall back to /about's mode.
  }
}

/** Restores the active server's session at launch, or after switching servers. */
export async function restoreSession(): Promise<boolean> {
  const server = activeServer();
  if (!server) {
    await useSessionStore.getState().end(false);
    return false;
  }
  const tokens = await loadTokens(server.id, true);
  if (!tokens) {
    useSessionStore.setState({ status: 'signedOut', serverId: server.id, tokens: null, user: null });
    return false;
  }
  useSessionStore.setState({ status: 'signedIn', serverId: server.id, tokens, user: null, about: null });
  try {
    await loadProfile();
  } catch (e) {
    // A network failure keeps the stored session; only a dead session signs out.
    // 401: the session is dead. 403: the account was disabled. Neither can recover by retrying.
    if (e instanceof ApiError && (e.status === 401 || e.status === 403) && !isFeatureRefusal(e.status, e.message)) {
      await useSessionStore.getState().end(true);
      return false;
    }
  }
  return true;
}

export async function switchServer(serverId: string): Promise<boolean> {
  // Drop the outgoing session before the active server changes so no request can carry its tokens
  // to the new server (or the new server's address with the old tokens).
  useSessionStore.setState({ serverId: null, tokens: null, user: null, about: null });
  useServerStore.getState().setActive(serverId);
  return restoreSession();
}

export async function signOut(): Promise<void> {
  const cookie = sessionCookieHeader();
  const server = activeServer();
  if (cookie && server && transportAllowed(server)) {
    // Revoke both tokens server-side; a failure here must not keep the user signed in.
    await api
      .post('/auth/logout', null, { baseURL: apiBase(server.url), headers: { Cookie: cookie } })
      .catch(() => undefined);
  }
  await clearNativeCookies();
  const serverId = useSessionStore.getState().serverId;
  await useSessionStore.getState().end(true);
  await wipeServerData(serverId);
}

/** Leaves the current session intact and opens the sign-in form for another server. */
export async function addServer(): Promise<void> {
  useServerStore.getState().setActive(null);
  await useSessionStore.getState().end(false);
  await wipeSessionCaches();
}

/** Revokes a saved server's session where possible and deletes everything kept for it. */
export async function forgetServer(serverId: string): Promise<void> {
  const server = useServerStore.getState().servers.find((s) => s.id === serverId);
  if (serverId === useServerStore.getState().activeId) {
    await signOut();
  } else if (server && transportAllowed(server)) {
    const tokens = await loadTokens(serverId);
    if (tokens) {
      await api
        .post('/auth/logout', null, {
          baseURL: apiBase(server.url),
          headers: {
            Authorization: `Bearer ${tokens.access}`,
            Cookie: `access_token=${tokens.access}; refresh_token=${tokens.refresh}`,
          },
        })
        .catch(() => undefined);
    }
  }
  await clearTokens(serverId);
  useProjectStore.getState().forgetServer(serverId);
  useServerStore.getState().remove(serverId);
  await wipeServerData(serverId);
}

export { normalizeServerUrl };
