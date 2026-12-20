import CookieManager from '@preeternal/react-native-cookie-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MockAdapter from 'axios-mock-adapter';
import * as SecureStore from 'expo-secure-store';
import { api, refreshSession } from '@/api/client';
import { loadTokens, saveTokens } from '@/auth/tokenStore';
import { pollNewNotifications } from '@/notifications/poll';
import { useServerStore } from '@/store/useServerStore';
import { useSessionStore } from '@/store/useSessionStore';
import type { AppNotification } from '@/types/api';

const note = (id: string, created_at: string, is_read = false) =>
  ({ id, created_at, is_read, title: id, message: '', notification_metadata: {} }) as unknown as AppNotification;

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  ({
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
  }) as unknown as Response;

const page = (items: AppNotification[]) => ({ items, total: items.length, page: 1, size: 20, pages: 1 });

const mock = new MockAdapter(api);

beforeEach(async () => {
  mock.reset();
  await AsyncStorage.clear();
  await AsyncStorage.setItem(
    'rengine3.servers',
    JSON.stringify({ state: { servers: [{ id: 's1', url: 'https://r.example' }], activeId: 's1' } }),
  );
  const tokens = { access: 'a1', refresh: 'r1' };
  await saveTokens('s1', tokens);
  useServerStore.setState({
    servers: [{ id: 's1', label: 'r', url: 'https://r.example', username: 'u' }],
    activeId: 's1',
  });
  useSessionStore.setState({ status: 'signedIn', serverId: 's1', tokens, user: null });
});

