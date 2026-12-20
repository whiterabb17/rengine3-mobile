import MockAdapter from 'axios-mock-adapter';
import * as Clipboard from 'expo-clipboard';
import * as SecureStore from 'expo-secure-store';
import { signIn } from '@/api/auth';
import { api, get } from '@/api/client';
import { coordinateRefresh, saveTokens, subscribeTokenRefresh } from '@/auth/tokenStore';
import { pairedSession } from '@/auth/pairing';
import { isFeatureRefusal, SECRETS_MASKED } from '@/config/features';
import { useServerStore } from '@/store/useServerStore';
import { useSessionStore } from '@/store/useSessionStore';
import { copySensitiveText } from '@/utils/clipboard';
import { sanitizeExternalPath } from '@/utils/deeplink';
import { authedSource } from '@/utils/files';
import { safeExternalUrl } from '@/utils/links';
import { maskSecret, scrubSecret } from '@/utils/secrets';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(), getStringAsync: jest.fn() }));

const BULLETS = '\u2022'.repeat(8);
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

describe('secret display', () => {
  it('masks a value, keeping a short prefix only for long ones', () => {
    expect(maskSecret('AKIAABCDEFGHIJKLMNOP')).toBe(`AKIA${BULLETS}`);
    expect(maskSecret('hunter2')).toBe(BULLETS);
    expect(maskSecret('')).toBe('');
  });

  it('scrubs every occurrence of the value from context', () => {
    expect(scrubSecret('key=abc123 and again abc123', 'abc123')).toBe(`key=${BULLETS} and again ${BULLETS}`);
    expect(scrubSecret('nothing here', 'abc123')).toBe('nothing here');
    expect(scrubSecret(null, 'abc123')).toBe('');
  });
});

describe('feature refusals', () => {
  it('treats the secrets-masked answer as a grant change', () => {
    expect(isFeatureRefusal(403, SECRETS_MASKED)).toBe(true);
    expect(isFeatureRefusal(403, 'Scanning is not granted to this account.')).toBe(true);
    expect(isFeatureRefusal(500, SECRETS_MASKED)).toBe(false);
    expect(isFeatureRefusal(403, 'Forbidden')).toBe(false);
  });
});

describe('external links', () => {
  it('opens only http and https addresses', () => {
    expect(safeExternalUrl('https://docs.example/a?b=1')).toBe('https://docs.example/a?b=1');
    expect(safeExternalUrl('http://docs.example')).toBe('http://docs.example/');
    expect(safeExternalUrl('intent://scan#Intent;end')).toBeNull();
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('file:///etc/passwd')).toBeNull();
    expect(safeExternalUrl('rengine3://project?x=1')).toBeNull();
    expect(safeExternalUrl('not a url')).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
  });
});

describe('sensitive clipboard', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('empties the clipboard after the delay only if it still holds the copied text', async () => {
    let held = '';
    (Clipboard.setStringAsync as jest.Mock).mockImplementation(async (v: string) => {
      held = v;
    });
    (Clipboard.getStringAsync as jest.Mock).mockImplementation(async () => held);

    await copySensitiveText('s3cret', 1000);
    expect(held).toBe('s3cret');
    await jest.advanceTimersByTimeAsync(1000);
    expect(held).toBe('');

    await copySensitiveText('s3cret', 1000);
    held = 'something else the user copied';
    await jest.advanceTimersByTimeAsync(1000);
    expect(held).toBe('something else the user copied');
  });
});

