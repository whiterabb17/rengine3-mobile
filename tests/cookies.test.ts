import CookieManager from '@preeternal/react-native-cookie-manager';
import { extractTokens, parseSetCookie } from '@/api/cookies';

const ACCESS =
  'access_token=eyJhbGciOiJIUzI1NiJ9.a.b; HttpOnly; Max-Age=900; Path=/; SameSite=lax; Secure';
const REFRESH =
  'refresh_token=r-123_abc; expires=Sun, 27 Dec 2026 10:00:00 GMT; HttpOnly; Max-Age=604800; Path=/api/v1/auth; SameSite=strict; Secure';

describe('parseSetCookie', () => {
  it('reads both tokens from an array of headers', () => {
    expect(parseSetCookie([ACCESS, REFRESH])).toEqual({
      access: 'eyJhbGciOiJIUzI1NiJ9.a.b',
      refresh: 'r-123_abc',
    });
  });

  it('reads both tokens from one comma-joined header with commas in Expires', () => {
    expect(parseSetCookie(`${REFRESH}, ${ACCESS}`)).toEqual({
      access: 'eyJhbGciOiJIUzI1NiJ9.a.b',
      refresh: 'r-123_abc',
    });
  });

  it('unwraps quoted values', () => {
    expect(parseSetCookie('access_token="abc.def"; Path=/')).toEqual({ access: 'abc.def' });
  });

  it('ignores similarly named cookies and empty input', () => {
    expect(parseSetCookie('my_access_token=nope; Path=/')).toEqual({});
    expect(parseSetCookie(undefined)).toEqual({});
    expect(parseSetCookie(42)).toEqual({});
  });
});

describe('extractTokens', () => {
  it('falls back to the native jar when headers hide the cookies', async () => {
    jest.mocked(CookieManager.get).mockResolvedValueOnce({
      access_token: { name: 'access_token', value: 'jar-access' },
      refresh_token: { name: 'refresh_token', value: 'jar-refresh' },
    } as never);
    await expect(extractTokens({}, 'https://r.example/api/v1')).resolves.toEqual({
      access: 'jar-access',
      refresh: 'jar-refresh',
    });
  });

  it('prefers header values over the jar', async () => {
    jest.mocked(CookieManager.get).mockResolvedValueOnce({
      refresh_token: { name: 'refresh_token', value: 'jar-refresh' },
    } as never);
    await expect(
      extractTokens({ 'set-cookie': ['access_token=h-access; Path=/'] }, 'https://r.example/api/v1'),
    ).resolves.toEqual({ access: 'h-access', refresh: 'jar-refresh' });
  });
});
