import { apiBase, isHttps, normalizeServerUrl, originOf, toQuery } from '@/api/url';

describe('normalizeServerUrl', () => {
  it.each([
    ['rengine.example.com', 'https://rengine.example.com'],
    ['  https://rengine.example.com/  ', 'https://rengine.example.com'],
    ['https://rengine.example.com/api/v1', 'https://rengine.example.com'],
    ['https://rengine.example.com/api/v1/', 'https://rengine.example.com'],
    ['http://10.0.0.5:8000', 'http://10.0.0.5:8000'],
    ['https://example.com/rengine', 'https://example.com/rengine'],
    ['https://user:pw@rengine.example.com/', 'https://rengine.example.com'],
    ['https://rengine.example.com/?next=/x#frag', 'https://rengine.example.com'],
    ['HTTPS://Rengine.Example.COM:8443/Path', 'https://rengine.example.com:8443/Path'],
    ['localhost:8000', 'https://localhost:8000'],
  ])('%s becomes %s', (input, expected) => {
    expect(normalizeServerUrl(input)).toBe(expected);
  });

  it.each(['', '   ', 'ftp://host', 'javascript://x', 'file:///etc/passwd', 'https://'])(
    'refuses %p',
    (input) => {
      expect(normalizeServerUrl(input)).toBe('');
    },
  );

  it('finds the origin a response came from', () => {
    expect(originOf('https://A.example:8443/api/v1/auth/refresh?x=1')).toBe('https://a.example:8443');
    expect(originOf('http://a.example/x')).toBe('http://a.example');
    expect(originOf('https://a.example:443/api/v1')).toBe('https://a.example');
    expect(originOf('http://a.example:80/x')).toBe('http://a.example');
    expect(originOf('https://a.example:80/x')).toBe('https://a.example:80');
    expect(originOf('/auth/refresh')).toBe('');
    expect(originOf(undefined)).toBe('');
  });

  it('builds the API base under /api/v1', () => {
    expect(apiBase('rengine.example.com/')).toBe('https://rengine.example.com/api/v1');
  });

  it('tells https apart', () => {
    expect(isHttps('rengine.example.com')).toBe(true);
    expect(isHttps('http://rengine.local')).toBe(false);
  });
});

describe('toQuery', () => {
  it('drops empty values and repeats array keys', () => {
    expect(toQuery({ a: 1, b: undefined, c: null, d: '', e: ['x', 'y'], f: 'a b' })).toBe(
      '?a=1&e=x&e=y&f=a%20b',
    );
  });

  it('returns nothing for no params', () => {
    expect(toQuery({})).toBe('');
  });
});
