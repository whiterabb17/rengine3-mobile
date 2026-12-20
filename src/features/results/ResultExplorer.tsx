import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { ArrowUpDown, Download, ListFilter } from 'lucide-react-native';
import { useMemo, useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ResultScope } from '@/api/resources';
import { PagedList } from '@/components/PagedList';
import {
  EndpointRowView,
  IpRow,
  SecretRow,
  ServiceRow,
  SoftwareRow,
  VulnerabilityRow,
  WebAssetRow,
} from '@/components/ResultRows';
import { Chip, ListRow, Screen, SearchBar, Tabs, Text } from '@/components/ui';
import { DIMENSION_SPECS, type Dimension } from '@/config/surface';
import { useSearchQuery } from '@/hooks/usePagedQuery';
import { useTargetScope } from '@/hooks/useTargetScope';
import { scopeSignature } from '@/store/useScopeStore';
import { useFeature, useSessionStore } from '@/store/useSessionStore';
import { CreateExportSheet } from '@/features/exports/CreateExportSheet';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import type { Project } from '@/types/api';
import { formatCount } from '@/utils/format';
import { explorerApi } from './api';
import { BulkTriage } from './BulkTriage';
import {
  activeFacetCount,
  configFor,
  filterBody,
  initialState,
  REVIEW_TABS,
  type ExplorerState,
  type ReviewTab,
} from './dimensions';
import { ResultDetail } from './detail';
import { FacetSheet } from './FacetSheet';
import { appendToken, appendTokens } from './query';
import { SelectionBar } from './SelectionBar';
import { SortGroupSheet } from './SortGroupSheet';

type Row = Record<string, unknown>;

interface Props {
  project: Project;
  dimension: Dimension;
  scanId?: string;
  targetId?: string;
  initialQuery?: string;
}

