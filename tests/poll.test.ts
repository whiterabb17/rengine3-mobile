import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadTokens, saveTokens } from '@/auth/tokenStore';
import { pollNewNotifications } from '@/notifications/poll';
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

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem(
    'rengine3.servers',
    JSON.stringify({ state: { servers: [{ id: 's1', url: 'https://r.example' }], activeId: 's1' } }),
  );
  await saveTokens('s1', { access: 'a1', refresh: 'r1' });
});

describe('pollNewNotifications', () => {
  it('sets a baseline on the first run without announcing the backlog', async () => {
    const fetchImpl = jest.fn(async () => json(200, page([note('n1', '2026-12-01T10:00:00Z')])));
    await expect(pollNewNotifications(fetchImpl as never)).resolves.toEqual([]);
    await expect(AsyncStorage.getItem('rengine3.lastNotified.s1')).resolves.toBe('2026-12-01T10:00:00Z');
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

  it('refreshes an expired session and keeps the rotated tokens', async () => {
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
  });

  it('does nothing without a signed-in server', async () => {
    await AsyncStorage.removeItem('rengine3.servers');
    const fetchImpl = jest.fn();
    await expect(pollNewNotifications(fetchImpl as never)).resolves.toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
