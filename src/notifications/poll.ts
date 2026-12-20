import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearNativeCookies, extractTokens, REFRESH_COOKIE } from '@/api/cookies';
import { apiBase, originOf } from '@/api/url';
import { transportAllowed } from '@/auth/pairing';
import {
  coordinateRefresh,
  isSessionEnding,
  isSessionEndingStored,
  loadTokens,
  REFRESH_TIMEOUT_MS,
} from '@/auth/tokenStore';
import type { AppNotification, Page } from '@/types/api';

interface StoredServers {
  state?: { servers?: { id: string; url: string; allowHttp?: boolean }[]; activeId?: string | null };
}

const EMPTY_BASELINE = '1970-01-01T00:00:00Z';
export const lastNotifiedKey = (serverId: string) => `rengine3.lastNotified.${serverId}`;

function isAfter(candidate: string, baseline: string): boolean {
  const a = Date.parse(candidate);
  const b = Date.parse(baseline);
  return Number.isFinite(a) && Number.isFinite(b) ? a > b : candidate > baseline;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function readStoredActiveServer(): Promise<{ id: string; url: string; allowHttp?: boolean } | null> {
  const raw = await AsyncStorage.getItem('rengine3.servers');
  const stored = raw ? (JSON.parse(raw) as StoredServers) : null;
  return stored?.state?.servers?.find((s) => s.id === stored.state?.activeId) ?? null;
}

/**
 * Notifications newer than the last one this device announced. Shares the refresh lock with
 * the foreground client so an overlapping poll never replays a rotated refresh token.
 */
export async function pollServerNotifications(
  fetchImpl: typeof fetch = fetch,
): Promise<{ serverId: string | null; items: AppNotification[] }> {
  const server = await readStoredActiveServer();
  if (!server) return { serverId: null, items: [] };
  // Never send a session over plain http to a server the user did not allow it for, or while
  // its session is being torn down.
  if (!transportAllowed(server)) return { serverId: server.id, items: [] };
  if (isSessionEnding(server.id) || (await isSessionEndingStored(server.id))) {
    return { serverId: server.id, items: [] };
  }
  let tokens = await loadTokens(server.id);
  if (!tokens) return { serverId: server.id, items: [] };
  const base = apiBase(server.url);

  const list = (access: string) =>
    fetchWithTimeout(
      fetchImpl,
      `${base}/notifications?page=1&size=20`,
      { headers: { Authorization: `Bearer ${access}`, Accept: 'application/json' } },
      REFRESH_TIMEOUT_MS,
    );

  let response: Response;
  try {
    response = await list(tokens.access);
  } catch {
    return { serverId: server.id, items: [] };
  }

  if (response.status === 401) {
    const outcome = await coordinateRefresh(server.id, tokens.access, async (current) => {
      try {
        // A leftover native cookie would otherwise ride along with the one set by hand.
        await clearNativeCookies();
        const refreshed = await fetchWithTimeout(
          fetchImpl,
          `${base}/auth/refresh`,
          { method: 'POST', headers: { Cookie: `${REFRESH_COOKIE}=${current.refresh}` } },
          REFRESH_TIMEOUT_MS,
        );
        if (refreshed.status === 401 || refreshed.status === 403) return { status: 'expired' };
        if (!refreshed.ok) return { status: 'error' };
        // The platform follows redirects; tokens from another address are not this server's.
        if (originOf(refreshed.url) && originOf(refreshed.url) !== originOf(base)) return { status: 'error' };
        const rotated = await extractTokens(
          { 'set-cookie': refreshed.headers.get('set-cookie') },
          base,
        );
        await clearNativeCookies();
        if (!rotated.access) return { status: 'error' };
        return {
          status: 'ok',
          tokens: { access: rotated.access, refresh: rotated.refresh ?? current.refresh },
        };
      } catch {
        return { status: 'error' };
      }
    });
    if (outcome.status !== 'ok') return { serverId: server.id, items: [] };
    tokens = outcome.tokens;
    try {
      response = await list(tokens.access);
    } catch {
      return { serverId: server.id, items: [] };
    }
  }
  if (!response.ok) return { serverId: server.id, items: [] };

  const page = (await response.json()) as Page<AppNotification>;
  const since = await AsyncStorage.getItem(lastNotifiedKey(server.id));
  const fresh = page.items.filter((n) => !n.is_read && (!since || isAfter(n.created_at, since)));
  const newest = page.items.reduce<string | null>(
    (max, n) => (!max || isAfter(n.created_at, max) ? n.created_at : max),
    since,
  );
  // Save a baseline even when the inbox is empty on the first poll so the very first future
  // notification is announced instead of treated as the initial backlog.
  const nextBaseline = newest ?? EMPTY_BASELINE;
  if (nextBaseline !== since) await AsyncStorage.setItem(lastNotifiedKey(server.id), nextBaseline);
  return { serverId: server.id, items: since ? fresh : [] };
}

export async function pollNewNotifications(
  fetchImpl: typeof fetch = fetch,
): Promise<AppNotification[]> {
  return (await pollServerNotifications(fetchImpl)).items;
}
