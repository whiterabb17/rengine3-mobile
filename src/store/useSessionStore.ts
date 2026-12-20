import { create } from 'zustand';
import type { SessionTokens } from '@/api/cookies';
import { clearTokens, saveTokens, subscribeTokenRefresh } from '@/auth/tokenStore';
import { holdsFeature, type Feature } from '@/config/features';
import type { About, User } from '@/types/api';

export type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

interface SessionState {
  status: SessionStatus;
  serverId: string | null;
  tokens: SessionTokens | null;
  user: User | null;
  about: About | null;
  start: (serverId: string, tokens: SessionTokens) => Promise<void>;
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
  start: async (serverId, tokens) => {
    await saveTokens(serverId, tokens);
    set({ serverId, tokens, status: 'signedIn', user: null, about: null });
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

/** `effective_features` already folds in the superuser role and the instance mode. */
export function hasFeature(user: User | null, feature: Feature): boolean {
  return holdsFeature(user, feature);
}

export function useFeature(feature: Feature): boolean {
  return useSessionStore((s) => hasFeature(s.user, feature));
}