describe('plain http opt-in', () => {
  const http = { id: 'h', label: 'h', url: 'http://10.0.0.5:8000', username: 'u' };

  beforeEach(async () => {
    await saveTokens('h', { access: 'h-access', refresh: 'h-refresh' });
    useSessionStore.setState({
      status: 'signedIn',
      serverId: 'h',
      tokens: { access: 'h-access', refresh: 'h-refresh' },
      user: null,
    });
  });

  it('does not send a session to an http server the user has not allowed', async () => {
    useServerStore.setState({ servers: [http], activeId: 'h' });
    expect(pairedSession()).toBeNull();
    await expect(get('/projects')).rejects.toMatchObject({ status: 0 });
  });

  it('sends it once the user has allowed that server', async () => {
    useServerStore.setState({ servers: [{ ...http, allowHttp: true }], activeId: 'h' });
    mock.onGet('http://10.0.0.5:8000/api/v1/projects').reply(200, { ok: true });
    await expect(get('/projects')).resolves.toEqual({ ok: true });
  });

  it('refuses to sign in over http without confirmation', async () => {
    await expect(
      signIn({ serverUrl: 'http://10.0.0.5:8000', username: 'u', password: 'p' }),
    ).rejects.toThrow('Plain http needs your confirmation');
    await expect(signIn({ serverUrl: 'ftp://x', username: 'u', password: 'p' })).rejects.toThrow(
      'valid server address',
    );
  });

  it('records the opt-in only for http servers', () => {
    const saved = useServerStore.getState().upsert({ url: 'https://s.example', label: '', username: 'u', allowHttp: true });
    expect(saved.allowHttp).toBeUndefined();
    const plain = useServerStore.getState().upsert({ url: 'http://t.example', label: '', username: 'u', allowHttp: true });
    expect(plain.allowHttp).toBe(true);
  });
});
describe('external deep links', () => {
  it.each([
    ['rengine3://scan/abc?projectId=evil', '/scan/abc'],
    ['/surface/secrets?q=vendor:aws&projectId=p', '/surface/secrets'],
    ['rengine3://finding/f1?scanId=s#x', '/finding/f1'],
    ['rengine3://', '/'],
    ['/', '/'],
    ['rengine3://admin/delete', '/'],
    ['/scan/../settings', '/'],
    ['/scan/a%2Fb', '/'],
    ['/notifications?projectId=p', '/notifications'],
  ])('%s opens %s', (input, expected) => {
    expect(sanitizeExternalPath(input)).toBe(expected);
  });

  it('leaves the dev client launcher alone', () => {
    const url = 'exp+rengine3-mobile://expo-development-client/?url=http%3A%2F%2F10.0.2.2%3A8081';
    expect(sanitizeExternalPath(url)).toBe(url);
  });
});

describe('android network security config', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildXml } = require('../plugins/withNetworkSecurity.js');

  it('trusts system and user CAs and any bundled one', () => {
    const xml = buildXml({ trustUser: true, bundledCa: '/ca.pem' });
    expect(xml).toContain('src="system"');
    expect(xml).toContain('src="user"');
    expect(xml).toContain('src="@raw/rengine_ca"');
  });

  it('can drop user CAs', () => {
    const xml = buildXml({ trustUser: false, bundledCa: null });
    expect(xml).not.toContain('src="user"');
    expect(xml).not.toContain('@raw');
  });
});
describe('token storage', () => {
  it('writes tokens readable after first unlock and never to another device', async () => {
    const set = SecureStore.setItemAsync as jest.Mock;
    set.mockClear();
    await saveTokens('a', { access: 'x', refresh: 'y' });
    expect(set).toHaveBeenCalledWith('rengine3_tokens_a', expect.any(String), {
      keychainAccessible: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
    });
  });

  it('keeps a rotated pair in memory when it cannot be written, rather than replaying the old one', async () => {
    const set = SecureStore.setItemAsync as jest.Mock;
    const real = set.getMockImplementation();
    // Fail only the token write, not the lock lease.
    set.mockImplementation(async (key: string, value: string) => {
      if (key.startsWith('rengine3_tokens_')) throw new Error('keystore unavailable');
      return real?.(key, value);
    });
    const heard: unknown[] = [];
    const off = subscribeTokenRefresh((id, tokens) => heard.push([id, tokens]));
    try {
      const outcome = await coordinateRefresh('a', 'a-access', async () => ({
        status: 'ok',
        tokens: { access: 'n-access', refresh: 'n-refresh' },
      }));
      expect(outcome.status).toBe('ok');
      expect(heard).toEqual([['a', { access: 'n-access', refresh: 'n-refresh' }]]);
    } finally {
      off();
      set.mockImplementation(real);
    }
  });
});