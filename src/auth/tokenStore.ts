import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { SessionTokens } from '@/api/cookies';

const safe = (serverId: string) => serverId.replace(/[^A-Za-z0-9._-]/g, '_');
const key = (serverId: string) => `rengine3_tokens_${safe(serverId)}`;
const lockKey = (serverId: string) => `rengine3_refresh_lock_${safe(serverId)}`;
const endingKey = (serverId: string) => `rengine3_ending_${safe(serverId)}`;
const ENDING_TTL_MS = 30_000;

/**
 * Tokens stay on this device and are readable after the first unlock, so the background task can
 * refresh them while the phone is locked, but they never move to a new device through a backup.
 */
const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

const migrated = new Set<string>();
/** Rotated pairs the keystore could not store yet, by server; they win over what is stored. */
const unsaved = new Map<string, SessionTokens>();
/**
 * Counts how often a server's tokens were cleared in this runtime. A refresh that was already on the
 * wire when the session ended must not write the pair it minted back, or sign-out would not stick.
 */
const generation = new Map<string, number>();
const generationOf = (serverId: string) => generation.get(serverId) ?? 0;
/** Pairs a refresh minted after its session had ended, kept only so sign-out can revoke them. */
const orphans = new Map<string, SessionTokens[]>();
const addOrphan = (serverId: string, tokens: SessionTokens) =>
  orphans.set(serverId, [...(orphans.get(serverId) ?? []), tokens]);

/**
 * Marks the session as ending before anything is read or cleared, so a refresh that completes in
 * between is treated as belonging to a finished session and handed to sign-out to revoke.
 */
export function endSessionRefreshes(serverId: string): void {
  generation.set(serverId, generationOf(serverId) + 1);
}

/** Servers whose session is being torn down right now, with the gate a new sign-in waits on. */
interface EndingGate {
  count: number;
  gate: Promise<void>;
  open: () => void;
}
const ending = new Map<string, EndingGate>();
const endingIo = new Map<string, Promise<void>>();
const tokenIo = new Map<string, Promise<void>>();

function runTokenIo<T>(serverId: string, op: () => Promise<T>): Promise<T> {
  const prev = tokenIo.get(serverId) ?? Promise.resolve();
  const run = prev.then(op, op);
  const settled = run.then(
    () => undefined,
    () => undefined,
  );
  tokenIo.set(serverId, settled);
  void settled.finally(() => {
    if (tokenIo.get(serverId) === settled) tokenIo.delete(serverId);
  });
  return run;
}

function queueEndingIo(serverId: string, op: () => Promise<void>): Promise<void> {
  const next = (endingIo.get(serverId) ?? Promise.resolve()).then(op, op);
  const tracked = next.finally(() => {
    if (endingIo.get(serverId) === tracked) endingIo.delete(serverId);
  });
  endingIo.set(serverId, tracked);
  return tracked;
}

/** True while `signOut` or `forgetServer` is tearing down this server's session in this runtime. */
export function isSessionEnding(serverId: string | null | undefined): boolean {
  return !!serverId && ending.has(serverId);
}

/** Cross-isolate check so the background notification task also sees an active teardown. */
export async function isSessionEndingStored(serverId: string): Promise<boolean> {
  if (ending.has(serverId)) return true;
  try {
    const raw = await SecureStore.getItemAsync(endingKey(serverId));
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { expiresAt?: unknown };
    return typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now();
  } catch {
    return false;
  }
}

/** Synchronously drops in-memory fallback token pairs (one server, or every server on `/login`). */
export function clearUnsavedTokens(serverId?: string): void {
  if (serverId !== undefined) unsaved.delete(serverId);
  else unsaved.clear();
}

/**
 * Closes the door on new tokens for a server while its session is torn down: a refresh that finishes
 * in the meantime is handed over to be revoked instead of stored or announced, the background task
 * sees the teardown marker in SecureStore, and a new sign-in waits for the returned release function.
 * Call it synchronously, first thing, and release when the local teardown is done.
 */
