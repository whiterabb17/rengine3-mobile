import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { BRAND_BLUE } from '@/theme/tokens';
import type { AppNotification } from '@/types/api';

let configured = false;

export function configureNotifications(): void {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: true,
    }),
  });
  if (Platform.OS === 'android') {
    void Notifications.setNotificationChannelAsync('default', {
      name: 'reNgine',
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: BRAND_BLUE,
    });
  }
}

export async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

/** Where a tap on a notification should land. */
export function routeFor(n: Pick<AppNotification, 'notification_metadata'>): string {
  const meta = n.notification_metadata ?? {};
  if (meta.scan_id) return `/scan/${meta.scan_id}`;
  if (meta.target_id) return `/target/${meta.target_id}`;
  return '/notifications';
}

export async function announce(items: AppNotification[]): Promise<void> {
  for (const n of items.slice(0, 5)) {
    await Notifications.scheduleNotificationAsync({
      content: { title: n.title, body: n.message, data: { url: routeFor(n) } },
      trigger: null,
    });
  }
  if (items.length > 5) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'reNgine',
        body: `${items.length - 5} more notifications`,
        data: { url: '/notifications' },
      },
      trigger: null,
    });
  }
}
