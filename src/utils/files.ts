import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { refreshSession } from '@/api/client';
import { apiBase, toQuery } from '@/api/url';
import { activeServer } from '@/store/useServerStore';
import { useSessionStore } from '@/store/useSessionStore';

const FOLDER = 'rengine3';

/** A server path as an absolute URL plus the bearer header native loaders need. */
export function authedSource(path: string, params: Record<string, unknown> = {}) {
  const server = activeServer();
  const access = useSessionStore.getState().tokens?.access;
  if (!server || !access) return null;
  return {
    uri: `${apiBase(server.url)}${path}${toQuery(params)}`,
    headers: { Authorization: `Bearer ${access}` },
  };
}

/**
 * After a failed load, decides whether to try again. `usedBearer` is the Authorization header the failed
 * attempt sent. If the session has moved on since, another caller already refreshed it and a retry will
 * use the new token. Otherwise the session is rotated only when the server answers 401 for this path:
 * a missing file or a server error is not an authentication problem and must not burn a refresh token.
 */
export async function refreshIfUnauthorized(
  path: string,
  params: Record<string, unknown>,
  usedBearer: string,
): Promise<boolean> {
  const stale = usedBearer.replace(/^Bearer\s+/i, '');
  const current = useSessionStore.getState().tokens?.access;
  if (!current) return false;
  if (current !== stale) return true;
  const source = authedSource(path, params);
  if (!source) return false;
  const controller = new AbortController();
  let status = 0;
  try {
    const response = await fetch(source.uri, { headers: source.headers, signal: controller.signal });
    status = response.status;
  } catch {
    return false;
  } finally {
    controller.abort();
  }
  if (status !== 401) return false;
  return (await refreshSession(stale)) === 'ok';
}

/** Strips characters Android and share targets reject from a server-provided name. */
export function safeFilename(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^\.+/, '');
  return cleaned.slice(0, 120) || 'download';
}

function cacheFolder(): Directory {
  const folder = new Directory(Paths.cache, FOLDER);
  folder.create({ idempotent: true, intermediates: true });
  return folder;
}

/** Downloads an authenticated server file into the app cache, refreshing an expired session once. */
export async function downloadToCache(
  path: string,
  filename: string,
  params: Record<string, unknown> = {},
): Promise<File> {
  const target = new File(cacheFolder(), safeFilename(filename));
  let used = '';
  const attempt = () => {
    const source = authedSource(path, params);
    if (!source) throw new Error('Not signed in.');
    used = source.headers.Authorization;
    return File.downloadFileAsync(source.uri, target, { headers: source.headers, idempotent: true });
  };
  try {
    await attempt();
  } catch (error) {
    if (!(await refreshIfUnauthorized(path, params, used))) throw error;
    await attempt();
  }
  return target;
}

async function share(file: File, mimeType?: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: file.name });
}

export async function downloadAndShare(
  path: string,
  filename: string,
  options: { params?: Record<string, unknown>; mimeType?: string } = {},
): Promise<void> {
  const file = await downloadToCache(path, filename, options.params);
  await share(file, options.mimeType);
}

/** Writes text the app already holds (a diff, a copied list) to a file and opens the share sheet. */
export async function shareText(text: string, filename: string, mimeType = 'text/plain'): Promise<void> {
  const file = new File(cacheFolder(), safeFilename(filename));
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  await share(file, mimeType);
}

export function mimeFor(format: string): string {
  switch (format) {
    case 'csv':
      return 'text/csv';
    case 'json':
      return 'application/json';
    case 'zip':
      return 'application/zip';
    default:
      return 'text/plain';
  }
}
