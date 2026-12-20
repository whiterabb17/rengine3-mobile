import { apiBase, isHttps, normalizeServerUrl, toQuery } from '@/api/url';

describe('normalizeServerUrl', () => {
  it.each([
    ['rengine.example.com', 'https://rengine.example.com'],
    ['  https://rengine.example.com/  ', 'https://rengine.example.com'],
    ['https://rengine.example.com/api/v1', 'https://rengine.example.com'],
    ['https://rengine.example.com/api/v1/', 'https://rengine.example.com'],
    ['http://10.0.0.5:8000', 'http://10.0.0.5:8000'],
    ['https://example.com/rengine', 'https://example.com/rengine'],
  ])('%s becomes %s', (input, expected) => {
    expect(normalizeServerUrl(input)).toBe(expected);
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
