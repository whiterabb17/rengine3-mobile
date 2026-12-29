import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AlertTriangle, Crosshair, Flame, Radar } from 'lucide-react-native';
import { dashboardApi } from '@/api/resources';
import { UpdateBanner } from '@/features/chrome/UpdateBanner';
import { ProjectGate } from '@/components/ProjectGate';
import { GeoCard } from '@/components/GeoCard';
import { ScopeBar } from '@/components/ScopeBar';
import { useTargetScope } from '@/hooks/useTargetScope';
import { scopeSignature } from '@/store/useScopeStore';
import { useFeature } from '@/store/useSessionStore';
import { SeverityBar } from '@/components/SeverityBar';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  SeverityBadge,
  SkeletonList,
  StatCard,
  Tabs,
  Text,
} from '@/components/ui';
import { dimensionFromServer } from '@/config/surface';
import { useColors } from '@/theme/ThemeProvider';
import type { Severity } from '@/theme/tokens';
import type { DashboardWindow, Project } from '@/types/api';
import { formatCount, timeAgo } from '@/utils/format';

const WINDOWS = [
  { key: '7d', label: '7 days' },
  { key: '14d', label: '14 days' },
  { key: '30d', label: '30 days' },
] as const;

export default function DashboardTab() {
  return <ProjectGate>{(project) => <Dashboard project={project} />}</ProjectGate>;
}

function Dashboard({ project }: { project: Project }) {
  const c = useColors();
  const [window, setWindow] = useState<DashboardWindow>('7d');
  const canAddTarget = useFeature('targets');
  const { scope } = useTargetScope();
  const signature = scopeSignature(scope);

  const overview = useQuery({
    queryKey: ['dashboard', 'overview', project.id, window, signature],
    queryFn: () => dashboardApi.overview(project.id, window, scope),
  });
  const activity = useQuery({
    queryKey: ['dashboard', 'activity', project.id, window, signature],
    queryFn: () => dashboardApi.activity(project.id, window, scope),
  });
  const readiness = useQuery({
    queryKey: ['dashboard', 'readiness'],
    queryFn: dashboardApi.readiness,
    staleTime: 60_000,
  });

  const refresh = () => {
    void overview.refetch();
    void activity.refetch();
    void readiness.refetch();
  };

  const data = overview.data;
  const severities = Object.fromEntries(
    (data?.risk.by_severity ?? []).map((s) => [s.severity, s.count]),
  ) as Partial<Record<Severity, number>>;

  return (
    <Screen scroll refreshing={overview.isRefetching} onRefresh={refresh}>
      <ScopeBar />
      <UpdateBanner />
      <Tabs items={WINDOWS} value={window} onChange={setWindow} />

      {readiness.data && !readiness.data.worker_online ? (
        <Card style={{ borderColor: c.warning }}>
          <View style={styles.row}>
            <AlertTriangle size={18} color={c.warning} />
            <Text style={styles.flex}>
              No scan worker is online. Scans will queue until a worker starts.
            </Text>
          </View>
        </Card>
      ) : null}

      {overview.isLoading ? (
        <SkeletonList rows={4} height={90} />
      ) : overview.error ? (
        <ErrorState error={overview.error} onRetry={overview.refetch} />
      ) : data ? (
        <>
          {data.first_run ? (
            <EmptyState
              title="Nothing scanned yet"
              description="Add a target and start a scan to see the attack surface here."
              actionLabel={canAddTarget ? 'Add a target' : undefined}
              onAction={() => router.push('/target/new')}
            />
          ) : null}

          <View style={styles.grid}>
            <StatCard
              label="Targets"
              value={data.targets_total}
              hint={`${formatCount(data.targets_scanned)} scanned`}
              icon={<Crosshair size={14} color={c.mutedForeground} />}
              onPress={() => router.push('/targets')}
            />
            <StatCard
              label="Runs"
              value={data.runs_in_window}
              hint={data.failed_in_window ? `${data.failed_in_window} failed` : 'in window'}
              icon={<Radar size={14} color={c.mutedForeground} />}
              onPress={() => router.push('/scans')}
            />
            <StatCard
              label="Actionable"
              value={data.risk.actionable}
              hint={`${formatCount(data.risk.total)} findings`}
              accent={data.risk.actionable ? c.destructive : undefined}
              icon={<Flame size={14} color={c.mutedForeground} />}
              onPress={() => router.push('/surface/vulnerabilities')}
            />
            <StatCard
              label="Known exploited"
              value={data.risk.kev}
              hint={`${formatCount(data.risk.new_in_window)} new in window`}
              accent={data.risk.kev ? c.severity.critical.ink : undefined}
              onPress={() =>
                router.push({ pathname: '/surface/[dimension]', params: { dimension: 'vulnerabilities', q: 'is:kev' } })
              }
            />
          </View>

          <Card title="Findings by severity">
            <SeverityBar counts={severities} />
          </Card>

          <GeoCard projectId={project.id} />

          {data.surface.length ? (
            <Card title="Attack surface">
              <View style={styles.grid}>
                {data.surface.map((m) => {
                  const dim = dimensionFromServer(m.key);
                  return (
                    <StatCard
                      key={m.key}
                      label={m.label}
                      value={m.value}
                      onPress={
                        dim
                          ? () => router.push({ pathname: '/surface/[dimension]', params: { dimension: dim } })
                          : undefined
                      }
                    />
                  );
                })}
              </View>
            </Card>
          ) : null}

          {data.risk.queue.length ? (
            <View style={styles.section}>
              <Text variant="heading">Act on first</Text>
              {data.risk.queue.slice(0, 8).map((f) => (
                <ListRow
                  key={f.id}
                  title={f.name}
                  subtitle={f.host ?? f.target_value}
                  meta={
                    <>
                      <SeverityBadge severity={f.severity} />
                      {f.is_kev ? <Badge label="KEV" tone="destructive" /> : null}
                      {f.cve_ids.slice(0, 2).map((cve) => (
                        <Text key={cve} variant="mono" tone="muted">
                          {cve}
                        </Text>
                      ))}
                    </>
                  }
                  onPress={() =>
                    router.push({
                      pathname: '/finding/[id]',
                      params: { id: f.id, scanId: f.scan_id, projectId: project.id },
                    })
                  }
                />
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      <View style={styles.section}>
        <Text variant="heading">Activity</Text>
        {activity.isLoading ? (
          <SkeletonList rows={3} height={56} />
        ) : activity.data?.events.length ? (
          activity.data.events.slice(0, 15).map((e, i) => (
            <ListRow
              key={`${e.at}-${i}`}
              title={e.title}
              subtitle={[e.label, e.detail].filter(Boolean).join(' · ')}
              meta={
                <Text variant="caption" tone="muted">
                  {timeAgo(e.at)}
                </Text>
              }
              onPress={e.scan_id ? () => router.push(`/scan/${e.scan_id}`) : undefined}
            />
          ))
        ) : (
          <Text tone="muted">No activity in this window.</Text>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  flex: { flex: 1 },
  section: { gap: 4, marginTop: 4 },
});
