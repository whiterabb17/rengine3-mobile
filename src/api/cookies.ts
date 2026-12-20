import CookieManager from '@preeternal/react-native-cookie-manager';

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';

export interface SessionTokens {
  access: string;
  refresh: string;
}

/**
 * Pulls the auth cookies out of Set-Cookie headers. React Native may hand them over as an
 * array or as one string joined with commas, and Expires dates contain commas too, so the
 * match is anchored on the cookie names rather than split on separators.
 */
export function parseSetCookie(header: unknown): Partial<SessionTokens> {
  const raw = Array.isArray(header) ? header.join('\n') : typeof header === 'string' ? header : '';
  const read = (name: string) => {
    const match = new RegExp(`(?:^|[\\s,;])${name}=("?)([^";,\\s]+)\\1`).exec(raw);
    return match?.[2];
  };
  const out: Partial<SessionTokens> = {};
  const access = read(ACCESS_COOKIE);
  const refresh = read(REFRESH_COOKIE);
  if (access) out.access = access;
  if (refresh) out.refresh = refresh;
  return out;
}

/** The auth cookies the native cookie jar kept for the server, when headers hid them. */
export async function readNativeCookies(baseUrl: string): Promise<Partial<SessionTokens>> {
  try {
    const jar = await CookieManager.get(baseUrl);
    const out: Partial<SessionTokens> = {};
    if (jar[ACCESS_COOKIE]?.value) out.access = jar[ACCESS_COOKIE].value;
    if (jar[REFRESH_COOKIE]?.value) out.refresh = jar[REFRESH_COOKIE].value;
    return out;
  } catch {
    return {};
  }
}

/** The app sends tokens itself; stale jar cookies would otherwise ride along. */
export async function clearNativeCookies(): Promise<void> {
  try {
    await CookieManager.clearAll();
  } catch {
    // The jar is a convenience; failing to clear it never blocks sign-in.
  }
}

export async function extractTokens(
  headers: Record<string, unknown> | undefined,
  baseUrl: string,
): Promise<Partial<SessionTokens>> {
  const fromHeaders = parseSetCookie(headers?.['set-cookie'] ?? headers?.['Set-Cookie']);
  if (fromHeaders.access && fromHeaders.refresh) return fromHeaders;
  const fromJar = await readNativeCookies(baseUrl);
  return { ...fromJar, ...fromHeaders };
}
