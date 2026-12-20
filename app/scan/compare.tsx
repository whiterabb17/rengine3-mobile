import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Share2 } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { compareApi } from '@/api/resources';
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
  Tabs,
  Text,
  toast,
} from '@/components/ui';
import {
  COMPARE_PAGE_SIZE,
  VERBS,
  VERB_LABELS,
  compareParams,
  countFor,
  defaultVerb,
  isComparable,
  nextRowsPage,
  orderDimensions,
  rowsParams,
  type Verb,
} from '@/features/compare/query';
import { KV } from '@/features/results/detail/parts';
import { useSensitiveScreen } from '@/hooks/useSensitiveScreen';
import { useColors } from '@/theme/ThemeProvider';
import type { ChangeRow, DimensionDelta, Project } from '@/types/api';
import { downloadAndShare } from '@/utils/files';
import { maskSecret, scrubSecret } from '@/utils/secrets';
import { formatCount, formatDateTime, formatDuration, timeAgo, titleCase } from '@/utils/format';

/** A secret's value is the row title in the secrets dimension; the list shows it masked. */
const rowTitle = (r: ChangeRow) => (r.dimension === 'secrets' ? maskSecret(r.title) : r.title);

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
  const [dimension, setDimension] = useState<string | null>(null);
  const [verb, setVerb] = useState<Verb>('appeared');
  const [row, setRow] = useState<ChangeRow | null>(null);
  const [sharing, setSharing] = useState(false);

  // A different baseline is a different comparison, so the dimension is chosen afresh.
  const pickBaseline = (id: string | null) => {
    setBaseline(id);
    setDimension(null);
  };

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
  const active: DimensionDelta | undefined = dimensions.find((d) => d.dimension === dimension) ?? dimensions[0];

  // Open on the busiest dimension, and on a verb that has rows.
  useEffect(() => {
    if (!summary.data) return;
    // Keep what the user picked across refreshes; choose a default only when nothing valid is picked.
    if (dimension && summary.data.dimensions.some((d) => d.dimension === dimension)) return;
    const first = orderDimensions(summary.data.dimensions)[0];
    if (first) {
      setDimension(first.dimension);
      setVerb(defaultVerb(first));
    }
  }, [summary.data, dimension]);

  const rows = useInfiniteQuery({
    queryKey: ['compare', 'rows', pair, active?.dimension, verb],
    enabled: !!active,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      compareApi.rows(rowsParams(pair, active?.dimension ?? '', verb, pageParam, COMPARE_PAGE_SIZE)),
    getNextPageParam: nextRowsPage,
  });
  const items = rows.data?.pages.flatMap((p) => p.items) ?? [];

  const shareDiff = async () => {
    setSharing(true);
    try {
      await downloadAndShare('/scans/compare/diff', `scan-diff-${current.slice(0, 8)}.diff`, {
        params: pair,
        mimeType: 'text/plain',
      });
    } catch (e) {
      toast.error(e);
    } finally {
      setSharing(false);
    }
  };

  const data = summary.data;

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
      {summary.error ? <ErrorState error={summary.error} onRetry={summary.refetch} /> : null}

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
            {data.run_diff.filter((d) => d.material).map((d) => (
              <KV key={d.key} label={d.label} value={`${d.baseline ?? 'none'} → ${d.current ?? 'none'}`} />
            ))}
            {data.suggestion && !baseline ? (
              <Button
                title={`Use ${timeAgo(data.suggestion.started_at)} run instead`}
                variant="outline"
                size="sm"
                onPress={() => pickBaseline(data.suggestion?.scan_id ?? null)}
              />
            ) : null}
            <Button
              title="Share unified diff"
              variant="outline"
              size="sm"
              loading={sharing}
              icon={<Share2 size={14} />}
              onPress={() => void shareDiff()}
            />
          </Card>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {dimensions.map((d) => {
              const listed = d.appeared + d.changed + d.disappeared + d.unconfirmed;
              return (
                <Chip
                  key={d.dimension}
                  label={`${d.label} ${listed}`}
                  selected={active?.dimension === d.dimension}
                  onPress={() => {
                    setDimension(d.dimension);
                    setVerb(defaultVerb(d));
                  }}
                />
              );
            })}
          </ScrollView>

          {active ? (
            <>
              <Text variant="caption" tone="muted">
                {formatCount(active.total_baseline)} → {formatCount(active.total_current)} {active.noun_plural}
                {!active.verdict.compared && active.verdict.note ? ` · ${active.verdict.note}` : ''}
              </Text>
              <Tabs
                items={VERBS.map((v) => ({ key: v, label: `${VERB_LABELS[v]} ${countFor(active, v)}` }))}
                value={verb}
                onChange={setVerb}
              />
              {rows.isLoading ? <SkeletonList rows={4} /> : null}
              {rows.error ? <ErrorState error={rows.error} onRetry={rows.refetch} /> : null}
              {!rows.isLoading && !rows.error && !items.length ? (
                <EmptyState title="Nothing here" description={`No ${verb} ${active.noun_plural}.`} />
              ) : null}
              {items.map((r) => (
                <ListRow
                  key={`${r.dimension}-${r.key}`}
                  title={rowTitle(r)}
                  subtitle={r.subtitle || titleCase(r.signal)}
                  meta={r.severity ? <SeverityBadge severity={r.severity} /> : <Badge label={VERB_LABELS[r.verb as Verb] ?? r.verb} tone={verbTone(r.verb)} />}
                  onPress={() => setRow(r)}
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
            </>
          ) : null}
        </>
      ) : null}

      <Sheet visible={!!row} onClose={() => setRow(null)} title={row ? rowTitle(row) : ''}>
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
            {row.subtitle ? <Text tone="muted">{row.subtitle}</Text> : null}
            {row.signal ? <Text>{titleCase(row.signal)}</Text> : null}
            {row.fields.map((f) => (
              <View key={f.field} style={[styles.field, { borderColor: c.border }]}>
                <Text variant="label" tone="muted">
                  {f.label}
                </Text>
                <Text variant="mono" style={{ color: c.mutedForeground }} selectable>
                  {row.dimension === 'secrets' ? scrubSecret(f.before, row.title) || 'none' : (f.before ?? 'none')}
                </Text>
                <Text
                  variant="mono"
                  selectable
                  style={{ color: f.tone === 'up' ? c.success : f.tone === 'down' ? c.destructive : c.foreground }}
                >
                  {row.dimension === 'secrets' ? scrubSecret(f.after, row.title) || 'none' : (f.after ?? 'none')}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { gap: 8 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sides: { flexDirection: 'row', gap: 16 },
  side: { flex: 1, gap: 2 },
  detail: { gap: 10 },
  field: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, gap: 4 },
});