/** Search, filter, sort, group, select and inspect one result dimension. */
export function ResultExplorer({
  project,
  dimension,
  scanId,
  targetId,
  initialQuery,
}: Props) {
  const c = useColors();
  const spec = DIMENSION_SPECS[dimension];
  const cfg = configFor<Row>(dimension);
  const serverId = useSessionStore((s) => s.serverId);
  const { scope: filter } = useTargetScope();

  const [state, setState] = useState<ExplorerState>(() => initialState(dimension, initialQuery ?? ''));
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [facetsOpen, setFacetsOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [selected, setSelected] = useState<Map<string, Row>>(new Map());
  const [detailIndex, setDetailIndex] = useState<number | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const canExport = useFeature('reporting');

  const scope: ResultScope = { projectId: project.id, scanId, targetId, filter };
  const scopeKey = [project.id, scanId ?? '', targetId ?? '', scanId || targetId ? '' : scopeSignature(filter)];

  const list = useSearchQuery<Row>(['results', dimension, ...scopeKey, state], (offset) =>
    explorerApi.search<Row>(dimension, scope, state, offset),
  );
  const facets = useQuery({
    queryKey: ['results-facets', dimension, ...scopeKey],
    queryFn: () => explorerApi.facets(dimension, scope),
    enabled: facetsOpen,
    staleTime: 30_000,
  });
  const schemas = useQuery({
    queryKey: ['surface-schemas', serverId],
    queryFn: explorerApi.schemas,
    staleTime: 10 * 60_000,
  });
  const schema = schemas.data?.[dimension];
  const groups = useQuery({
    queryKey: ['results-groups', dimension, ...scopeKey, state, groupBy],
    queryFn: () => explorerApi.groups(dimension, scope, state, groupBy!),
    enabled: !!groupBy,
  });

  const selecting = selected.size > 0;
  const keyOf = (item: Row) => cfg.keyOf(item);
  const toggle = (item: Row) =>
    setSelected((prev) => {
      const next = new Map(prev);
      const key = keyOf(item);
      if (next.has(key)) next.delete(key);
      else next.set(key, item);
      return next;
    });
  const clearSelection = () => setSelected(new Map());

  const change = (next: ExplorerState) => {
    setState(next);
    clearSelection();
  };
  const hide = (tokens: string[]) => {
    change({ ...state, q: appendTokens(state.q, tokens) });
    clearSelection();
  };

  const rowProps = (item: Row, index: number) => ({
    selected: selected.has(keyOf(item)),
    onLongPress: () => toggle(item),
    onPress: selecting ? () => toggle(item) : () => setDetailIndex(index),
  });

  const renderRow = (item: Row, index: number): ReactElement => {
    const p = rowProps(item, index);
    switch (dimension) {
      case 'web_assets':
        return <WebAssetRow item={item as never} {...p} />;
      case 'endpoints':
        return <EndpointRowView item={item as never} {...p} />;
      case 'services':
        return <ServiceRow item={item as never} {...p} />;
      case 'ips':
        return <IpRow item={item as never} {...p} />;
      case 'software':
        return <SoftwareRow item={item as never} {...p} />;
      case 'secrets':
        return <SecretRow item={item as never} {...p} />;
      case 'vulnerabilities':
        // Findings open their own screen; selection still works.
        return (
          <VulnerabilityRow
            item={item as never}
            projectId={project.id}
            selected={p.selected}
            onLongPress={p.onLongPress}
            onPress={selecting ? p.onPress : undefined}
          />
        );
    }
  };

  const items = list.items;
  const detailItems = useMemo(() => items, [items]);
  const facetCount = activeFacetCount(state);
  const where = scanId ? ' in this scan' : targetId ? ' on this target' : ' across the project';

  const header = (
    <>
      <SearchBar
        value={state.q}
        onChange={(q) => change({ ...state, q })}
        placeholder={spec.placeholder}
        mono
        submitOnly
      />
      {dimension === 'vulnerabilities' ? (
        <Tabs
          items={REVIEW_TABS as unknown as { key: ReviewTab; label: string }[]}
          value={state.review}
          onChange={(review) => change({ ...state, review })}
        />
      ) : null}
      <View style={styles.tools}>
        <Pressable
          onPress={() => setFacetsOpen(true)}
          style={[styles.tool, { backgroundColor: facetCount ? c.primary + '1f' : c.secondary, borderColor: c.border }]}
          accessibilityRole="button"
          accessibilityLabel="Filters"
        >
          <ListFilter size={15} color={facetCount ? c.primary : c.foreground} />
          <Text variant="caption" weight="medium" tone={facetCount ? 'primary' : 'default'}>
            Filters{facetCount ? ` · ${facetCount}` : ''}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setSortOpen(true)}
          style={[styles.tool, { backgroundColor: c.secondary, borderColor: c.border }]}
          accessibilityRole="button"
          accessibilityLabel="Sort and group"
        >
          <ArrowUpDown size={15} color={c.foreground} />
          <Text variant="caption" weight="medium">
            {cfg.sorts.find((s) => s.key === state.sort)?.label ?? 'Sort'}
            {groupBy ? ` · by ${schema?.group_dimensions.find((g) => g.key === groupBy)?.label ?? groupBy}` : ''}
          </Text>
        </Pressable>
        {canExport ? (
          <Pressable
            onPress={() => setExportOpen(true)}
            style={[styles.tool, { backgroundColor: c.secondary, borderColor: c.border }]}
            accessibilityRole="button"
            accessibilityLabel="Export"
          >
            <Download size={15} color={c.foreground} />
            <Text variant="caption" weight="medium">
              Export
            </Text>
          </Pressable>
        ) : null}
      </View>
      {Object.entries(state.facets).length ? (
        <View style={styles.tools}>
          {Object.entries(state.facets).flatMap(([key, values]) =>
            values.map((v) => (
              <Chip
                key={`${key}:${v}`}
                label={`${cfg.facets.find((f) => f.key === key)?.label ?? key}: ${v}`}
                onRemove={() =>
                  change({
                    ...state,
                    facets: { ...state.facets, [key]: values.filter((x) => x !== v) },
                  })
                }
              />
            )),
          )}
        </View>
      ) : null}
      {list.queryError ? (
        <Text variant="caption" tone="destructive">
          {list.queryError}
        </Text>
      ) : list.data ? (
        <Text variant="caption" tone="muted">
          {formatCount(list.total)}
          {list.capped ? '+' : ''} {list.total === 1 ? spec.noun : `${spec.noun}s`}
          {where}
          {selecting ? ' · long press to select more' : ' · long press to select'}
        </Text>
      ) : null}
    </>
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: spec.label }} />
      {groupBy ? (
        <GroupedList
          header={header}
          loading={groups.isLoading}
          error={groups.error}
          data={groups.data}
          onRetry={() => void groups.refetch()}
          onPick={(query) => {
            setGroupBy(null);
            change({ ...state, q: appendToken(state.q, query) });
          }}
        />
      ) : (
        <PagedList<Row>
          {...list}
          refetch={() => void list.refetch()}
          fetchNextPage={() => void list.fetchNextPage()}
          keyOf={(item) => keyOf(item)}
          renderItem={(item) => renderRow(item, items.indexOf(item))}
          header={header}
          emptyTitle={state.q || facetCount ? `No ${spec.noun}s match` : `No ${spec.noun}s yet`}
          emptyDescription={state.q || facetCount ? 'Try a broader query.' : 'Scans fill this list as they find results.'}
        />
      )}

      {selecting ? (
        <SelectionBar<Row>
          items={[...selected.values()]}
          noun={spec.noun}
          nounPlural={`${spec.noun}s`}
          copy={cfg.copy}
          hide={cfg.hide}
          onHide={hide}
          onClear={clearSelection}
          onExport={canExport ? () => setExportOpen(true) : undefined}
          extra={
            dimension === 'vulnerabilities' ? (
              <BulkTriage scope={scope} items={[...selected.values()] as never[]} onDone={clearSelection} />
            ) : null
          }
        />
      ) : null}

      <CreateExportSheet
        visible={exportOpen}
        onClose={() => setExportOpen(false)}
        projectId={project.id}
        dimension={dimension}
        subject={`${spec.noun}s${where}`}
        scanId={scanId}
        targetId={targetId ?? (!scanId && filter.targets.length === 1 ? filter.targets[0].id : undefined)}
        filters={filterBody(dimension, state)}
        ids={[...selected.values()].map((r) => r.id).filter((v): v is string => typeof v === 'string')}
        scopeNote={!scanId && !targetId && (filter.targets.length > 1 || !!filter.organization || !!filter.tag)}
      />
      <FacetSheet
        visible={facetsOpen}
        onClose={() => setFacetsOpen(false)}
        dimension={dimension}
        state={state}
        onChange={change}
        facets={facets.data}
        loading={facets.isLoading}
        error={facets.error}
        onRetry={() => void facets.refetch()}
      />
      <SortGroupSheet
        visible={sortOpen}
        onClose={() => setSortOpen(false)}
        dimension={dimension}
        state={state}
        onChange={change}
        groupBy={groupBy}
        onGroupBy={setGroupBy}
        schema={schema}
      />
      {detailIndex !== null && dimension !== 'vulnerabilities' ? (
        <ResultDetail
          dimension={dimension}
          scope={scope}
          items={detailItems}
          index={detailIndex}
          onIndex={setDetailIndex}
          onClose={() => setDetailIndex(null)}
          onFilter={(token) => {
            setDetailIndex(null);
            change({ ...state, q: appendToken(state.q, token) });
          }}
        />
      ) : null}
    </Screen>
  );
}