describe('pollNewNotifications', () => {
  it('sets a baseline on the first run without announcing the backlog', async () => {
    const fetchImpl = jest.fn(async () => json(200, page([note('n1', '2026-12-01T10:00:00Z')])));
    await expect(pollNewNotifications(fetchImpl as never)).resolves.toEqual([]);
    await expect(AsyncStorage.getItem('rengine3.lastNotified.s1')).resolves.toBe('2026-12-01T10:00:00Z');
  });

  it('sets a baseline on the first run even when the inbox is empty so the first arrival announces', async () => {
    const emptyFetch = jest.fn(async () => json(200, page([])));
    await expect(pollNewNotifications(emptyFetch as never)).resolves.toEqual([]);
    const arrivalFetch = jest.fn(async () =>
      json(200, page([note('first', '2026-12-01T10:00:00Z')])),
    );
    const fresh = await pollNewNotifications(arrivalFetch as never);
    expect(fresh.map((n) => n.id)).toEqual(['first']);
  });

  it('announces only unread notifications newer than the baseline', async () => {
    await AsyncStorage.setItem('rengine3.lastNotified.s1', '2026-12-01T10:00:00Z');
    const fetchImpl = jest.fn(async () =>
      json(
        200,
        page([
          note('new', '2026-12-02T10:00:00Z'),
          note('read', '2026-12-02T11:00:00Z', true),
          note('old', '2026-11-30T10:00:00Z'),
        ]),
      ),
    );
    const fresh = await pollNewNotifications(fetchImpl as never);
    expect(fresh.map((n) => n.id)).toEqual(['new']);
    await expect(AsyncStorage.getItem('rengine3.lastNotified.s1')).resolves.toBe('2026-12-02T11:00:00Z');
  });

  it('refreshes an expired session, keeps rotated tokens and syncs the foreground store', async () => {
    await AsyncStorage.setItem('rengine3.lastNotified.s1', '2026-12-01T10:00:00Z');
    const fetchImpl = jest.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        expect((init?.headers as Record<string, string>).Cookie).toBe('refresh_token=r1');
        return json(204, null, { 'set-cookie': 'access_token=a2; Path=/, refresh_token=r2; Path=/' });
      }
      const auth = (init?.headers as Record<string, string>).Authorization;
      return auth === 'Bearer a2'
        ? json(200, page([note('n', '2026-12-03T10:00:00Z')]))
        : json(401, { detail: 'expired' });
    });
    const fresh = await pollNewNotifications(fetchImpl as never);
    expect(fresh.map((n) => n.id)).toEqual(['n']);
    await expect(loadTokens('s1')).resolves.toEqual({ access: 'a2', refresh: 'r2' });
    expect(useSessionStore.getState().tokens).toEqual({ access: 'a2', refresh: 'r2' });
  });

  it('shares a single refresh when foreground and background 401s overlap', async () => {
    await AsyncStorage.setItem('rengine3.lastNotified.s1', '2026-12-01T10:00:00Z');
    let refreshes = 0;
    mock.onPost('https://r.example/api/v1/auth/refresh').reply(async () => {
      refreshes += 1;
      await new Promise((r) => setTimeout(r, 20));
      return [
        204,
        null,
        { 'set-cookie': ['access_token=a2; Path=/', 'refresh_token=r2; Path=/'] } as never,
      ];
    });

    const fetchImpl = jest.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        refreshes += 1;
        return json(204, null, { 'set-cookie': 'access_token=a2; Path=/, refresh_token=r2; Path=/' });
      }
      const auth = (init?.headers as Record<string, string>).Authorization;
      return auth === 'Bearer a2'
        ? json(200, page([note('n', '2026-12-03T10:00:00Z')]))
        : json(401, { detail: 'expired' });
    });

    const [fg, bg] = await Promise.all([refreshSession('a1'), pollNewNotifications(fetchImpl as never)]);
    expect(fg).toBe('ok');
    expect(bg.map((n) => n.id)).toEqual(['n']);
    expect(refreshes).toBe(1);
    expect(useSessionStore.getState().tokens).toEqual({ access: 'a2', refresh: 'r2' });
  });

  it('waits on a cross-isolate SecureStore lock and adopts rotated tokens without replaying', async () => {
    await AsyncStorage.setItem('rengine3.lastNotified.s1', '2026-12-01T10:00:00Z');
    await SecureStore.setItemAsync(
      'rengine3_refresh_lock_s1',
      JSON.stringify({ owner: 'other-isolate', expiresAt: Date.now() + 5_000 }),
    );
    setTimeout(() => {
      // Another isolate writes straight to the keystore; this runtime's bookkeeping never sees it.
      void SecureStore.setItemAsync('rengine3_tokens_s1', JSON.stringify({ access: 'a2', refresh: 'r2' })).then(
        () => SecureStore.deleteItemAsync('rengine3_refresh_lock_s1'),
      );
    }, 50);

    let refreshes = 0;
    const fetchImpl = jest.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        refreshes += 1;
        return json(500, null);
      }
      const auth = (init?.headers as Record<string, string>).Authorization;
      return auth === 'Bearer a2'
        ? json(200, page([note('n', '2026-12-03T10:00:00Z')]))
        : json(401, { detail: 'expired' });
    });

    const fresh = await pollNewNotifications(fetchImpl as never);
    expect(fresh.map((n) => n.id)).toEqual(['n']);
    expect(refreshes).toBe(0);
  });

  it('reads a missing rotated refresh token from the native cookie jar', async () => {
    await AsyncStorage.setItem('rengine3.lastNotified.s1', '2026-12-01T10:00:00Z');
    jest.mocked(CookieManager.get).mockResolvedValueOnce({
      refresh_token: { name: 'refresh_token', value: 'jar-r2' },
    } as never);
    const fetchImpl = jest.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/auth/refresh')) {
        return json(204, null, { 'set-cookie': 'access_token=a2; Path=/' });
      }
      const auth = (init?.headers as Record<string, string>).Authorization;
      return auth === 'Bearer a2'
        ? json(200, page([note('n', '2026-12-03T10:00:00Z')]))
        : json(401, { detail: 'expired' });
    });

    const fresh = await pollNewNotifications(fetchImpl as never);
    expect(fresh.map((n) => n.id)).toEqual(['n']);
    await expect(loadTokens('s1')).resolves.toEqual({ access: 'a2', refresh: 'jar-r2' });
  });

  it('clears dead tokens when the server rejects the refresh token', async () => {
    const fetchImpl = jest.fn(async (url: string) =>
      url.endsWith('/auth/refresh') ? json(401, { detail: 'revoked' }) : json(401, { detail: 'expired' }),
    );
    await expect(pollNewNotifications(fetchImpl as never)).resolves.toEqual([]);
    await expect(loadTokens('s1')).resolves.toBeNull();
    expect(useSessionStore.getState().status).toBe('signedOut');
  });

  it('does nothing without a signed-in server', async () => {
    await AsyncStorage.removeItem('rengine3.servers');
    const fetchImpl = jest.fn();
    await expect(pollNewNotifications(fetchImpl as never)).resolves.toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
