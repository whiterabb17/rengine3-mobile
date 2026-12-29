import { useIsFocused } from '@react-navigation/native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CheckCheck, Trash2 } from 'lucide-react-native';
import { notificationsApi } from '@/api/resources';
import { HeaderActions } from '@/components/HeaderActions';
import { PagedList } from '@/components/PagedList';
import { Badge, Button, ListRow, Screen, Text, toast } from '@/components/ui';
import { useProjects } from '@/hooks/useProject';
import { usePagedQuery } from '@/hooks/usePagedQuery';
import { routeFor } from '@/notifications/local';
import { useColors } from '@/theme/ThemeProvider';
import type { AppNotification } from '@/types/api';
import { timeAgo } from '@/utils/format';

function tone(severity: string) {
  switch (severity) {
    case 'critical':
    case 'high':
    case 'error':
      return 'destructive' as const;
    case 'medium':
    case 'warning':
      return 'warning' as const;
    case 'success':
      return 'success' as const;
    default:
      return 'info' as const;
  }
}

export default function NotificationsScreen() {
  const c = useColors();
  const isFocused = useIsFocused();
  const { projectId: routeProjectId } = useLocalSearchParams<{ projectId?: string }>();
  const { projects, project, choose } = useProjects();
  const syncedRef = useRef<string | null>(null);

  const requested = routeProjectId ? (projects.find((p) => p.id === routeProjectId) ?? null) : null;

  useEffect(() => {
    if (!isFocused) {
      syncedRef.current = null;
      return;
    }
    if (!requested || requested.is_active === false) return;
    if (syncedRef.current === requested.id) return;
    syncedRef.current = requested.id;
    choose(requested.id);
  }, [isFocused, requested, choose]);

  const projectId = (requested ?? project)?.id;
  const queryClient = useQueryClient();
  const list = usePagedQuery<AppNotification>(['notifications', 'list', projectId], (page) =>
    notificationsApi.list(page, projectId),
  );
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['notifications'] });

  const markRead = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: refresh,
  });
  const markAll = useMutation({
    mutationFn: () => notificationsApi.markAllRead(projectId),
    onSuccess: () => {
      void refresh();
      toast.success('All caught up');
    },
    onError: (e) => toast.error(e),
  });
  const remove = useMutation({
    mutationFn: (id: string) => notificationsApi.remove(id),
    onSuccess: refresh,
    onError: (e) => toast.error(e),
  });

  const open = (n: AppNotification) => {
    if (!n.is_read) markRead.mutate(n.id);
    const href = routeFor(n);
    if (!href.startsWith('/notifications')) {
      router.push(href as Href);
      return;
    }
    const target = n.project_id ? projects.find((p) => p.id === n.project_id) : null;
    if (target && target.is_active !== false) choose(target.id);
  };

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: 'Notifications',
          headerRight: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Button
                size="sm"
                variant="ghost"
                accessibilityLabel="Mark all read"
                loading={markAll.isPending}
                icon={<CheckCheck size={18} color={c.foreground} />}
                onPress={() => markAll.mutate()}
              />
              <HeaderActions />
            </View>
          ),
        }}
      />
      <PagedList<AppNotification>
        {...list}
        refetch={() => void list.refetch()}
        fetchNextPage={() => void list.fetchNextPage()}
        keyOf={(n) => n.id}
        renderItem={(n) => (
          <ListRow
            title={n.title}
            subtitle={n.message}
            onPress={() => open(n)}
            leading={
              <View
                style={[styles.dot, { backgroundColor: n.is_read ? 'transparent' : c.primary }]}
              />
            }
            meta={
              <>
                <Badge label={n.type.replace(/_/g, ' ')} tone={tone(n.severity)} />
                <Text variant="caption" tone="muted">
                  {timeAgo(n.created_at)}
                </Text>
              </>
            }
            trailing={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete notification"
                hitSlop={8}
                onPress={() => remove.mutate(n.id)}
              >
                <Trash2 size={16} color={c.mutedForeground} />
              </Pressable>
            }
          />
        )}
        header={
          list.data ? (
            <Text variant="caption" tone="muted">
              {list.total} notification{list.total === 1 ? '' : 's'}
            </Text>
          ) : null
        }
        emptyTitle="No notifications"
        emptyDescription="Scan results and alerts land here."
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  dot: { width: 8, height: 8, borderRadius: 4 },
});