export function beginSessionEnd(serverId: string): () => void {
  endSessionRefreshes(serverId);
  const held = unsaved.get(serverId);
  if (held) {
    addOrphan(serverId, held);
    unsaved.delete(serverId);
  }
  let entry = ending.get(serverId);
  if (entry) {
    entry.count += 1;
  } else {
    let open: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (open = resolve));
    entry = { count: 1, gate, open };
    ending.set(serverId, entry);
  }
  void queueEndingIo(serverId, async () => {
    if (!ending.has(serverId)) return;
    await SecureStore.setItemAsync(
      endingKey(serverId),
      JSON.stringify({ expiresAt: Date.now() + ENDING_TTL_MS }),
      SECURE_OPTIONS,
    ).catch(() => undefined);
  });
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const current = ending.get(serverId);
    if (!current) return;
    current.count -= 1;
    if (current.count <= 0) {
      ending.delete(serverId);
      current.open();
      void queueEndingIo(serverId, async () => {
        if (!ending.has(serverId)) {
          await SecureStore.deleteItemAsync(endingKey(serverId)).catch(() => undefined);
        }
      });
    }
  };
}

/** Items saved by earlier versions used the default accessibility; rewrite them once. */
async function upgradeAccessibility(itemKey: string, raw: string): Promise<void> {
  // Only iOS has an accessibility class; Android's keystore ignores it.
  if (Platform.OS !== 'ios' || migrated.has(itemKey)) return;
  migrated.add(itemKey);
  const marker = `${itemKey}_acc2`;
  try {
    if (await SecureStore.getItemAsync(marker)) return;
    // Another isolate may have rotated the tokens since they were read; never write back an older pair.
    if ((await SecureStore.getItemAsync(itemKey)) !== raw) return;
    // iOS keeps an existing item's accessibility when it is overwritten, so it has to be re-created.
    await SecureStore.deleteItemAsync(itemKey);
    try {
      await SecureStore.setItemAsync(itemKey, raw, SECURE_OPTIONS);
    } catch (error) {
      // The item is gone: put the session back with whatever accessibility the keychain accepts.
      await SecureStore.setItemAsync(itemKey, raw).catch(() => undefined);
      throw error;
    }
    await SecureStore.setItemAsync(marker, '1', SECURE_OPTIONS);
  } catch {
    // Reading worked; the rewrite is retried on the next launch.
    migrated.delete(itemKey);
  }
}

export const REFRESH_TIMEOUT_MS = 15_000;
const LOCK_TTL_MS = REFRESH_TIMEOUT_MS * 2;
const LOCK_POLL_MS = 100;
const LOCK_WAIT_MS = 5_000;
// Two isolates can both pass the free-lock check; the later write wins, so let writes land before verifying.
const LOCK_SETTLE_MS = 60;

export type RefreshOutcome =
  | { status: 'ok'; tokens: SessionTokens }
  | { status: 'expired' }
  | { status: 'error' };

type RefreshListener = (serverId: string, tokens: SessionTokens | null) => void;

interface StoredLock {
  owner: string;
  expiresAt: number;
}

interface Inflight {
  run: Promise<RefreshOutcome>;
  /** The generation the refresh started under; a session started since must not join it. */
  generation: number;
}
const inflight = new Map<string, Inflight>();
/** Every refresh still running per server, including ones a newer session has superseded. */
const running = new Map<string, Set<Promise<RefreshOutcome>>>();
const listeners = new Set<RefreshListener>();

