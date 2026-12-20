import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';
import { Check, Plus, Trash2 } from 'lucide-react-native';
import { addServer, forgetServer, switchServer } from '@/api/auth';
import { isHttps } from '@/api/url';
import { Badge, Button, ListRow, Screen, Text, toast } from '@/components/ui';
import { useServerStore, type Server } from '@/store/useServerStore';
import { useColors } from '@/theme/ThemeProvider';

export default function ServersScreen() {
  const c = useColors();
  const servers = useServerStore((s) => s.servers);
  const activeId = useServerStore((s) => s.activeId);
  const [busy, setBusy] = useState<string | null>(null);

  const open = async (server: Server) => {
    if (server.id === activeId) return;
    setBusy(server.id);
    try {
      const ok = await switchServer(server.id);
      if (ok) toast.success(`Switched to ${server.label}`);
    } finally {
      setBusy(null);
    }
  };

  const confirmRemove = (server: Server) =>
    Alert.alert(
      'Remove server',
      `Sign out of ${server.label} and forget it on this device?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => void forgetServer(server.id).catch((e) => toast.error(e)),
        },
      ],
    );

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: 'Servers' }} />
      <Text variant="caption" tone="muted">
        Each server keeps its own session, so switching does not sign you out.
      </Text>
      {servers.map((server) => {
        const active = server.id === activeId;
        return (
          <ListRow
            key={server.id}
            title={server.label}
            subtitle={`${server.username} · ${server.url}`}
            onPress={() => void open(server)}
            chevron={false}
            leading={active ? <Check size={18} color={c.primary} /> : null}
            meta={
              <>
                {active ? <Badge label="Active" tone="info" /> : null}
                {busy === server.id ? <Badge label="Switching…" tone="outline" /> : null}
                {!isHttps(server.url) ? <Badge label="Not https" tone="warning" /> : null}
              </>
            }
            trailing={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${server.label}`}
                hitSlop={8}
                onPress={() => confirmRemove(server)}
              >
                <Trash2 size={16} color={c.mutedForeground} />
              </Pressable>
            }
          />
        );
      })}
      <Button
        title="Add server"
        variant="outline"
        icon={<Plus size={16} color={c.foreground} />}
        onPress={() => void addServer()}
        style={styles.add}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  add: { marginTop: 4 },
});
