import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { scansApi } from '@/api/resources';
import { Fab } from '@/components/Fab';
import { PagedList } from '@/components/PagedList';
import { ProjectGate } from '@/components/ProjectGate';
import { ScanStatusBadge } from '@/components/ScanStatusBadge';
import { ListRow, Screen, SearchBar, Tabs, Text } from '@/components/ui';
import { usePagedQuery } from '@/hooks/usePagedQuery';
import { useLiveStore } from '@/live/events';
import { useFeature } from '@/store/useSessionStore';
import type { Project, Scan, ScanStatus } from '@/types/api';
import { formatCount, formatDuration, timeAgo } from '@/utils/format';
import { scanTargetValue } from '@/utils/targets';

const FILTERS = {
  all: undefined,
  live: ['pending', 'running', 'paused'],
  completed: ['completed'],
  failed: ['failed', 'cancelled'],
} satisfies Record<string, ScanStatus[] | undefined>;
type FilterKey = keyof typeof FILTERS;

export default function ScansTab() {
  return <ProjectGate>{(project) => <Scans project={project} />}</ProjectGate>;
}

function Scans({ project }: { project: Project }) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const canScan = useFeature('scans');
  const live = useLiveStore((s) => s.state === 'connected');

  const stats = useQuery({
    queryKey: ['scans', 'stats', project.id],
    queryFn: () => scansApi.stats(project.id),
  });
  const list = usePagedQuery(['scans', project.id, filter, search], (page) =>
    scansApi.list({ projectId: project.id, status: FILTERS[filter], search, page }),
  );

  const by = stats.data?.by_status;
  const tabs = [
    { key: 'all', label: 'All', count: stats.data?.total },
    { key: 'live', label: 'Live', count: by ? by.pending + by.running + by.paused : undefined },
    { key: 'completed', label: 'Completed', count: by?.completed },
    { key: 'failed', label: 'Failed', count: by ? by.failed + by.cancelled : undefined },
  ] as const;

  return (
    <Screen>
      <PagedList<Scan>
        {...list}
        refetch={() => {
          void list.refetch();
          void stats.refetch();
        }}
        fetchNextPage={() => void list.fetchNextPage()}
        keyOf={(s) => s.id}
        header={
          <>
            <SearchBar value={search} onChange={setSearch} placeholder="Search by target or engine" />
            <Tabs items={tabs} value={filter} onChange={setFilter} />
            {!live ? (
              <Text variant="caption" tone="muted">
                Live updates are off; pull to refresh.
              </Text>
            ) : null}
          </>
        }
        emptyTitle="No scans"
        emptyDescription={filter === 'all' ? 'Start a scan on a target to see it here.' : undefined}
        renderItem={(s) => <ScanRow scan={s} />}
      />
      {canScan ? <Fab label="Start scan" onPress={() => router.push('/scan/new')} /> : null}
    </Screen>
  );
}

function ScanRow({ scan }: { scan: Scan }) {
  const f = scan.findings;
  return (
    <ListRow
      mono
      title={scanTargetValue(scan)}
      subtitle={`${scan.engine_name} · ${timeAgo(scan.started_at ?? scan.created_at)}${
        scan.duration_seconds ? ` · ${formatDuration(scan.duration_seconds)}` : ''
      }`}
      meta={
        <View style={styles.meta}>
          <ScanStatusBadge status={scan.status} />
          {scan.queue_position ? (
            <Text variant="caption" tone="muted">
              #{scan.queue_position} in queue
            </Text>
          ) : null}
          <Text variant="caption" tone="muted">
            {formatCount(scan.http_assets_found)} web · {formatCount(scan.vulnerabilities_found)} findings
          </Text>
          {f && (f.critical || f.high) ? (
            <Text variant="caption" tone="destructive">
              {f.critical} critical · {f.high} high
            </Text>
          ) : null}
        </View>
      }
      onPress={() => router.push(`/scan/${scan.id}`)}
    />
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
});
