import type { Dimension } from '@/config/surface';
import type {
  EndpointRow,
  IpGroup,
  Secret,
  Service,
  SoftwareCve,
  Vulnerability,
  WebAsset,
} from '@/types/api';
import { appendToken, quoteListItem, quoteValue } from './query';

export type Order = 'asc' | 'desc';

/** Finding review tabs, as the web findings table offers them. */
export const REVIEW_TABS = [
  { key: 'active', label: 'Active' },
  { key: 'open', label: 'Open' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'false_positive', label: 'False positive' },
  { key: 'accepted', label: 'Risk accepted' },
  { key: 'all', label: 'All' },
] as const;
export type ReviewTab = (typeof REVIEW_TABS)[number]['key'];

export interface ExplorerState {
  q: string;
  /** Selected facet values by facet key. */
  facets: Record<string, string[]>;
  sort: string;
  order: Order;
  review: ReviewTab;
  hideStatic: boolean;
  hideRootOnly: boolean;
  probed: boolean | null;
  includeInfo: boolean;
}

export interface FacetSpec {
  key: string;
  label: string;
  /** Filter-body list the values go into. Without it the values become a query token. */
  body?: string;
  /** Query field for token facets. */
  token?: string;
  numeric?: boolean;
  /** The body takes one string, not a list. */
  single?: boolean;
}

export interface SortSpec {
  key: string;
  label: string;
  order: Order;
}

export interface ValueOption<T> {
  label: string;
  values: (items: T[]) => (string | number | null | undefined)[];
}

export interface HideOption<T> extends ValueOption<T> {
  field: string;
}

export interface DimensionConfig<T = unknown> {
  dimension: Dimension;
  path: string;
  paging: 'offset' | 'page';
  orderKey: 'order' | 'direction';
  sorts: SortSpec[];
  defaultSort: string;
  facets: FacetSpec[];
  groups: boolean;
  /** Row key in lists, and the value the `ids` filter takes. */
  keyOf: (item: T) => string;
  copy: ValueOption<T>[];
  hide: HideOption<T>[];
}

const uniq = <T,>(xs: T[]) => [...new Set(xs)];

const webAssets: DimensionConfig<WebAsset> = {
  dimension: 'web_assets',
  path: '/subdomains',
  paging: 'offset',
  orderKey: 'order',
  sorts: [
    { key: 'name', label: 'Name', order: 'asc' },
    { key: 'status', label: 'Status', order: 'asc' },
    { key: 'title', label: 'Title', order: 'asc' },
    { key: 'ip', label: 'IP', order: 'asc' },
    { key: 'cert', label: 'Certificate', order: 'asc' },
    { key: 'discovered', label: 'Discovered', order: 'desc' },
    { key: 'size', label: 'Size', order: 'desc' },
    { key: 'time', label: 'Response time', order: 'desc' },
  ],
  defaultSort: 'name',
  facets: [
    { key: 'status', label: 'Status', body: 'statuses' },
    { key: 'tech', label: 'Technology', body: 'tech' },
    { key: 'service', label: 'Service', body: 'services' },
    { key: 'source', label: 'Source', body: 'sources' },
    { key: 'cert', label: 'Certificate', body: 'cert' },
    { key: 'hygiene', label: 'Hygiene', body: 'hygiene' },
    { key: 'posture', label: 'DNS posture', body: 'posture' },
  ],
  groups: true,
  keyOf: (item) => item.id,
  copy: [
    { label: 'hostnames', values: (items) => items.map((i) => i.name) },
    { label: 'URLs', values: (items) => items.map((i) => i.http_url) },
    { label: 'IP addresses', values: (items) => uniq(items.flatMap((i) => i.resolved_ips)) },
  ],
  hide: [{ label: 'hosts', field: 'host', values: (items) => items.map((i) => i.name) }],
};

