import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Pause, Play, Square } from 'lucide-react-native';
import { scansApi } from '@/api/resources';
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
  StatCard,
  Tabs,
  Text,
  toast,
} from '@/components/ui';
import { DIMENSION_SPECS, type Dimension } from '@/config/surface';
import { useLiveStore } from '@/live/events';
import { hasFeature, useFeature, useSessionStore } from '@/store/useSessionStore';
import { useColors } from '@/theme/ThemeProvider';
import { BUNDLE } from '@/api/exports';
import { CreateExportSheet } from '@/features/exports/CreateExportSheet';
import { StageCommands } from '@/features/scans/StageCommands';
import {
  LIVE_SCAN_STATUSES,
  type Project,
  type Scan,
  type ScanActivity,
  type ScanEvent,
} from '@/types/api';
import { formatDateTime, formatDuration, timeAgo, titleCase } from '@/utils/format';
import { scanTargetValue } from '@/utils/targets';

const VIEWS = [
  { key: 'summary', label: 'Summary' },
  { key: 'stages', label: 'Stages' },
  { key: 'live', label: 'Live' },
] as const;
type View_ = (typeof VIEWS)[number]['key'];

const COUNTS: { key: keyof Scan; dimension: Dimension }[] = [
  { key: 'http_assets_found', dimension: 'web_assets' },
  { key: 'endpoints_found', dimension: 'endpoints' },
  { key: 'open_ports_found', dimension: 'services' },
  { key: 'ips_found', dimension: 'ips' },
  { key: 'vulnerabilities_found', dimension: 'vulnerabilities' },
  { key: 'secrets_found', dimension: 'secrets' },
];

const NO_EVENTS: ScanEvent[] = [];

export default function ScanScreen() {
  return <ProjectGate>{(project) => <ScanDetail project={project} />}</ProjectGate>;
}

