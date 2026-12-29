import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Share2 } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { compareApi } from '@/api/resources';
import { AuthedImage } from '@/components/AuthedImage';
import { ImageViewer } from '@/components/ImageViewer';
import { ProjectGate } from '@/components/ProjectGate';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  ListRow,
  Screen,
  SeverityBadge,
  Sheet,
  SkeletonList,
  Text,
  toast,
} from '@/components/ui';
import {
  COMPARE_PAGE_SIZE,
  COMPARE_TAB_ALL,
  MAX_COMPARE_PAGE,
  MAX_RESCAN_ASSETS,
  compareRowsCapped,
  LISTED_VERBS,
  VERBS,
  VERB_LABELS,
  compareParams,
  countFor,
  diffParams,
  isComparable,
  loadAllCompareRows,
  nextRowsPage,
  orderDimensions,
  rowsParams,
  type Verb,
} from '@/features/compare/query';
import { KV } from '@/features/results/detail/parts';
import { FocusedRescanSheet } from '@/features/scans/FocusedRescanSheet';
import { useSensitiveScreen } from '@/hooks/useSensitiveScreen';
import { useFeature } from '@/store/useSessionStore';
import { useColors } from '@/theme/ThemeProvider';
import { dimensionFromServer } from '@/config/surface';
import type { ChangeRow, DimensionDelta, Project } from '@/types/api';
import { downloadAndShare } from '@/utils/files';
import { formatCount, formatDateTime, formatDuration, timeAgo, titleCase } from '@/utils/format';

/** Compare titles and fields are already masked by the server when secret values are withheld. */
const rowTitle = (r: ChangeRow) => r.title;
export default function CompareScreen() {
  useSensitiveScreen();
  return <ProjectGate>{(project) => <Compare project={project} />}</ProjectGate>;
}

function verbTone(verb: string) {
  if (verb === 'appeared') return 'info' as const;
  if (verb === 'disappeared') return 'warning' as const;
  if (verb === 'changed') return 'default' as const;
  return 'secondary' as const;
}

