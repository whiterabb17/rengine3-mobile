import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { ArrowUpDown, Download, HelpCircle, ListFilter } from 'lucide-react-native';
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { dimensionApi, scansApi, surfaceApi, type ResultScope } from '@/api/resources';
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
import { Chip, ListRow, Screen, SearchBar, Tabs, Text, toast } from '@/components/ui';
import { DIMENSION_SPECS, type Dimension } from '@/config/surface';
import { FocusedRescanSheet } from '@/features/scans/FocusedRescanSheet';
import { useSearchQuery } from '@/hooks/usePagedQuery';
import { useTargetScope } from '@/hooks/useTargetScope';
import { useRecentsStore } from '@/store/useRecentsStore';
import { scopeSignature } from '@/store/useScopeStore';
import { useFeature, useSessionStore } from '@/store/useSessionStore';
import { CreateExportSheet } from '@/features/exports/CreateExportSheet';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { LIVE_SCAN_STATUSES, type Project, type QueryLead } from '@/types/api';
import { formatCount } from '@/utils/format';
import { explorerApi } from './api';
import { BulkTriage } from './BulkTriage';
import { coverageApplies } from './coverage';
import { CoverageStrip } from './CoverageStrip';
import {
  ClassTabs,
  DimensionViews,
  ENDPOINT_CLASS_TABS,
  STATIC_CLASSES,
  EndpointActions,
  classTabFromState,
  hostFromState,
  IP_TABS,
  PROBED_TABS,
  SECRET_TABS,
  SOFTWARE_SEVERITY_TABS,
  SERVICE_CLASS_TABS,
  STATUS_TABS,
  SignalRow,
  VIEW_TABS,
  tabQuery,
  withoutClassTokens,
  type ViewMode,
} from './DimensionViews';
import {
  activeFacetCount,
  configFor,
  filterBody,
  hideStaticDefault,
  initialState,
  REVIEW_TABS,
  toggleFacet,
  type ExplorerState,
} from './dimensions';
import { canQueryRescan, canRescan, findingTemplates, pickSelection, querySelection } from './rescan';
import { ResultDetail } from './detail';
import { FacetSheet } from './FacetSheet';
import { useFindingNav } from './findingNav';
import { appendToken, appendTokens, hasToken, holdsQuery, joinQuery, toggleToken, withoutToken } from './query';
import { QueryAssist } from './QueryAssist';
import { applyQuerySuggestion, querySuggestions, suggestionKeepsDraft } from './query-suggest';
import { SelectionBar } from './SelectionBar';
import { DIMENSION_SIGNALS } from './signals';
import { SortGroupSheet } from './SortGroupSheet';

type Row = Record<string, unknown>;

interface Props {
  project: Project;
  dimension: Dimension;
  scanId?: string;
  targetId?: string;
  initialQuery?: string;
  initialView?: ViewMode;
  census?: boolean;
  embedded?: boolean;
}

