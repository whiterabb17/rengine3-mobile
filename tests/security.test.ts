import MockAdapter from 'axios-mock-adapter';
import * as Clipboard from 'expo-clipboard';
import * as SecureStore from 'expo-secure-store';
import { signIn } from '@/api/auth';
import { api, get } from '@/api/client';
import {
  beginSessionEnd,
  clearTokens,
  coordinateRefresh,
  isSessionEnding,
  isSessionEndingStored,
  loadTokens,
  saveTokens,
  settleRefresh,
  subscribeTokenRefresh,
} from '@/auth/tokenStore';
import { usePendingLogin } from '@/auth/pendingLogin';
import { beginAuthTransition, currentAuthPhase, isAuthTransitioning } from '@/auth/sessionFlags';
import { useScopeStore } from '@/store/useScopeStore';
import { pairedSession } from '@/auth/pairing';
import { isFeatureRefusal, SECRETS_MASKED } from '@/config/features';
import { useServerStore } from '@/store/useServerStore';
import { clearMemoryTokens, useSessionStore } from '@/store/useSessionStore';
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

  it('never refreshes or replays the session for a 401 from an explicit base or absolute URL', async () => {
    const refresh = jest.fn(() => [204, null] as [number, null]);
    mock.onPost(`${A}/auth/refresh`).reply(refresh);
    mock.onGet(`${B}/other`).reply(401, { detail: 'nope' });
    await expect(api.get('/other', { baseURL: B })).rejects.toMatchObject({ status: 401, message: 'nope' });
    await expect(api.get(`${B}/other`)).rejects.toBeDefined();
    await expect(api.get(`//b.example/api/v1/other`)).rejects.toBeDefined();
    expect(refresh).not.toHaveBeenCalled();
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

  it('leaves a value the server already masked as it is', () => {
    expect(maskSecret(`AKIA${BULLETS}`)).toBe(`AKIA${BULLETS}`);
  });

  it('forgets only the removed server\'s remembered scope', () => {
    const scope = { targets: [{ id: '1', name: 'secret.example' }], organization: null, tag: null };
    useScopeStore.setState({ scopes: { 'a:p1': scope, 'b:p2': scope } });
    useScopeStore.getState().forgetServer('a');
    expect(Object.keys(useScopeStore.getState().scopes)).toEqual(['b:p2']);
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
    ['rengine3://login', '/'],
    ['rengine3://scan/%2e%2e/login', '/'],
    ['rengine3://scan/.%2e/login', '/'],
    ['/scan/%E0%A4%A', '/'],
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

  it('does not let a crafted link borrow the launcher exemption', () => {
    expect(sanitizeExternalPath('rengine3://surface/secrets?projectId=p#expo-development-client')).toBe(
      '/surface/secrets',
    );
    expect(sanitizeExternalPath('rengine3://scan/a?_=expo-development-client')).toBe('/scan/a');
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
describe('sign-in superseded while the server answers', () => {
  it('neither saves nor activates the late pair, and revokes it', async () => {
    const C = 'https://c.example/api/v1';
    let answer: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    const logouts: unknown[] = [];
    mock.onPost(`${C}/auth/login`).reply(async () => {
      await answered;
      const headers = { 'set-cookie': ['access_token=c-access; Path=/', 'refresh_token=c-refresh; Path=/'] };
      return [200, {}, headers as never];
    });
    mock.onPost(`${C}/auth/logout`).reply((config) => {
      logouts.push(config.headers?.Authorization);
      return [200, {}];
    });
    const pending = signIn({ serverUrl: 'https://c.example', username: 'u', password: 'p' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(currentAuthPhase()).toBe('signingIn');
    const tx = beginAuthTransition('switching', 'b');
    try {
      answer();
      await expect(pending).rejects.toThrow(/interrupted/);
    } finally {
      tx.done();
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(useServerStore.getState().servers.map((s) => s.id)).toEqual(['a', 'b']);
    expect(useServerStore.getState().activeId).toBe('a');
    expect(useSessionStore.getState().serverId).toBe('a');
    expect(logouts).toEqual(['Bearer c-access']);
  });
});

describe('sign-out during a refresh', () => {
  it('does not write back a pair minted after the session ended, and hands it over for revoking', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const heard: unknown[] = [];
    const off = subscribeTokenRefresh((id, tokens) => heard.push([id, tokens]));
    try {
      const run = coordinateRefresh('a', 'a-access', async () => {
        await gate;
        return { status: 'ok', tokens: { access: 'late-access', refresh: 'late-refresh' } };
      });
      // Let the refresh take its lease and reach the network call.
      await new Promise((resolve) => setTimeout(resolve, 300));
      await clearTokens('a');
      release();
      expect((await run).status).toBe('expired');
      expect(await loadTokens('a')).toBeNull();
      expect(heard).toEqual([]);
      expect(await settleRefresh('a')).toEqual([{ access: 'late-access', refresh: 'late-refresh' }]);
      expect(await settleRefresh('a')).toEqual([]);
    } finally {
      off();
    }
  });
});

describe('session teardown gate', () => {
  it('turns away tokens from a refresh and holds a sign-in until the teardown is released', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const run = coordinateRefresh('a', 'a-access', async () => {
      await gate;
      return { status: 'ok', tokens: { access: 'late-access', refresh: 'late-refresh' } };
    });
    await new Promise((resolve) => setTimeout(resolve, 300));

    const open = beginSessionEnd('a');
    let signedIn = false;
    const signIn = saveTokens('a', { access: 'new-access', refresh: 'new-refresh' }).then(() => (signedIn = true));
    release();
    expect((await run).status).toBe('expired');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(signedIn).toBe(false);
    expect(await loadTokens('a')).toEqual({ access: 'a-access', refresh: 'a-refresh' });

    open();
    await signIn;
    expect(await loadTokens('a')).toEqual({ access: 'new-access', refresh: 'new-refresh' });
    expect(await settleRefresh('a')).toEqual([{ access: 'late-access', refresh: 'late-refresh' }]);
  });

  it('exposes teardown and transition flags so concurrent callers withhold credentials and refreshes', async () => {
    expect(pairedSession()?.server.id).toBe('a');

    // Switching flag blocks outgoing pairing without touching SecureStore.
    const sw = beginAuthTransition('switching', 'b');
    expect(isAuthTransitioning()).toBe(true);
    expect(currentAuthPhase()).toBe('switching');
    expect(pairedSession()).toBeNull();
    sw.done();
    expect(isAuthTransitioning()).toBe(false);
    expect(pairedSession()?.server.id).toBe('a');

    // Overlapping teardowns refcount the gate and mark SecureStore for the background isolate.
    const open1 = beginSessionEnd('a');
    const open2 = beginSessionEnd('a');
    expect(isSessionEnding('a')).toBe(true);
    expect(await isSessionEndingStored('a')).toBe(true);
    expect(pairedSession()).toBeNull();
    expect((await coordinateRefresh('a', 'a-access', async () => ({ status: 'ok', tokens: { access: 'x', refresh: 'y' } }))).status).toBe('expired');

    open1();
    expect(isSessionEnding('a')).toBe(true);
    open2();
    expect(isSessionEnding('a')).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await isSessionEndingStored('a')).toBe(false);
  });

  it('discards a background-isolate refresh when another isolate cleared SecureStore mid-flight', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const run = coordinateRefresh('a', 'a-access', async () => {
      await gate;
      return { status: 'ok', tokens: { access: 'bg-access', refresh: 'bg-refresh' } };
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    // Simulate another isolate deleting the stored tokens directly without bumping this runtime's generation.
    await SecureStore.deleteItemAsync('rengine3_tokens_a');
    release();
    expect((await run).status).toBe('expired');
    expect(await loadTokens('a')).toBeNull();
  });

  it('wipes all in-memory tokens on login redirect while keeping other servers in SecureStore', async () => {
    usePendingLogin.getState().set({
      serverUrl: 'https://a.example',
      username: 'u',
      mfaToken: 'mfa-secret',
      startedAt: Date.now(),
    });
    expect(useSessionStore.getState().tokens).not.toBeNull();
    clearMemoryTokens();
    expect(useSessionStore.getState().tokens).toBeNull();
    expect(usePendingLogin.getState().pending).toBeNull();
    expect(pairedSession()).toBeNull();
    // Saved sessions in SecureStore remain intact for server switching.
    expect(await loadTokens('b')).toEqual({ access: 'b-access', refresh: 'b-refresh' });
  });

  it('does not let forgetting an inactive server or a superseded sign-in corrupt the active phase', () => {
    const restore = beginAuthTransition('restoring', 'a');
    const bgForget = beginAuthTransition('forgetting', 'b', false);
    expect(restore.isCurrent()).toBe(true);
    expect(currentAuthPhase()).toBe('restoring');
    bgForget.done();
    restore.done();

    const slowSignIn = beginAuthTransition('signingIn', 'a');
    const signOutTx = beginAuthTransition('signingOut', 'a');
    signOutTx.done();
    // Even before slowSignIn.done() runs, the newer sign-out superseded it.
    expect(slowSignIn.isCurrent()).toBe(false);
    expect(currentAuthPhase()).toBe('idle');
    slowSignIn.done();
  });

  it('undoes a token write if session teardown lands while SecureStore.setItemAsync is in flight', async () => {
    const set = SecureStore.setItemAsync as jest.Mock;
    const real = set.getMockImplementation();
    let releaseWrite: () => void = () => undefined;
    const writeGate = new Promise<void>((resolve) => (releaseWrite = resolve));
    let blockedOnce = false;
    set.mockImplementation(async (k: string, v: string) => {
      if (k === 'rengine3_tokens_a' && !blockedOnce) {
        blockedOnce = true;
        await writeGate;
      }
      return real?.(k, v);
    });
    let open: () => void = () => undefined;
    try {
      const run = coordinateRefresh('a', 'a-access', async () => ({
        status: 'ok',
        tokens: { access: 'race-access', refresh: 'race-refresh' },
      }));
      await new Promise((resolve) => setTimeout(resolve, 300));
      open = beginSessionEnd('a');
      const clearing = clearTokens('a');
      releaseWrite();
      await clearing;
      expect((await run).status).toBe('expired');
      open();
      expect(await loadTokens('a')).toBeNull();
      expect(await settleRefresh('a')).toEqual([{ access: 'race-access', refresh: 'race-refresh' }]);
    } finally {
      open();
      releaseWrite();
      set.mockImplementation(real);
    }
  });
});

describe('sign-in during an old refresh', () => {
  it('keeps the new session: the old refresh is discarded and a new session never joins it', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const old = coordinateRefresh('a', 'a-access', async () => {
      await gate;
      return { status: 'ok', tokens: { access: 'old-access', refresh: 'old-refresh' } };
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    // The user signs in again as the same server while the old refresh is on the wire.
    await saveTokens('a', { access: 'new-access', refresh: 'new-refresh' });
    const fresh = coordinateRefresh('a', 'new-access', async () => ({
      status: 'ok',
      tokens: { access: 'new2-access', refresh: 'new2-refresh' },
    }));
    release();
    expect((await old).status).toBe('expired');
    await fresh;
    expect(await loadTokens('a')).toEqual({ access: 'new2-access', refresh: 'new2-refresh' });
    await settleRefresh('a');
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
      // The stored pair is revoked; every reader must see the rotated one until it can be written.
      expect(await loadTokens('a')).toEqual({ access: 'n-access', refresh: 'n-refresh' });
    } finally {
      off();
      set.mockImplementation(real);
    }
  });
});