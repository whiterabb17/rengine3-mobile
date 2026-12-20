import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearNativeCookies,
  parseSetCookie,
  readNativeCookies,
  REFRESH_COOKIE,
} from '@/api/cookies';
import { apiBase } from '@/api/url';
import { loadTokens, saveTokens } from '@/auth/tokenStore';
import type { AppNotification, Page } from '@/types/api';

interface StoredServers {
  state?: { servers?: { id: string; url: string }[]; activeId?: string | null };
}

const lastSeenKey = (serverId: string) => `rengine3.lastNotified.${serverId}`;

/**
 * Notifications newer than the last one this device announced. Runs without React or the
 * stores, since a background task can start in a fresh JS context.
 */
export async function pollNewNotifications(
  fetchImpl: typeof fetch = fetch,
): Promise<AppNotification[]> {
  const raw = await AsyncStorage.getItem('rengine3.servers');
  const stored = raw ? (JSON.parse(raw) as StoredServers) : null;
  const server = stored?.state?.servers?.find((s) => s.id === stored.state?.activeId);
  if (!server) return [];
  let tokens = await loadTokens(server.id);
  if (!tokens) return [];
  const base = apiBase(server.url);

  const list = (access: string) =>
    fetchImpl(`${base}/notifications?page=1&size=20`, {
      headers: { Authorization: `Bearer ${access}`, Accept: 'application/json' },
    });

  let response = await list(tokens.access);
  if (response.status === 401) {
    const refreshed = await fetchImpl(`${base}/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: `${REFRESH_COOKIE}=${tokens.refresh}` },
    });
    if (!refreshed.ok) return [];
    let rotated = parseSetCookie(refreshed.headers.get('set-cookie'));
    if (!rotated.access) rotated = { ...(await readNativeCookies(base)), ...rotated };
    await clearNativeCookies();
    if (!rotated.access) return [];
    tokens = { access: rotated.access, refresh: rotated.refresh ?? tokens.refresh };
    await saveTokens(server.id, tokens);
    response = await list(tokens.access);
  }
  if (!response.ok) return [];

  const page = (await response.json()) as Page<AppNotification>;
  const since = await AsyncStorage.getItem(lastSeenKey(server.id));
  const fresh = page.items.filter((n) => !n.is_read && (!since || n.created_at > since));
  const newest = page.items.reduce<string | null>(
    (max, n) => (!max || n.created_at > max ? n.created_at : max),
    since,
  );
  if (newest) await AsyncStorage.setItem(lastSeenKey(server.id), newest);
  // On the first run, only mark the baseline; announcing a full backlog would be noise.
  return since ? fresh : [];
}
