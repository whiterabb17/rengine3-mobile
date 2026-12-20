import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Text } from './Text';

type ToastTone = 'default' | 'success' | 'error';

interface ToastState {
  message: string | null;
  tone: ToastTone;
  seq: number;
  show: (message: string, tone?: ToastTone) => void;
  hide: () => void;
}

export const useToastStore = create<ToastState>((set) => ({
  message: null,
  tone: 'default',
  seq: 0,
  show: (message, tone = 'default') => set((s) => ({ message, tone, seq: s.seq + 1 })),
  hide: () => set({ message: null }),
}));

export const toast = {
  show: (message: string) => useToastStore.getState().show(message),
  success: (message: string) => useToastStore.getState().show(message, 'success'),
  error: (error: unknown) =>
    useToastStore
      .getState()
      .show(error instanceof Error ? error.message : String(error), 'error'),
};

export function ToastHost() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { message, tone, seq, hide } = useToastStore();

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(hide, 3500);
    return () => clearTimeout(timer);
  }, [message, seq, hide]);

  if (!message) return null;
  const accent = tone === 'error' ? c.destructive : tone === 'success' ? c.success : c.primary;
  return (
    <View pointerEvents="none" style={[styles.host, { bottom: insets.bottom + 72 }]}>
      <View
        accessibilityLiveRegion="polite"
        style={[styles.toast, { backgroundColor: c.popover, borderColor: c.border, borderLeftColor: accent }]}
      >
        <Text>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: {
    width: '100%',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 3,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
