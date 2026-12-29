import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Pause, Play, Square } from 'lucide-react-native';
import { compareApi, dimensionApi, enginesApi, scanTagsApi, scansApi } from '@/api/resources';
import { AuthedImage } from '@/components/AuthedImage';
import { ImageViewer } from '@/components/ImageViewer';
import { ProjectGate } from '@/components/ProjectGate';
import { ScanStatusBadge } from '@/components/ScanStatusBadge';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  SearchBar,
  Sheet,
  SkeletonList,
  StatCard,
  Tabs,
  Text,
  toast,
} from '@/components/ui';
import { DIMENSIONS, DIMENSION_SPECS, isDimension, type Dimension } from '@/config/surface';
import { ResultExplorer } from '@/features/results/ResultExplorer';
import { useLiveStore } from '@/live/events';
import { hasFeature, useFeature, useSessionStore } from '@/store/useSessionStore';
import { useColors } from '@/theme/ThemeProvider';
import { BUNDLE } from '@/api/exports';
import { CreateExportSheet } from '@/features/exports/CreateExportSheet';
import { compareDetailReason } from '@/features/compare/query';
import { scanRescanBody } from '@/features/results/rescan';
import { FocusedRescanSheet } from '@/features/scans/FocusedRescanSheet';
import { ScanOverview } from '@/features/scans/ScanOverview';
import { filterToken } from '@/features/results/query';
import { rerunLaunchParams } from '@/features/scans/scan-query';
import { dimensionOn, webAssetsOn } from '@/features/scans/planned';
import { StageCommands } from '@/features/scans/StageCommands';
import { useRecentsStore } from '@/store/useRecentsStore';
import {
  LIVE_SCAN_STATUSES,
  type Project,
  type Scan,
  type ScanActivity,
  type ScanEvent,
} from '@/types/api';
import { formatBytes, formatCount, formatDateTime, formatDuration, timeAgo, titleCase } from '@/utils/format';
import { openExternalUrl } from '@/utils/links';
import { scanTargetValue } from '@/utils/targets';

const OPEN_ACCESS = new Set(['listable', 'readable']);
const ACCESS_LABELS: Record<string, string> = {
  listable: 'Listable',
  readable: 'Readable',
  protected: 'Protected',
  missing: 'Not found',
};
const ACCESS_ORDER = ['listable', 'readable', 'protected', 'missing'] as const;
const PROVIDER_LABELS: Record<string, string> = {
  aws_s3: 'AWS S3',
  gcs: 'Google Cloud Storage',
  azure_blob: 'Azure Blob',
  firebase_rtdb: 'Firebase',
  do_spaces: 'DigitalOcean Spaces',
  r2: 'Cloudflare R2',
};
const SOURCE_LABELS: Record<string, string> = {
  referenced: 'Referenced',
  hostname: 'Named after a hostname',
  guessed: 'Guessed',
};
const STATE_LABELS: Record<string, string> = {
  open: 'Open',
  confirmed: 'Confirmed',
  ignored: 'Ignored',
};

const CORE_VIEWS = [
  { key: 'summary', label: 'Summary' },
  { key: 'overview', label: 'Overview' },
  { key: 'stages', label: 'Stages' },
  { key: 'live', label: 'Live' },
  { key: 'exposures', label: 'Exposures' },
] as const;

type CoreView = (typeof CORE_VIEWS)[number]['key'];
type ExtraView = 'cloud' | 'correlation';
type View_ = CoreView | ExtraView | Dimension;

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

function sourceIpLabel(scan: Scan): string | null {
  const check = [...(scan.source_ip?.checks ?? [])].reverse().find((c) => c.ipv4 || c.ipv6);
  if (!check) return scan.source_ip?.state === 'off' ? 'Source IP off' : null;
  return `Source IP ${check.ipv4 ?? check.ipv6}${check.proxied ? ' · proxied' : ''}`;
}

