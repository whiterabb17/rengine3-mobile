import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Play } from 'lucide-react-native';
import { scansApi, targetsApi } from '@/api/resources';
import { ProjectGate } from '@/components/ProjectGate';
import { ScanStatusBadge } from '@/components/ScanStatusBadge';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  ListRow,
  Screen,
  SkeletonList,
  Text,
} from '@/components/ui';
import { DIMENSIONS, DIMENSION_SPECS } from '@/config/surface';
import { useRecentsStore } from '@/store/useRecentsStore';
import { hasFeature, useFeature, useSessionStore } from '@/store/useSessionStore';
import { useColors } from '@/theme/ThemeProvider';
import type { Project } from '@/types/api';
import { formatDateTime, formatDuration, timeAgo } from '@/utils/format';
import { targetTypeLabel } from '@/utils/targets';

export default function TargetScreen() {
  return <ProjectGate>{(project) => <TargetDetail project={project} />}</ProjectGate>;
}

function TargetDetail({ project }: { project: Project }) {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const canScan = useFeature('scans');
  const user = useSessionStore((s) => s.user);
  const visibleDimensions = DIMENSIONS.filter((d) => {
    const feature = DIMENSION_SPECS[d].feature;
    return !feature || hasFeature(user, feature);
  });

  const target = useQuery({ queryKey: ['target', id], queryFn: () => targetsApi.get(id) });
  const rememberTarget = useRecentsStore((s) => s.rememberTarget);
  useEffect(() => {
    if (target.data) rememberTarget({ id: target.data.id, value: target.data.target_value });
  }, [target.data, rememberTarget]);
  const scans = useQuery({
    queryKey: ['scans', project.id, 'target', id],
    queryFn: () => scansApi.list({ projectId: project.id, targetId: id, size: 10, includeFocused: true }),
  });

  const refresh = () => {
    void target.refetch();
    void scans.refetch();
  };

  if (target.error) return <ErrorState error={target.error} onRetry={target.refetch} />;
  const t = target.data;

  return (
    <Screen scroll refreshing={target.isRefetching} onRefresh={refresh}>
      <Stack.Screen options={{ title: t?.display_name || t?.target_value || 'Target' }} />
      {!t ? (
        <SkeletonList rows={3} height={80} />
      ) : (
        <>
          <Card>
            <Text variant="mono" style={styles.value} selectable>
              {t.target_value}
            </Text>
            {t.display_name ? <Text tone="muted">{t.display_name}</Text> : null}
            <View style={styles.badges}>
              <Badge label={targetTypeLabel(t.target_type)} tone="outline" />
              {t.organizations.map((o) => (
                <Badge key={o.id} label={o.name} tone="info" />
              ))}
              {t.tags.map((tag) => (
                <Badge key={tag.id} label={tag.name} />
              ))}
            </View>
            <Text variant="caption" tone="muted">
              Added {formatDateTime(t.created_at)}
            </Text>
            {canScan ? (
              <Button
                title="Start a scan"
                icon={<Play size={16} color={c.primaryForeground} />}
                onPress={() =>
                  router.push({ pathname: '/scan/new', params: { targetId: t.id, projectId: project.id } })
                }
              />
            ) : null}
          </Card>

          <Card title="Results">
            <View style={styles.dims}>
              {visibleDimensions.map((d) => {
                const spec = DIMENSION_SPECS[d];
                const Icon = spec.icon;
                return (
                  <Button
                    key={d}
                    size="sm"
                    variant="outline"
                    title={spec.label}
                    icon={<Icon size={14} color={c.foreground} />}
                    onPress={() =>
                      router.push({
                        pathname: '/surface/[dimension]',
                        params: { dimension: d, targetId: t.id, projectId: project.id },
                      })
                    }
                  />
                );
              })}
            </View>
          </Card>
        </>
      )}

      <Text variant="heading">Scans</Text>
      {scans.isLoading ? (
        <SkeletonList rows={3} />
      ) : scans.data?.items.length ? (
        scans.data.items.map((s) => (
          <ListRow
            key={s.id}
            title={s.engine_name}
            subtitle={`${timeAgo(s.started_at ?? s.created_at)} · ${formatDuration(s.duration_seconds)}`}
            meta={<ScanStatusBadge status={s.status} />}
            onPress={() =>
              router.push({ pathname: '/scan/[id]', params: { id: s.id, projectId: project.id } })
            }
          />
        ))
      ) : (
        <Text tone="muted">This target has not been scanned yet.</Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  value: { fontSize: 16 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dims: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