const vulnerabilities: DimensionConfig<Vulnerability> = {
  dimension: 'vulnerabilities',
  path: '/vulnerabilities',
  paging: 'offset',
  orderKey: 'order',
  sorts: [
    { key: 'risk', label: 'Risk', order: 'desc' },
    { key: 'severity', label: 'Severity', order: 'desc' },
    { key: 'name', label: 'Name', order: 'asc' },
    { key: 'template', label: 'Check', order: 'asc' },
    { key: 'host', label: 'Host', order: 'asc' },
    { key: 'exploit', label: 'Exploitability', order: 'desc' },
    { key: 'cvss', label: 'CVSS', order: 'desc' },
    { key: 'epss', label: 'EPSS', order: 'desc' },
    { key: 'seen', label: 'Last seen', order: 'desc' },
  ],
  defaultSort: 'risk',
  facets: [
    { key: 'severity', label: 'Severity', body: 'severities' },
    { key: 'protocol', label: 'Protocol', body: 'protocols' },
    { key: 'scanner', label: 'Scanner', body: 'scanners' },
    { key: 'template', label: 'Check', body: 'templates' },
    { key: 'tag', label: 'Tag', body: 'tags' },
    { key: 'host', label: 'Host', body: 'hosts' },
  ],
  groups: true,
  keyOf: (item) => item.id,
  copy: [
    { label: 'hosts', values: (items) => uniq(items.map((i) => i.host)) },
    { label: 'URLs', values: (items) => uniq(items.map((i) => i.url ?? i.matched_at)) },
    { label: 'CVEs', values: (items) => uniq(items.flatMap((i) => i.cve_ids)) },
  ],
  hide: [
    { label: 'checks', field: 'template', values: (items) => items.map((i) => i.template_id) },
    { label: 'hosts', field: 'host', values: (items) => items.map((i) => i.host) },
  ],
};

const endpoints: DimensionConfig<EndpointRow> = {
  dimension: 'endpoints',
  path: '/endpoints',
  paging: 'page',
  orderKey: 'direction',
  sorts: [
    { key: 'path', label: 'Path', order: 'asc' },
    { key: 'relevance', label: 'Relevance', order: 'desc' },
    { key: 'host', label: 'Host', order: 'asc' },
    { key: 'status', label: 'Status', order: 'asc' },
    { key: 'params', label: 'Parameters', order: 'desc' },
    { key: 'depth', label: 'Depth', order: 'asc' },
    { key: 'length', label: 'Length', order: 'desc' },
    { key: 'class', label: 'Class', order: 'asc' },
    { key: 'seen', label: 'Last seen', order: 'desc' },
  ],
  defaultSort: 'path',
  facets: [
    { key: 'endpoint_class', label: 'Class', body: 'endpoint_class', single: true },
    { key: 'interest', label: 'Interest', body: 'interest', single: true },
    { key: 'status_class', label: 'Status', body: 'status_class', single: true },
    { key: 'source', label: 'Source', body: 'source', single: true },
    { key: 'host', label: 'Host', body: 'host', single: true },
    { key: 'extension', label: 'Extension', token: 'ext' },
  ],
  groups: true,
  keyOf: (item) => item.id,
  copy: [
    { label: 'URLs', values: (items) => items.map((i) => i.url) },
    { label: 'paths', values: (items) => uniq(items.map((i) => i.path)) },
    { label: 'hosts', values: (items) => uniq(items.map((i) => i.host)) },
  ],
  hide: [
    { label: 'hosts', field: 'host', values: (items) => items.map((i) => i.host) },
    { label: 'paths', field: 'path', values: (items) => items.map((i) => i.path) },
  ],
};

const services: DimensionConfig<Service> = {
  dimension: 'services',
  path: '/ports',
  paging: 'offset',
  orderKey: 'order',
  sorts: [
    { key: 'exposure', label: 'Exposure', order: 'desc' },
    { key: 'port', label: 'Port', order: 'asc' },
    { key: 'service', label: 'Service', order: 'asc' },
    { key: 'product', label: 'Product', order: 'asc' },
    { key: 'ip', label: 'IP', order: 'asc' },
    { key: 'hosts', label: 'Hosts', order: 'desc' },
    { key: 'asn', label: 'ASN', order: 'asc' },
    { key: 'country', label: 'Country', order: 'asc' },
  ],
  defaultSort: 'exposure',
  facets: [
    { key: 'class', label: 'Class', body: 'classes' },
    { key: 'port', label: 'Port', body: 'ports', numeric: true },
    { key: 'service', label: 'Service', body: 'services' },
    { key: 'source', label: 'Source', body: 'sources' },
    { key: 'asn', label: 'ASN', body: 'asns', numeric: true },
    { key: 'country', label: 'Country', body: 'countries' },
  ],
  groups: true,
  keyOf: (item) => item.id,
  copy: [
    { label: 'ip:port pairs', values: (items) => items.map((i) => `${i.ip}:${i.port}`) },
    { label: 'IP addresses', values: (items) => uniq(items.map((i) => i.ip)) },
    { label: 'hosts', values: (items) => uniq(items.flatMap((i) => i.hosts)) },
  ],
  hide: [
    { label: 'IP addresses', field: 'ip', values: (items) => items.map((i) => i.ip) },
    { label: 'ports', field: 'port', values: (items) => items.map((i) => i.port) },
  ],
};

