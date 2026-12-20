import MockAdapter from 'axios-mock-adapter';
import { api, get, refreshSession } from '@/api/client';
import { loadTokens, saveTokens } from '@/auth/tokenStore';
import { useServerStore } from '@/store/useServerStore';
import { useSessionStore } from '@/store/useSessionStore';

const BASE = 'https://r.example/api/v1';
const mock = new MockAdapter(api);
// React Native hands Set-Cookie over as an array, which the adapter's header type does not allow.
const ROTATED = { 'set-cookie': ['access_token=a2; Path=/', 'refresh_token=r2; Path=/'] } as never;

beforeEach(async () => {
  mock.reset();
  useServerStore.setState({
    servers: [{ id: 's1', label: 'r', url: 'https://r.example', username: 'u' }],
    activeId: 's1',
  });
  const tokens = { access: 'a1', refresh: 'r1' };
  await saveTokens('s1', tokens);
  useSessionStore.setState({ status: 'signedIn', serverId: 's1', tokens, user: null });
});

describe('api client', () => {
  it('sends the bearer token to the active server', async () => {
    mock.onGet(`${BASE}/projects`).reply((config) => [
      200,
      { auth: config.headers?.Authorization },
    ]);
    await expect(get('/projects')).resolves.toEqual({ auth: 'Bearer a1' });
  });

  it('never sends the bearer token to the refresh endpoint', async () => {
    let seen: unknown = 'unset';
    mock.onPost(`${BASE}/auth/refresh`).reply((config) => {
      seen = config.headers?.Authorization;
      return [204, null, ROTATED];
    });
    await refreshSession();
    expect(seen).toBeUndefined();
  });

  it('refreshes once for parallel 401s and retries each request', async () => {
    let refreshes = 0;
    mock.onPost(`${BASE}/auth/refresh`).reply((config) => {
      refreshes += 1;
      expect(config.headers?.Cookie).toBe('refresh_token=r1');
      return [204, null, ROTATED];
    });
    mock.onGet(`${BASE}/scans`).reply((config) =>
      config.headers?.Authorization === 'Bearer a2' ? [200, { ok: true }] : [401, { detail: 'expired' }],
    );

    const results = await Promise.all([get('/scans'), get('/scans'), get('/scans')]);
    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(refreshes).toBe(1);
    expect(useSessionStore.getState().tokens).toEqual({ access: 'a2', refresh: 'r2' });
    await expect(loadTokens('s1')).resolves.toEqual({ access: 'a2', refresh: 'r2' });
  });

  it('adopts tokens the background task already rotated instead of replaying', async () => {
    await saveTokens('s1', { access: 'bg-a', refresh: 'bg-r' });
    const refresh = jest.fn(() => [204, null] as [number, null]);
    mock.onPost(`${BASE}/auth/refresh`).reply(refresh);
    await expect(refreshSession()).resolves.toBe('ok');
    expect(refresh).not.toHaveBeenCalled();
    expect(useSessionStore.getState().tokens?.access).toBe('bg-a');
  });

  it('ends the session when the refresh token is rejected', async () => {
    mock.onPost(`${BASE}/auth/refresh`).reply(401, { detail: 'revoked' });
    mock.onGet(`${BASE}/scans`).reply(401, { detail: 'expired' });
    await expect(get('/scans')).rejects.toMatchObject({ status: 401 });
    expect(useSessionStore.getState().status).toBe('signedOut');
    await expect(loadTokens('s1')).resolves.toBeNull();
  });

  it('keeps the session on a network failure during refresh', async () => {
    mock.onPost(`${BASE}/auth/refresh`).networkError();
    await expect(refreshSession()).resolves.toBe('error');
    expect(useSessionStore.getState().status).toBe('signedIn');
  });

  it('turns FastAPI validation details into one message', async () => {
    mock.onGet(`${BASE}/targets`).reply(422, {
      detail: [{ msg: 'Value error, bad target' }, { msg: 'too long' }, { msg: 'third' }],
    });
    await expect(get('/targets')).rejects.toMatchObject({
      status: 422,
      message: 'bad target and 2 more',
    });
  });
});
