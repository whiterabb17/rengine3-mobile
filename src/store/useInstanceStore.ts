import { create } from 'zustand';
import type { InstanceMode, InstanceSettings } from '@/types/api';
import { useSessionStore } from './useSessionStore';

export const CAPABILITY_BOUNTY_PROGRAMS = 'bounty_programs';

interface InstanceState {
  /** The server these settings were read from, so a server switch never shows stale facts. */
  serverId: string | null;
  settings: InstanceSettings | null;
  set: (serverId: string, settings: InstanceSettings) => void;
  clear: () => void;
}

export const useInstanceStore = create<InstanceState>((set) => ({
  serverId: null,
  settings: null,
  set: (serverId, settings) => set({ serverId, settings }),
  clear: () => set({ serverId: null, settings: null }),
}));

/** Settings of the active server only; null while they load or after a switch. */
export function useInstanceSettings(): InstanceSettings | null {
  const active = useSessionStore((s) => s.serverId);
  return useInstanceStore((s) => (s.serverId && s.serverId === active ? s.settings : null));
}

/** The operating mode, falling back to `/about` until the settings arrive. */
export function useInstanceMode(): InstanceMode | null {
  const settings = useInstanceSettings();
  const aboutMode = useSessionStore((s) => s.about?.mode ?? null);
  return modeOf(settings, aboutMode);
}

export function modeOf(settings: InstanceSettings | null, fallback?: string | null): InstanceMode | null {
  const mode = settings?.mode ?? fallback;
  return mode === 'bug_bounty' || mode === 'corporate' ? mode : null;
}

export function hasCapability(settings: InstanceSettings | null, capability: string): boolean {
  return !!settings?.capabilities.includes(capability);
}
