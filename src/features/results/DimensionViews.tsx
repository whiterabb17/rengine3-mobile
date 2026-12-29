import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { dimensionApi, resultsApi, type ResultScope } from '@/api/resources';
import { AuthedImage } from '@/components/AuthedImage';
import { ImageViewer } from '@/components/ImageViewer';
import { Button, Chip, EmptyState, ErrorState, ListRow, SkeletonList, Tabs, Text, toast } from '@/components/ui';
import type { Dimension } from '@/config/surface';
import type { EndpointRow, EndpointTreeNode, WebAsset } from '@/types/api';
import { formatCount } from '@/utils/format';
import { explorerApi } from './api';
import { filterBody, pageBody, timelineBody, type ExplorerState } from './dimensions';
import { exactToken, filterToken, hostFromState, withoutToken } from './query';
import { useFeature } from '@/store/useSessionStore';

export { hostFromState };

export type ViewMode = 'list' | 'gallery' | 'timeline' | 'tree' | 'checks' | 'gone';

export const VIEW_TABS: Partial<Record<Dimension, { key: ViewMode; label: string }[]>> = {
  web_assets: [
    { key: 'list', label: 'List' },
    { key: 'gallery', label: 'Gallery' },
    { key: 'timeline', label: 'Timeline' },
  ],
  endpoints: [
    { key: 'list', label: 'List' },
    { key: 'tree', label: 'Tree' },
    { key: 'gone', label: 'Gone' },
  ],
  services: [
    { key: 'list', label: 'List' },
    { key: 'timeline', label: 'Timeline' },
  ],
  vulnerabilities: [
    { key: 'list', label: 'Findings' },
    { key: 'checks', label: 'Checks' },
    { key: 'timeline', label: 'Timeline' },
  ],
};

export const STATUS_TABS = [
  { key: 'all', label: 'All' },
  { key: '2xx', label: '2xx OK' },
  { key: '3xx', label: '3xx Redirect' },
  { key: '4xx', label: '4xx Client error' },
  { key: '5xx', label: '5xx Server error' },
  { key: 'none', label: 'No status' },
] as const;

export const STATIC_CLASSES = new Set(['style', 'image', 'media']);

export const ENDPOINT_CLASS_TABS = [
  { key: 'all', label: 'All' },
  { key: 'page', label: 'Pages' },
  { key: 'api', label: 'API' },
  { key: 'script', label: 'Scripts' },
  { key: 'data', label: 'Data' },
  { key: 'document', label: 'Documents' },
  { key: 'archive_file', label: 'Archives' },
  { key: 'style', label: 'Styles' },
  { key: 'image', label: 'Images' },
  { key: 'media', label: 'Media' },
  { key: 'other', label: 'Other' },
] as const;

export const SERVICE_CLASS_TABS = [
  { key: 'all', label: 'All' },
  { key: 'web', label: 'Web' },
  { key: 'remote', label: 'Remote access' },
  { key: 'database', label: 'Data store' },
  { key: 'mail', label: 'Mail' },
  { key: 'infra', label: 'Infrastructure' },
  { key: 'other', label: 'Other' },
] as const;

export const IP_TABS = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open ports' },
  { key: 'responding', label: 'Responding' },
  { key: 'quiet', label: 'No response' },
] as const;

export const SECRET_TABS = [
  { key: 'all', label: 'All' },
  { key: 'exposed', label: 'Exposed' },
  { key: 'public', label: 'Public' },
  { key: 'expired', label: 'Expired' },
] as const;

export const SOFTWARE_SEVERITY_TABS = [
  { key: 'all', label: 'All' },
  { key: 'critical', label: 'Critical' },
  { key: 'high', label: 'High' },
  { key: 'medium', label: 'Medium' },
  { key: 'low', label: 'Low' },
  { key: 'info', label: 'Info' },
] as const;

export const PROBED_TABS = [
  { key: 'all', label: 'All' },
  { key: 'probed', label: 'Browsed' },
  { key: 'unprobed', label: 'Not browsed' },
] as const;

const WEB_FLAGS = [
  { key: 'all', label: 'All' },
  { key: 'new', label: 'New' },
  { key: 'gone', label: 'Gone' },
  { key: 'changed', label: 'Changed' },
  { key: 'ephemeral', label: 'Ephemeral' },
  { key: 'flapping', label: 'Flapping' },
  { key: 'attribute', label: 'Attribute' },
] as const;

const ADDRESS_FLAGS = [
  { key: 'all', label: 'All' },
  { key: 'opened', label: 'Opened' },
  { key: 'closed', label: 'Closed' },
  { key: 'new', label: 'New' },
  { key: 'gone', label: 'Gone' },
  { key: 'software', label: 'Software' },
  { key: 'flapping', label: 'Flapping' },
] as const;

const PORT_FLAGS = [
  { key: 'all', label: 'All' },
  { key: 'spread', label: 'Spread' },
  { key: 'shrank', label: 'Shrank' },
  { key: 'new', label: 'New' },
  { key: 'gone', label: 'Gone' },
] as const;

const LIFESPAN_FLAGS = [
  { key: 'all', label: 'All' },
  { key: 'regressed', label: 'Regressed' },
  { key: 'new', label: 'New' },
  { key: 'open', label: 'Open' },
  { key: 'fixed', label: 'Fixed' },
  { key: 'set_aside', label: 'Set aside' },
] as const;

const CHECK_FLAGS = [
  { key: 'all', label: 'All' },
  { key: 'spread', label: 'Spread' },
  { key: 'shrank', label: 'Shrank' },
  { key: 'cleared', label: 'Cleared' },
  { key: 'library_new', label: 'Library new' },
] as const;

