import * as SecureStore from 'expo-secure-store';
import type { SessionTokens } from '@/api/cookies';

const safe = (serverId: string) => serverId.replace(/[^A-Za-z0-9._-]/g, '_');
const key = (serverId: string) => `rengine3_tokens_${safe(serverId)}`;
const lockKey = (serverId: string) => `rengine3_refresh_lock_${safe(serverId)}`;

export const REFRESH_TIMEOUT_MS = 15_000;
const LOCK_TTL_MS = REFRESH_TIMEOUT_MS * 2;
const LOCK_POLL_MS = 100;
const LOCK_WAIT_MS = 5_000;

export type RefreshOutcome =
  | { status: 'ok'; tokens: SessionTokens }
  | { status: 'expired' }
  | { status: 'error' };

type RefreshListener = (serverId: string, tokens: SessionTokens | null) => void;

interface StoredLock {
  owner: string;
  expiresAt: number;
}

const inflight = new Map<string, Promise<RefreshOutcome>>();
const listeners = new Set<RefreshListener>();

export function subscribeTokenRefresh(listener: RefreshListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(serverId: string, tokens: SessionTokens | null): void {
  for (const listener of listeners) listener(serverId, tokens);
}

export async function loadTokens(serverId: string): Promise<SessionTokens | null> {
  const raw = await SecureStore.getItemAsync(key(serverId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SessionTokens;
    return parsed.access && parsed.refresh ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveTokens(serverId: string, tokens: SessionTokens): Promise<void> {
  await SecureStore.setItemAsync(key(serverId), JSON.stringify(tokens));
}

export async function clearTokens(serverId: string): Promise<void> {
  await SecureStore.deleteItemAsync(key(serverId));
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
  const existing = inflight.get(serverId);
  if (existing) return existing;

  const run = executeRefresh(serverId, staleAccess, perform).finally(() => {
    inflight.delete(serverId);
  });
  inflight.set(serverId, run);
  return run;
}

async function executeRefresh(
  serverId: string,
  staleAccess: string,
  perform: (current: SessionTokens) => Promise<RefreshOutcome>,
): Promise<RefreshOutcome> {
  const checkStored = async () => {
    const stored = await loadTokens(serverId);
    if (!stored) return { kind: 'missing' as const };
    if (stored.access !== staleAccess) return { kind: 'rotated' as const, tokens: stored };
    return { kind: 'same' as const, tokens: stored };
  };

  const initial = await checkStored();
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
      );
      const verify = await readLock(serverId);
      if (verify?.owner === owner) {
        acquired = true;
        break;
      }
    }
    await sleep(LOCK_POLL_MS);
    const afterWait = await checkStored();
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
    if (latest.kind === 'missing') {
      notify(serverId, null);
      return { status: 'expired' };
    }
    if (latest.kind === 'rotated') {
      notify(serverId, latest.tokens);
      return { status: 'ok', tokens: latest.tokens };
    }

    const outcome = await perform(latest.tokens);
    if (outcome.status === 'ok') {
      await saveTokens(serverId, outcome.tokens);
      notify(serverId, outcome.tokens);
    } else if (outcome.status === 'expired') {
      await clearTokens(serverId);
      notify(serverId, null);
    }
    return outcome;
  } finally {
    await releaseLock(serverId, owner);
  }
}
