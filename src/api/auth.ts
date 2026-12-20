import { pairedSession, transportAllowed } from '@/auth/pairing';
import { beginAuthTransition, type AuthTransition } from '@/auth/sessionFlags';
import { beginSessionEnd, clearTokens, isSessionEnding, loadTokens, settleRefresh } from '@/auth/tokenStore';
import { wipeServerData, wipeSessionCaches } from '@/auth/wipe';
import { isFeatureRefusal } from '@/config/features';
import { useInstanceStore } from '@/store/useInstanceStore';
import { useProjectStore } from '@/store/useProjectStore';
import { activeServer, useServerStore, type Server } from '@/store/useServerStore';
import { clearMemoryTokens, useSessionStore } from '@/store/useSessionStore';
import type { About, InstanceSettings, LoginResponse, User } from '@/types/api';
import { ApiError, api, get } from './client';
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

const SIGN_IN_INTERRUPTED = 'Sign-in was interrupted by another sign-in, switch or sign-out. Try again.';

async function finish(
  base: string,
  headers: Record<string, unknown>,
  creds: SavedCreds,
  tx: AuthTransition,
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
  const pair = found as SessionTokens;
  const url = normalizeServerUrl(creds.serverUrl);
  const existing = useServerStore
    .getState()
    .servers.find((s) => s.url === url && s.username === creds.username);
  // The user moved on (another server, sign-out, removal) while the server answered: the pair it
  // minted must not become the active session.
  if (!tx.isCurrent() || (existing && isSessionEnding(existing.id))) {
    void postLogout(base, pair);
    throw new ApiError(SIGN_IN_INTERRUPTED, 0);
  }
  const server = useServerStore.getState().upsert({
    url: creds.serverUrl,
    username: creds.username,
    label: creds.label ?? '',
    allowHttp: creds.allowHttp,
  });
  useServerStore.getState().setActive(server.id);
  const started = await useSessionStore.getState().start(server.id, pair, tx.isCurrent);
  if (!started) {
    // A switch back to this same server may already have picked up the saved pair; leave it alone.
    if (useSessionStore.getState().serverId !== server.id) {
      if (!isSessionEnding(server.id)) await clearTokens(server.id);
      void postLogout(base, pair);
    }
    throw new ApiError(SIGN_IN_INTERRUPTED, 0);
  }
  await loadProfile();
  return { kind: 'signedIn', server };
}

export async function signIn(creds: Credentials): Promise<SignInResult> {
  const base = signInBase(creds);
  // Flag the sign-in before any network I/O so a switch, sign-out or removal started meanwhile
  // supersedes it instead of being overwritten by its late answer.
  const tx = beginAuthTransition('signingIn');
  try {
    await clearNativeCookies();
    const response = await api.post<LoginResponse>(
      '/auth/login',
      { username: creds.username, password: creds.password },
      { baseURL: base },
    );
    if (response.data?.mfa_required && response.data.mfa_token) {
      if (!tx.isCurrent()) throw new ApiError(SIGN_IN_INTERRUPTED, 0);
      return { kind: 'mfa', mfaToken: response.data.mfa_token };
    }
    return await finish(base, response.headers as Record<string, unknown>, creds, tx);
  } finally {
    tx.done();
  }
}

export async function verifyTwoFactor(
  creds: SavedCreds,
  mfaToken: string,
  code: string,
): Promise<SignInResult> {
  const base = signInBase(creds);
  const tx = beginAuthTransition('signingIn');
  try {
    await clearNativeCookies();
    const response = await api.post<LoginResponse>(
      '/auth/2fa/login',
      { mfa_token: mfaToken, code: code.replace(/\s+/g, '') },
      { baseURL: base },
    );
    return await finish(base, response.headers as Record<string, unknown>, creds, tx);
  } finally {
    tx.done();
  }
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
  const tx = beginAuthTransition('restoring', server?.id ?? null);
  try {
    if (!server) {
      clearMemoryTokens();
      await useSessionStore.getState().end(false);
      return false;
    }
    if (isSessionEnding(server.id)) {
      if (useSessionStore.getState().status === 'loading') {
        useSessionStore.setState({ status: 'signedOut', serverId: null, tokens: null, user: null, about: null });
      }
      return false;
    }
    const tokens = await loadTokens(server.id, true);
    // Another auth transition or teardown may have started while the keystore was read.
    if (!tx.isCurrent() || isSessionEnding(server.id) || useServerStore.getState().activeId !== server.id) {
      return false;
    }
    if (!tokens || !transportAllowed(server)) {
      clearMemoryTokens();
      useSessionStore.setState({ status: 'signedOut', serverId: server.id, tokens: null, user: null, about: null });
      return false;
    }
    useSessionStore.setState({ status: 'signedIn', serverId: server.id, tokens, user: null, about: null });
    try {
      await loadProfile();
    } catch (e) {
      // A network failure keeps the stored session; only a dead session signs out.
      // 401: the session is dead. 403: the account was disabled. Neither can recover by retrying.
      if (e instanceof ApiError && (e.status === 401 || e.status === 403) && !isFeatureRefusal(e.status, e.message)) {
        // The user may have moved to another server while this one answered; only end what is theirs.
        if (tx.isCurrent() && useSessionStore.getState().serverId === server.id) {
          await useSessionStore.getState().end(true);
        } else if (!isSessionEnding(server.id)) {
          await clearTokens(server.id);
        }
        return false;
      }
    }
    return true;
  } finally {
    tx.done();
  }
}