export function subscribeTokenRefresh(listener: RefreshListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(serverId: string, tokens: SessionTokens | null): void {
  for (const listener of listeners) listener(serverId, tokens);
}

/** upgrade rewrites an item saved with the old accessibility; only the launch path asks for it. */
export async function loadTokens(serverId: string, upgrade = false): Promise<SessionTokens | null> {
  // A rotated pair that the keystore refused is the only valid one; the stored pair was revoked.
  const held = unsaved.get(serverId);
  if (held) return held;
  const raw = await SecureStore.getItemAsync(key(serverId));
  if (!raw) return null;
  if (upgrade) await upgradeAccessibility(key(serverId), raw);
  try {
    const parsed = JSON.parse(raw) as SessionTokens;
    return parsed.access && parsed.refresh ? parsed : null;
  } catch {
    return null;
  }
}

async function writeTokens(serverId: string, tokens: SessionTokens): Promise<void> {
  await runTokenIo(serverId, () =>
    SecureStore.setItemAsync(key(serverId), JSON.stringify(tokens), SECURE_OPTIONS),
  );
  migrated.add(key(serverId));
  // Whatever was written last is the current pair.
  unsaved.delete(serverId);
}

async function readStoredOnly(serverId: string): Promise<SessionTokens | null> {
  const raw = await SecureStore.getItemAsync(key(serverId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SessionTokens;
    return parsed.access && parsed.refresh ? parsed : null;
  } catch {
    return null;
  }
}

/** Stores a new session's pair. A refresh of an earlier session still in flight is discarded. */
export async function saveTokens(serverId: string, tokens: SessionTokens): Promise<void> {
  // A sign-in cannot slip a pair in while the previous session on this server is being torn down.
  while (ending.has(serverId)) await ending.get(serverId)!.gate;
  if (endingIo.has(serverId)) await endingIo.get(serverId);
  generation.set(serverId, generationOf(serverId) + 1);
  unsaved.delete(serverId);
  await writeTokens(serverId, tokens);
}

export async function clearTokens(serverId: string): Promise<void> {
  generation.set(serverId, generationOf(serverId) + 1);
  unsaved.delete(serverId);
  await runTokenIo(serverId, () => SecureStore.deleteItemAsync(key(serverId)));
}

async function readLock(serverId: string): Promise<StoredLock | null> {
  try {
    const raw = await SecureStore.getItemAsync(lockKey(serverId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredLock;
    return parsed.owner && typeof parsed.expiresAt === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

async function releaseLock(serverId: string, owner: string): Promise<void> {
  try {
    const current = await readLock(serverId);
    if (current?.owner === owner) await SecureStore.deleteItemAsync(lockKey(serverId));
  } catch {
    // Expiry clears a lock that could not be deleted.
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Serialises token rotation across foreground callers, the event stream and the background
 * notification task — both in the same JS runtime (via `inflight`) and across separate
 * isolates (via a short lease in SecureStore). Replaying an already-rotated refresh token
 * outside the server's grace window revokes every session the user holds.
 */
export function coordinateRefresh(
  serverId: string,
  staleAccess: string,
  perform: (current: SessionTokens) => Promise<RefreshOutcome>,
): Promise<RefreshOutcome> {
  if (isSessionEnding(serverId)) return Promise.resolve({ status: 'expired' });
  const existing = inflight.get(serverId);
  if (existing && existing.generation === generationOf(serverId)) return existing.run;

  const entry: Inflight = {
    generation: generationOf(serverId),
    run: executeRefresh(serverId, staleAccess, perform).finally(() => {
      if (inflight.get(serverId) === entry) inflight.delete(serverId);
      const all = running.get(serverId);
      all?.delete(entry.run);
      if (all && !all.size) running.delete(serverId);
    }),
  };
  inflight.set(serverId, entry);
  running.set(serverId, (running.get(serverId) ?? new Set()).add(entry.run));
  return entry.run;
}

/** Waits for a refresh already in flight and returns any pair it minted after its session ended. */
export async function settleRefresh(serverId: string): Promise<SessionTokens[]> {
  const pending = [...(running.get(serverId) ?? [])];
  await Promise.allSettled(pending);
  const late = orphans.get(serverId) ?? [];
  orphans.delete(serverId);
  return late;
}

async function executeRefresh(
  serverId: string,
  staleAccess: string,
  perform: (current: SessionTokens) => Promise<RefreshOutcome>,
): Promise<RefreshOutcome> {
  // Taken before the first await: tokens cleared or replaced from here on end this refresh.
  const started = generationOf(serverId);
  const ended = () => generationOf(serverId) !== started || ending.has(serverId);
  const checkStored = async () => {
    if (ended() || (await isSessionEndingStored(serverId))) return { kind: 'ending' as const };
    const stored = await loadTokens(serverId);
    if (!stored) return { kind: 'missing' as const };
    if (stored.access !== staleAccess) return { kind: 'rotated' as const, tokens: stored };
    return { kind: 'same' as const, tokens: stored };
  };

  const initial = await checkStored();
  if (ended() || initial.kind === 'ending') return { status: 'expired' };
  if (initial.kind === 'missing') {
    notify(serverId, null);
    return { status: 'expired' };
  }
  if (initial.kind === 'rotated') {
    notify(serverId, initial.tokens);
    return { status: 'ok', tokens: initial.tokens };
  }

  const owner = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const deadline = Date.now() + LOCK_WAIT_MS;
  let acquired = false;

  while (Date.now() < deadline) {
    const current = await readLock(serverId);
    if (!current || current.expiresAt <= Date.now()) {
      await SecureStore.setItemAsync(
        lockKey(serverId),
        JSON.stringify({ owner, expiresAt: Date.now() + LOCK_TTL_MS } satisfies StoredLock),
        SECURE_OPTIONS,
      );
      await sleep(LOCK_SETTLE_MS);
      const verify = await readLock(serverId);
      if (verify?.owner === owner) {
        acquired = true;
        break;
      }
    }
    await sleep(LOCK_POLL_MS);
    const afterWait = await checkStored();
    if (ended() || afterWait.kind === 'ending') return { status: 'expired' };
    if (afterWait.kind === 'missing') {
      notify(serverId, null);
      return { status: 'expired' };
    }
    if (afterWait.kind === 'rotated') {
      notify(serverId, afterWait.tokens);
      return { status: 'ok', tokens: afterWait.tokens };
    }
  }

  if (!acquired) {
    // Another isolate is still mid-refresh; fail transiently rather than replaying the token.
    return { status: 'error' };
  }

  try {
    const latest = await checkStored();
    if (ended() || latest.kind === 'ending') return { status: 'expired' };
    if (latest.kind === 'missing') {
      notify(serverId, null);
      return { status: 'expired' };
    }
    if (latest.kind === 'rotated') {
      notify(serverId, latest.tokens);
      return { status: 'ok', tokens: latest.tokens };
    }

    const stillStored = async () =>
      unsaved.get(serverId)?.access === latest.tokens.access ||
      (await readStoredOnly(serverId))?.access === latest.tokens.access;

    const outcome = await perform(latest.tokens);
    const endingInStore = await isSessionEndingStored(serverId);
    const currentInStore = !endingInStore && (await stillStored());
    if (ended() || endingInStore || !currentInStore) {
      // Ended in this runtime, or cleared/replaced in another isolate while on the wire.
      if (outcome.status === 'ok' && ended()) addOrphan(serverId, outcome.tokens);
      return { status: 'expired' };
    }
    if (outcome.status === 'ok') {
      // The server has already rotated the refresh token. If it cannot be written, keep the new
      // pair in memory anyway: replaying the old one would be read as theft and revoke every session.
      let failed = false;
      try {
        await writeTokens(serverId, outcome.tokens);
      } catch {
        failed = true;
      }
      const endingAfterWrite = !ended() && (await isSessionEndingStored(serverId));
      if (ended() || endingAfterWrite) {
        // Teardown landed while the keystore was written: undo this write (unless a newer session
        // already replaced it) and hand the pair over to be revoked.
        if (!failed) {
          await runTokenIo(serverId, async () => {
            if ((await readStoredOnly(serverId))?.access === outcome.tokens.access) {
              await SecureStore.deleteItemAsync(key(serverId)).catch(() => undefined);
            }
          });
        }
        if (ended()) addOrphan(serverId, outcome.tokens);
        return { status: 'expired' };
      }
      if (failed) unsaved.set(serverId, outcome.tokens);
      notify(serverId, outcome.tokens);
    } else if (outcome.status === 'expired') {
      const clearing = clearTokens(serverId);
      const mine = generationOf(serverId);
      await clearing;
      // A sign-in during the delete owns the signal; only announce what this clear ended.
      if (generationOf(serverId) === mine) notify(serverId, null);
    }
    return outcome;
  } finally {
    await releaseLock(serverId, owner);
  }
}
