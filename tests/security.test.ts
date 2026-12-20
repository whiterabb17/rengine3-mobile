import MockAdapter from 'axios-mock-adapter';
import { api, get } from '@/api/client';
import { saveTokens } from '@/auth/tokenStore';
import { pairedSession } from '@/auth/pairing';
import { useServerStore } from '@/store/useServerStore';
import { useSessionStore } from '@/store/useSessionStore';
import { authedSource } from '@/utils/files';

const A = 'https://a.example/api/v1';
const B = 'https://b.example/api/v1';
const mock = new MockAdapter(api);

beforeEach(async () => {
  mock.reset();
  useServerStore.setState({
    servers: [
      { id: 'a', label: 'a', url: 'https://a.example', username: 'u' },
      { id: 'b', label: 'b', url: 'https://b.example', username: 'u' },
    ],
    activeId: 'a',
  });
  await saveTokens('a', { access: 'a-access', refresh: 'a-refresh' });
  await saveTokens('b', { access: 'b-access', refresh: 'b-refresh' });
  useSessionStore.setState({
    status: 'signedIn',
    serverId: 'a',
    tokens: { access: 'a-access', refresh: 'a-refresh' },
    user: null,
  });
});

describe('token pairing', () => {
  it('pairs the active server only with its own tokens', () => {
    expect(pairedSession()?.server.id).toBe('a');
    useServerStore.setState({ activeId: 'b' });
    expect(pairedSession()).toBeNull();
  });

  it('sends no bearer while the active server and the session disagree', async () => {
    useServerStore.setState({ activeId: 'b' });
    let seen: unknown = 'unset';
    mock.onGet(`${B}/projects`).reply((config) => {
      seen = config.headers?.Authorization;
      return [200, {}];
    });
    await get('/projects');
    expect(seen).toBeUndefined();
  });

  it('does not build an authenticated source for an unpaired session', () => {
    expect(authedSource('/x')?.headers.Authorization).toBe('Bearer a-access');
    useServerStore.setState({ activeId: 'b' });
    expect(authedSource('/x')).toBeNull();
  });

  it('never attaches the session token to an explicit base or an absolute URL', async () => {
    const seen: unknown[] = [];
    mock.onGet(`${B}/other`).reply((config) => {
      seen.push(config.headers?.Authorization);
      return [200, {}];
    });
    await api.get('/other', { baseURL: B });
    await api.get(`${B}/other`);
    expect(seen).toEqual([undefined, undefined]);
  });

  it('abandons a 401 retry when the session moved to another server mid-flight', async () => {
    const refresh = jest.fn(() => [204, null] as [number, null]);
    mock.onPost(`${A}/auth/refresh`).reply(refresh);
    mock.onPost(`${B}/auth/refresh`).reply(refresh);
    const retried = jest.fn();
    mock.onGet(`${A}/scans`).reply(() => {
      retried();
      // The user switches to server b while this request is answered.
      useServerStore.setState({ activeId: 'b' });
      useSessionStore.setState({
        serverId: 'b',
        tokens: { access: 'b-access', refresh: 'b-refresh' },
      });
      return [401, { detail: 'expired' }];
    });
    await expect(get('/scans')).rejects.toMatchObject({ message: 'The session changed. Try again.' });
    expect(refresh).not.toHaveBeenCalled();
    expect(retried).toHaveBeenCalledTimes(1);
  });
});
