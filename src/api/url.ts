export const API_PREFIX = '/api/v1';

/**
 * A server address as typed by the user, made into a base URL without a trailing slash. Only http
 * and https survive: credentials, query and fragment are dropped, and anything else (another
 * scheme, an empty host) yields ''.
 */
export function normalizeServerUrl(input: string): string {
  const raw = input.trim();
  if (!raw) return '';
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw);
  const withScheme = hasScheme ? raw : `https://${raw}`;
  const match = /^(https?):\/\/(?:[^@/?#]*@)?([^/?#]+)([^?#]*)/i.exec(withScheme);
  if (!match) return '';
  const host = match[2].toLowerCase();
  // Users often paste the web app or API address; keep only the origin and any sub-path.
  const path = match[3].replace(/\/+$/, '').replace(/\/api\/v1$/i, '');
  return `${match[1].toLowerCase()}://${host}${path}`;
}

export function apiBase(serverUrl: string): string {
  return `${normalizeServerUrl(serverUrl)}${API_PREFIX}`;
}

export function isHttps(serverUrl: string): boolean {
  return /^https:\/\//i.test(normalizeServerUrl(serverUrl));
}

/** The `scheme://host:port` of an address, for comparing where a response really came from. */
export function originOf(url: string | null | undefined): string {
  const match = /^(https?):\/\/(?:[^@/?#]*@)?([^/?#]+)/i.exec((url ?? '').trim());
  if (!match) return '';
  const scheme = match[1].toLowerCase();
  // The platform reports the final address without a default port, so compare without it too.
  const host = match[2].toLowerCase().replace(scheme === 'https' ? /:443$/ : /:80$/, '');
  return `${scheme}://${host}`;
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