const ips: DimensionConfig<IpGroup> = {
  dimension: 'ips',
  path: '/ips',
  paging: 'offset',
  orderKey: 'order',
  sorts: [
    { key: 'hosts', label: 'Hosts', order: 'desc' },
    { key: 'ports', label: 'Ports', order: 'desc' },
    { key: 'ip', label: 'Address', order: 'asc' },
    { key: 'asn', label: 'ASN', order: 'asc' },
    { key: 'country', label: 'Country', order: 'asc' },
    { key: 'assets', label: 'Web assets', order: 'desc' },
  ],
  defaultSort: 'hosts',
  facets: [
    { key: 'exposure', label: 'Exposure', body: 'exposure' },
    { key: 'asn', label: 'ASN', body: 'asns', numeric: true },
    { key: 'country', label: 'Country', body: 'countries' },
    { key: 'port', label: 'Port', body: 'ports', numeric: true },
    { key: 'service', label: 'Service', body: 'services' },
  ],
  groups: true,
  keyOf: (item) => item.ip,
  copy: [
    { label: 'IP addresses', values: (items) => items.map((i) => i.ip) },
    { label: 'hosts', values: (items) => uniq(items.flatMap((i) => i.hosts)) },
  ],
  hide: [{ label: 'IP addresses', field: 'ip', values: (items) => items.map((i) => i.ip) }],
};

const software: DimensionConfig<SoftwareCve> = {
  dimension: 'software',
  path: '/software',
  paging: 'offset',
  orderKey: 'direction',
  sorts: [
    { key: 'rank', label: 'Rank', order: 'desc' },
    { key: 'cvss', label: 'CVSS', order: 'desc' },
    { key: 'epss', label: 'EPSS', order: 'desc' },
    { key: 'cve', label: 'CVE', order: 'desc' },
    { key: 'software', label: 'Software', order: 'asc' },
    { key: 'host', label: 'Host', order: 'asc' },
    { key: 'seen', label: 'Last seen', order: 'desc' },
  ],
  defaultSort: 'rank',
  facets: [
    { key: 'severity', label: 'Severity', token: 'severity' },
    { key: 'confidence', label: 'Confidence', token: 'confidence' },
    { key: 'evidence', label: 'Evidence', token: 'evidence' },
    { key: 'caveat', label: 'Caveat', token: 'caveat' },
    { key: 'source', label: 'Version source', token: 'source' },
    { key: 'range', label: 'Range source', token: 'range' },
    { key: 'product', label: 'Product', token: 'software' },
  ],
  groups: false,
  keyOf: (item) => item.id,
  copy: [
    { label: 'CVEs', values: (items) => uniq(items.map((i) => i.cve)) },
    {
      label: 'web assets',
      values: (items) => uniq(items.map((i) => i.host ?? i.ip ?? '').filter(Boolean)),
    },
  ],
  hide: [
    { label: 'CVEs', field: 'cve', values: (items) => items.map((i) => i.cve) },
    { label: 'products', field: 'software', values: (items) => items.map((i) => i.name) },
  ],
};

const secrets: DimensionConfig<Secret> = {
  dimension: 'secrets',
  path: '/secrets',
  paging: 'offset',
  orderKey: 'direction',
  sorts: [
    { key: 'kind', label: 'Kind', order: 'asc' },
    { key: 'hosts', label: 'Hosts', order: 'desc' },
    { key: 'sightings', label: 'Sightings', order: 'desc' },
    { key: 'seen', label: 'Last seen', order: 'desc' },
  ],
  defaultSort: 'kind',
  facets: [
    { key: 'state', label: 'State', token: 'state' },
    { key: 'group', label: 'Group', token: 'group' },
    { key: 'kind', label: 'Kind', token: 'secret' },
    { key: 'vendor', label: 'Vendor', token: 'vendor' },
    { key: 'source', label: 'Source', token: 'source' },
    { key: 'subject', label: 'Subject', token: 'subject' },
  ],
  groups: true,
  keyOf: (item) => item.id,
  copy: [
    { label: 'URLs', values: (items) => uniq(items.map((i) => i.url)) },
    { label: 'hosts', values: (items) => uniq(items.map((i) => i.host)) },
  ],
  hide: [{ label: 'hosts', field: 'host', values: (items) => items.map((i) => i.host) }],
};

