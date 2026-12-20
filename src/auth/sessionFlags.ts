/**
 * Explicit lifecycle flags set while critical auth transitions run, so concurrent callers
 * (request interceptors, the live stream, foreground token resync, server switches) can check
 * what is permitted instead of racing half-finished state.
 */
export type AuthPhase = 'idle' | 'signingIn' | 'restoring' | 'switching' | 'signingOut' | 'forgetting';

interface ActivePhase {
  id: number;
  phase: Exclude<AuthPhase, 'idle'>;
  serverId: string | null;
  affectsActive: boolean;
  sessionSeq: number;
}

let seq = 0;
let activeSessionSeq = 0;
const active = new Map<number, ActivePhase>();

export interface AuthTransition {
  readonly id: number;
  /** False once a newer transition affecting the active session has started after this one. */
  isCurrent: () => boolean;
  done: () => void;
}

export function beginAuthTransition(
  phase: Exclude<AuthPhase, 'idle'>,
  serverId: string | null = null,
  /** False when forgetting an inactive server, so an active switch or restore is not aborted. */
  affectsActive = true,
): AuthTransition {
  const id = ++seq;
  const sessionSeq = affectsActive ? ++activeSessionSeq : activeSessionSeq;
  active.set(id, { id, phase, serverId, affectsActive, sessionSeq });
  return {
    id,
    isCurrent: () => (!affectsActive ? active.has(id) : activeSessionSeq === sessionSeq),
    done: () => {
      active.delete(id);
    },
  };
}

/**
 * The current active-session phase, or `'idle'`. An earlier phase whose network tail is still
 * settling after a newer transition superseded it is ignored.
 */
export function currentAuthPhase(): AuthPhase {
  let latest: ActivePhase | null = null;
  for (const entry of active.values()) {
    if (!entry.affectsActive || entry.sessionSeq !== activeSessionSeq) continue;
    if (!latest || entry.id > latest.id) latest = entry;
  }
  return latest?.phase ?? 'idle';
}

/** True while a non-superseded auth transition is in progress. */
export function isAuthTransitioning(): boolean {
  for (const entry of active.values()) {
    if (!entry.affectsActive || entry.sessionSeq === activeSessionSeq) return true;
  }
  return false;
}

/**
 * True when outgoing authenticated requests for `serverId` must be withheld because a switch away
 * from the current session, sign-out, or server removal is in flight.
 */
export function isRequestBlockedByTransition(serverId: string): boolean {
  for (const entry of active.values()) {
    if (entry.phase === 'switching' && entry.sessionSeq === activeSessionSeq) return true;
    if ((entry.phase === 'signingOut' || entry.phase === 'forgetting') && entry.serverId === serverId) {
      return true;
    }
  }
  return false;
}
