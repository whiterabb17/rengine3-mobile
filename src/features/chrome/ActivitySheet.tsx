import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { activityApi, enginesApi, scansApi } from '@/api/resources';
import { ScanStatusBadge } from '@/components/ScanStatusBadge';
import { Button, ListRow, Sheet, Text, toast } from '@/components/ui';
import { useLiveStore } from '@/live/events';
import { useFeature } from '@/store/useSessionStore';
import type { EngineCatalog, Project, Scan, ScanActivity } from '@/types/api';
import { LIVE_SCAN_STATUSES } from '@/types/api';
import { formatCount, formatDuration, timeAgo } from '@/utils/format';
import { plannedStages as plannedFromScan } from '@/features/scans/planned';
import { rerunLaunchParams } from '@/features/scans/scan-query';
import { scanTargetValue } from '@/utils/targets';

interface Props {
  visible: boolean;
  onClose: () => void;
  project: Project;
}

function dayOf(iso: string): string {
  return iso.slice(0, 10);
}

function elapsedSeconds(scan: Scan, now: number): number | null {
  if (!scan.started_at) return scan.duration_seconds;
  const ran = (now - new Date(scan.started_at).getTime()) / 1000 - (scan.paused_seconds ?? 0);
  return Math.max(0, ran);
}

function etaLabel(previousSeconds: number | null | undefined, elapsed: number | null): string | null {
  if (previousSeconds == null || elapsed == null) return null;
  const remaining = previousSeconds - elapsed;
  if (remaining > 0) return `${formatDuration(remaining)} remaining`;
  return `previous run took ${formatDuration(previousSeconds)}`;
}

function plannedStages(scan: Scan, catalog: EngineCatalog['stages']) {
  return plannedFromScan(scan, catalog);
}

function stageLabel(scan: Scan, activities: ScanActivity[] | undefined, planned: number, done: number) {
  if (scan.status === 'pending') return 'Queued';
  const running = activities?.find((row) => row.status === 'running');
  if (running) return running.title || running.name;
  if (planned > 0 && done >= planned) return 'Publishing results';
  if (scan.status === 'running' && (planned === 0 || done > 0)) return 'Running';
  return 'Starting';
}

function RunningScanCard({
  scan,
  project,
  canScan,
  catalog,
  now,
  onOpen,
}: {
  scan: Scan;
  project: Project;
  canScan: boolean;
  catalog: EngineCatalog['stages'];
  now: number;
  onOpen: () => void;
}) {
  const queryClient = useQueryClient();
  const activities = useQuery({
    queryKey: ['scan-activities', scan.id, project.id],
    queryFn: () => scansApi.activities(scan.id, project.id),
  });
  const previous = useQuery({
    queryKey: ['scans', project.id, 'previous', scan.target_id, scan.id],
    queryFn: () =>
      scansApi.list({ projectId: project.id, targetId: scan.target_id, size: 6, includeFocused: true }),
  });
  const prior = previous.data?.items.find((row) => row.id !== scan.id && row.status === 'completed');
  const planned = plannedStages(scan, catalog);
  const done = planned.filter((stage) =>
    activities.data?.some((row) => row.name === stage.name && (row.status === 'success' || row.status === 'partial' || row.status === 'skipped')),
  ).length;
  const failed = activities.data?.filter((row) => row.status === 'failed').length ?? 0;
  const elapsed = elapsedSeconds(scan, now);
  const eta = scan.status === 'pending' ? null : etaLabel(prior?.duration_seconds, elapsed);
  const counts = [
    scan.subdomains_found ? `${formatCount(scan.subdomains_found)} hosts` : null,
    scan.http_assets_found ? `${formatCount(scan.http_assets_found)} web` : null,
    scan.endpoints_found ? `${formatCount(scan.endpoints_found)} endpoints` : null,
    scan.open_ports_found ? `${formatCount(scan.open_ports_found)} services` : null,
    scan.ips_found ? `${formatCount(scan.ips_found)} IPs` : null,
    scan.vulnerabilities_found ? `${formatCount(scan.vulnerabilities_found)} findings` : null,
    scan.secrets_found ? `${formatCount(scan.secrets_found)} secrets` : null,
  ].filter(Boolean);
  const cancel = useMutation({
    mutationFn: () => scansApi.cancel(scan.id, project.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['scans'] });
      toast.success('Scan cancelled');
    },
    onError: (e) => toast.error(e),
  });
  const pause = useMutation({
    mutationFn: () => (scan.status === 'paused' ? scansApi.resume(scan.id, project.id) : scansApi.pause(scan.id, project.id)),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['scans'] });
      toast.success(`Scan ${updated.status}`);
    },
    onError: (e) => toast.error(e),
  });

  return (
    <View style={{ gap: 6 }}>
      <ListRow
        title={scanTargetValue(scan)}
        subtitle={[
          scan.status === 'pending' && scan.queue_position != null ? `#${scan.queue_position} in queue` : null,
          elapsed != null ? formatDuration(elapsed) : null,
          eta,
          stageLabel(scan, activities.data, planned.length, done),
          planned.length ? `${done}/${planned.length} stages` : null,
          scan.engine_name,
          scan.context_name,
          counts.join(' · ') || null,
          failed ? `${failed} ${failed === 1 ? 'stage' : 'stages'} failed` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
        meta={<ScanStatusBadge status={scan.status} />}
        onPress={onOpen}
      />
      {canScan ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {scan.status === 'running' || scan.status === 'paused' ? (
            <Button
              title={scan.status === 'paused' ? 'Resume' : 'Pause'}
              variant="outline"
              size="sm"
              loading={pause.isPending}
              onPress={() => pause.mutate()}
            />
          ) : null}
          <Button title="Cancel" variant="outline" size="sm" loading={cancel.isPending} onPress={() => cancel.mutate()} />
        </View>
      ) : null}
    </View>
  );
}