function ScanDetail({ project }: { project: Project }) {
  const c = useColors();
  const { id, view: askedView, q: askedQuery, mode: askedMode } = useLocalSearchParams<{
    id: string;
    view?: string;
    q?: string;
    mode?: string;
  }>();
  const queryClient = useQueryClient();
  const [view, setView] = useState<View_>('summary');
  const [stage, setStage] = useState<ScanActivity | null>(null);
  const [exporting, setExporting] = useState(false);
  const [rescan, setRescan] = useState(false);
  const [dimensionQuery, setDimensionQuery] = useState('');
  const [tagOpen, setTagOpen] = useState(false);
  const [tagName, setTagName] = useState('');
  const [interestOffset, setInterestOffset] = useState(0);
  const [interestRows, setInterestRows] = useState<import('@/types/api').InterestRow[]>([]);
  const [interestDetail, setInterestDetail] = useState<import('@/types/api').InterestRow | null>(null);
  const [shot, setShot] = useState<{ path: string; title: string } | null>(null);
  const [openHub, setOpenHub] = useState<string | null>(null);
  const [interestBand, setInterestBand] = useState('all');
  const [interestKinds, setInterestKinds] = useState<string[]>([]);
  const [interestSources, setInterestSources] = useState<string[]>([]);
  const [interestQuery, setInterestQuery] = useState('');
  const [interestSort, setInterestSort] = useState<'score' | 'host'>('score');
  const [cloudFilter, setCloudFilter] = useState('all');
  const [correlationKinds, setCorrelationKinds] = useState<string[] | null>(null);
  const [hideCommon, setHideCommon] = useState(true);
  const [hidePlatform, setHidePlatform] = useState(true);
  const [correlationSearch, setCorrelationSearch] = useState('');
  const rememberScan = useRecentsStore((s) => s.rememberScan);
  const tags = useQuery({
    queryKey: ['scan-tags', project.id],
    queryFn: () => scanTagsApi.list(project.id),
    enabled: tagOpen,
  });
  const assign = useMutation({
    mutationFn: (add: string[]) => scanTagsApi.assign(project.id, [id], add),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['scan', id, project.id] });
      toast.success('Tags updated');
    },
    onError: (e) => toast.error(e),
  });
  const canReport = useFeature('reporting');
  const canScan = useFeature('scans');
  const canTag = useFeature('targets');
  const user = useSessionStore((s) => s.user);
  const streaming = useLiveStore((s) => s.state === 'connected');
  const events = useLiveStore((s) => s.scanEvents[id] ?? NO_EVENTS);
  const visibleCounts = COUNTS.filter(({ dimension }) => {
    const feature = DIMENSION_SPECS[dimension].feature;
    return !feature || hasFeature(user, feature);
  });
  const dimensionTabs = DIMENSIONS.filter((d) => {
    const feature = DIMENSION_SPECS[d].feature;
    return !feature || hasFeature(user, feature);
  }).map((d) => ({ key: d, label: DIMENSION_SPECS[d].label }));
  const tabs = [
    ...CORE_VIEWS,
    ...dimensionTabs,
    { key: 'cloud' as const, label: 'Cloud storage' },
    { key: 'correlation' as const, label: 'Correlation' },
  ];

  const catalog = useQuery({
    queryKey: ['engine-catalog'],
    queryFn: enginesApi.catalog,
  });
  const scan = useQuery({
    queryKey: ['scan', id, project.id],
    queryFn: () => scansApi.get(id, project.id),
    refetchInterval: (q) =>
      !streaming && q.state.data && LIVE_SCAN_STATUSES.includes(q.state.data.status) ? 10_000 : false,
  });
  const activities = useQuery({
    queryKey: ['scan-activities', id, project.id],
    queryFn: () => scansApi.activities(id, project.id),
    refetchInterval: () =>
      !streaming && scan.data && LIVE_SCAN_STATUSES.includes(scan.data.status) ? 10_000 : false,
  });
  const scope = { projectId: project.id, scanId: id };
  const interestCatalog = useQuery({
    queryKey: ['interest-catalog'],
    queryFn: dimensionApi.interestCatalog,
    enabled: view === 'exposures',
    staleTime: 10 * 60_000,
  });
  const exposures = useQuery({
    queryKey: [
      'scan-interest',
      id,
      interestOffset,
      interestBand,
      interestKinds,
      interestSources,
      interestQuery,
      interestSort,
    ],
    queryFn: () =>
      dimensionApi.interestScan(id, {
        limit: 50,
        offset: interestOffset,
        bands: interestBand === 'all' ? [] : [interestBand],
        kinds: interestKinds,
        sources: interestSources,
        q: interestQuery.trim().slice(0, 200) || null,
        sort: interestSort,
        order: interestSort === 'host' ? 'asc' : 'desc',
      }),
    enabled: view === 'exposures' && !!scan.data && webAssetsOn(scan.data, catalog.data?.stages ?? []),
  });
  useEffect(() => {
    if (!exposures.data) return;
    setInterestRows((prev) => {
      if (interestOffset === 0) return exposures.data.rows;
      const seen = new Set(prev.map((row) => row.subdomain_id));
      return [...prev, ...exposures.data.rows.filter((row) => !seen.has(row.subdomain_id))];
    });
  }, [exposures.data, interestOffset]);
  useEffect(() => {
    if (scan.data) rememberScan({ id: scan.data.id, value: scanTargetValue(scan.data) });
  }, [scan.data, rememberScan]);
  useEffect(() => {
    if (view !== 'exposures') {
      setInterestOffset(0);
      setInterestRows([]);
    }
  }, [view]);
  useEffect(() => {
    setInterestOffset(0);
    setInterestRows([]);
  }, [interestBand, interestKinds, interestSources, interestQuery, interestSort]);
  useEffect(() => {
    if (askedView && (isDimension(askedView) || askedView === 'overview' || askedView === 'exposures')) {
      setView(askedView as View_);
    }
    if (askedQuery) setDimensionQuery(askedQuery);
  }, [askedView, askedQuery]);
  const cloud = useQuery({
    queryKey: ['scan-cloud', id, project.id],
    queryFn: () => dimensionApi.cloudStorage(scope),
    enabled: view === 'cloud',
  });
  const correlation = useQuery({
    queryKey: ['scan-correlation', id, project.id],
    queryFn: () => dimensionApi.correlationGraph(scope),
    enabled: view === 'correlation' && !!scan.data && webAssetsOn(scan.data, catalog.data?.stages ?? []),
  });
  useEffect(() => {
    if (!correlation.data || correlationKinds) return;
    setCorrelationKinds(correlation.data.kinds.filter((kind) => kind.default !== false).map((kind) => kind.key));
  }, [correlation.data, correlationKinds]);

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
  const dimensionView = isDimension(view);

  const header = s ? (
    <Card>
      <View style={styles.headRow}>
        <ScanStatusBadge status={s.status} />
        {s.scope === 'focused' ? <Badge label="Focused" tone="outline" /> : null}
        {s.is_first_scan ? <Badge label="First run" tone="outline" /> : null}
        {s.status === 'running' && streaming ? <Badge label="Live" tone="info" /> : null}
        {s.status === 'pending' && s.queue_position != null ? (
          <Badge label={`#${s.queue_position} in queue`} tone="outline" />
        ) : null}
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
        {sourceIpLabel(s) ? ` · ${sourceIpLabel(s)}` : ''}
      </Text>
      <View style={styles.headRow}>
        {(s.tags ?? []).map((t) => (
          <Chip
            key={t.id}
            label={t.name}
            selected
            onRemove={
              canTag
                ? () =>
                    void scanTagsApi.assign(project.id, [s.id], [], [t.name]).then(() => {
                      void queryClient.invalidateQueries({ queryKey: ['scan', id, project.id] });
                      toast.success('Tags updated');
                    })
                : undefined
            }
          />
        ))}
        {canTag ? <Button title="Edit tags" size="sm" variant="ghost" onPress={() => setTagOpen(true)} /> : null}
      </View>
      {s.error ? <Text tone="destructive">{s.error}</Text> : null}
      <View style={styles.actions}>
        <Button
          title="Open target"
          size="sm"
          variant="outline"
          onPress={() => router.push(`/target/${s.target_id}`)}
        />
        <Button
          title="Compare with earlier run"
          size="sm"
          variant="outline"
          onPress={() => {
            void (async () => {
              try {
                const runs = await queryClient.fetchQuery({
                  queryKey: ['compare', 'comparable', project.id, s.id],
                  queryFn: () => compareApi.comparable(s.id, project.id),
                  staleTime: 0,
                });
                const reason = compareDetailReason(s, runs);
                if (reason) {
                  toast.show(reason);
                  return;
                }
                router.push({ pathname: '/scan/compare', params: { current: s.id, projectId: project.id } });
              } catch (e) {
                toast.error(e);
              }
            })();
          }}
        />
        {canScan ? (
          <Button
            title="Rescan"
            size="sm"
            variant="outline"
            onPress={() => router.push({ pathname: '/scan/new', params: rerunLaunchParams(s) })}
          />
        ) : null}
        {canScan ? (
          <Button title="Focused rescan" size="sm" variant="outline" onPress={() => setRescan(true)} />
        ) : null}
        {canReport && s.status === 'completed' ? (
          <Button title="Export" size="sm" variant="outline" onPress={() => setExporting(true)} />
        ) : null}
      </View>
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
  ) : (
    <SkeletonList rows={4} height={80} />
  );

  const extras = s ? (
    <>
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
      <FocusedRescanSheet
        visible={rescan}
        onClose={() => setRescan(false)}
        projectId={project.id}
        body={scanRescanBody(s.id, 'web_assets', {
          context_id: s.context_id,
          intensity: s.execution_config?.intensity,
        })}
      />
      <Sheet visible={tagOpen} onClose={() => setTagOpen(false)} title="Scan tags">
        {(tags.data ?? []).map((t) => (
          <Chip
            key={t.id}
            label={`${t.name} · ${t.scan_count}`}
            selected={(s.tags ?? []).some((tag) => tag.name === t.name)}
            onPress={() =>
              (s.tags ?? []).some((tag) => tag.name === t.name)
                ? scanTagsApi.assign(project.id, [s.id], [], [t.name]).then(() => {
                    void queryClient.invalidateQueries({ queryKey: ['scan', id, project.id] });
                    toast.success('Tags updated');
                  })
                : assign.mutate([t.name])
            }
          />
        ))}
        <SearchBar value={tagName} onChange={setTagName} placeholder="Tag name" />
        <Button
          title="Assign"
          loading={assign.isPending}
          onPress={() => {
            if (tagName.trim()) assign.mutate([tagName.trim()]);
          }}
        />
      </Sheet>
    </>
  ) : null;

  if (dimensionView && s) {
    return (
      <Screen>
        <Stack.Screen options={{ title: scanTargetValue(s) }} />
        {header}
        <Tabs
          items={tabs}
          value={view}
          onChange={(next) => {
            setDimensionQuery('');
            setView(next);
          }}
        />
        {catalog.isLoading && DIMENSION_SPECS[view].countKeys.every((key) => (s[key] ?? 0) === 0) ? (
          <SkeletonList rows={4} />
        ) : catalog.error && !dimensionOn(s, view, catalog.data?.stages ?? []) ? (
          <ErrorState error={catalog.error} onRetry={catalog.refetch} />
        ) : !dimensionOn(s, view, catalog.data?.stages ?? []) ? (
          <EmptyState title="Not scanned" description={`This run did not scan ${DIMENSION_SPECS[view].label.toLowerCase()}.`} />
        ) : (
          <ResultExplorer
            key={`${view}:${dimensionQuery}:${askedMode ?? ''}`}
            project={project}
            dimension={view}
            scanId={s.id}
            initialQuery={dimensionQuery}
            initialView={view === 'endpoints' && askedMode === 'tree' ? 'tree' : undefined}
            census={s.scope === 'full'}
            embedded
          />
        )}
        {extras}
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      refreshing={scan.isRefetching}
      onRefresh={() => {
        void scan.refetch();
        void activities.refetch();
        void queryClient.invalidateQueries({ queryKey: ['scan-insights', id] });
        void queryClient.invalidateQueries({ queryKey: ['scan-vuln-overview', id] });
        void queryClient.invalidateQueries({ queryKey: ['scan-structure', id] });
        void queryClient.invalidateQueries({ queryKey: ['scan-exposure', id] });
        void queryClient.invalidateQueries({ queryKey: ['scan-hosting', id] });
        void queryClient.invalidateQueries({ queryKey: ['scan-hygiene', id] });
        void queryClient.invalidateQueries({ queryKey: ['scan-posture', id] });
        void queryClient.invalidateQueries({ queryKey: ['scan-origins', id] });
        void queryClient.invalidateQueries({ queryKey: ['scan-interest', id] });
        void queryClient.invalidateQueries({ queryKey: ['scan-cloud', id] });
        void queryClient.invalidateQueries({ queryKey: ['scan-correlation', id] });
      }}
    >
      <Stack.Screen options={{ title: s ? scanTargetValue(s) : 'Scan' }} />
      {header}
      {s ? <Tabs items={tabs} value={view} onChange={setView} /> : null}

      {s && view === 'summary' ? (
        <View style={styles.grid}>
          {visibleCounts.map(({ key, dimension }) => (
            <StatCard
              key={key}
              label={DIMENSION_SPECS[dimension].label}
              value={s[key] as number}
              onPress={() => setView(dimension)}
            />
          ))}
          {s.findings ? (
            <StatCard
              label="Critical and high"
              value={s.findings.critical + s.findings.high}
              accent={s.findings.critical ? c.severity.critical.ink : c.severity.high.ink}
              hint={`${s.findings.medium} medium`}
              onPress={() => setView('vulnerabilities')}
            />
          ) : null}
        </View>
      ) : null}

      {s && view === 'overview' ? (
        <ScanOverview
          scan={s}
          project={project}
          onOpen={(dimension, query) => {
            setDimensionQuery(query ?? '');
            setView(dimension);
          }}
        />
      ) : null}

      {s && view === 'stages' ? (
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

      {s && view === 'live' ? (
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

      {s && view === 'exposures' ? (
        catalog.isLoading && !(s.subdomains_found || s.http_assets_found) ? (
          <SkeletonList rows={4} />
        ) : catalog.error && !webAssetsOn(s, catalog.data?.stages ?? []) ? (
          <ErrorState error={catalog.error} onRetry={catalog.refetch} />
        ) : !webAssetsOn(s, catalog.data?.stages ?? []) ? (
          <EmptyState title="Not scanned" description="This run did not scan web assets." />
        ) : exposures.isLoading && !interestRows.length ? (
          <SkeletonList rows={4} />
        ) : exposures.error ? (
          <ErrorState error={exposures.error} onRetry={exposures.refetch} />
        ) : (
          <>
            <SearchBar
              value={interestQuery}
              onChange={(value) => setInterestQuery(value.slice(0, 200))}
              placeholder="Find an exposure"
            />
            <Tabs
              items={[
                { key: 'score', label: 'Exposure score' },
                { key: 'host', label: 'Hostname' },
              ]}
              value={interestSort}
              onChange={setInterestSort}
            />
            <Tabs
              items={[
                { key: 'all', label: 'All', count: exposures.data?.summary.total },
                ...(interestCatalog.data?.bands ?? []).map((band) => ({
                  key: band.key,
                  label: band.label,
                  count: exposures.data?.summary.bands?.[band.key],
                })),
              ]}
              value={interestBand}
              onChange={setInterestBand}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {(interestCatalog.data?.kinds ?? [])
                .filter((kind) => (exposures.data?.summary.kinds?.[kind.key] ?? 0) > 0)
                .map((kind) => (
                  <Chip
                    key={kind.key}
                    label={kind.label}
                    count={exposures.data?.summary.kinds?.[kind.key]}
                    selected={interestKinds.includes(kind.key)}
                    onPress={() =>
                      setInterestKinds((prev) =>
                        prev.includes(kind.key) ? prev.filter((key) => key !== kind.key) : [...prev, kind.key],
                      )
                    }
                  />
                ))}
              {(interestCatalog.data?.sources ?? [])
                .filter((source) => (exposures.data?.summary.sources?.[source.key] ?? 0) > 0)
                .map((source) => (
                  <Chip
                    key={source.key}
                    label={source.label}
                    count={exposures.data?.summary.sources?.[source.key]}
                    selected={interestSources.includes(source.key)}
                    onPress={() =>
                      setInterestSources((prev) =>
                        prev.includes(source.key) ? prev.filter((key) => key !== source.key) : [...prev, source.key],
                      )
                    }
                  />
                ))}
            </View>
            <Text variant="caption" tone="muted">
              {formatCount(exposures.data?.total ?? interestRows.length)} exposures
              {exposures.data?.summary.dismissed ? ` · ${exposures.data.summary.dismissed} dismissed` : ''}
              {exposures.data?.summary.judged_hosts ? ` · ${exposures.data.summary.judged_hosts} judged` : ''}
            </Text>
            {interestRows.map((row) => (
              <View key={row.subdomain_id} style={{ gap: 6 }}>
                {row.screenshot_path ? (
                  <AuthedImage
                    path={row.screenshot_path}
                    style={{ height: 120 }}
                    onPress={() => setShot({ path: row.screenshot_path!, title: row.host })}
                  />
                ) : null}
                <ListRow
                  title={row.host}
                  subtitle={[
                    row.band,
                    row.kinds.join(', '),
                    row.http_status ? `HTTP ${row.http_status}` : null,
                    row.page_title,
                    row.is_new ? 'new' : null,
                    row.dismissed ? 'dismissed' : null,
                    row.asn_org,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  meta={
                    <Text variant="caption" tone="muted">
                      {row.score}
                    </Text>
                  }
                  onPress={() => setInterestDetail(row)}
                />
                {(row.signals ?? []).map((signal) => (
                  <Text key={`${row.subdomain_id}-${signal.kind}-${signal.label}`} variant="caption" tone="muted">
                    {signal.kind_label || signal.kind}: {signal.label}
                    {signal.reason ? ` · ${signal.reason}` : ''}
                    {signal.evidence ? ` · ${signal.evidence}` : ''}
                  </Text>
                ))}
              </View>
            ))}
            {interestRows.length < (exposures.data?.total ?? 0) ? (
              <Button
                title="Load more"
                variant="outline"
                loading={exposures.isFetching}
                onPress={() => setInterestOffset(interestRows.length)}
              />
            ) : null}
            {!interestRows.length && !exposures.isFetching ? (
              <Text tone="muted">
                {interestQuery.trim() || interestBand !== 'all' || interestKinds.length || interestSources.length
                  ? 'No matching exposures.'
                  : 'No exposures recorded for this scan.'}
              </Text>
            ) : null}
          </>
        )
      ) : null}

      {s && view === 'cloud' ? (
        cloud.isLoading ? (
          <SkeletonList rows={3} />
        ) : cloud.error ? (
          <ErrorState error={cloud.error} onRetry={cloud.refetch} />
        ) : !cloud.data?.covered ? (
          <EmptyState title="Not scanned" description="This run did not scan cloud storage." />
        ) : (
          <>
            <Text variant="caption" tone="muted">
              {[
                `${formatCount(cloud.data.total)} buckets`,
                `${formatCount(cloud.data.open_count)} open`,
                cloud.data.candidates != null ? `${formatCount(cloud.data.candidates)} names checked` : null,
                cloud.data.observed_at ? `observed ${timeAgo(cloud.data.observed_at)}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {cloud.data?.covered ? (
              <Tabs
                items={[
                  { key: 'all', label: 'All', count: cloud.data.total },
                  ...((cloud.data.open_count ?? 0) > 0 ? [{ key: 'open', label: 'Open access', count: cloud.data.open_count }] : []),
                  ...ACCESS_ORDER.filter((access) => (cloud.data?.access_counts?.[access] ?? 0) > 0).map((access) => ({
                    key: access,
                    label: ACCESS_LABELS[access],
                    count: cloud.data?.access_counts?.[access],
                  })),
                ]}
                value={cloudFilter}
                onChange={setCloudFilter}
              />
            ) : null}
            {(cloud.data?.rows ?? [])
              .filter((bucket) =>
                cloudFilter === 'all'
                  ? true
                  : cloudFilter === 'open'
                    ? OPEN_ACCESS.has(bucket.access)
                    : bucket.access === cloudFilter,
              )
              .map((bucket) => (
                <ListRow
                  key={bucket.id}
                  title={bucket.name}
                  subtitle={[
                    ACCESS_LABELS[bucket.access] ?? bucket.access,
                    PROVIDER_LABELS[bucket.provider] ?? bucket.provider,
                    bucket.region,
                    SOURCE_LABELS[bucket.source ?? ''] ?? bucket.source,
                    bucket.state !== 'open' ? STATE_LABELS[bucket.state] ?? bucket.state : null,
                    bucket.object_count != null ? `${bucket.object_count} objects` : null,
                    bucket.size != null ? formatBytes(bucket.size) : null,
                    bucket.url,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  onPress={() => bucket.url && void openExternalUrl(bucket.url)}
                />
              ))}
            {cloud.data?.covered &&
            !(cloud.data.rows ?? []).some((bucket) =>
              cloudFilter === 'all'
                ? true
                : cloudFilter === 'open'
                  ? OPEN_ACCESS.has(bucket.access)
                  : bucket.access === cloudFilter,
            ) ? (
              <Text tone="muted">{cloudFilter === 'all' ? 'No buckets recorded.' : 'No matching buckets.'}</Text>
            ) : null}
          </>
        )
      ) : null}

      {s && view === 'correlation' ? (
        catalog.isLoading && !(s.subdomains_found || s.http_assets_found) ? (
          <SkeletonList rows={4} />
        ) : catalog.error && !webAssetsOn(s, catalog.data?.stages ?? []) ? (
          <ErrorState error={catalog.error} onRetry={catalog.refetch} />
        ) : !webAssetsOn(s, catalog.data?.stages ?? []) ? (
          <EmptyState title="Not scanned" description="This run did not scan web assets." />
        ) : correlation.isLoading ? (
          <SkeletonList rows={4} />
        ) : correlation.error ? (
          <ErrorState error={correlation.error} onRetry={correlation.refetch} />
        ) : (
          <>
            <Text variant="caption" tone="muted">
              {formatCount(correlation.data?.total_hosts ?? 0)} hosts · {formatCount(correlation.data?.shared_hosts ?? 0)} shared
              {correlation.data?.estate_hosts != null ? ` · ${formatCount(correlation.data.estate_hosts)} estate` : ''}
            </Text>
            {correlation.data?.truncated ? (
              <Text variant="caption" tone="muted">
                {formatCount(correlation.data.total_hosts)} of {formatCount(correlation.data.shared_hosts)} correlating web assets graphed.
              </Text>
            ) : null}
            <SearchBar value={correlationSearch} onChange={setCorrelationSearch} placeholder="Find web asset" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {(correlation.data?.kinds ?? []).map((kind) => {
                const enabled = correlationKinds ?? (correlation.data?.kinds ?? []).filter((k) => k.default !== false).map((k) => k.key);
                return (
                  <Chip
                    key={kind.key}
                    label={kind.label}
                    count={kind.hosts}
                    selected={enabled.includes(kind.key)}
                    onPress={() =>
                      setCorrelationKinds((prev) => {
                        const current = prev ?? enabled;
                        return current.includes(kind.key)
                          ? current.filter((key) => key !== kind.key)
                          : [...current, kind.key];
                      })
                    }
                  />
                );
              })}
              <Chip label="Hide common" selected={hideCommon} onPress={() => setHideCommon((v) => !v)} />
              <Chip label="Hide provider" selected={hidePlatform} onPress={() => setHidePlatform((v) => !v)} />
            </View>
            {(() => {
              const enabled = correlationKinds ?? (correlation.data?.kinds ?? []).filter((k) => k.default !== false).map((k) => k.key);
              const needle = correlationSearch.trim().toLowerCase();
              const hubs = (correlation.data?.hubs ?? []).filter((hub) => {
                if (!enabled.includes(hub.kind)) return false;
                if (hideCommon && hub.common) return false;
                if (hidePlatform && hub.platform) return false;
                if (!needle) return true;
                if ((hub.label || hub.value).toLowerCase().includes(needle)) return true;
                return hub.members.some((index) => correlation.data?.hosts[index]?.name.toLowerCase().includes(needle));
              });
              const hidden = (correlation.data?.hubs ?? []).filter(
                (hub) => enabled.includes(hub.kind) && ((hideCommon && hub.common) || (hidePlatform && hub.platform)),
              ).length;
              return (
                <>
                  {hidden ? (
                    <Text variant="caption" tone="muted">
                      {formatCount(hidden)} hidden
                    </Text>
                  ) : null}
                  {hubs.map((hub) => (
                    <View key={hub.id} style={{ gap: 4 }}>
                      <ListRow
                        title={hub.label || hub.value}
                        subtitle={`${hub.kind} · ${hub.count} hosts${hub.platform_label ? ` · ${hub.platform_label}` : ''}`}
                        onPress={() => setOpenHub((current) => (current === hub.id ? null : hub.id))}
                      />
                      {openHub === hub.id
                        ? hub.members.map((index) => {
                            const host = correlation.data?.hosts[index];
                            if (!host) return null;
                            if (needle && !host.name.toLowerCase().includes(needle) && !(hub.label || hub.value).toLowerCase().includes(needle)) {
                              return null;
                            }
                            return (
                              <ListRow
                                key={`${hub.id}-${host.id}`}
                                title={host.name}
                                subtitle={[host.live ? 'live' : 'not live', host.status, host.title, host.target]
                                  .filter(Boolean)
                                  .join(' · ')}
                                onPress={() =>
                                  router.push({
                                    pathname: '/surface/[dimension]',
                                    params: {
                                      dimension: 'web_assets',
                                      scanId: s.id,
                                      projectId: project.id,
                                      q: hub.query || filterToken('host', host.name),
                                    },
                                  })
                                }
                              />
                            );
                          })
                        : null}
                    </View>
                  ))}
                  {!correlation.data?.hubs.length ? (
                    <Text tone="muted">No shared hubs in this scan.</Text>
                  ) : !enabled.length ? (
                    <Text tone="muted">No identity types selected.</Text>
                  ) : !hubs.length ? (
                    <>
                      <Text tone="muted">Shared identities hidden.</Text>
                      <Button
                        title="Show all identities"
                        variant="outline"
                        size="sm"
                        onPress={() => {
                          setHideCommon(false);
                          setHidePlatform(false);
                          setCorrelationKinds((correlation.data?.kinds ?? []).map((kind) => kind.key));
                          setCorrelationSearch('');
                        }}
                      />
                    </>
                  ) : null}
                </>
              );
            })()}
          </>
        )
      ) : null}

      <ImageViewer path={shot?.path ?? null} title={shot?.title} onClose={() => setShot(null)} />

      <Sheet visible={!!interestDetail} onClose={() => setInterestDetail(null)} title={interestDetail?.host ?? 'Exposure'}>
        {interestDetail ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Badge label={interestDetail.band} />
              {interestDetail.is_cdn ? <Badge label="CDN" tone="info" /> : null}
              {interestDetail.is_new ? <Badge label="New" tone="info" /> : null}
              {interestDetail.dismissed ? <Badge label="Dismissed" tone="outline" /> : null}
            </View>
            <Text variant="caption" tone="muted">
              Exposure score {interestDetail.score}
              {interestDetail.http_status != null ? ` · HTTP ${interestDetail.http_status}` : ''}
            </Text>
            {interestDetail.page_title ? <Text>{interestDetail.page_title}</Text> : null}
            {interestDetail.tech?.length ? <Text tone="muted">{interestDetail.tech.join(', ')}</Text> : null}
            {interestDetail.webserver ? <Text variant="caption" tone="muted">{interestDetail.webserver}</Text> : null}
            {interestDetail.resolved_ips?.length ? (
              <Text variant="mono" tone="muted">
                {interestDetail.resolved_ips.join(', ')}
              </Text>
            ) : null}
            {interestDetail.asn_org ? <Text variant="caption" tone="muted">{interestDetail.asn_org}</Text> : null}
            {interestDetail.sources?.length ? (
              <Text variant="caption" tone="muted">
                {interestDetail.sources.join(', ')}
              </Text>
            ) : null}
            {(interestDetail.signals ?? [])
              .slice()
              .sort((a, b) => b.weight - a.weight)
              .map((signal) => (
                <View key={`${signal.source}-${signal.kind}-${signal.rule_id ?? signal.label}`} style={{ gap: 2 }}>
                  <Text>
                    {signal.kind_label || signal.kind}
                    {signal.label ? ` · ${signal.label}` : ''}
                  </Text>
                  {signal.reason ? <Text variant="caption">{signal.reason}</Text> : null}
                  {signal.evidence ? (
                    <Text variant="mono" tone="muted">
                      {signal.evidence}
                    </Text>
                  ) : null}
                  {signal.judgement ? (
                    <Text variant="caption" tone="muted">
                      Written by {signal.model ?? 'a model'}.
                    </Text>
                  ) : null}
                </View>
              ))}
            <Button
              title="Open in Web assets"
              variant="outline"
              onPress={() => {
                const host = interestDetail.host;
                const scanId = s?.id;
                setInterestDetail(null);
                router.push({
                  pathname: '/surface/[dimension]',
                  params: {
                    dimension: 'web_assets',
                    scanId: scanId ?? id,
                    projectId: project.id,
                    q: filterToken('host', host),
                  },
                });
              }}
            />
          </View>
        ) : null}
      </Sheet>

      {extras}

      {s ? (
        <Text variant="caption" tone="muted">
          Updated {timeAgo(new Date(scan.dataUpdatedAt).toISOString())}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  target: { fontSize: 15 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stack: { gap: 10 },
});
