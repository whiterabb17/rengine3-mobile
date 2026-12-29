import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Bell, Plus, Search, Sparkles, Activity } from 'lucide-react-native';
import { notificationsApi, whatsNewApi } from '@/api/resources';
import { ActivitySheet } from '@/features/chrome/ActivitySheet';
import { QuickCreateSheet } from '@/features/chrome/QuickCreateSheet';
import { SearchSheet } from '@/features/chrome/SearchSheet';
import { useCurrentProject } from '@/hooks/useProject';
import { useLiveStore } from '@/live/events';
import { useColors } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { Text } from './ui';

function Dot({ count }: { count: number }) {
  const c = useColors();
  if (!count) return null;
  return (
    <View style={[styles.dot, { backgroundColor: c.destructive }]}>
      <Text style={[styles.dotText, { color: c.destructiveForeground }]}>
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  );
}

export function HeaderActions() {
  const c = useColors();
  const project = useCurrentProject();
  const live = useLiveStore((s) => s.state);
  const [searchOpen, setSearchOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const unread = useQuery({
    queryKey: ['notifications', 'stats', project?.id],
    queryFn: () => notificationsApi.stats(project?.id),
    enabled: !!project,
    refetchInterval: live === 'connected' ? false : 60_000,
  });
  const unseen = useQuery({
    queryKey: ['whats-new', 'unseen', project?.id],
    queryFn: () => whatsNewApi.unseen(project!.id),
    enabled: !!project,
    refetchInterval: 5 * 60_000,
  });

  return (
    <View style={styles.row}>
      <Pressable hitSlop={8} accessibilityLabel="Search" onPress={() => setSearchOpen(true)} style={styles.button}>
        <Search size={20} color={c.foreground} />
      </Pressable>
      <Pressable hitSlop={8} accessibilityLabel="Activity" onPress={() => setActivityOpen(true)} style={styles.button}>
        <Activity size={20} color={c.foreground} />
      </Pressable>
      <Pressable hitSlop={8} accessibilityLabel="Create" onPress={() => setCreateOpen(true)} style={styles.button}>
        <Plus size={20} color={c.foreground} />
      </Pressable>
      <Pressable
        hitSlop={8}
        accessibilityLabel="What's new"
        onPress={() => router.push('/whats-new')}
        style={styles.button}
      >
        <Sparkles size={20} color={c.foreground} />
        <Dot count={unseen.data?.count ?? 0} />
      </Pressable>
      <Pressable
        hitSlop={8}
        accessibilityLabel="Notifications"
        onPress={() => router.push('/notifications')}
        style={styles.button}
      >
        <Bell size={20} color={c.foreground} />
        <Dot count={unread.data?.unread ?? 0} />
      </Pressable>
      {project ? (
        <>
          <SearchSheet visible={searchOpen} onClose={() => setSearchOpen(false)} project={project} />
          <ActivitySheet visible={activityOpen} onClose={() => setActivityOpen(false)} project={project} />
        </>
      ) : null}
      <QuickCreateSheet visible={createOpen} onClose={() => setCreateOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, paddingHorizontal: 12 },
  button: { padding: 2 },
  dot: {
    position: 'absolute',
    top: -6,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotText: { fontFamily: fonts.sansSemibold, fontSize: 9 },
});
