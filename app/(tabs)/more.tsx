import { router } from 'expo-router';
import { Alert, StyleSheet, Switch, View } from 'react-native';
import { Bell, Download, Info, LogOut, Server, Sparkles } from 'lucide-react-native';
import { signOut } from '@/api/auth';
import { UpdateBanner } from '@/features/chrome/UpdateBanner';
import { Button, Card, ListRow, Screen, Tabs, Text } from '@/components/ui';
import { useLiveStore } from '@/live/events';
import { useActiveServer } from '@/store/useServerStore';
import { useFeature, useSessionStore } from '@/store/useSessionStore';
import { POLL_INTERVALS, useSettingsStore } from '@/store/useSettingsStore';
import type { ThemePreference } from '@/theme/ThemeProvider';
import { useColors } from '@/theme/ThemeProvider';

const THEMES: { key: ThemePreference; label: string }[] = [
  { key: 'system', label: 'System' },
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
];

const LIVE_LABELS = {
  connected: 'Connected',
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
  disconnected: 'Off',
} as const;

function pollLabel(minutes: number) {
  return minutes < 60 ? `${minutes} min` : `${minutes / 60} h`;
}

function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const c = useColors();
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      onValueChange={onChange}
      trackColor={{ false: c.muted, true: c.primary }}
      thumbColor={c.background}
      ios_backgroundColor={c.muted}
    />
  );
}

export default function MoreTab() {
  const c = useColors();
  const user = useSessionStore((s) => s.user);
  const server = useActiveServer();
  const settings = useSettingsStore();
  const live = useLiveStore((s) => s.state);
  const canReport = useFeature('reporting');
  const icon = (Icon: typeof Bell) => <Icon size={18} color={c.primary} />;

  const confirmSignOut = () =>
    Alert.alert('Sign out', `Sign out of ${server?.label ?? 'this server'}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);

  return (
    <Screen scroll>
      <UpdateBanner />
      <Card>
        <Text variant="subheading">{user?.username ?? '—'}</Text>
        <Text variant="caption" tone="muted">
          {user?.email}
        </Text>
        <Text variant="mono" tone="muted">
          {server?.url}
        </Text>
      </Card>

      <View>
        <ListRow title="What's new" leading={icon(Sparkles)} onPress={() => router.push('/whats-new')} />
        <ListRow title="Notifications" leading={icon(Bell)} onPress={() => router.push('/notifications')} />
        {canReport ? <ListRow title="Exports" leading={icon(Download)} onPress={() => router.push('/exports')} /> : null}
        <ListRow
          title="Servers"
          subtitle={server?.label}
          leading={icon(Server)}
          onPress={() => router.push('/settings/servers')}
        />
        <ListRow title="About" leading={icon(Info)} onPress={() => router.push('/settings/about')} />
      </View>

      <Card title="Appearance">
        <Tabs items={THEMES} value={settings.theme} onChange={settings.setTheme} />
      </Card>

      <Card title="Notifications">
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text variant="label">Background checks</Text>
            <Text variant="caption" tone="muted">
              Looks for new notifications while the app is closed. The system decides the exact timing.
            </Text>
          </View>
          <Toggle
            label="Background checks"
            value={settings.notificationsEnabled}
            onChange={settings.setNotificationsEnabled}
          />
        </View>
        {settings.notificationsEnabled ? (
          <Tabs
            items={POLL_INTERVALS.map((m) => ({ key: String(m), label: `Every ${pollLabel(m)}` }))}
            value={String(settings.pollMinutes)}
            onChange={(m) => settings.setPollMinutes(Number(m))}
          />
        ) : null}
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text variant="label">Live updates</Text>
            <Text variant="caption" tone="muted">
              Streams scan progress while the app is open · {LIVE_LABELS[live]}
            </Text>
          </View>
          <Toggle label="Live updates" value={settings.liveUpdates} onChange={settings.setLiveUpdates} />
        </View>
      </Card>

      <Button
        title="Sign out"
        variant="outline"
        icon={<LogOut size={16} color={c.destructive} />}
        onPress={confirmSignOut}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, gap: 2 },
});