const PAGE = 50;
const MAX_SIZE = 200;
const MAX_WINDOW = 50;

export function tabQuery(dimension: Dimension, tab: string): string | null {
  if (tab === 'all') return null;
  if (dimension === 'web_assets') return `status:${tab}`;
  if (dimension === 'endpoints') return `class:${tab}`;
  if (dimension === 'services') return `class:${tab}`;
  if (dimension === 'ips') return null;
  if (dimension === 'secrets') return `state:${tab}`;
  if (dimension === 'software') return `severity:${tab}`;
  return null;
}

const CLASS_TAB_KEYS: Partial<Record<Dimension, readonly string[]>> = {
  web_assets: STATUS_TABS.map((tab) => tab.key),
  endpoints: ENDPOINT_CLASS_TABS.map((tab) => tab.key),
  services: SERVICE_CLASS_TABS.map((tab) => tab.key),
  secrets: SECRET_TABS.map((tab) => tab.key),
  software: SOFTWARE_SEVERITY_TABS.map((tab) => tab.key),
};

/** The class/status/severity/state tab currently written into the query or IP exposure facet. */
export function classTabFromState(dimension: Dimension, q: string, exposure?: string): string {
  if (dimension === 'ips') return exposure || 'all';
  const field =
    dimension === 'web_assets' ? 'status' : dimension === 'secrets' ? 'state' : dimension === 'software' ? 'severity' : 'class';
  const keys = CLASS_TAB_KEYS[dimension] ?? [];
  const found = [...q.matchAll(new RegExp(`(?:^|\\s)${field}:([a-z0-9_]+)`, 'gi'))]
    .map((match) => match[1].toLowerCase())
    .filter((key) => keys.includes(key) && key !== 'all');
  if (!found.length) return 'all';
  return found.length === 1 ? found[0] : '';
}

/** Drop the class/status tab token so tab counts stay independent of the selected tab. */
export function withoutClassTokens(dimension: Dimension, q: string): string {
  return (CLASS_TAB_KEYS[dimension] ?? []).reduce((next, key) => {
    const token = tabQuery(dimension, key);
    return token ? withoutToken(next, token) : next;
  }, q);
}

function withoutHostToken(q: string, host: string): string {
  return withoutToken(withoutToken(q, exactToken('host', host)), filterToken('host', host));
}

interface Props {
  dimension: Dimension;
  scope: ResultScope;
  state: ExplorerState;
  view: ViewMode;
  census?: boolean;
  onlyShots?: boolean;
  onOnlyShots?: (value: boolean | ((current: boolean) => boolean)) => void;
  onFilter: (query: string) => void;
  onQuery?: (query: string) => void;
  onOpenGone?: (items: EndpointRow[], index: number) => void;
  onOpenWeb?: (items: WebAsset[], index: number) => void;
}

function scoped(scope: ResultScope) {
  return !!scope.projectId;
}

function capSize(n: number) {
  return Math.min(MAX_SIZE, Math.max(1, n));
}

function verifyDir(node: EndpointTreeNode): string | null {
  return node.kind === 'host' ? null : node.path || null;
}

function queueVerify(scope: ResultScope, host: string, dirPath: string | null) {
  return dimensionApi
    .endpointsVerify(scope, { host, dir_path: dirPath, limit: 200 })
    .then((r) =>
      toast.success(
        r.accepted
          ? `Queued ${r.queued} endpoints${r.unverified ? ` · ${r.unverified} still unverified` : ''}`
          : 'Verification was not accepted for this scan.',
      ),
    )
    .catch((e) => toast.error(e));
}