interface GroupedProps {
  header: ReactElement;
  loading: boolean;
  error: unknown;
  data: import('@/types/api').QueryGroups | undefined;
  onRetry: () => void;
  onPick: (query: string) => void;
}

function GroupedList({ header, loading, error, data, onRetry, onPick }: GroupedProps) {
  const c = useColors();
  return (
    <PagedList<import('@/types/api').QueryGroup>
      items={data?.groups ?? []}
      keyOf={(g) => g.value}
      isLoading={loading}
      error={error}
      refetch={onRetry}
      isRefetching={false}
      hasNextPage={false}
      isFetchingNextPage={false}
      fetchNextPage={() => undefined}
      header={
        <>
          {header}
          {data ? (
            <Text variant="caption" tone="muted">
              {formatCount(data.total_groups)} groups{data.truncated ? ' (largest shown)' : ''} · tap one to filter
            </Text>
          ) : null}
        </>
      }
      renderItem={(g) => (
        <ListRow
          title={g.label || g.value}
          chevron
          trailing={
            <View style={[styles.count, { backgroundColor: c.secondary }]}>
              <Text variant="caption" weight="medium">
                {formatCount(g.count)}
              </Text>
            </View>
          }
          onPress={() => onPick(g.query)}
        />
      )}
      emptyTitle="No groups"
      emptyDescription="Nothing in this scope to group."
    />
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tool: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  count: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full },
});
