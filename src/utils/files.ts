import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ApiError, extractErrorMessage, refreshSession, reportApiError } from '@/api/client';
import { apiBase, toQuery } from '@/api/url';
import { pairedSession } from '@/auth/pairing';
import { useSessionStore } from '@/store/useSessionStore';

const FOLDER = 'rengine3';

/** A server path as an absolute URL plus the bearer header native loaders need. */
export function authedSource(path: string, params: Record<string, unknown> = {}) {
  const paired = pairedSession();
  if (!paired) return null;
  const { server, tokens } = paired;
  return {
    serverId: server.id,
    uri: `${apiBase(server.url)}${path}${toQuery(params)}`,
    headers: { Authorization: `Bearer ${tokens.access}` },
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
  /** The server the failed attempt was addressed to; a different active server means a switch, not a rotation. */
  serverId?: string,
): Promise<boolean> {
  const stale = usedBearer.replace(/^Bearer\s+/i, '');
  const current = useSessionStore.getState().tokens?.access;
  if (!current) return false;
  if (serverId && pairedSession()?.server.id !== serverId) return false;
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

/**
 * Exports, diffs and command output can hold findings and secrets. They are staged under a unique
 * folder, removed once the share sheet has had time to read them, and swept at the next launch or
 * sign-out if the app is killed first.
 */
const LINGER_MS = 120_000;

interface Staged {
  file: File;
  discard: () => void;
}

function stage(filename: string): Staged {
  const unique = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  const dir = new Directory(cacheFolder(), unique);
  dir.create({ idempotent: true, intermediates: true });
  const discard = () => {
    try {
      if (dir.exists) dir.delete();
    } catch {
      // The next sweep removes whatever is left.
    }
  };
  return { file: new File(dir, safeFilename(filename)), discard };
}

/** Deletes every staged file. Run at launch and whenever a session ends. */
export function clearStagedFiles(): void {
  try {
    const folder = new Directory(Paths.cache, FOLDER);
    if (folder.exists) folder.delete();
  } catch {
    // Nothing useful to do; the folder is only a cache.
  }
}

/**
 * The native downloader reports only that a request failed. Ask the server why, so a refusal such as a
 * missing grant reaches the user (and the access reconciler) instead of a generic error.
 */
async function explainFailure(
  path: string,
  params: Record<string, unknown>,
  original: unknown,
  serverId: string,
): Promise<unknown> {
  const source = authedSource(path, params);
  if (!source || source.serverId !== serverId) return original;
  const controller = new AbortController();
  try {
    const response = await fetch(source.uri, { headers: source.headers, signal: controller.signal });
    if (response.ok) return original;
    const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    const error = new ApiError(extractErrorMessage(body?.detail, response.status), response.status);
    reportApiError(error);
    return error;
  } catch {
    return original;
  } finally {
    controller.abort();
  }
}

/** Downloads an authenticated server file into the app cache, refreshing an expired session once. */
async function download(
  path: string,
  filename: string,
  params: Record<string, unknown>,
): Promise<Staged> {
  const staged = stage(filename);
  let used = '';
  let serverId = '';
  const attempt = () => {
    const source = authedSource(path, params);
    if (!source) throw new Error('Not signed in.');
    // A retry after a server switch would carry the new server's token to the old request's path.
    if (serverId && source.serverId !== serverId) throw new Error('The session changed. Try again.');
    serverId = source.serverId;
    used = source.headers.Authorization;
    return File.downloadFileAsync(source.uri, staged.file, { headers: source.headers, idempotent: true });
  };
  try {
    try {
      await attempt();
    } catch (error) {
      if (!(await refreshIfUnauthorized(path, params, used, serverId))) {
        throw await explainFailure(path, params, error, serverId);
      }
      await attempt();
    }
  } catch (error) {
    staged.discard();
    throw error;
  }
  return staged;
}

async function share(staged: Staged, mimeType?: string) {
  try {
    if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
    await Sharing.shareAsync(staged.file.uri, { mimeType, dialogTitle: staged.file.name });
  } catch (error) {
    staged.discard();
    throw error;
  }
  // The chosen app may still be reading the file when the sheet closes.
  setTimeout(staged.discard, LINGER_MS);
}

export async function downloadAndShare(
  path: string,
  filename: string,
  options: { params?: Record<string, unknown>; mimeType?: string } = {},
): Promise<void> {
  await share(await download(path, filename, options.params ?? {}), options.mimeType);
}

/** Writes text the app already holds (a diff, a copied list) to a file and opens the share sheet. */
export async function shareText(text: string, filename: string, mimeType = 'text/plain'): Promise<void> {
  const staged = stage(filename);
  try {
    staged.file.create();
    staged.file.write(text);
  } catch (error) {
    staged.discard();
    throw error;
  }
  await share(staged, mimeType);
}
export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string | null;
  size: number | null;
}

/** Opens the system picker. Phase 2 import screens will send the result through `uploadAuthenticated`. */
export async function pickDocument(options: { type?: string | string[] } = {}): Promise<PickedFile | null> {
  const DocumentPicker = await import('expo-document-picker');
  const result = await DocumentPicker.getDocumentAsync({
    type: options.type ?? '*/*',
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.name,
    mimeType: asset.mimeType ?? null,
    size: asset.size ?? null,
  };
}

/** Posts a picked file with the active session. Tokens stay bound to the paired server. */
export async function uploadAuthenticated<T>(
  path: string,
  file: PickedFile,
  options: { field?: string; params?: Record<string, unknown>; extra?: Record<string, string> } = {},
): Promise<T> {
  const source = authedSource(path, options.params ?? {});
  if (!source) throw new Error('Not signed in.');
  const body = new FormData();
  body.append(options.field ?? 'file', {
    uri: file.uri,
    name: file.name,
    type: file.mimeType ?? 'application/octet-stream',
  } as unknown as Blob);
  for (const [key, value] of Object.entries(options.extra ?? {})) body.append(key, value);

  const send = async (bearer: string) => {
    const response = await fetch(source.uri, {
      method: 'POST',
      headers: { Authorization: bearer, Accept: 'application/json' },
      body,
    });
    return response;
  };

  let used = source.headers.Authorization;
  let response = await send(used);
  if (response.status === 401 && (await refreshIfUnauthorized(path, options.params ?? {}, used, source.serverId))) {
    const next = authedSource(path, options.params ?? {});
    if (!next) throw new Error('Not signed in.');
    used = next.headers.Authorization;
    response = await send(used);
  }
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    const error = new ApiError(extractErrorMessage(payload?.detail, response.status), response.status);
    reportApiError(error);
    throw error;
  }
  return (await response.json()) as T;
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
