export const API_PREFIX = '/api/v1';

/** A server address as typed by the user, made into a base URL without a trailing slash. */
export function normalizeServerUrl(input: string): string {
  let url = input.trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  url = url.replace(/\/+$/, '');
  // Users often paste the web app or API address; keep only the origin and any sub-path.
  url = url.replace(/\/api\/v1$/i, '');
  return url;
}

export function apiBase(serverUrl: string): string {
  return `${normalizeServerUrl(serverUrl)}${API_PREFIX}`;
}

export function isHttps(serverUrl: string): boolean {
  return /^https:\/\//i.test(normalizeServerUrl(serverUrl));
}

export function toQuery(params: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    const values = Array.isArray(value) ? value : [value];
    for (const item of values) {
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(item))}`);
    }
  }
  return parts.length ? `?${parts.join('&')}` : '';
}
