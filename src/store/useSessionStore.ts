import { create } from 'zustand';
import { clearNativeCookies, type SessionTokens } from '@/api/cookies';
import { usePendingLogin } from '@/auth/pendingLogin';
import {
  clearTokens,
  clearUnsavedTokens,
  isSessionEnding,
  saveTokens,
  subscribeTokenRefresh,
} from '@/auth/tokenStore';
import { holdsFeature, type Feature } from '@/config/features';
import type { About, User } from '@/types/api';

export type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

interface SessionState {
  status: SessionStatus;
  serverId: string | null;
  tokens: SessionTokens | null;
  user: User | null;
  about: About | null;
  /** Saves and activates a new session; false when `isCurrent` turned false while it was saved. */
  start: (serverId: string, tokens: SessionTokens, isCurrent?: () => boolean) => Promise<boolean>;
  setTokens: (tokens: SessionTokens) => Promise<void>;
  setUser: (user: User | null) => void;
  setAbout: (about: About | null) => void;
  /** Drops the session for the active server; `forget` also deletes its stored tokens. */
  end: (forget?: boolean) => Promise<void>;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  status: 'loading',
  serverId: null,
  tokens: null,
  user: null,
  about: null,
  start: async (serverId, tokens, isCurrent = () => true) => {
    await saveTokens(serverId, tokens);
    // Saving can wait on a teardown; a switch, sign-out or removal started meanwhile wins.
    if (!isCurrent() || isSessionEnding(serverId)) return false;
    set({ serverId, tokens, status: 'signedIn', user: null, about: null });
    return true;
  },
  setTokens: async (tokens) => {
    const { serverId } = get();
    if (serverId) await saveTokens(serverId, tokens);
    set({ tokens });
  },
  setUser: (user) => set({ user }),
  setAbout: (about) => set({ about }),
  end: async (forget = true) => {
    const { serverId } = get();
    set({ status: 'signedOut', tokens: null, user: null, about: null, serverId: forget ? null : serverId });
    if (serverId && forget) await clearTokens(serverId);
  },
}));

// Keep the foreground store aligned when a background refresh rotates or clears the active tokens.
subscribeTokenRefresh((serverId, tokens) => {
  if (isSessionEnding(serverId)) return;
  const state = useSessionStore.getState();
  if (state.serverId !== serverId || state.status !== 'signedIn') return;
  if (tokens) {
    if (state.tokens?.access !== tokens.access || state.tokens?.refresh !== tokens.refresh) {
      useSessionStore.setState({ tokens });
    }
  } else {
    useSessionStore.setState({
      status: 'signedOut',
      tokens: null,
      user: null,
      about: null,
      serverId: null,
    });
  }
});

/**
 * Synchronously drops every token held in JS memory (the active session store, unsaved fallback
 * pairs, and any half-finished MFA login) and scrubs the native cookie jar, leaving saved
 * SecureStore sessions on other servers untouched. Called on every redirect to `/login` so no
 * token remains usable in memory while async teardown finishes.
 */
export function clearMemoryTokens(): void {
  const { tokens, user, about } = useSessionStore.getState();
  if (tokens !== null || user !== null || about !== null) {
    useSessionStore.setState({ tokens: null, user: null, about: null });
  }
  clearUnsavedTokens();
  usePendingLogin.getState().set(null);
  void clearNativeCookies();
}

/** `effective_features` already folds in the superuser role and the instance mode. */
export function hasFeature(user: User | null, feature: Feature): boolean {
  return holdsFeature(user, feature);
}

export function useFeature(feature: Feature): boolean {
  return useSessionStore((s) => hasFeature(s.user, feature));
}
