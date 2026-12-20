import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import * as Notifications from 'expo-notifications';
import { queryClient } from '@/api/queryClient';
import { useLiveStore } from '@/live/events';
import { lastNotifiedKey } from '@/notifications/poll';
import { useInstanceStore } from '@/store/useInstanceStore';
import { useScopeStore } from '@/store/useScopeStore';
import { clearStagedFiles } from '@/utils/files';

/**
 * Everything a signed-in session leaves in memory or on disk apart from the saved server list:
 * cached API rows, staged export files, cached screenshots, live events, shown notifications.
 * Safe to call more than once.
 */
export async function wipeSessionCaches(): Promise<void> {
  queryClient.clear();
  clearStagedFiles();
  useLiveStore.getState().reset();
  useInstanceStore.getState().clear();
  await Promise.allSettled([
    Promise.resolve().then(() => Image.clearMemoryCache()),
    Promise.resolve().then(() => Image.clearDiskCache()),
    Promise.resolve().then(() => Notifications.dismissAllNotificationsAsync()),
  ]);
}

/** The caches plus what is kept per server: remembered scope and the notification baseline. */
export async function wipeServerData(
  serverId: string | null,
  /** False when the server is not the one in use, so the active session's caches stay. */
  caches = true,
): Promise<void> {
  if (serverId) {
    useScopeStore.getState().forgetServer(serverId);
    await AsyncStorage.removeItem(lastNotifiedKey(serverId)).catch(() => undefined);
  }
  if (caches) await wipeSessionCaches();
}