function Compare({ project }: { project: Project }) {
  const c = useColors();
  const { current, baseline: initialBaseline } = useLocalSearchParams<{ current: string; baseline?: string }>();
  const [baseline, setBaseline] = useState<string | null>(initialBaseline ?? null);
  const [dimension, setDimension] = useState<string>(COMPARE_TAB_ALL);
  const [verbs, setVerbs] = useState<Verb[]>([...LISTED_VERBS]);
  const [rowIndex, setRowIndex] = useState<number | null>(null);
  const [sharing, setSharing] = useState(false);
  const [diff, setDiff] = useState<string | null>(null);
  const [shot, setShot] = useState<{ path: string; title: string } | null>(null);
  const [rescanOpen, setRescanOpen] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [rescanDimension, setRescanDimension] = useState<'web_assets' | 'ips'>('web_assets');
  const [changedByDimension, setChangedByDimension] = useState<{ web_assets: string[]; ips: string[] }>({
    web_assets: [],
    ips: [],
  });
  const canScan = useFeature('scans');

  const pickBaseline = (id: string | null) => {
    setBaseline(id);
    setDimension(COMPARE_TAB_ALL);
  };

  useEffect(() => {
    setBaseline(initialBaseline ?? null);
  }, [current, initialBaseline]);

  const pair = useMemo(() => compareParams(project.id, current, baseline), [project.id, current, baseline]);

  const runs = useQuery({
    queryKey: ['compare', 'comparable', project.id, current],
    queryFn: () => compareApi.comparable(current, project.id),
  });
  const summary = useQuery({
    queryKey: ['compare', 'summary', pair],
    queryFn: () => compareApi.summary(pair),
  });

  const dimensions = useMemo(() => orderDimensions(summary.data?.dimensions ?? []), [summary.data]);
  const allMode = dimension === COMPARE_TAB_ALL;
  const active: DimensionDelta | undefined = allMode ? undefined : dimensions.find((d) => d.dimension === dimension);

  useEffect(() => {
    if (!summary.data) return;
    if (dimension === COMPARE_TAB_ALL) return;
    if (summary.data.dimensions.some((d) => d.dimension === dimension)) return;
    setDimension(COMPARE_TAB_ALL);
  }, [summary.data, dimension]);

  const rows = useInfiniteQuery({
    queryKey: ['compare', 'rows', pair, dimension, verbs],
    enabled: !!summary.data && (allMode || !!active) && verbs.length > 0,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      allMode
        ? loadAllCompareRows(compareApi.rows, pair, summary.data?.dimensions ?? [], verbs)
        : compareApi.rows(rowsParams(pair, dimension, verbs, pageParam, COMPARE_PAGE_SIZE)),
    getNextPageParam: (last) => (allMode ? undefined : nextRowsPage(last)),
  });
  const items = verbs.length ? (rows.data?.pages.flatMap((p) => p.items) ?? []) : [];
  const row = rowIndex !== null ? items[rowIndex] ?? null : null;

  const verbCounts = useMemo(() => {
    const source = active ? [active] : dimensions;
    return Object.fromEntries(
      VERBS.map((v) => [v, source.reduce((n, d) => n + countFor(d, v), 0)]),
    ) as Record<Verb, number>;
  }, [active, dimensions]);

  const collectChanged = async () => {
    setCollecting(true);
    try {
      const collected = { web_assets: [] as string[], ips: [] as string[] };
      for (const dim of ['web_assets', 'ips'] as const) {
        const seen = new Set<string>();
        for (const change of ['appeared', 'changed'] as const) {
          let page = 1;
          for (;;) {
            const result = await compareApi.rows(rowsParams(pair, dim, change, page, COMPARE_PAGE_SIZE));
            for (const row of result.items) {
              if (collected[dim].length >= MAX_RESCAN_ASSETS) break;
              if (!seen.has(row.title)) {
                seen.add(row.title);
                collected[dim].push(row.title);
              }
            }
            const next = nextRowsPage(result);
            if (!next || collected[dim].length >= MAX_RESCAN_ASSETS) break;
            page = next;
          }
        }
      }
      setChangedByDimension(collected);
      if (collected.web_assets.length) {
        setRescanDimension('web_assets');
        setRescanOpen(true);
        if (collected.web_assets.length >= MAX_RESCAN_ASSETS) {
          toast.show(`Rescanning the first ${MAX_RESCAN_ASSETS} changed web assets.`);
        }
      } else if (collected.ips.length) {
        setRescanDimension('ips');
        setRescanOpen(true);
        if (collected.ips.length >= MAX_RESCAN_ASSETS) {
          toast.show(`Rescanning the first ${MAX_RESCAN_ASSETS} changed IP addresses.`);
        }
      } else {
        toast.show('No changed web assets or IPs to rescan.');
      }
    } catch (e) {
      toast.error(e);
    } finally {
      setCollecting(false);
    }
  };

  const shareDiff = async () => {
    setSharing(true);
    try {
      await downloadAndShare('/scans/compare/diff', `scan-diff-${current.slice(0, 8)}.diff`, {
        params: diffParams(pair, dimension, verbs),
        mimeType: 'text/plain',
      });
    } catch (e) {
      toast.error(e);
    } finally {
      setSharing(false);
    }
  };

  const openDiff = async () => {
    try {
      setDiff(await compareApi.diff(diffParams(pair, dimension, verbs)));
    } catch (e) {
      toast.error(e);
    }
  };

  const swap = () => {
    const data = summary.data;
    if (!data) return;
    router.replace({
      pathname: '/scan/compare',
      params: { current: data.baseline.scan_id, baseline: data.current.scan_id, projectId: project.id },
    });
  };

  const data = summary.data;
  const apps = data?.mobile_apps;
  const showApps = !!apps && apps.added + apps.removed > 0;

  return (
    <Screen
      scroll
      refreshing={summary.isRefetching}
      onRefresh={() => {
        void summary.refetch();
        void rows.refetch();
      }}
    >
      <Stack.Screen options={{ title: 'Compare runs' }} />

      <Card title="Compare against">
        {runs.isLoading ? (
          <Text tone="muted">Loading runs…</Text>
        ) : runs.data?.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label="Previous run" selected={baseline === null} onPress={() => pickBaseline(null)} />
            {runs.data.map((r) => (
              <Chip
                key={r.scan_id}
                label={`${timeAgo(r.started_at)} · ${r.engine_name}`}
                selected={baseline === r.scan_id}
                onPress={() => (r.comparable ? pickBaseline(r.scan_id) : toast.show(r.reason || 'Not comparable'))}
              />
            ))}
          </ScrollView>
        ) : (
          <Text tone="muted">No other runs of this target to compare with.</Text>
        )}
      </Card>

      {summary.isLoading ? <SkeletonList rows={4} height={80} /> : null}
      {summary.error ? (
        <EmptyState
          title="These two runs cannot be compared"
          description={summary.error instanceof Error ? summary.error.message : 'Comparison not loaded.'}
          actionLabel="Retry"
          onAction={() => void summary.refetch()}
        />
      ) : null}

      {data ? (
        <>
          <Card>
            <Text variant="heading">{data.headline || 'Run comparison'}</Text>
            {data.summary ? <Text tone="muted">{data.summary}</Text> : null}
            <View style={styles.badges}>
              <Badge
                label={isComparable(data.comparability) ? 'Comparable' : titleCase(data.comparability)}
                tone={isComparable(data.comparability) ? 'success' : 'warning'}
              />
              {data.live ? <Badge label="Still running" tone="info" /> : null}
              {data.runs_between ? <Badge label={`${data.runs_between} runs between`} tone="outline" /> : null}
              <Badge label={`${formatCount(data.changes_total)} changes`} tone="outline" />
            </View>
            <View style={styles.sides}>
              {[
                { label: 'Baseline', side: data.baseline },
                { label: 'Current', side: data.current },
              ].map(({ label, side }) => (
                <View key={label} style={styles.side}>
                  <Text variant="caption" tone="muted">
                    {label}
                  </Text>
                  <Text variant="label">{formatDateTime(side.started_at)}</Text>
                  <Text variant="caption" tone="muted">
                    {side.engine_name} · {formatDuration(side.duration_seconds)}
                  </Text>
                </View>
              ))}
            </View>
            {data.run_diff.map((d) => (
              <KV key={d.key} label={d.label} value={`${d.baseline ?? 'none'} → ${d.current ?? 'none'}`} />
            ))}
            {(data.setting_diff ?? []).map((d) => (
              <KV
                key={`${d.stage}:${d.field}`}
                label={`${d.title} · ${d.label}`}
                value={`${d.before ?? 'unset'} → ${d.after ?? 'unset'}`}
              />
            ))}
            {data.dimensions.flatMap((d) =>
              (d.verdict.coverage ?? []).map((note) => (
                <Text key={`${d.dimension}:${note.label}`} variant="caption" tone="muted">
                  {d.label} · {note.label}: {note.baseline ?? 'none'} → {note.current ?? 'none'}
                </Text>
              )),
            )}
            {data.suggestion && !baseline ? (
              <Button
                title={`Use ${timeAgo(data.suggestion.started_at)} run instead`}
                variant="outline"
                size="sm"
                onPress={() => pickBaseline(data.suggestion?.scan_id ?? null)}
              />
            ) : null}
            <View style={styles.actions}>
              <Button title="Swap runs" variant="outline" size="sm" onPress={swap} />
              <Button title="View diff" variant="outline" size="sm" onPress={() => void openDiff()} />
              <Button
                title="Share unified diff"
                variant="outline"
                size="sm"
                loading={sharing}
                icon={<Share2 size={14} />}
                onPress={() => void shareDiff()}
              />
              {canScan ? (
                <Button
                  title="Rescan changed assets"
                  variant="outline"
                  size="sm"
                  loading={collecting}
                  onPress={() => void collectChanged()}
                />
              ) : null}
              {canScan && changedByDimension.web_assets.length && changedByDimension.ips.length ? (
                <Button
                  title={`Rescan ${changedByDimension.ips.length} IPs`}
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    setRescanDimension('ips');
                    setRescanOpen(true);
                  }}
                />
              ) : null}
            </View>
          </Card>

          {showApps ? (
            <Card>
              <ListRow
                title="Mobile apps"
                subtitle={`${formatCount(apps!.added)} added · ${formatCount(apps!.removed)} removed`}
                onPress={() => router.push(`/target/${data.target_id}`)}
              />
            </Card>
          ) : null}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip
              label={`All ${data.changes_total}`}
              selected={allMode}
              onPress={() => {
                setDimension(COMPARE_TAB_ALL);
              }}
            />
            {dimensions.map((d) => {
              const listed = d.appeared + d.changed + d.disappeared + d.unconfirmed;
              return (
                <Chip
                  key={d.dimension}
                  label={`${d.label} ${listed}`}
                  selected={dimension === d.dimension}
                  onPress={() => {
                    setDimension(d.dimension);
                  }}
                />
              );
            })}
          </ScrollView>

          {allMode || active ? (
            <>
              <Text variant="caption" tone="muted">
                {active
                  ? `${formatCount(active.total_baseline)} → ${formatCount(active.total_current)} ${active.noun_plural}${
                      !active.verdict.compared && active.verdict.note ? ` · ${active.verdict.note}` : ''
                    }`
                  : `${formatCount(data.changes_total)} changes across every dimension`}
              </Text>
              <View style={styles.verbChips}>
                {VERBS.filter((v) => {
                  const confirmed = active ? active.verdict.confirmed : dimensions.every((d) => d.verdict.confirmed);
                  if (v === 'disappeared') return confirmed || verbCounts.disappeared > 0;
                  if (v === 'unconfirmed') return !confirmed || verbCounts.unconfirmed > 0;
                  return true;
                }).map((v) => (
                  <Chip
                    key={v}
                    label={`${VERB_LABELS[v]} ${verbCounts[v]}`}
                    selected={verbs.includes(v)}
                    onPress={() =>
                      setVerbs((prev) => (prev.includes(v) ? prev.filter((item) => item !== v) : [...prev, v]))
                    }
                  />
                ))}
              </View>
              {rows.isLoading ? <SkeletonList rows={4} /> : null}
              {rows.error ? <ErrorState error={rows.error} onRetry={rows.refetch} /> : null}
              {!rows.isLoading && !rows.error && !items.length ? (
                <EmptyState
                  title="Nothing here"
                  description={verbs.length ? 'No rows for the selected changes.' : 'Turn on a change type to see rows.'}
                />
              ) : null}
              {items.map((r, i) => (
                <ListRow
                  key={`${r.dimension}-${r.key}`}
                  title={rowTitle(r)}
                  subtitle={[allMode ? titleCase(r.dimension) : null, r.subtitle || titleCase(r.signal)]
                    .filter(Boolean)
                    .join(' · ')}
                  meta={r.severity ? <SeverityBadge severity={r.severity} /> : <Badge label={VERB_LABELS[r.verb as Verb] ?? r.verb} tone={verbTone(r.verb)} />}
                  onPress={() => setRowIndex(i)}
                />
              ))}
              {rows.hasNextPage ? (
                <Button
                  title="Load more"
                  variant="outline"
                  loading={rows.isFetchingNextPage}
                  onPress={() => void rows.fetchNextPage()}
                />
              ) : null}
              {rows.data?.pages.some((page) => (allMode ? page.items.length < page.total : compareRowsCapped(page))) ? (
                <Text variant="caption" tone="muted">
                  Showing {formatCount(items.length)} of {formatCount(rows.data.pages[0]?.total ?? items.length)} changes. The compare rows API stops at page {MAX_COMPARE_PAGE}.
                </Text>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}

      <Sheet visible={!!row} onClose={() => setRowIndex(null)} title={row ? rowTitle(row) : ''}>
        {row ? (
          <View style={styles.detail}>
            <View style={styles.badges}>
              <Badge label={VERB_LABELS[row.verb as Verb] ?? row.verb} tone={verbTone(row.verb)} />
              {row.severity ? <SeverityBadge severity={row.severity} /> : null}
              {row.is_kev ? <Badge label="Known exploited" tone="destructive" /> : null}
              {row.sensitive ? <Badge label="Sensitive" tone="warning" /> : null}
              {row.port ? <Badge label={`Port ${row.port}`} tone="outline" /> : null}
              {row.status ? <Badge label={`HTTP ${row.status}`} tone="outline" /> : null}
            </View>
            {summary.data ? (
              <View style={styles.sides}>
                <View style={styles.side}>
                  <Text variant="caption" tone="muted">
                    Baseline
                  </Text>
                  <Text variant="caption">
                    {row.verb === 'appeared' ? 'Absent' : summary.data.baseline.engine_name}
                  </Text>
                </View>
                <View style={styles.side}>
                  <Text variant="caption" tone="muted">
                    Current
                  </Text>
                  <Text variant="caption">
                    {row.verb === 'disappeared' || row.verb === 'unconfirmed'
                      ? 'Absent'
                      : summary.data.current.engine_name}
                  </Text>
                </View>
              </View>
            ) : null}
            {row.screenshots?.baseline || row.screenshots?.current ? (
              <View style={styles.sides}>
                {(['baseline', 'current'] as const).map((side) => {
                  const path = row.screenshots?.[side];
                  return path ? (
                    <AuthedImage
                      key={side}
                      path={path}
                      style={{ flex: 1, height: 120 }}
                      contentFit="cover"
                      onPress={() => setShot({ path, title: `${side} screenshot` })}
                    />
                  ) : (
                    <View key={side} style={[styles.missingShot, { borderColor: c.border }]}>
                      <Text variant="caption" tone="muted">
                        No screenshot
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
            {row.subtitle ? <Text tone="muted">{row.subtitle}</Text> : null}
            {row.signal ? <Text>{titleCase(row.signal)}</Text> : null}
            {row.fields.length ? (
              row.fields.map((f) => (
              <View key={f.field} style={[styles.field, { borderColor: c.border }]}>
                <Text variant="label" tone="muted">
                  {f.label}
                </Text>
                <Text variant="mono" style={{ color: c.mutedForeground }} selectable>
                  {f.before ?? 'none'}
                </Text>
                <Text
                  variant="mono"
                  selectable
                  style={{ color: f.tone === 'up' ? c.success : f.tone === 'down' ? c.destructive : c.foreground }}
                >
                  {f.after ?? 'none'}
                </Text>
              </View>
              ))
            ) : (
              <Text tone="muted">
                {row.verb === 'unconfirmed'
                  ? 'Present in the baseline run, not confirmed by the current one.'
                  : row.verb === 'disappeared'
                    ? 'Present in the baseline run, absent in the current one.'
                    : row.verb === 'appeared'
                      ? 'Absent from the baseline run.'
                      : 'Identity only. No watched field differs.'}
              </Text>
            )}
            {dimensionFromServer(row.dimension) ? (
              <Button
                title="Open in results"
                size="sm"
                variant="outline"
                onPress={() =>
                  router.push({
                    pathname: '/scan/[id]',
                    params: {
                      id: row.scan_id,
                      view: dimensionFromServer(row.dimension)!,
                    },
                  })
                }
              />
            ) : null}
            <View style={styles.actions}>
              <Button
                title="Previous"
                size="sm"
                variant="outline"
                disabled={rowIndex === null || rowIndex <= 0}
                onPress={() => setRowIndex((i) => (i && i > 0 ? i - 1 : i))}
              />
              <Text variant="caption" tone="muted">
                {(rowIndex ?? 0) + 1} / {items.length}
              </Text>
              <Button
                title="Next"
                size="sm"
                variant="outline"
                disabled={rowIndex === null || rowIndex >= items.length - 1}
                onPress={() => setRowIndex((i) => (i !== null && i < items.length - 1 ? i + 1 : i))}
              />
            </View>
          </View>
        ) : null}
      </Sheet>
      <ImageViewer path={shot?.path ?? null} title={shot?.title} onClose={() => setShot(null)} />

      <Sheet visible={diff !== null} onClose={() => setDiff(null)} title="Unified diff">
        <ScrollView style={{ maxHeight: 420 }}>
          {(diff || 'No diff.').split('\n').map((line, i) => (
            <Text
              key={`${i}-${line.slice(0, 24)}`}
              variant="mono"
              selectable
              style={{
                color: line.startsWith('+') && !line.startsWith('+++')
                  ? c.success
                  : line.startsWith('-') && !line.startsWith('---')
                    ? c.destructive
                    : line.startsWith('@@')
                      ? c.primary
                      : c.foreground,
              }}
            >
              {line || ' '}
            </Text>
          ))}
        </ScrollView>
      </Sheet>

      <FocusedRescanSheet
        visible={rescanOpen}
        onClose={() => setRescanOpen(false)}
        projectId={project.id}
        body={{
          dimension: rescanDimension,
          selection: {
            dimension: rescanDimension,
            picks: changedByDimension[rescanDimension].map((value) => ({ value, scan_id: current })),
          },
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { gap: 8 },
  verbChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sides: { flexDirection: 'row', gap: 16 },
  side: { flex: 1, gap: 2 },
  detail: { gap: 10 },
  field: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, gap: 4 },
  missingShot: { flex: 1, height: 120, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
});
