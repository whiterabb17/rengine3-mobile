import { Linking } from 'react-native';

/** The URL if it is a web address a browser should open; anything else (intent:, file:, tel:, custom schemes) is refused. */
export function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Opens a server-supplied link in the browser, only if it is an http(s) address. */
export async function openExternalUrl(raw: string | null | undefined): Promise<boolean> {
  const url = safeExternalUrl(raw);
  if (!url) return false;
  await Linking.openURL(url);
  return true;
}
