import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ThemePreference } from '@/theme/ThemeProvider';

export const POLL_INTERVALS = [15, 30, 60, 180] as const;

interface SettingsState {
  theme: ThemePreference;
  notificationsEnabled: boolean;
  pollMinutes: number;
  liveUpdates: boolean;
  setTheme: (theme: ThemePreference) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setPollMinutes: (minutes: number) => void;
  setLiveUpdates: (enabled: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'system',
      notificationsEnabled: true,
      pollMinutes: 15,
      liveUpdates: true,
      setTheme: (theme) => set({ theme }),
      setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
      setPollMinutes: (pollMinutes) => set({ pollMinutes }),
      setLiveUpdates: (liveUpdates) => set({ liveUpdates }),
    }),
    {
      name: 'rengine3.settings',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ theme, notificationsEnabled, pollMinutes, liveUpdates }) => ({
        theme,
        notificationsEnabled,
        pollMinutes,
        liveUpdates,
      }),
    },
  ),
);