/** Search, filter, sort, group, select and inspect one result dimension. */
export function ResultExplorer({
  project,
  dimension,
  scanId,
  targetId,
  initialQuery,
  initialView,
  census = true,
  embedded,
}: Props) {
  const c = useColors();
  const spec = DIMENSION_SPECS[dimension];
  const cfg = configFor<Row>(dimension);
  const serverId = useSessionStore((s) => s.serverId);
  const { scope: filter } = useTargetScope();
  const recents = useRecentsStore();
  const queryClient = useQueryClient();

  const [state, setState] = useState<ExplorerState>(() => {
    const next = initialState(dimension, initialQuery ?? '');
    if (initialView === 'tree' && dimension === 'endpoints') next.hideStatic = hideStaticDefault('tree');
    return next;
  });
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [facetsOpen, setFacetsOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [assistOpen, setAssistOpen] = useState(false);
  const [queryDraft, setQueryDraft] = useState(initialQuery ?? '');
  const [selected, setSelected] = useState<Map<string, Row>>(new Map());
  const [detailIndex, setDetailIndex] = useState<number | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [rescanOpen, setRescanOpen] = useState(false);
  const [rescanMatching, setRescanMatching] = useState(false);
  const [view, setView] = useState<ViewMode>(() =>
    initialView && VIEW_TABS[dimension]?.some((tab) => tab.key === initialView) ? initialView : 'list',
  );
  const [onlyShots, setOnlyShots] = useState(true);
  const [goneDetail, setGoneDetail] = useState<{ items: Record<string, unknown>[]; index: number } | null>(null);
  const [galleryDetail, setGalleryDetail] = useState<{ items: Record<string, unknown>[]; index: number } | null>(null);
  const [hideStaticPref, setHideStaticPref] = useState<Record<string, boolean>>({});
  const canExport = useFeature('reporting');
  const canDelete = useFeature('delete');
  const canScan = useFeature('scans');
  const holdsSecrets = useFeature('secrets');

  const scope: ResultScope = { projectId: project.id, scanId, targetId, filter };
  const scopeKey = [project.id, scanId ?? '', targetId ?? '', scanId || targetId ? '' : scopeSignature(filter)];

  const liveScan = useQuery({
    queryKey: ['scan', scanId, project.id],
    queryFn: () => scansApi.get(scanId!, project.id),
    enabled: !!scanId,
  });
  const liveRefresh = !!liveScan.data && LIVE_SCAN_STATUSES.includes(liveScan.data.status) ? 5_000 : false;
  const list = useSearchQuery<Row>(
    ['results', dimension, ...scopeKey, state],
    (offset) => explorerApi.search<Row>(dimension, scope, state, offset),
    true,
    liveRefresh,
  );
  const facets = useQuery({
    queryKey: ['results-facets', dimension, ...scopeKey],
    queryFn: () => explorerApi.facets(dimension, scope),
    enabled: facetsOpen || !!queryDraft.trim(),
    staleTime: 30_000,
  });
  const schemas = useQuery({
    queryKey: ['surface-schemas', serverId],
    queryFn: explorerApi.schemas,
    staleTime: 10 * 60_000,
  });
  const schema = schemas.data?.[dimension];
  const galleryShots = dimension === 'web_assets' && view === 'gallery' && onlyShots;
  const leads = useQuery({
    queryKey: ['results-leads', dimension, ...scopeKey, state, schema?.examples, galleryShots],
    queryFn: async () => {
      const fetched = await explorerApi.leads(dimension, scope, state, galleryShots);
      if (fetched.leads.length) return fetched.leads;
      return (schema?.examples ?? []).map((ex): QueryLead => ({ query: ex.query, description: ex.description }));
    },
    enabled: !!project.id && (dimension !== 'software' && dimension !== 'secrets' ? true : !!schema),
    staleTime: 30_000,
  });
  const filterQuery = String(filterBody(dimension, state).q ?? '');
  const leadQueries = (leads.data ?? []).slice(0, 8).map((lead) => joinQuery(filterQuery, lead.query));
  const leadCounts = useQuery({
    queryKey: ['results-lead-counts', dimension, ...scopeKey, filterQuery, leadQueries, galleryShots],
    queryFn: () => explorerApi.counts(dimension, scope, leadQueries, state, galleryShots),
    enabled: !!leads.data?.length,
    staleTime: 30_000,
  });
  const tabs = useQuery({
    queryKey: ['results-tabs', dimension, ...scopeKey, state, galleryShots],
    queryFn: () =>
      explorerApi.tabs(dimension, scope, { ...state, q: withoutClassTokens(dimension, state.q) }, galleryShots),
    enabled: !!project.id && dimension !== 'software' && dimension !== 'secrets',
    staleTime: 15_000,
    refetchInterval: liveRefresh,
  });
  const countedTabs = dimension === 'secrets' ? SECRET_TABS : dimension === 'software' ? SOFTWARE_SEVERITY_TABS : null;
  const countedTabCounts = useQuery({
    queryKey: ['results-counted-tabs', dimension, ...scopeKey, filterQuery, state.sort, state.order, state.facets],
    queryFn: async () => {
      const items = countedTabs ?? [];
      const cleared = withoutClassTokens(dimension, filterQuery);
      const queries = items.map((tab) => {
        const token = tabQuery(dimension, tab.key);
        return token ? appendToken(cleared, token) : cleared;
      });
      const counted = await explorerApi.counts(dimension, scope, queries, state, galleryShots);
      return Object.fromEntries(items.map((tab, index) => [tab.key, counted.counts[queries[index]] ?? 0]));
    },
    enabled: !!project.id && !!countedTabs,
    staleTime: 15_000,
    refetchInterval: liveRefresh,
  });
  const tabCounts = countedTabs ? countedTabCounts.data : tabs.data?.counts;
  const classTab = classTabFromState(dimension, state.q, state.facets.exposure?.[0]);
  const withCounts = <T extends { key: string; label: string }>(items: readonly T[]) =>
    items.map((item) => ({ ...item, count: tabCounts?.[item.key] }));
  const leadChips = (leads.data ?? []).slice(0, 8).map((lead, index) => ({
    ...lead,
    count: leadCounts.data?.counts[leadQueries[index]] ?? lead.count,
    capped: leadCounts.data?.capped[leadQueries[index]] ?? lead.capped,
  }));
  const groups = useQuery({
    queryKey: ['results-groups', dimension, ...scopeKey, state, groupBy],
    queryFn: () => explorerApi.groups(dimension, scope, state, groupBy!),
    enabled: !!groupBy && !(dimension === 'secrets' && groupBy === 'value' && !holdsSecrets),
  });
  const coverage = useQuery({
    queryKey: ['coverage', dimension, ...scopeKey],
    queryFn: async () => {
      if (dimension === 'vulnerabilities') return { rows: await dimensionApi.vulnCoverage(scope) };
      if (dimension === 'endpoints') return { rows: await dimensionApi.endpointCoverage(scope) };
      if (dimension === 'secrets') return { secrets: await dimensionApi.secretCoverage(scope) };
      return {};
    },
    enabled:
      coverageApplies(dimension) && (dimension === 'endpoints' ? !!scanId : !!project.id),
  });
  const softwareCoverage = useQuery({
    queryKey: ['coverage', 'software', ...scopeKey],
    queryFn: () => dimensionApi.softwareCoverage(scope),
    enabled: dimension === 'software' && !!project.id,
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
    setQueryDraft(next.q);
    clearSelection();
    if (next.q.trim()) recents.rememberQuery({ dimension, q: next.q.trim() });
  };
  const applyView = (next: ViewMode) => {
    setView(next);
    if (dimension !== 'endpoints' || next === 'gone') return;
    const hideStatic = hideStaticPref[next] ?? hideStaticDefault(next);
    if (hideStatic !== state.hideStatic) change({ ...state, hideStatic });
  };
  const hide = (tokens: string[]) => {
    change({ ...state, q: appendTokens(state.q, tokens) });
    clearSelection();
  };

  const items = list.items;
  useEffect(() => {
    if (dimension === 'vulnerabilities') {
      useFindingNav.getState().setEntries(
        items.map((item) => ({
          id: String(item.id),
          scanId: typeof item.scan_id === 'string' ? item.scan_id : scanId,
        })),
      );
    }
  }, [dimension, items, scanId]);
  useEffect(() => {
    if (dimension === 'secrets' && groupBy === 'value' && !holdsSecrets) setGroupBy(null);
  }, [dimension, groupBy, holdsSecrets]);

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

  const detailItems = useMemo(() => items, [items]);
  const facetCount = activeFacetCount(state);
  const where = scanId ? ' in this scan' : targetId ? ' on this target' : ' across the project';
  const timelineOffered = !!scanId && census;
  const viewTabs = VIEW_TABS[dimension]?.filter((tab) => tab.key !== 'timeline' || timelineOffered);
  useEffect(() => {
    if (view === 'timeline' && !timelineOffered) setView('list');
  }, [view, timelineOffered]);
  useEffect(() => {
    if (view !== 'list' && !VIEW_TABS[dimension]?.some((tab) => tab.key === view)) setView('list');
  }, [dimension, view]);

  const applyClass = (tab: string) => {
    if (dimension === 'ips') {
      const facets = { ...state.facets };
      if (tab === 'all') delete facets.exposure;
      else facets.exposure = [tab];
      change({ ...state, facets });
      return;
    }
    const token = tabQuery(dimension, tab);
    const keys = [
      ...STATUS_TABS,
      ...ENDPOINT_CLASS_TABS,
      ...SERVICE_CLASS_TABS,
      ...IP_TABS,
      ...SECRET_TABS,
      ...SOFTWARE_SEVERITY_TABS,
    ].map((t) => t.key);
    const cleared = keys.reduce((q, key) => {
      const t = tabQuery(dimension, key);
      return t ? withoutToken(q, t) : q;
    }, state.q);
    change({ ...state, q: token ? appendToken(cleared, token) : cleared });
  };

  const remove = useMutation({
    mutationFn: () =>
      surfaceApi.remove(
        project.id,
        { dimension, ids: [...selected.keys()], key: dimension === 'ips' ? 'ip' : null },
        scanId,
      ),
    onSuccess: (result) => {
      toastDeleted(result.deleted);
      clearSelection();
      void queryClient.invalidateQueries({ queryKey: ['results', dimension] });
    },
    onError: (e) => toast.error(e),
  });

  const confirmDelete = () =>
    Alert.alert('Delete selected results?', 'This cannot be undone.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove.mutate() },
    ]);

  const header = (
    <>
      <View style={styles.searchRow}>
        <View style={styles.flex}>
          <SearchBar
            value={queryDraft}
            onChange={(q) => change({ ...state, q })}
            onDraft={setQueryDraft}
            placeholder={spec.placeholder}
            mono
            submitOnly
          />
        </View>
        <Pressable onPress={() => setAssistOpen(true)} accessibilityLabel="Query help" style={styles.help}>
          <HelpCircle size={18} color={c.foreground} />
        </Pressable>
      </View>
      {queryDraft.trim() ? (
        <View style={styles.suggest}>
          {querySuggestions(schema, queryDraft, facets.data)
            .slice(0, 8)
            .map((s) => (
              <Chip
                key={s.label}
                label={s.label}
                mono
                onPress={() => {
                  const next = applyQuerySuggestion(queryDraft, s.insert);
                  if (suggestionKeepsDraft(s.insert)) setQueryDraft(next);
                  else change({ ...state, q: next });
                }}
              />
            ))}
        </View>
      ) : null}
      {leadChips.filter((lead) => !holdsQuery(state.q, lead.query)).length ? (
        <View style={styles.suggest}>
          {leadChips
            .filter((lead) => !holdsQuery(state.q, lead.query))
            .map((lead) => (
              <Chip
                key={lead.query}
                label={lead.count != null ? `${lead.description} ${lead.count}${lead.capped ? '+' : ''}` : lead.description}
                onPress={() => change({ ...state, q: joinQuery(state.q, lead.query) })}
              />
            ))}
        </View>
      ) : null}
      {viewTabs ? <Tabs items={viewTabs} value={view} onChange={applyView} /> : null}
      {dimension === 'web_assets' && (view === 'list' || view === 'gallery') ? (
        <ClassTabs items={STATUS_TABS} value={classTab} onChange={applyClass} counts={tabCounts} />
      ) : null}
      {dimension === 'endpoints' ? (
        <ClassTabs
          items={
            state.hideStatic
              ? ENDPOINT_CLASS_TABS.filter((tab) => tab.key === 'all' || !STATIC_CLASSES.has(tab.key))
              : ENDPOINT_CLASS_TABS
          }
          value={classTab}
          onChange={applyClass}
          counts={tabCounts}
        />
      ) : null}
      {dimension === 'endpoints' ? (
        <>
          <ClassTabs
            items={PROBED_TABS}
            value={state.probed === true ? 'probed' : state.probed === false ? 'unprobed' : 'all'}
            onChange={(tab) =>
              change({
                ...state,
                probed: tab === 'probed' ? true : tab === 'unprobed' ? false : null,
              })
            }
          />
          <Chip
            label="Hide static"
            selected={state.hideStatic}
            onPress={() => {
              const hideStatic = !state.hideStatic;
              setHideStaticPref((prev) => ({ ...prev, [view]: hideStatic }));
              if (hideStatic && STATIC_CLASSES.has(classTab)) applyClass('all');
              change({ ...state, hideStatic });
            }}
          />
          {view === 'tree' && !hostFromState(state) ? (
            <Chip
              label="Hide root-only web assets"
              selected={state.hideRootOnly}
              onPress={() => change({ ...state, hideRootOnly: !state.hideRootOnly })}
            />
          ) : null}
        </>
      ) : null}
      {dimension === 'services' && view === 'list' ? (
        <ClassTabs items={SERVICE_CLASS_TABS} value={classTab} onChange={applyClass} counts={tabCounts} />
      ) : null}
      {dimension === 'ips' ? <ClassTabs items={IP_TABS} value={classTab} onChange={applyClass} counts={tabCounts} /> : null}
      {dimension === 'secrets' ? (
        <ClassTabs items={SECRET_TABS} value={classTab} onChange={applyClass} counts={tabCounts} />
      ) : null}
      {dimension === 'software' ? (
        <ClassTabs
          items={SOFTWARE_SEVERITY_TABS.filter(
            (tab) => tab.key === 'all' || tab.key === classTab || !tabCounts || (tabCounts[tab.key] ?? 0) > 0,
          )}
          value={classTab}
          onChange={applyClass}
          counts={tabCounts}
        />
      ) : null}
      {dimension === 'vulnerabilities' ? (
        <Tabs
          items={withCounts(REVIEW_TABS)}
          value={state.review}
          onChange={(review) => change({ ...state, review })}
        />
      ) : null}
      {dimension === 'vulnerabilities' ? (
        <Chip
          label="Info hidden"
          selected={!state.includeInfo}
          onPress={() => change({ ...state, includeInfo: !state.includeInfo })}
        />
      ) : null}
      <SignalRow
        chips={DIMENSION_SIGNALS[dimension]}
        active={(token) => hasToken(state.q, token)}
        onToggle={(token) => change({ ...state, q: toggleToken(state.q, token) })}
      />
      {coverageApplies(dimension) && (dimension === 'endpoints' ? !!scanId : !!project.id) ? (
        <CoverageStrip
          dimension={dimension}
          rows={coverage.data?.rows}
          secrets={coverage.data?.secrets}
          loading={coverage.isLoading}
          error={coverage.error}
          onRetry={() => void coverage.refetch()}
        />
      ) : null}
      {dimension === 'software' ? (
        softwareCoverage.isLoading ? (
          <Text variant="caption" tone="muted">
            Loading coverage…
          </Text>
        ) : softwareCoverage.error ? (
          <Text variant="caption" tone="destructive">
            Software coverage could not be loaded.
          </Text>
        ) : softwareCoverage.data ? (
          <>
            {!softwareCoverage.data.feed_ready ? (
              <Text variant="caption" tone="muted">
                The NVD corpus has not been downloaded. Turn on feed downloads in Arsenal.
              </Text>
            ) : softwareCoverage.data.components > 0 ? (
              <Text variant="caption" tone="muted">
                {formatCount(softwareCoverage.data.mapped)} of {formatCount(softwareCoverage.data.components)} reported
                components map to an NVD product.
              </Text>
            ) : null}
            {softwareCoverage.data.capped_at != null ? (
              <Text variant="caption" tone="muted">
                Matching stopped at {formatCount(softwareCoverage.data.capped_at)} software CVEs per scan. Known exploited
                and higher-severity matches are stored first.
              </Text>
            ) : null}
            {softwareCoverage.data.stale ? (
              <Text variant="caption" tone="muted">
                The NVD corpus is stale
                {softwareCoverage.data.feed_age_hours != null
                  ? ` · ${Math.round(softwareCoverage.data.feed_age_hours)} hours old`
                  : ''}
                .
              </Text>
            ) : null}
          </>
        ) : null
      ) : null}
      {dimension === 'endpoints' ? <EndpointActions scope={scope} host={hostFromState(state)} /> : null}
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
        {canScan && canQueryRescan(dimension) ? (
          <Pressable
            onPress={() => {
              setRescanMatching(true);
              setRescanOpen(true);
            }}
            style={[styles.tool, { backgroundColor: c.secondary, borderColor: c.border }]}
            accessibilityRole="button"
            accessibilityLabel="Rescan matching"
          >
            <Text variant="caption" weight="medium">
              Rescan matching
            </Text>
          </Pressable>
        ) : null}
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
                onRemove={() => change(toggleFacet(dimension, state, key, v))}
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

  const body = (
    <>
      {!embedded ? <Stack.Screen options={{ title: spec.label }} /> : null}
      {view !== 'list' ? (
        <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 24 }}>
          {header}
          <DimensionViews
            dimension={dimension}
            scope={scope}
            state={state}
            view={view}
            census={census}
            onlyShots={onlyShots}
            onOnlyShots={setOnlyShots}
            onFilter={(query) => {
              applyView('list');
              change({ ...state, q: query, hideStatic: hideStaticPref.list ?? hideStaticDefault('list') });
            }}
            onQuery={(query) => change({ ...state, q: query })}
            onOpenGone={(goneItems, index) =>
              setGoneDetail({ items: goneItems as unknown as Record<string, unknown>[], index })
            }
            onOpenWeb={(items, index) =>
              setGalleryDetail({ items: items as unknown as Record<string, unknown>[], index })
            }
          />
        </ScrollView>
      ) : groupBy ? (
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
          onDelete={canDelete ? confirmDelete : undefined}
          onRescan={
            canScan && canRescan(dimension)
              ? () => {
                  setRescanMatching(false);
                  setRescanOpen(true);
                }
              : undefined
          }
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
        ids={[...selected.keys()]}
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
      <QueryAssist
        visible={assistOpen}
        onClose={() => setAssistOpen(false)}
        schema={schema}
        facets={facets.data}
        query={queryDraft}
        recents={recents.queries.filter((q) => q.dimension === dimension).map((q) => q.q)}
        leads={leadChips}
        onPick={(q) => change({ ...state, q })}
        onDraft={setQueryDraft}
      />
      <FocusedRescanSheet
        visible={rescanOpen}
        onClose={() => {
          setRescanOpen(false);
          setRescanMatching(false);
        }}
        projectId={project.id}
        body={
          rescanMatching
            ? { dimension, selection: querySelection(dimension, state, scanId) }
            : {
                dimension,
                selection: pickSelection(dimension, [...selected.values()], scanId),
                ...(dimension === 'vulnerabilities'
                  ? { template_ids: findingTemplates([...selected.values()]) }
                  : {}),
              }
        }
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
          onStructure={(token) => {
            setDetailIndex(null);
            applyView('tree');
            change({
              ...state,
              q: token,
              hideStatic: hideStaticPref.tree ?? hideStaticDefault('tree'),
            });
          }}
        />
      ) : null}
      {galleryDetail && dimension === 'web_assets' ? (
        <ResultDetail
          dimension="web_assets"
          scope={scope}
          items={galleryDetail.items}
          index={galleryDetail.index}
          onIndex={(index) => setGalleryDetail((current) => (current ? { ...current, index } : current))}
          onClose={() => setGalleryDetail(null)}
          onFilter={(token) => {
            setGalleryDetail(null);
            applyView('list');
            change({ ...state, q: appendToken(state.q, token) });
          }}
        />
      ) : null}
      {goneDetail && dimension === 'endpoints' ? (
        <ResultDetail
          dimension="endpoints"
          scope={scope}
          items={goneDetail.items}
          index={goneDetail.index}
          onIndex={(index) => setGoneDetail((current) => (current ? { ...current, index } : current))}
          onClose={() => setGoneDetail(null)}
          onFilter={(token) => {
            setGoneDetail(null);
            applyView('list');
            change({ ...state, q: appendToken(state.q, token), hideStatic: hideStaticPref.list ?? hideStaticDefault('list') });
          }}
          onStructure={(token) => {
            setGoneDetail(null);
            applyView('tree');
            change({
              ...state,
              q: token,
              hideStatic: hideStaticPref.tree ?? hideStaticDefault('tree'),
            });
          }}
        />
      ) : null}
    </>
  );

  if (embedded) return <View style={styles.flex}>{body}</View>;
  return <Screen>{body}</Screen>;
}

function toastDeleted(n: number) {
  // Imported lazily to keep the explorer module graph small.
  void import('@/components/ui').then(({ toast }) => toast.success(`${n} deleted`));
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
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  suggest: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  help: { padding: 8 },
  flex: { flex: 1 },
});