export async function switchServer(serverId: string): Promise<boolean> {
  if (isSessionEnding(serverId)) return false;
  const tx = beginAuthTransition('switching', serverId);
  try {
    // Drop the outgoing session in memory before the active server changes so no request can carry
    // its tokens to the new server (or the new server's address with the old tokens).
    clearMemoryTokens();
    useSessionStore.setState({ serverId: null, tokens: null, user: null, about: null });
    useServerStore.getState().setActive(serverId);
    // The outgoing server's rows, files, images and events must not outlive the switch.
    await wipeSessionCaches();
    if (!tx.isCurrent()) return false;
  } finally {
    tx.done();
  }
  return restoreSession();
}

export async function signOut(): Promise<void> {
  const paired = pairedSession();
  const serverId = paired?.server.id ?? useSessionStore.getState().serverId;
  const server = useServerStore.getState().servers.find((s) => s.id === serverId) ?? null;
  // First thing, before any await: set the teardown flags and wipe in-memory tokens immediately so
  // nothing can use or insert tokens for this server while local cleanup runs.
  const tx = beginAuthTransition('signingOut', serverId);
  const release = serverId ? beginSessionEnd(serverId) : () => undefined;
  clearMemoryTokens();
  useSessionStore.setState({ status: 'signedOut', serverId: null, tokens: null, user: null, about: null });
  let stored: SessionTokens | null = null;
  try {
    // The background task may have rotated the stored pair since the foreground last read it.
    stored = serverId ? await loadTokens(serverId) : null;
    if (serverId) await clearTokens(serverId);
    await wipeServerData(serverId);
  } finally {
    release();
    tx.done();
  }
  if (server && serverId && transportAllowed(server)) {
    await revokeSession(server, [paired?.tokens ?? null, stored], serverId);
  }
  await clearNativeCookies();
}

/**
 * Asks the server to revoke every token pair the session may hold; a failure or a slow server changes
 * nothing locally. A refresh that was already in flight when the session ended minted a newer pair,
 * which is revoked too.
 */
function postLogout(base: string, pair: SessionTokens): Promise<unknown> {
  return api
    .post('/auth/logout', null, {
      baseURL: base,
      timeout: 8000,
      headers: {
        Authorization: `Bearer ${pair.access}`,
        Cookie: `access_token=${pair.access}; refresh_token=${pair.refresh}`,
      },
    })
    .catch(() => undefined);
}

async function revokeSession(
  server: Server,
  held: (SessionTokens | null)[],
  serverId: string,
): Promise<void> {
  const send = (pair: SessionTokens) => postLogout(apiBase(server.url), pair);
  // Let a refresh that is already on the wire land first: a logout that overtakes it would make the
  // server read its refresh token as replayed and revoke every session the account has.
  const late = await settleRefresh(serverId);
  const seen = new Set<string>();
  for (const pair of [...held, ...late]) {
    if (!pair || seen.has(`${pair.access}:${pair.refresh}`)) continue;
    seen.add(`${pair.access}:${pair.refresh}`);
    await send(pair);
  }
}

/** Leaves the current session intact and opens the sign-in form for another server. */
export async function addServer(): Promise<void> {
  const tx = beginAuthTransition('switching', null);
  try {
    useServerStore.getState().setActive(null);
    clearMemoryTokens();
    await useSessionStore.getState().end(false);
    useSessionStore.setState({ serverId: null });
    await wipeSessionCaches();
  } finally {
    tx.done();
  }
}

/** Revokes a saved server's session where possible and deletes everything kept for it. */
export async function forgetServer(serverId: string): Promise<void> {
  const server = useServerStore.getState().servers.find((s) => s.id === serverId);
  const live = pairedSession();
  const liveTokens = live?.server.id === serverId ? live.tokens : null;
  const wasActive =
    serverId === useServerStore.getState().activeId || serverId === useSessionStore.getState().serverId;
  // Before any await: set the teardown flags, remove the server from the saved list so `/login`
  // cannot pre-fill it, and wipe in-memory tokens if it was the active session. Forgetting an
  // inactive server must not abort a switch or restore running on the active one.
  const tx = beginAuthTransition('forgetting', serverId, wasActive);
  const release = beginSessionEnd(serverId);
  useProjectStore.getState().forgetServer(serverId);
  useServerStore.getState().remove(serverId);
  if (wasActive) {
    clearMemoryTokens();
    useSessionStore.setState({ status: 'signedOut', serverId: null, tokens: null, user: null, about: null });
  }
  let stored: SessionTokens | null = null;
  let isActive = wasActive;
  try {
    stored = await loadTokens(serverId);
    isActive = wasActive || useSessionStore.getState().serverId === serverId;
    if (isActive && useSessionStore.getState().serverId === serverId) {
      await useSessionStore.getState().end(true);
    }
    await clearTokens(serverId);
    await wipeServerData(serverId, isActive);
  } finally {
    release();
    tx.done();
  }
  if (server && transportAllowed(server)) await revokeSession(server, [liveTokens, stored], serverId);
  if (isActive) await clearNativeCookies();
}

export { normalizeServerUrl };
