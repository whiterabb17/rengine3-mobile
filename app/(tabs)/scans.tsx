import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { enginesApi, scanTagsApi, scansApi } from '@/api/resources';
import { Fab } from '@/components/Fab';
import { PagedList } from '@/components/PagedList';
import { ProjectGate } from '@/components/ProjectGate';
import { ScanStatusBadge } from '@/components/ScanStatusBadge';
import { Button, Chip, ListRow, Screen, SearchBar, Sheet, StatCard, Tabs, Text, toast } from '@/components/ui';
import { scanRescanBody } from '@/features/results/rescan';
import { FocusedRescanSheet } from '@/features/scans/FocusedRescanSheet';
import { ScanBrief } from '@/features/scans/ScanBrief';
import { compareCurrentReason, compareEligibility } from '@/features/compare/query';
import { parseScanQuery, rerunLaunchParams, toggleScanQueryToken } from '@/features/scans/scan-query';
import { usePagedQuery } from '@/hooks/usePagedQuery';
import { useLiveStore } from '@/live/events';
import { useFeature } from '@/store/useSessionStore';
import { useColors } from '@/theme/ThemeProvider';
import type { Project, Scan, ScanStatus } from '@/types/api';
import { LIVE_SCAN_STATUSES } from '@/types/api';
import { useRecentsStore } from '@/store/useRecentsStore';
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
  const [query, setQuery] = useState('');
  const [views, setViews] = useState<string[]>([]);
  const [latest, setLatest] = useState(false);
  const [range, setRange] = useState<'all' | '24h' | '7d' | '14d' | '30d'>('all');
  const [sortBy, setSortBy] = useState<'started' | 'duration' | 'status' | 'subdomains' | 'vulnerabilities'>('started');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Map<string, Scan>>(new Map());
  const [actions, setActions] = useState<Scan | null>(null);
  const [tagOpen, setTagOpen] = useState(false);
  const [tagName, setTagName] = useState('');
  const [rescan, setRescan] = useState<Scan | null>(null);
  const [brief, setBrief] = useState<Scan | null>(null);
  const c = useColors();
  const canScan = useFeature('scans');
  const canDelete = useFeature('delete');
  const canTag = useFeature('targets');
  const live = useLiveStore((s) => s.state === 'connected');
  const queryClient = useQueryClient();
  const rememberScan = useRecentsStore((s) => s.rememberScan);
  const parsed = useMemo(() => parseScanQuery(query), [query]);

  const stats = useQuery({
    queryKey: ['scans', 'stats', project.id],
    queryFn: () => scansApi.stats(project.id),
  });
  const daily = useQuery({
    queryKey: ['scans', 'daily', project.id],
    queryFn: () => scansApi.daily(project.id, 14),
  });
  const tags = useQuery({
    queryKey: ['scan-tags', project.id],
    queryFn: () => scanTagsApi.list(project.id),
  });
  const engines = useQuery({
    queryKey: ['engines', project.id],
    queryFn: () => enginesApi.list(project.id),
  });
  useEffect(() => {
    void AsyncStorage.getItem(`scan-views:${project.id}`).then((raw) => {
      if (!raw) return;
      try {
        setViews(JSON.parse(raw) as string[]);
      } catch {
        setViews([]);
      }
    });
  }, [project.id]);
  const saveView = () => {
    const next = [query.trim(), ...views.filter((v) => v !== query.trim())].filter(Boolean).slice(0, 8);
    setViews(next);
    void AsyncStorage.setItem(`scan-views:${project.id}`, JSON.stringify(next));
  };
  const startedFrom =
    range === 'all' ? null : new Date(Date.now() - { '24h': 1, '7d': 7, '14d': 14, '30d': 30 }[range] * 86_400_000).toISOString();
  const list = usePagedQuery(
    ['scans', project.id, filter, query, latest, range, sortBy, sortDir],
    (page) =>
      scansApi.list({
        projectId: project.id,
        status: parsed.statuses.length ? parsed.statuses : FILTERS[filter],
        engine: parsed.engines,
        tag: parsed.tags,
        search: parsed.search,
        severity: parsed.severities,
        short: parsed.flags.partial ?? null,
        added: parsed.flags.added ?? null,
        latest,
        sortBy,
        sortDir,
        startedFrom,
        page,
      }),
    !parsed.error,
  );

  const by = stats.data?.by_status;
  const tabs = [
    { key: 'all', label: 'All', count: stats.data?.total },
    { key: 'live', label: 'Live', count: by ? by.pending + by.running + by.paused : undefined },
    { key: 'completed', label: 'Completed', count: by?.completed },
    { key: 'failed', label: 'Failed', count: by ? by.failed + by.cancelled : undefined },
  ] as const;

  const refresh = () => {
    void list.refetch();
    void stats.refetch();
    void daily.refetch();
  };

  const control = useMutation({
    mutationFn: async (action: 'pause' | 'resume' | 'cancel' | 'delete' | 'cancel-all') => {
      if (action === 'cancel-all') return scansApi.cancelAll(project.id);
      const ids = actions ? [actions.id] : [...selected.keys()];
      for (const id of ids) {
        if (action === 'delete') await scansApi.remove(id, project.id);
        else await scansApi[action](id, project.id);
      }
    },
    onSuccess: () => {
      setActions(null);
      setSelected(new Map());
      void queryClient.invalidateQueries({ queryKey: ['scans'] });
      toast.success('Updated');
    },
    onError: (e) => toast.error(e),
  });

  const assign = useMutation({
    mutationFn: () =>
      scanTagsApi.assign(project.id, actions ? [actions.id] : [...selected.keys()], tagName ? [tagName] : []),
    onSuccess: () => {
      setTagOpen(false);
      setTagName('');
      void queryClient.invalidateQueries({ queryKey: ['scans'] });
      toast.success('Tags updated');
    },
    onError: (e) => toast.error(e),
  });

  const removeTag = useMutation({
    mutationFn: () =>
      scanTagsApi.assign(project.id, actions ? [actions.id] : [...selected.keys()], [], tagName ? [tagName] : []),
    onSuccess: () => {
      setTagOpen(false);
      setTagName('');
      void queryClient.invalidateQueries({ queryKey: ['scans'] });
      toast.success('Tag removed');
    },
    onError: (e) => toast.error(e),
  });

  const toggle = (scan: Scan) =>
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(scan.id)) next.delete(scan.id);
      else next.set(scan.id, scan);
      return next;
    });

  return (
    <Screen>
      <PagedList<Scan>
        {...list}
        refetch={refresh}
        fetchNextPage={() => void list.fetchNextPage()}
        keyOf={(s) => s.id}
        header={
          <>
            <View style={styles.stats}>
              <StatCard label="Runs" value={daily.data?.window.runs ?? stats.data?.total ?? 0} />
              <StatCard label="Failed" value={daily.data?.window.failed ?? by?.failed ?? 0} />
              <StatCard label="Critical" value={daily.data?.window.critical ?? 0} />
            </View>
            {daily.data?.days.length ? (
              <View style={styles.bars}>
                {daily.data.days.map((d) => (
                  <View key={d.day} style={[styles.bar, { height: 8 + Math.min(40, d.runs * 4), backgroundColor: c.primary }]} />
                ))}
              </View>
            ) : null}
            <SearchBar
              value={query}
              onChange={setQuery}
              placeholder="status:running engine:full tag:prod"
              mono
            />
            {parsed.error ? (
              <Text variant="caption" tone="destructive">
                {parsed.error}
              </Text>
            ) : null}
            <View style={styles.row}>
              {(engines.data ?? []).map((engine) => (
                <Chip
                  key={engine.id}
                  label={engine.name}
                  selected={parsed.engines.includes(engine.name)}
                  onPress={() => setQuery((q) => toggleScanQueryToken(q, 'engine', engine.name))}
                />
              ))}
              {(tags.data ?? []).map((tag) => (
                <Chip
                  key={tag.id}
                  label={tag.name}
                  selected={parsed.tags.includes(tag.name)}
                  onPress={() => setQuery((q) => toggleScanQueryToken(q, 'tag', tag.name))}
                />
              ))}
            </View>
            {query.trim() ? (
              <Button title="Save this view" size="sm" variant="ghost" onPress={saveView} />
            ) : null}
            {views.length ? (
              <View style={styles.row}>
                {views.map((view) => (
                  <View key={view} style={styles.row}>
                    <Chip label={view} mono selected={query === view} onPress={() => setQuery(view)} />
                    <Button
                      title="Delete"
                      size="sm"
                      variant="ghost"
                      onPress={() => {
                        const next = views.filter((v) => v !== view);
                        setViews(next);
                        void AsyncStorage.setItem(`scan-views:${project.id}`, JSON.stringify(next));
                      }}
                    />
                  </View>
                ))}
              </View>
            ) : null}
            <Tabs items={tabs} value={filter} onChange={setFilter} />
            <View style={styles.row}>
              {(['all', '24h', '7d', '14d', '30d'] as const).map((key) => (
                <Chip key={key} label={key === 'all' ? 'Any time' : key} selected={range === key} onPress={() => setRange(key)} />
              ))}
            </View>
            <View style={styles.row}>
              {(
                [
                  ['started', 'Started'],
                  ['duration', 'Duration'],
                  ['status', 'Status'],
                  ['subdomains', 'Hosts'],
                  ['vulnerabilities', 'Findings'],
                ] as const
              ).map(([key, label]) => (
                <Chip
                  key={key}
                  label={sortBy === key ? `${label} ${sortDir}` : label}
                  selected={sortBy === key}
                  onPress={() => {
                    if (sortBy === key) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
                    else {
                      setSortBy(key);
                      setSortDir('desc');
                    }
                  }}
                />
              ))}
            </View>
            <View style={styles.row}>
              <Chip label="Latest per target" selected={latest} onPress={() => setLatest((v) => !v)} />
              {canScan ? (
                <Button
                  title="Cancel all"
                  size="sm"
                  variant="outline"
                  onPress={() =>
                    Alert.alert('Cancel unfinished scans?', undefined, [
                      { text: 'Keep', style: 'cancel' },
                      { text: 'Cancel all', style: 'destructive', onPress: () => control.mutate('cancel-all') },
                    ])
                  }
                />
              ) : null}
              <Button
                title={selecting ? 'Done' : 'Select'}
                size="sm"
                variant={selecting ? 'default' : 'outline'}
                onPress={() => {
                  if (selecting) {
                    setSelecting(false);
                    setSelected(new Map());
                    return;
                  }
                  setSelecting(true);
                }}
              />
              {selecting && list.items.length ? (
                <Button
                  title="Select all"
                  size="sm"
                  variant="ghost"
                  onPress={() => setSelected(new Map(list.items.map((s) => [s.id, s])))}
                />
              ) : null}
            </View>
            {selected.size ? (
              <View style={styles.row}>
                <Text variant="caption">{selected.size} selected</Text>
                {canScan ? <Button title="Cancel" size="sm" variant="outline" onPress={() => control.mutate('cancel')} /> : null}
                {canScan ? (
                  <Button
                    title="Rescan"
                    size="sm"
                    variant="outline"
                    onPress={() =>
                      router.push({
                        pathname: '/scan/new',
                        params: { targetIds: [...selected.values()].map((s) => s.target_id).join(',') },
                      })
                    }
                  />
                ) : null}
                {canTag ? <Button title="Tag" size="sm" variant="outline" onPress={() => setTagOpen(true)} /> : null}
                {selected.size === 2 ? (
                  <Button
                    title="Compare"
                    size="sm"
                    variant="outline"
                    onPress={() => {
                      const pair = compareEligibility([...selected.values()]);
                      if (!pair.ok || !pair.current || !pair.baseline) {
                        toast.show(pair.reason);
                        return;
                      }
                      router.push({
                        pathname: '/scan/compare',
                        params: { current: pair.current.id, baseline: pair.baseline.id, projectId: project.id },
                      });
                    }}
                  />
                ) : null}
                {canDelete ? (
                  <Button
                    title="Delete"
                    size="sm"
                    variant="destructive"
                    onPress={() =>
                      Alert.alert('Delete selected scans?', 'Results from these runs will be removed.', [
                        { text: 'Keep', style: 'cancel' },
                        { text: 'Delete', style: 'destructive', onPress: () => control.mutate('delete') },
                      ])
                    }
                  />
                ) : null}
                <Button
                  title="Clear"
                  size="sm"
                  variant="ghost"
                  onPress={() => {
                    setSelected(new Map());
                    setSelecting(false);
                  }}
                />
              </View>
            ) : null}
            {!live ? (
              <Text variant="caption" tone="muted">
                Live updates are off; pull to refresh.
              </Text>
            ) : null}
          </>
        }
        emptyTitle="No scans"
        emptyDescription={filter === 'all' ? 'Start a scan on a target to see it here.' : undefined}
        renderItem={(s) => (
          <ScanRow
            scan={s}
            selected={selected.has(s.id)}
            onPress={() => {
              if (selecting || selected.size) {
                toggle(s);
                return;
              }
              rememberScan({ id: s.id, value: scanTargetValue(s) });
              router.push(`/scan/${s.id}`);
            }}
            onLongPress={() => setActions(s)}
          />
        )}
      />
      {canScan ? <Fab label="Start scan" onPress={() => router.push('/scan/new')} /> : null}

      <Sheet visible={!!actions} onClose={() => setActions(null)} title={actions ? scanTargetValue(actions) : ''}>
        {actions ? (
          <>
            <ListRow title="Open" onPress={() => { const id = actions.id; setActions(null); router.push(`/scan/${id}`); }} />
            <ListRow
              title="Select"
              onPress={() => {
                const scan = actions;
                setActions(null);
                setSelecting(true);
                toggle(scan);
              }}
            />
            <ListRow
              title="Brief"
              onPress={() => {
                setBrief(actions);
                setActions(null);
              }}
            />
            <ListRow
              title="Compare"
              onPress={() => {
                const scan = actions;
                setActions(null);
                const reason = compareCurrentReason(scan);
                if (reason) {
                  toast.show(reason);
                  return;
                }
                router.push({ pathname: '/scan/compare', params: { current: scan.id, projectId: project.id } });
              }}
            />
            {canScan && LIVE_SCAN_STATUSES.includes(actions.status) ? (
              <>
                {actions.status === 'paused' ? (
                  <ListRow title="Resume" onPress={() => control.mutate('resume')} />
                ) : actions.status === 'running' ? (
                  <ListRow title="Pause" onPress={() => control.mutate('pause')} />
                ) : null}
                <ListRow title="Cancel" onPress={() => control.mutate('cancel')} />
              </>
            ) : null}
            {canScan && !LIVE_SCAN_STATUSES.includes(actions.status) ? (
              <ListRow
                title="Rescan"
                onPress={() => {
                  const params = rerunLaunchParams(actions);
                  setActions(null);
                  router.push({ pathname: '/scan/new', params });
                }}
              />
            ) : null}
            {canScan && !LIVE_SCAN_STATUSES.includes(actions.status) ? (
              <ListRow
                title="Focused rescan"
                onPress={() => {
                  setRescan(actions);
                  setActions(null);
                }}
              />
            ) : null}
            {canTag ? <ListRow title="Assign tags" onPress={() => setTagOpen(true)} /> : null}
            {canDelete ? (
              <ListRow
                title="Delete"
                onPress={() =>
                  Alert.alert('Delete this scan?', 'Results from this run will be removed.', [
                    { text: 'Keep', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => control.mutate('delete') },
                  ])
                }
              />
            ) : null}
          </>
        ) : null}
      </Sheet>

      <Sheet visible={tagOpen} onClose={() => setTagOpen(false)} title="Scan tags">
        {(tags.data ?? []).map((t) => (
          <Chip key={t.id} label={`${t.name} · ${t.scan_count}`} selected={tagName === t.name} onPress={() => setTagName(t.name)} />
        ))}
        <SearchBar value={tagName} onChange={setTagName} placeholder="Tag name" />
        <Button title="Assign" loading={assign.isPending} onPress={() => assign.mutate()} />
        <Button
          title="Remove tag"
          variant="outline"
          loading={assign.isPending}
          onPress={() => removeTag.mutate()}
        />
      </Sheet>

      <Sheet visible={!!brief} onClose={() => setBrief(null)} title={brief ? `${scanTargetValue(brief)} brief` : 'Scan brief'}>
        {brief ? <ScanBrief scan={brief} project={project} /> : null}
      </Sheet>

      {rescan ? (
        <FocusedRescanSheet
          visible
          onClose={() => setRescan(null)}
          projectId={project.id}
          body={scanRescanBody(rescan.id, 'web_assets', {
            context_id: rescan.context_id,
            intensity: rescan.execution_config?.intensity,
          })}
        />
      ) : null}
    </Screen>
  );
}

function ScanRow({
  scan,
  selected,
  onPress,
  onLongPress,
}: {
  scan: Scan;
  selected?: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const f = scan.findings;
  return (
    <ListRow
      mono
      selected={selected}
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
          {(scan.tags ?? []).map((t) => (
            <Text key={t.id} variant="caption" tone="muted">
              {t.name}
            </Text>
          ))}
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
      onPress={onPress}
      onLongPress={onLongPress}
    />
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 48 },
  bar: { flex: 1, borderRadius: 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
});