export const DIMENSION_CONFIGS: { [K in Dimension]: DimensionConfig<never> } = {
  web_assets: webAssets as DimensionConfig<never>,
  endpoints: endpoints as DimensionConfig<never>,
  services: services as DimensionConfig<never>,
  ips: ips as DimensionConfig<never>,
  vulnerabilities: vulnerabilities as DimensionConfig<never>,
  software: software as DimensionConfig<never>,
  secrets: secrets as DimensionConfig<never>,
};

export function configFor<T>(dimension: Dimension): DimensionConfig<T> {
  return DIMENSION_CONFIGS[dimension] as unknown as DimensionConfig<T>;
}

export function initialState(dimension: Dimension, q = ''): ExplorerState {
  const cfg = DIMENSION_CONFIGS[dimension];
  const sort = cfg.sorts.find((s) => s.key === cfg.defaultSort) ?? cfg.sorts[0];
  return {
    q,
    facets: {},
    sort: sort.key,
    order: sort.order,
    review: 'active',
    hideStatic: false,
    hideRootOnly: true,
    probed: null,
    includeInfo: true,
  };
}

/** A token facet's values as one clause: `field:value` or the list form `field:[a,b]`. */
export function facetClause(field: string, values: string[]): string {
  if (values.length === 1) return `${field}:${quoteValue(values[0])}`;
  const items = values.map(quoteListItem);
  return `${field}:[${items.join(',')}]`;
}

/** The dimension's filter body without paging: what search, groups and exports share. */
export function filterBody(dimension: Dimension, state: ExplorerState): Record<string, unknown> {
  const cfg = DIMENSION_CONFIGS[dimension];
  let q = state.q.trim();
  const body: Record<string, unknown> = {};
  for (const spec of cfg.facets) {
    const values = state.facets[spec.key] ?? [];
    if (!values.length) continue;
    if (spec.body) {
      body[spec.body] = spec.single ? values[0] : spec.numeric ? values.map(Number) : values;
    } else if (spec.token) {
      q = appendToken(q, facetClause(spec.token, values));
    }
  }
  if (dimension === 'vulnerabilities') {
    Object.assign(body, reviewBody(state.review));
    body.include_info = state.includeInfo;
  }
  if (dimension === 'endpoints') {
    body.hide_static = state.hideStatic;
    body.hide_root_only = state.hideRootOnly;
    if (state.probed !== null) body.probed = state.probed;
  }
  body.q = q || null;
  body.sort = state.sort;
  body[cfg.orderKey] = state.order;
  return body;
}

/** Web defaults hide static on the host tree and merged paths, and leave the list showing static files. */
export function hideStaticDefault(view: string): boolean {
  return view === 'tree';
}

export function reviewBody(review: ReviewTab): Record<string, unknown> {
  if (review === 'active') return { states: [], include_suppressed: false };
  if (review === 'all') return { states: [], include_suppressed: true };
  return { states: [review], include_suppressed: review === 'false_positive' || review === 'accepted' };
}

/** Timeline filters reject the list sort. Leave the server default in place. */
export function timelineBody(dimension: Dimension, state: ExplorerState): Record<string, unknown> {
  const body = { ...filterBody(dimension, state) };
  delete body.sort;
  delete body.order;
  delete body.direction;
  return body;
}

export function pageBody(dimension: Dimension, state: ExplorerState, offset: number, size: number) {
  const body = filterBody(dimension, state);
  if (DIMENSION_CONFIGS[dimension].paging === 'page') {
    return { ...body, page: Math.floor(offset / size) + 1, size };
  }
  return { ...body, limit: size, offset };
}

export function activeFacetCount(state: ExplorerState): number {
  return Object.values(state.facets).reduce((n, v) => n + v.length, 0);
}

/** Endpoints take one value per facet; every other dimension takes a list. */
export function toggleFacet(
  dimension: Dimension,
  state: ExplorerState,
  key: string,
  value: string,
): ExplorerState {
  const spec = DIMENSION_CONFIGS[dimension].facets.find((f) => f.key === key);
  const current = state.facets[key] ?? [];
  const next = current.includes(value)
    ? current.filter((v) => v !== value)
    : spec?.single
      ? [value]
      : [...current, value];
  const facets = { ...state.facets };
  if (next.length) facets[key] = next;
  else delete facets[key];
  return { ...state, facets };
}
