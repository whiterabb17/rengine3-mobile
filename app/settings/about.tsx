import Constants from 'expo-constants';
import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { UpdateBanner } from '@/features/chrome/UpdateBanner';
import { Badge, Button, Card, Logo, Screen, Text } from '@/components/ui';
import { useActiveServer } from '@/store/useServerStore';
import { useSessionStore } from '@/store/useSessionStore';
import { openExternalUrl } from '@/utils/links';

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={styles.row}>
      <Text tone="muted" style={styles.label}>
        {label}
      </Text>
      <Text variant={mono ? 'mono' : 'body'} style={styles.value} selectable>
        {value}
      </Text>
    </View>
  );
}

export default function AboutScreen() {
  const about = useSessionStore((s) => s.about);
  const user = useSessionStore((s) => s.user);
  const server = useActiveServer();
  const features = user?.is_superuser ? null : [...(user?.effective_features ?? [])].sort();

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: 'About' }} />
      <View style={styles.brand}>
        <Logo size={48} />
        <Text variant="title">reNgine</Text>
        <Text tone="muted">Mobile companion for reNgine 3</Text>
      </View>

      <UpdateBanner />
      <Card title="App">
        <Row label="Version" value={Constants.expoConfig?.version ?? '—'} mono />
      </Card>

      <Card title="Server">
        <Row label="Address" value={server?.url ?? '—'} mono />
        <Row label="Version" value={about?.version ?? '—'} mono />
        <Row label="Mode" value={about?.mode ?? '—'} />
        {about?.documentation_url ? (
          <Button
            title="Documentation"
            variant="outline"
            size="sm"
            onPress={() => void openExternalUrl(about.documentation_url)}
          />
        ) : null}
      </Card>

      <Card title="Your access">
        <Row label="User" value={user?.username ?? '—'} />
        {features === null ? (
          <Badge label="Administrator · every feature" tone="info" />
        ) : features.length ? (
          <View style={styles.badges}>
            {features.map((f) => (
              <Badge key={f} label={f.replace(/_/g, ' ')} />
            ))}
          </View>
        ) : (
          <Text variant="caption" tone="muted">
            No features granted. Ask an administrator for access.
          </Text>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', gap: 6, paddingVertical: 8 },
  row: { flexDirection: 'row', gap: 12 },
  label: { width: 72 },
  value: { flex: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
