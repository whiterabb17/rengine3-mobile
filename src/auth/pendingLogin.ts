import { create } from 'zustand';

/** Holds a half-finished sign-in between the password and code screens, in memory only. */
interface PendingLogin {
  serverUrl: string;
  username: string;
  label?: string;
  allowHttp?: boolean;
  mfaToken: string;
  startedAt: number;
}

interface PendingState {
  pending: PendingLogin | null;
  set: (pending: PendingLogin | null) => void;
}

export const usePendingLogin = create<PendingState>((set) => ({
  pending: null,
  set: (pending) => set({ pending }),
}));

// The server's MFA token lives five minutes.
export const MFA_TOKEN_TTL_MS = 5 * 60_000;