export function ActivitySheet({ visible, onClose, project }: Props) {
  const canScan = useFeature('scans');
  const live = useLiveStore((s) => s.state === 'connected');
  const [pages, setPages] = useState(1);
  const [livePages, setLivePages] = useState(1);
  const [now, setNow] = useState(Date.now());
  const catalog = useQuery({
    queryKey: ['engine-catalog'],
    queryFn: enginesApi.catalog,
    enabled: visible,
    staleTime: 10 * 60_000,
  });
  useEffect(() => {
    if (!visible) return;
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [visible]);
  const running = useQuery({
    queryKey: ['scans', project.id, 'activity-live', livePages],
    queryFn: async () => {
      const chunks = [];
      for (let page = 1; page <= livePages; page += 1) {
        chunks.push(
          await scansApi.list({
            projectId: project.id,
            status: [...LIVE_SCAN_STATUSES],
            size: 50,
            page,
            includeFocused: true,
          }),
        );
      }
      return {
        items: chunks.flatMap((chunk) => chunk.items),
        total: chunks[0]?.total ?? 0,
        pages: chunks[0]?.pages ?? 1,
      };
    },
    enabled: visible,
    refetchInterval: visible && !live ? 10_000 : false,
  });
  const log = useQuery({
    queryKey: ['activity', project.id, pages],
    queryFn: async () => {
      const chunks = [];
      for (let page = 1; page <= pages; page += 1) {
        chunks.push(await activityApi.list(project.id, page, 20));
      }
      return {
        items: chunks.flatMap((c) => c.items),
        total: chunks[0]?.total ?? 0,
        pages: chunks[0]?.pages ?? 1,
      };
    },
    enabled: visible,
  });

  const groups = new Map<string, NonNullable<typeof log.data>['items']>();
  for (const item of log.data?.items ?? []) {
    const day = dayOf(item.timestamp);
    groups.set(day, [...(groups.get(day) ?? []), item]);
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Activity">
      <Text variant="label">Running scans</Text>
      {running.data?.items.length ? (
        running.data.items.map((scan) => (
          <RunningScanCard
            key={scan.id}
            scan={scan}
            project={project}
            canScan={canScan}
            catalog={catalog.data?.stages ?? []}
            now={now}
            onOpen={() => {
              onClose();
              router.push(`/scan/${scan.id}`);
            }}
          />
        ))
      ) : (
        <Text tone="muted">No scans are running.</Text>
      )}
      {(running.data?.total ?? 0) > (running.data?.items.length ?? 0) ? (
        <Button
          title={`${(running.data?.total ?? 0) - (running.data?.items.length ?? 0)} more running`}
          variant="outline"
          size="sm"
          loading={running.isFetching}
          onPress={() => setLivePages((n) => n + 1)}
        />
      ) : null}

      <Text variant="label">Log</Text>
      {[...groups.entries()].map(([day, items]) => (
        <View key={day} style={{ gap: 4 }}>
          <Text variant="caption" tone="muted">
            {day} · {items.length} events
          </Text>
          {items.map((item) => (
            <View key={item.id} style={{ gap: 4 }}>
              <ListRow
                title={item.title}
                subtitle={item.description ?? item.event_type}
                meta={
                  <Text variant="caption" tone="muted">
                    {timeAgo(item.timestamp)}
                  </Text>
                }
                onPress={() => {
                  if (item.scan_id) {
                    onClose();
                    router.push(`/scan/${item.scan_id}`);
                    return;
                  }
                  if (item.target_id) {
                    onClose();
                    router.push(`/target/${item.target_id}`);
                  }
                }}
              />
              {canScan && item.target_id && (item.event_type === 'scan.failed' || item.event_type === 'scan.cancelled') ? (
                <Button
                  title="Rescan"
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    onClose();
                    if (item.scan_id) {
                      void scansApi
                        .get(item.scan_id, project.id)
                        .then((scan) => {
                          router.push({ pathname: '/scan/new', params: rerunLaunchParams(scan) });
                        })
                        .catch(() => {
                          router.push({ pathname: '/scan/new', params: { targetId: item.target_id! } });
                        });
                      return;
                    }
                    router.push({ pathname: '/scan/new', params: { targetId: item.target_id! } });
                  }}
                />
              ) : null}
            </View>
          ))}
        </View>
      ))}
      {!log.data?.items.length ? <Text tone="muted">No activity yet.</Text> : null}
      {(log.data?.pages ?? 1) > pages ? (
        <Button title="Load more" variant="outline" size="sm" onPress={() => setPages((n) => n + 1)} />
      ) : null}
    </Sheet>
  );
}