function ScanDetail({ project }: { project: Project }) {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [view, setView] = useState<View_>('summary');
  const [stage, setStage] = useState<ScanActivity | null>(null);
  const [exporting, setExporting] = useState(false);
  const canReport = useFeature('reporting');
  const canScan = useFeature('scans');
  const user = useSessionStore((s) => s.user);
  const streaming = useLiveStore((s) => s.state === 'connected');
  const events = useLiveStore((s) => s.scanEvents[id] ?? NO_EVENTS);
  const visibleCounts = COUNTS.filter(({ dimension }) => {
    const feature = DIMENSION_SPECS[dimension].feature;
    return !feature || hasFeature(user, feature);
  });

  const scan = useQuery({
    queryKey: ['scan', id, project.id],
    queryFn: () => scansApi.get(id, project.id),
    // Without the event stream, poll while the scan is still moving.
    refetchInterval: (q) =>
      !streaming && q.state.data && LIVE_SCAN_STATUSES.includes(q.state.data.status) ? 10_000 : false,
  });
  const activities = useQuery({
    queryKey: ['scan-activities', id, project.id],
    queryFn: () => scansApi.activities(id, project.id),
    refetchInterval: () =>
      !streaming && scan.data && LIVE_SCAN_STATUSES.includes(scan.data.status) ? 10_000 : false,
  });

  const control = useMutation({
    mutationFn: (action: 'pause' | 'resume' | 'cancel') => scansApi[action](id, project.id),
    onSuccess: (updated) => {
      queryClient.setQueryData(['scan', id, project.id], updated);
      void queryClient.invalidateQueries({ queryKey: ['scans'] });
      toast.success(`Scan ${updated.status}`);
    },
    onError: (e) => toast.error(e),
  });

  const confirmCancel = () =>
    Alert.alert('Cancel this scan?', 'Results found so far are kept.', [
      { text: 'Keep running', style: 'cancel' },
      { text: 'Cancel scan', style: 'destructive', onPress: () => control.mutate('cancel') },
    ]);

  if (scan.error) return <ErrorState error={scan.error} onRetry={scan.refetch} />;
  const s = scan.data;

  return (
    <Screen
      scroll
      refreshing={scan.isRefetching}
      onRefresh={() => {
        void scan.refetch();
        void activities.refetch();
      }}
    >
      <Stack.Screen options={{ title: s ? scanTargetValue(s) : 'Scan' }} />
      {!s ? (
        <SkeletonList rows={4} height={80} />
      ) : (
        <>
          <Card>
            <View style={styles.headRow}>
              <ScanStatusBadge status={s.status} />
              {s.scope === 'focused' ? <Badge label="Focused" tone="outline" /> : null}
              {s.is_first_scan ? <Badge label="First run" tone="outline" /> : null}
              {s.status === 'running' && streaming ? <Badge label="Live" tone="info" /> : null}
            </View>
            <Text variant="mono" style={styles.target} selectable>
              {scanTargetValue(s)}
            </Text>
            <Text tone="muted">
              {s.engine_name}
              {s.execution_config?.intensity ? ` · ${titleCase(s.execution_config.intensity)}` : ''}
              {s.context_name ? ` · ${s.context_name}` : ''}
            </Text>
            <Text variant="caption" tone="muted">
              Started {formatDateTime(s.started_at ?? s.created_at)} · {formatDuration(s.duration_seconds)}
            </Text>
            {s.error ? <Text tone="destructive">{s.error}</Text> : null}
            {s.status === 'completed' ? (
              <View style={styles.actions}>
                <Button
                  title="Compare with earlier run"
                  size="sm"
                  variant="outline"
                  onPress={() =>
                    router.push({ pathname: '/scan/compare', params: { current: s.id, projectId: project.id } })
                  }
                />
                {canReport ? (
                  <Button title="Export" size="sm" variant="outline" onPress={() => setExporting(true)} />
                ) : null}
              </View>
            ) : null}
            {canScan && LIVE_SCAN_STATUSES.includes(s.status) ? (
              <View style={styles.actions}>
                {s.status === 'paused' ? (
                  <Button
                    title="Resume"
                    size="sm"
                    icon={<Play size={14} color={c.primaryForeground} />}
                    loading={control.isPending && control.variables === 'resume'}
                    onPress={() => control.mutate('resume')}
                  />
                ) : s.status === 'running' ? (
                  <Button
                    title="Pause"
                    size="sm"
                    variant="secondary"
                    icon={<Pause size={14} color={c.secondaryForeground} />}
                    loading={control.isPending && control.variables === 'pause'}
                    onPress={() => control.mutate('pause')}
                  />
                ) : null}
                <Button
                  title="Cancel"
                  size="sm"
                  variant="destructive"
                  icon={<Square size={14} color={c.destructiveForeground} />}
                  loading={control.isPending && control.variables === 'cancel'}
                  onPress={confirmCancel}
                />
              </View>
            ) : null}
          </Card>

          <Tabs items={VIEWS} value={view} onChange={setView} />

          {view === 'summary' ? (
            <View style={styles.grid}>
              {visibleCounts.map(({ key, dimension }) => (
                <StatCard
                  key={key}
                  label={DIMENSION_SPECS[dimension].label}
                  value={s[key] as number}
                  onPress={() =>
                    router.push({
                      pathname: '/surface/[dimension]',
                      params: { dimension, scanId: s.id, projectId: project.id },
                    })
                  }
                />
              ))}
              {s.findings ? (
                <StatCard
                  label="Critical and high"
                  value={s.findings.critical + s.findings.high}
                  accent={s.findings.critical ? c.severity.critical.ink : c.severity.high.ink}
                  hint={`${s.findings.medium} medium`}
                  onPress={() =>
                    router.push({
                      pathname: '/surface/[dimension]',
                      params: {
                        dimension: 'vulnerabilities',
                        scanId: s.id,
                        projectId: project.id,
                        q: 'severity:critical or severity:high',
                      },
                    })
                  }
                />
              ) : null}
            </View>
          ) : null}

          {view === 'stages' ? (
            activities.isLoading ? (
              <SkeletonList rows={5} height={56} />
            ) : activities.data?.length ? (
              activities.data.map((a) => (
                <ListRow
                  key={a.id}
                  title={a.title || titleCase(a.name)}
                  subtitle={
                    a.error ??
                    (a.figures.length
                      ? a.figures.map((f) => `${f.value} ${f.label}`).join(' · ')
                      : formatDuration(a.duration_seconds))
                  }
                  meta={<ScanStatusBadge status={a.status} />}
                  onPress={() => setStage(a)}
                />
              ))
            ) : (
              <Text tone="muted">No stages have started yet.</Text>
            )
          ) : null}

          {view === 'live' ? (
            events.length ? (
              events.map((e, i) => (
                <ListRow
                  key={`${e.kind}-${i}`}
                  title={e.title ?? titleCase(e.kind)}
                  subtitle={e.message ?? e.error ?? e.stage ?? null}
                  meta={
                    e.counts ? (
                      <Text variant="caption" tone="muted">
                        {Object.entries(e.counts)
                          .map(([k, v]) => `${v} ${k.replace(/_/g, ' ')}`)
                          .join(' · ')}
                      </Text>
                    ) : undefined
                  }
                />
              ))
            ) : (
              <Text tone="muted">
                {streaming
                  ? 'Waiting for events from this scan.'
                  : 'Live updates are off. Turn them on in settings, or pull to refresh.'}
              </Text>
            )
          ) : null}

          <CreateExportSheet
            visible={exporting}
            onClose={() => setExporting(false)}
            projectId={project.id}
            dimension={BUNDLE}
            subject="results of this scan"
            scanId={s.id}
          />

          <StageCommands
            scanId={s.id}
            projectId={project.id}
            activity={stage}
            onClose={() => setStage(null)}
          />

          <Text variant="caption" tone="muted">
            Updated {timeAgo(new Date(scan.dataUpdatedAt).toISOString())}
          </Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  target: { fontSize: 15 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
