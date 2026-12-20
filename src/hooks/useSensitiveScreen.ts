import { enableAppSwitcherProtectionAsync, usePreventScreenCapture } from 'expo-screen-capture';
import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * Blocks screenshots, screen recording and the app-switcher preview while the calling screen is
 * mounted. Use it on screens that show secrets, evidence or password fields.
 */
export function useSensitiveScreen(): void {
  usePreventScreenCapture();
}

/** Blurs the app in the iOS app switcher for the whole session; Android's task preview follows the secure flag. */
export function useAppSwitcherVeil(): void {
  useEffect(() => {
    if (Platform.OS === 'ios') void enableAppSwitcherProtectionAsync(0.5).catch(() => undefined);
  }, []);
}