export function DimensionViews({
  dimension,
  scope,
  state,
  view,
  census = true,
  onlyShots: onlyShotsProp,
  onOnlyShots,
  onFilter,
  onQuery,
  onOpenGone,
  onOpenWeb,
}: Props) {
  const canScan = useFeature('scans');
  const body = filterBody(dimension, state);
  const history = timelineBody(dimension, state);
  const [shot, setShot] = useState<{ path: string; title: string } | null>(null);
  const [flag, setFlag] = useState('all');
  const [svcMode, setSvcMode] = useState<'address' | 'port'>('address');
  const [vulnMode, setVulnMode] = useState<'lifespans' | 'checks'>('lifespans');
  const [windowSize, setWindowSize] = useState(25);
  const [rowPages, setRowPages] = useState(1);
  const [treeMode, setTreeMode] = useState<'host' | 'merged'>('host');
  const [openHost, setOpenHost] = useState<string | null>(null);
  const [hostPage, setHostPage] = useState(1);
  const [treeSize, setTreeSize] = useState(PAGE);
  const [gonePage, setGonePage] = useState(1);
  const [mergedPage, setMergedPage] = useState(1);
  const [checkOffset, setCheckOffset] = useState(0);
  const [onlyShotsLocal, setOnlyShotsLocal] = useState(true);
  const onlyShots = onlyShotsProp ?? onlyShotsLocal;
  const setOnlyShots = onOnlyShots ?? setOnlyShotsLocal;
  const [groupRenders, setGroupRenders] = useState(false);
  const [galleryPages, setGalleryPages] = useState(1);
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const flagValue = flag === 'all' ? null : flag;
  const scanBound = !!scope.scanId;
  const namedHost = hostFromState(state);
  const host = namedHost ?? openHost;
  const bodyKey = JSON.stringify(body);

  useEffect(() => {
    if (view !== 'tree' || !namedHost) return;
    setOpenHost(null);
    setTreeMode('host');
  }, [view, namedHost, state.q]);

  useEffect(() => {
    setRowPages(1);
    setHostPage(1);
    setTreeSize(PAGE);
    setGonePage(1);
    setMergedPage(1);
    setCheckOffset(0);
    setGalleryPages(1);
  }, [bodyKey, view, dimension, onlyShots, groupRenders]);

  const gallery = useQuery({
    queryKey: ['view', 'gallery', scope, body],
    queryFn: () => dimensionApi.renders(scope, { ...body, screenshot: onlyShots || undefined, limit: PAGE, offset: 0 }),
    enabled: view === 'gallery' && groupRenders && scoped(scope),
  });
  const galleryAssets = useQuery({
    queryKey: ['view', 'gallery-assets', scope, body, onlyShots, galleryPages],
    queryFn: async () => {
      const items: WebAsset[] = [];
      let total = 0;
      let error: { message: string } | null = null;
      for (let page = 0; page < galleryPages; page++) {
        const result = await explorerApi.webSearch(scope, {
          ...pageBody('web_assets', state, page * PAGE, PAGE),
          screenshot: onlyShots,
        });
        items.push(...result.items);
        total = result.total;
        error = result.error ?? null;
        if (items.length >= total || !result.items.length) break;
      }
      return { items, total, error };
    },
    enabled: view === 'gallery' && !groupRenders && scoped(scope),
  });
  const webTimeline = useQuery({
    queryKey: ['view', 'web-timeline', scope, body, flagValue, windowSize, rowPages],
    queryFn: async () => {
      const items = [];
      let offset = 0;
      let last = await dimensionApi.webTimeline(scope, {
        ...history,
        window: Math.min(MAX_WINDOW, windowSize),
        flag: flagValue,
        limit: PAGE,
        offset,
      });
      items.push(...(last.items ?? []));
      while (offset + PAGE < rowPages * PAGE && items.length < last.total && last.items?.length) {
        offset += PAGE;
        last = await dimensionApi.webTimeline(scope, {
          ...history,
          window: Math.min(MAX_WINDOW, windowSize),
          flag: flagValue,
          limit: PAGE,
          offset,
        });
        items.push(...(last.items ?? []));
      }
      return { ...last, items };
    },
    enabled: view === 'timeline' && dimension === 'web_assets' && scanBound && census,
  });
  const hosts = useQuery({
    queryKey: ['view', 'tree-hosts', scope, body, hostPage],
    queryFn: async () => {
      const items = [];
      let page = 1;
      let total = 0;
      let total_endpoints = 0;
      let root_only = 0;
      while (page <= hostPage) {
        const result = await dimensionApi.treeHosts(scope, { ...body, page, size: PAGE });
        items.push(...result.items);
        total = result.total;
        total_endpoints = result.total_endpoints;
        root_only = result.root_only;
        if (items.length >= total || !result.items.length) break;
        page += 1;
      }
      return { items, total, total_endpoints, root_only };
    },
    enabled: view === 'tree' && treeMode === 'host' && !host && scoped(scope),
  });
  const tree = useQuery({
    queryKey: ['view', 'tree', scope, body, host, treeSize],
    queryFn: () => dimensionApi.endpointTree(scope, 'host', { ...body, host, page: 1, size: capSize(treeSize) }),
    enabled: view === 'tree' && treeMode === 'host' && !!host && scoped(scope),
  });
  const merged = useQuery({
    queryKey: ['view', 'tree-merged', scope, body, mergedPage],
    queryFn: async () => {
      const items = [];
      let page = 1;
      let total = 0;
      let truncated = false;
      let error: { message: string } | null | undefined;
      while (page <= mergedPage) {
        const result = await dimensionApi.mergedLeaves(scope, { ...body, page, size: PAGE });
        items.push(...result.items);
        total = result.total;
        truncated = result.truncated;
        error = result.error;
        if (items.length >= total || !result.items.length) break;
        page += 1;
      }
      return { items, total, truncated, error };
    },
    enabled: view === 'tree' && treeMode === 'merged' && scoped(scope),
  });
  const gone = useQuery({
    queryKey: ['view', 'gone', scope, body, gonePage],
    queryFn: async () => {
      const items = [];
      let page = 1;
      let total = 0;
      let previous_scan_at: string | null = null;
      let error: { message: string } | null | undefined;
      while (page <= gonePage) {
        const result = await dimensionApi.endpointsGone(scope, { ...body, page, size: PAGE });
        items.push(...result.items);
        total = result.total;
        previous_scan_at = result.previous_scan_at;
        error = result.error;
        if (items.length >= total || !result.items.length) break;
        page += 1;
      }
      return { items, total, previous_scan_at, error };
    },
    enabled: view === 'gone' && scanBound,
  });
  const checks = useQuery({
    queryKey: ['view', 'checks', scope, body, checkOffset],
    queryFn: async () => {
      const items = [];
      let offset = 0;
      let total = 0;
      let error: { message: string } | null | undefined;
      while (offset <= checkOffset) {
        const result = await resultsApi.issues(scope, { ...body, limit: PAGE, offset });
        items.push(...result.items);
        total = result.total;
        error = result.error;
        if (items.length >= total || !result.items.length) break;
        offset += PAGE;
      }
      return { items, total, error };
    },
    enabled: view === 'checks',
  });
  const serviceTimeline = useQuery({
    queryKey: ['view', 'svc-timeline', scope, body, svcMode, flagValue, windowSize, rowPages],
    queryFn: async () => {
      let offset = 0;
      let last = await dimensionApi.serviceTimeline(scope, {
        ...history,
        window: Math.min(MAX_WINDOW, windowSize),
        mode: svcMode,
        flag: flagValue,
        limit: PAGE,
        offset,
      });
      const addresses = [...(last.addresses ?? [])];
      const ports = [...(last.ports ?? [])];
      const shown = () => (svcMode === 'port' ? ports.length : addresses.length);
      while (offset + PAGE < rowPages * PAGE && shown() < last.total) {
        offset += PAGE;
        last = await dimensionApi.serviceTimeline(scope, {
          ...history,
          window: Math.min(MAX_WINDOW, windowSize),
          mode: svcMode,
          flag: flagValue,
          limit: PAGE,
          offset,
        });
        addresses.push(...(last.addresses ?? []));
        ports.push(...(last.ports ?? []));
        if (!(svcMode === 'port' ? last.ports?.length : last.addresses?.length)) break;
      }
      return { ...last, addresses, ports };
    },
    enabled: view === 'timeline' && dimension === 'services' && scanBound && census,
  });
  const vulnTimeline = useQuery({
    queryKey: ['view', 'vuln-timeline', scope, body, vulnMode, flagValue, windowSize, rowPages],
    queryFn: async () => {
      let offset = 0;
      let last = await dimensionApi.vulnTimeline(scope, {
        ...history,
        window: Math.min(MAX_WINDOW, windowSize),
        mode: vulnMode,
        flag: flagValue,
        limit: PAGE,
        offset,
      });
      const items = [...(last.items ?? [])];
      const checks = [...(last.checks ?? [])];
      const shown = () => (vulnMode === 'checks' ? checks.length : items.length);
      while (offset + PAGE < rowPages * PAGE && shown() < last.total) {
        offset += PAGE;
        last = await dimensionApi.vulnTimeline(scope, {
          ...history,
          window: Math.min(MAX_WINDOW, windowSize),
          mode: vulnMode,
          flag: flagValue,
          limit: PAGE,
          offset,
        });
        items.push(...(last.items ?? []));
        checks.push(...(last.checks ?? []));
        if (!(vulnMode === 'checks' ? last.checks?.length : last.items?.length)) break;
      }
      return { ...last, items, checks };
    },
    enabled: view === 'timeline' && dimension === 'vulnerabilities' && scanBound && census,
  });

  const goneItems = useMemo(() => gone.data?.items ?? [], [gone.data]);
  const checkItems = checks.data?.items ?? [];

  if (!scoped(scope) && view !== 'list' && view !== 'checks') {
    return <Text tone="muted">Open a project to see this view.</Text>;
  }
  if ((view === 'timeline' || view === 'gone') && !scanBound) {
    return <Text tone="muted">Open this view from a scan to see history and endpoints that disappeared.</Text>;
  }

  if (view === 'gallery') {
    const galleryHeader = (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label="With screenshot" selected={onlyShots} onPress={() => setOnlyShots((v) => !v)} />
        <Chip label="Group identical" selected={groupRenders} onPress={() => setGroupRenders((v) => !v)} />
      </View>
    );
    if (!groupRenders) {
      if (galleryAssets.isLoading) return <SkeletonList rows={4} height={140} />;
      if (galleryAssets.error) return <ErrorState error={galleryAssets.error} onRetry={galleryAssets.refetch} />;
      if (galleryAssets.data?.error) {
        return <ErrorState error={new Error(galleryAssets.data.error.message)} onRetry={galleryAssets.refetch} />;
      }
      const shots = galleryAssets.data?.items ?? [];
      if (!shots.length) {
        return (
          <View style={{ gap: 10 }}>
            {galleryHeader}
            <EmptyState
              title="No screenshots"
              description={onlyShots ? 'Turn off With screenshot to see every web asset.' : 'This scope has no rendered pages yet.'}
            />
          </View>
        );
      }
      return (
        <View style={{ gap: 10 }}>
          {galleryHeader}
          <Text variant="caption" tone="muted">
            {formatCount(shots.length)} of {formatCount(galleryAssets.data?.total ?? shots.length)} web assets
          </Text>
          {shots.map((asset, index) => (
            <View key={asset.id} style={{ gap: 6 }}>
              {asset.screenshot_path ? (
                <AuthedImage
                  path={asset.screenshot_path}
                  style={{ height: 140 }}
                  onPress={() => setShot({ path: asset.screenshot_path!, title: asset.name })}
                />
              ) : null}
              <ListRow
                title={asset.name}
                subtitle={[asset.http_status ? `HTTP ${asset.http_status}` : null, asset.page_title].filter(Boolean).join(' · ')}
                onPress={() => onOpenWeb?.(shots, index)}
              />
            </View>
          ))}
          {(galleryAssets.data?.total ?? 0) > shots.length ? (
            <Button title="Show more" variant="outline" onPress={() => setGalleryPages((n) => n + 1)} />
          ) : null}
          <ImageViewer path={shot?.path ?? null} title={shot?.title} onClose={() => setShot(null)} />
        </View>
      );
    }
    if (gallery.isLoading) return <SkeletonList rows={4} height={140} />;
    if (gallery.error) return <ErrorState error={gallery.error} onRetry={gallery.refetch} />;
    if (gallery.data?.error) {
      return <ErrorState error={new Error(gallery.data.error.message)} onRetry={gallery.refetch} />;
    }
    if (!gallery.data?.groups.length) {
      return (
        <View style={{ gap: 10 }}>
          {galleryHeader}
          <EmptyState title="No screenshots" description="This scope has no rendered pages yet." />
        </View>
      );
    }
    return (
      <View style={{ gap: 10 }}>
        {galleryHeader}
        <Text variant="caption" tone="muted">
          {formatCount(gallery.data.grouped)} grouped · {formatCount(gallery.data.ungrouped)} unique ·{' '}
          {formatCount(gallery.data.blank)} blank · {formatCount(gallery.data.unrendered)} not rendered
          {gallery.data.total_groups ? ` · ${formatCount(gallery.data.total_groups)} groups` : ''}
          {gallery.data.total_groups > gallery.data.groups.length ? ' · largest groups shown' : ''}
        </Text>
        {gallery.data.groups.map((g) => {
          const hosts = expandedGroup === g.hash ? g.hosts : g.hosts.slice(0, 6);
          return (
            <View key={g.hash} style={{ gap: 6 }}>
              {g.screenshot_path ? (
                <AuthedImage
                  path={g.screenshot_path}
                  style={{ height: 140 }}
                  onPress={() => setShot({ path: g.screenshot_path!, title: g.label })}
                />
              ) : null}
              <ListRow
                title={g.label || g.hosts[0] || 'Page'}
                subtitle={`${formatCount(g.count)} hosts`}
                onPress={() => onFilter(g.query)}
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {hosts.map((host) => (
                  <Chip key={host} label={host} mono onPress={() => onFilter(filterToken('host', host))} />
                ))}
              </View>
              {g.hosts.length > 6 ? (
                <Button
                  title={expandedGroup === g.hash ? 'Show fewer hosts' : `${g.hosts.length - 6} more hosts`}
                  size="sm"
                  variant="ghost"
                  onPress={() => setExpandedGroup((current) => (current === g.hash ? null : g.hash))}
                />
              ) : null}
              {g.count > g.hosts.length ? (
                <Button title={`Open all ${formatCount(g.count)}`} size="sm" variant="outline" onPress={() => onFilter(g.query)} />
              ) : null}
            </View>
          );
        })}
        <ImageViewer path={shot?.path ?? null} title={shot?.title} onClose={() => setShot(null)} />
      </View>
    );
  }

  if (view === 'timeline' && dimension === 'web_assets') {
    if (webTimeline.isLoading) return <SkeletonList rows={5} />;
    if (webTimeline.error) return <ErrorState error={webTimeline.error} onRetry={webTimeline.refetch} />;
    if (webTimeline.data?.error) {
      return <ErrorState error={new Error(webTimeline.data.error.message)} onRetry={webTimeline.refetch} />;
    }
    return (
      <View style={{ gap: 8 }}>
        <WindowTabs value={windowSize} onChange={(n) => { setWindowSize(n); setRowPages(1); }} />
        <Tabs items={WEB_FLAGS} value={flag} onChange={(value) => { setFlag(value); setRowPages(1); }} />
        <Text variant="caption" tone="muted">
          {formatCount(webTimeline.data?.total ?? 0)} hosts across {formatCount(webTimeline.data?.runs ?? 0)} runs
          {webTimeline.data?.counts
            ? ` · ${Object.entries(webTimeline.data.counts)
                .map(([k, v]) => `${v} ${k}`)
                .join(' · ')}`
            : ''}
          {timelineWindowNote(webTimeline.data) ? ` · ${timelineWindowNote(webTimeline.data)}` : ''}
        </Text>
        {(webTimeline.data?.items ?? []).map((item) => (
          <ListRow
            key={item.host.id}
            title={item.host.name}
            subtitle={`${item.state} · ${item.flags.join(', ') || 'no flags'} · ${item.transitions} changes`}
            mono
            onPress={() => onFilter(filterToken('host', item.host.name))}
          />
        ))}
        {!webTimeline.data?.items.length ? <EmptyState title="No timeline rows" /> : null}
        {(webTimeline.data?.total ?? 0) > (webTimeline.data?.items.length ?? 0) ? (
          <Button title="Show more" variant="outline" onPress={() => setRowPages((n) => n + 1)} />
        ) : null}
      </View>
    );
  }

  if (view === 'timeline' && dimension === 'services') {
    if (serviceTimeline.isLoading) return <SkeletonList rows={5} />;
    if (serviceTimeline.error) return <ErrorState error={serviceTimeline.error} onRetry={serviceTimeline.refetch} />;
    if (serviceTimeline.data?.error) {
      return <ErrorState error={new Error(serviceTimeline.data.error.message)} onRetry={serviceTimeline.refetch} />;
    }
    const flags = svcMode === 'port' ? PORT_FLAGS : ADDRESS_FLAGS;
    const shown =
      svcMode === 'port' ? serviceTimeline.data?.ports.length ?? 0 : serviceTimeline.data?.addresses.length ?? 0;
    return (
      <View style={{ gap: 8 }}>
        <WindowTabs value={windowSize} onChange={(n) => { setWindowSize(n); setRowPages(1); }} />
        <Tabs
          items={[
            { key: 'address', label: 'By address' },
            { key: 'port', label: 'By port' },
          ]}
          value={svcMode}
          onChange={(mode) => {
            setSvcMode(mode);
            setFlag('all');
            setRowPages(1);
          }}
        />
        <Tabs items={flags} value={flag} onChange={(value) => { setFlag(value); setRowPages(1); }} />
        <Text variant="caption" tone="muted">
          {formatCount(serviceTimeline.data?.total ?? 0)} rows across {formatCount(serviceTimeline.data?.runs ?? 0)} runs
          {timelineWindowNote(serviceTimeline.data) ? ` · ${timelineWindowNote(serviceTimeline.data)}` : ''}
        </Text>
        {svcMode === 'address'
          ? (serviceTimeline.data?.addresses ?? []).map((row) => (
              <ListRow
                key={row.ip}
                title={row.ip}
                subtitle={[
                  `${row.open_now} open`,
                  `${row.changes} changes`,
                  row.flags.join(', ') || 'no flags',
                  row.host_count ? `${row.host_count} hosts` : null,
                  row.asn_org,
                  row.hosts?.slice(0, 2).join(', ') || null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                mono
                onPress={() => onFilter(filterToken('ip', row.ip))}
              />
            ))
          : (serviceTimeline.data?.ports ?? []).map((row) => (
              <ListRow
                key={`${row.port}/${row.protocol}`}
                title={`Port ${row.port}/${row.protocol}`}
                subtitle={[
                  `${row.now} now`,
                  `${row.peak} peak`,
                  row.service_name,
                  row.product,
                  row.flags.join(', ') || 'no flags',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() => onFilter(filterToken('port', String(row.port)))}
              />
            ))}
        {svcMode === 'address' && !serviceTimeline.data?.addresses.length ? <EmptyState title="No address timeline" /> : null}
        {svcMode === 'port' && !serviceTimeline.data?.ports.length ? <EmptyState title="No port timeline" /> : null}
        {(serviceTimeline.data?.total ?? 0) > shown ? (
          <Button title="Show more" variant="outline" onPress={() => setRowPages((n) => n + 1)} />
        ) : null}
      </View>
    );
  }

  if (view === 'timeline' && dimension === 'vulnerabilities') {
    if (vulnTimeline.isLoading) return <SkeletonList rows={5} />;
    if (vulnTimeline.error) return <ErrorState error={vulnTimeline.error} onRetry={vulnTimeline.refetch} />;
    if (vulnTimeline.data?.error) {
      return <ErrorState error={new Error(vulnTimeline.data.error.message)} onRetry={vulnTimeline.refetch} />;
    }
    const flags = vulnMode === 'checks' ? CHECK_FLAGS : LIFESPAN_FLAGS;
    const shown = vulnMode === 'checks' ? vulnTimeline.data?.checks.length ?? 0 : vulnTimeline.data?.items.length ?? 0;
    return (
      <View style={{ gap: 8 }}>
        <WindowTabs value={windowSize} onChange={(n) => { setWindowSize(n); setRowPages(1); }} />
        <Tabs
          items={[
            { key: 'lifespans', label: 'Lifespans' },
            { key: 'checks', label: 'By check' },
          ]}
          value={vulnMode}
          onChange={(mode) => {
            setVulnMode(mode);
            setFlag('all');
            setRowPages(1);
          }}
        />
        <Tabs items={flags} value={flag} onChange={(value) => { setFlag(value); setRowPages(1); }} />
        <Text variant="caption" tone="muted">
          {formatCount(vulnTimeline.data?.total ?? 0)} rows across {formatCount(vulnTimeline.data?.runs ?? 0)} runs
          {timelineWindowNote(vulnTimeline.data) ? ` · ${timelineWindowNote(vulnTimeline.data)}` : ''}
          {vulnMode === 'lifespans' && vulnTimeline.data?.stats
            ? ` · ${vulnTimeline.data.stats.open_now ?? 0} open · ${vulnTimeline.data.stats.fixed} fixed · ${vulnTimeline.data.stats.regressed} regressed`
            : ''}
          {vulnMode === 'checks' && vulnTimeline.data?.check_stats
            ? ` · ${vulnTimeline.data.check_stats.spread} spread · ${vulnTimeline.data.check_stats.cleared} cleared`
            : ''}
        </Text>
        {vulnMode === 'lifespans'
          ? (vulnTimeline.data?.items ?? []).map((row) => (
              <ListRow
                key={row.finding.id}
                title={row.finding.template_name}
                subtitle={[
                  row.finding.severity,
                  row.state,
                  row.group,
                  row.finding.host,
                  row.open_days != null ? `${row.open_days} days open` : null,
                  row.regressions ? `${row.regressions} regressions` : null,
                  row.triage_state,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() => onFilter(filterToken('template', row.finding.template_id))}
              />
            ))
          : (vulnTimeline.data?.checks ?? []).map((row) => (
              <ListRow
                key={row.template_id}
                title={row.template_name}
                subtitle={`${row.severity}${row.is_kev ? ' · KEV' : ''} · ${row.hosts_now ?? 0} hosts now · peak ${row.peak}${
                  row.flags.length ? ` · ${row.flags.join(', ')}` : ''
                }`}
                onPress={() => onFilter(filterToken('template', row.template_id))}
              />
            ))}
        {!shown ? <EmptyState title="No finding timeline" /> : null}
        {(vulnTimeline.data?.total ?? 0) > shown ? (
          <Button title="Show more" variant="outline" onPress={() => setRowPages((n) => n + 1)} />
        ) : null}
      </View>
    );
  }

  if (view === 'tree') {
    if (treeMode === 'host' && !host) {
      if (hosts.isLoading) return <SkeletonList rows={5} />;
      if (hosts.error) return <ErrorState error={hosts.error} onRetry={hosts.refetch} />;
      return (
        <View style={{ gap: 8 }}>
          <TreeModeTabs
            value={treeMode}
            onChange={(mode) => {
              setTreeMode(mode);
              setOpenHost(null);
              setHostPage(1);
            }}
          />
          <Text variant="caption" tone="muted">
            {formatCount(hosts.data?.total_endpoints ?? 0)} endpoints · {formatCount(hosts.data?.total ?? 0)} hosts
            {hosts.data?.root_only ? ` · ${formatCount(hosts.data.root_only)} root only` : ''}
          </Text>
          {(hosts.data?.items ?? []).map((node) => (
            <ListRow
              key={node.key}
              title={node.name || node.host || '/'}
              subtitle={[
                node.identity?.status_code ? `HTTP ${node.identity.status_code}` : null,
                node.identity?.title,
                `${node.subtree_count || node.direct_count} paths`,
                node.unprobed ? `${node.unprobed} unverified` : null,
                node.new_count ? `${node.new_count} new` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              mono
              onPress={() => {
                setOpenHost(node.host || node.name);
                setTreeSize(PAGE);
              }}
            />
          ))}
          {!hosts.data?.items.length ? <EmptyState title="No host tree" description="No endpoints in this scope." /> : null}
          {(hosts.data?.total ?? 0) > (hosts.data?.items.length ?? 0) ? (
            <Button title="Show more hosts" variant="outline" onPress={() => setHostPage((n) => n + 1)} />
          ) : null}
        </View>
      );
    }

    if (treeMode === 'merged') {
      if (merged.isLoading) return <SkeletonList rows={5} />;
      if (merged.error) return <ErrorState error={merged.error} onRetry={merged.refetch} />;
      if (merged.data?.error) {
        return <ErrorState error={new Error(merged.data.error.message)} onRetry={merged.refetch} />;
      }
      return (
        <View style={{ gap: 8 }}>
          <TreeModeTabs
            value={treeMode}
            onChange={(mode) => {
              setTreeMode(mode);
              setOpenHost(null);
            }}
          />
          <Text variant="caption" tone="muted">
            {formatCount(merged.data?.total ?? 0)} paths across web assets
            {merged.data?.truncated ? ' · truncated' : ''}
          </Text>
          {(merged.data?.items ?? []).map((leaf) => (
            <ListRow
              key={leaf.key}
              title={leaf.name || leaf.path || '/'}
              subtitle={[
                `${leaf.hosts} hosts`,
                `${leaf.endpoints} endpoints`,
                leaf.sample_status != null ? `HTTP ${leaf.sample_status}` : null,
                leaf.endpoint_class,
                leaf.host_names.slice(0, 3).join(', ') || null,
              ]
                .filter(Boolean)
                .join(' · ')}
              mono
              onPress={() => onFilter(leaf.query || filterToken('path', leaf.path))}
            />
          ))}
          {!merged.data?.items.length ? <EmptyState title="No shared paths" /> : null}
          {(merged.data?.total ?? 0) > (merged.data?.items.length ?? 0) ? (
            <Button title="Show more paths" variant="outline" onPress={() => setMergedPage((n) => n + 1)} />
          ) : null}
        </View>
      );
    }

    if (tree.isLoading) return <SkeletonList rows={5} />;
    if (tree.error) return <ErrorState error={tree.error} onRetry={tree.refetch} />;
    if (tree.data?.error) {
      return <ErrorState error={new Error(tree.data.error.message)} onRetry={tree.refetch} />;
    }
    return (
      <View style={{ gap: 8 }}>
        <TreeModeTabs
          value={treeMode}
          onChange={(mode) => {
            setTreeMode(mode);
            setOpenHost(null);
          }}
        />
        <Button
          title={`Back to hosts · ${host}`}
          size="sm"
          variant="outline"
          onPress={() => {
            const named = hostFromState(state);
            setOpenHost(null);
            if (named && onQuery) onQuery(withoutHostToken(state.q, named));
          }}
        />
        {canScan && scope.scanId && host ? (
          <Button
            title="Verify this host"
            size="sm"
            variant="outline"
            onPress={() => void queueVerify(scope, host, null)}
          />
        ) : null}
        <Text variant="caption" tone="muted">
          {formatCount(tree.data?.total_endpoints ?? 0)} endpoints · {formatCount(tree.data?.total_nodes ?? 0)} nodes
          {tree.data?.truncated ? ' · truncated' : ''}
        </Text>
        {!tree.data?.nodes.length ? <EmptyState title="No paths" description="No endpoints on this host." /> : null}
        <TreeNodes nodes={tree.data?.nodes ?? []} onFilter={onFilter} scope={scope} canScan={canScan} />
        {tree.data?.truncated && treeSize < MAX_SIZE ? (
          <Button title="Show more paths" variant="outline" onPress={() => setTreeSize((n) => capSize(n + PAGE))} />
        ) : null}
        {tree.data?.truncated && treeSize >= MAX_SIZE ? (
          <Text variant="caption" tone="muted">
            This host has more paths than the tree can show. Narrow the query to see the rest.
          </Text>
        ) : null}
      </View>
    );
  }

  if (view === 'gone') {
    if (gone.isLoading) return <SkeletonList rows={5} />;
    if (gone.error) return <ErrorState error={gone.error} onRetry={gone.refetch} />;
    if (gone.data?.error) {
      return <ErrorState error={new Error(gone.data.error.message)} onRetry={gone.refetch} />;
    }
    return (
      <View style={{ gap: 8 }}>
        <Text variant="caption" tone="muted">
          {gone.data?.previous_scan_at
            ? `Gone since ${gone.data.previous_scan_at}`
            : 'Endpoints missing from this run'}
          {gone.data ? ` · ${formatCount(gone.data.total)}` : ''}
        </Text>
        {goneItems.map((row, index) => (
          <ListRow
            key={row.id}
            title={row.path || '/'}
            subtitle={`${row.host}${row.url ? ` · ${row.url}` : ''}${row.status_code ? ` · HTTP ${row.status_code}` : ''}`}
            mono
            onPress={() =>
              onOpenGone
                ? onOpenGone(goneItems, index)
                : onFilter(`${filterToken('host', row.host)} ${filterToken('path', row.path || '/')}`)
            }
          />
        ))}
        {!goneItems.length ? <EmptyState title="Nothing gone" description="Every earlier endpoint is still present." /> : null}
        {(gone.data?.total ?? 0) > goneItems.length ? (
          <Button title="Show more" variant="outline" onPress={() => setGonePage((n) => n + 1)} />
        ) : null}
      </View>
    );
  }

  if (view === 'checks') {
    if (checks.isLoading) return <SkeletonList rows={5} />;
    if (checks.error) return <ErrorState error={checks.error} onRetry={checks.refetch} />;
    if (checks.data?.error) {
      return <ErrorState error={new Error(checks.data.error.message)} onRetry={checks.refetch} />;
    }
    if (!checkItems.length) return <EmptyState title="No checks" />;
    return (
      <View>
        <Text variant="caption" tone="muted">
          {formatCount(checks.data?.total ?? 0)} checks
        </Text>
        {checkItems.map((row) => (
          <ListRow
            key={row.template_id}
            title={row.template_name}
            subtitle={`${row.findings} findings · ${row.hosts} hosts · ${row.addresses} addresses${
              row.severity ? ` · ${row.severity}` : ''
            }${row.scanner ? ` · ${row.scanner}` : ''}${row.new_count ? ` · ${row.new_count} new` : ''}${
              row.sample_hosts.length ? ` · ${row.sample_hosts.slice(0, 3).join(', ')}` : ''
            }`}
            onPress={() => onFilter(filterToken('template', row.template_id))}
          />
        ))}
        {(checks.data?.total ?? 0) > checkItems.length ? (
          <Button title="Show more" variant="outline" onPress={() => setCheckOffset((n) => n + PAGE)} />
        ) : null}
      </View>
    );
  }

  return null;
}

function timelineWindowNote(result?: { runs: number; scans: { started_at: string | null }[] }): string | null {
  if (!result || result.runs <= result.scans.length) return null;
  const first = result.scans[0]?.started_at;
  return first
    ? `Last ${result.scans.length} of ${result.runs} scans · earlier scans open from ${new Date(first).toLocaleDateString()}`
    : `Last ${result.scans.length} of ${result.runs} scans`;
}

function WindowTabs({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <Tabs
      items={[
        { key: '10', label: '10 runs' },
        { key: '25', label: '25 runs' },
        { key: '50', label: '50 runs' },
      ]}
      value={value <= 10 ? '10' : value <= 25 ? '25' : '50'}
      onChange={(next) => onChange(Number(next))}
    />
  );
}

function TreeModeTabs({ value, onChange }: { value: 'host' | 'merged'; onChange: (mode: 'host' | 'merged') => void }) {
  return (
    <Tabs
      items={[
        { key: 'host', label: 'By host' },
        { key: 'merged', label: 'Across web assets' },
      ]}
      value={value}
      onChange={onChange}
    />
  );
}

function TreeNodes({
  nodes,
  onFilter,
  scope,
  canScan,
  depth = 0,
}: {
  nodes: EndpointTreeNode[];
  onFilter: (q: string) => void;
  scope: ResultScope;
  canScan: boolean;
  depth?: number;
}) {
  return (
    <View style={{ gap: 4, paddingLeft: depth ? 12 : 0 }}>
      {nodes.map((node) => (
        <View key={node.key}>
          <ListRow
            title={node.name || node.path || '/'}
            subtitle={[
              node.host,
              node.kind,
              node.subtree_count ? `${node.subtree_count} paths` : null,
              node.unprobed ? `${node.unprobed} unverified` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            mono
            onPress={() => node.query && onFilter(node.query)}
          />
          {canScan && scope.scanId && node.host && node.unprobed && node.kind !== 'group' ? (
            <Button
              title={node.kind === 'host' ? 'Verify this host' : `Verify ${node.path || '/'}`}
              size="sm"
              variant="ghost"
              onPress={() => void queueVerify(scope, String(node.host), verifyDir(node))}
            />
          ) : null}
          {node.children?.length ? (
            <TreeNodes nodes={node.children} onFilter={onFilter} scope={scope} canScan={canScan} depth={depth + 1} />
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function EndpointActions({ scope, host }: { scope: ResultScope; host?: string | null }) {
  const canScan = useFeature('scans');
  if (!canScan || !scope.scanId) return null;
  return (
    <Button
      title={host ? `Verify ${host}` : 'Verify endpoints'}
      size="sm"
      variant="outline"
      onPress={() => {
        if (!host) {
          toast.show('Pick a host first. Verification runs on one host in this scan.');
          return;
        }
        void queueVerify(scope, host, null);
      }}
    />
  );
}

export function ClassTabs({
  items,
  value,
  onChange,
  counts,
}: {
  items: readonly { key: string; label: string }[];
  value: string;
  onChange: (key: string) => void;
  counts?: Record<string, number>;
}) {
  return (
    <Tabs
      items={items.map((item) => ({ ...item, count: counts?.[item.key] }))}
      value={value}
      onChange={onChange}
    />
  );
}

export function SignalRow({
  chips,
  active,
  onToggle,
}: {
  chips: { label: string; token: string }[];
  active: (token: string) => boolean;
  onToggle: (token: string) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {chips.map((chip) => (
        <Chip key={chip.token} label={chip.label} selected={active(chip.token)} onPress={() => onToggle(chip.token)} />
      ))}
    </View>
  );
}
