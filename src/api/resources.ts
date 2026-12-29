import type {
  ActivityLog,
  ChangeRows,
  CloudBucketSummary,
  ComparableRun,
  CorrelationGraph,
  DomainPostureSummary,
  HostingComposition,
  HygieneSummary,
  OriginExposure,
  CoverageRow,
  EndpointTree,
  FocusedRun,
  GonePage,
  InterestPage,
  QueryCounts,
  RenderGroups,
  RescanCreate,
  RescanSchema,
  RunPreview,
  ScanCancelAll,
  ScanContext,
  ScanCreate,
  ScanDaily,
  ScanPreview,
  ScanTagRead,
  ScanTargetTrend,
  ScanComparison,
  SecretCoverage,
  ServiceTimelineResult,
  BulkTriageBody,
  BulkTriageResult,
  FindingIntel,
  IssuePage,
  AppNotification,
  DashboardActivity,
  DashboardOverview,
  DashboardReadiness,
  DashboardWindow,
  EndpointPage,
  IpGroup,
  NewFeed,
  NewUnseen,
  NotificationStats,
  Organization,
  Page,
  Project,
  Scan,
  ScanActivity,
  ScanBatchCreate,
  ScanCommand,
  ScanCommandDetail,
  ScanEngine,
  ScanStats,
  ScanStatus,
  SearchPage,
  Secret,
  Service,
  SoftwareCve,
  SurfaceDeleteResult,
  SurfaceOverview,
  Tag,
  Target,
  TargetCreate,
  TargetValidation,
  TimelineResult,
  Updates,
  ScanExposure,
  ScanStructure,
  ScanVulnerabilitiesOverview,
  SubdomainInsights,
  Vulnerability,
  WebAsset,
} from '@/types/api';
import { scopeParams, type TargetScope } from '@/store/useScopeStore';
import { del, get, getText, patch, post } from './client';
import { toQuery } from './url';

const id = encodeURIComponent;

export const projectsApi = {
  list: () => get<Project[]>('/projects'),
};

export const dashboardApi = {
  overview: (projectId: string, window: DashboardWindow, scope?: TargetScope) =>
    get<DashboardOverview>(
      `/dashboard/overview${toQuery({ project_id: projectId, window, ...scopeParams(scope) })}`,
    ),
  activity: (projectId: string, window: DashboardWindow, scope?: TargetScope) =>
    get<DashboardActivity>(
      `/dashboard/activity${toQuery({ project_id: projectId, window, ...scopeParams(scope) })}`,
    ),
  readiness: () => get<DashboardReadiness>('/dashboard/readiness'),
};

export const organizationsApi = {
  list: (projectSlug: string) =>
    get<Organization[]>(`/organizations${toQuery({ project_slug: projectSlug })}`),
};

export const tagsApi = {
  list: (projectSlug: string) => get<Tag[]>(`/tags${toQuery({ project_slug: projectSlug })}`),
};

export interface TargetListParams {
  projectSlug: string;
  search?: string;
  page?: number;
  size?: number;
}

export const targetsApi = {
  list: ({ projectSlug, search, page = 1, size = 30 }: TargetListParams) =>
    get<Page<Target>>(
      `/targets${toQuery({ project_slug: projectSlug, search: search?.trim(), page, size })}`,
    ),
  get: (targetId: string) => get<Target>(`/targets/${id(targetId)}`),
  validate: (targetValue: string) =>
    post<TargetValidation>('/targets/validate', { target_value: targetValue }),
  create: (body: TargetCreate) => post<Target>('/targets', body),
  remove: (targetId: string) => del<void>(`/targets/${id(targetId)}`),
  search: (targetValue: string, projectSlug?: string) =>
    get<Page<Target>>(`/targets/search${toQuery({ target_value: targetValue, project_slug: projectSlug })}`).then(
      (page) => page.items,
    ),
  estate: (targetId: string, projectId: string, scanId?: string) =>
    get<import('@/types/api').TargetEstate>(
      `/targets/${id(targetId)}/estate${toQuery({ project_id: projectId, scan_id: scanId })}`,
    ),
  lookalikes: (projectId: string, scanId: string) =>
    get<import('@/types/api').LookalikeSummary>(
      `/lookalikes${toQuery({ project_id: projectId, scan_id: scanId })}`,
    ),
};

export interface ScanListParams {
  projectId: string;
  targetId?: string | string[];
  status?: ScanStatus[];
  engine?: string[];
  tag?: string[];
  search?: string;
  severity?: string[];
  short?: boolean | null;
  added?: boolean | null;
  latest?: boolean;
  includeFocused?: boolean;
  sortBy?: 'started' | 'duration' | 'status' | 'subdomains' | 'vulnerabilities';
  sortDir?: 'asc' | 'desc';
  startedFrom?: string | null;
  startedTo?: string | null;
  page?: number;
  size?: number;
}

export const scansApi = {
  list: ({
    projectId,
    targetId,
    status,
    engine,
    tag,
    search,
    severity,
    short,
    added,
    latest,
    includeFocused,
    sortBy = 'started',
    sortDir = 'desc',
    startedFrom,
    startedTo,
    page = 1,
    size = 30,
  }: ScanListParams) =>
    get<Page<Scan>>(
      `/scans${toQuery({
        project_id: projectId,
        target_id: targetId,
        status,
        engine,
        tag,
        search: search?.trim(),
        severity,
        short,
        added,
        latest,
        include_focused: includeFocused,
        sort_by: sortBy,
        sort_dir: sortDir,
        started_from: startedFrom || undefined,
        started_to: startedTo || undefined,
        page,
        size,
      })}`,
    ),
  stats: (projectId: string) => get<ScanStats>(`/scans/stats${toQuery({ project_id: projectId })}`),
  latest: (projectId: string, targetIds: string[]) =>
    get<Scan[]>(`/scans/latest${toQuery({ project_id: projectId, target_id: targetIds })}`),
  daily: (projectId: string, days = 30) =>
    get<ScanDaily>(`/scans/daily${toQuery({ project_id: projectId, days })}`),
  trends: (projectId: string, targetIds: string[] = []) =>
    get<ScanTargetTrend[]>(`/scans/trends${toQuery({ project_id: projectId, target_id: targetIds })}`),
  get: (scanId: string, projectId: string) =>
    get<Scan>(`/scans/${id(scanId)}${toQuery({ project_id: projectId })}`),
  activities: (scanId: string, projectId: string) =>
    get<ScanActivity[]>(`/scans/${id(scanId)}/activities${toQuery({ project_id: projectId })}`),
  commands: (scanId: string, projectId: string, activityId?: string) =>
    get<ScanCommand[]>(
      `/scans/${id(scanId)}/commands${toQuery({ project_id: projectId, activity_id: activityId })}`,
    ),
  command: (scanId: string, commandId: string, projectId: string) =>
    get<ScanCommandDetail>(
      `/scans/${id(scanId)}/commands/${id(commandId)}${toQuery({ project_id: projectId })}`,
    ),
  launch: (projectId: string, body: ScanBatchCreate) =>
    post<Scan[]>(`/scans/batch${toQuery({ project_id: projectId })}`, body),
  preview: (projectId: string, body: ScanCreate) =>
    post<ScanPreview>(`/scans/preview${toQuery({ project_id: projectId })}`, body),
  cancel: (scanId: string, projectId: string) =>
    post<Scan>(`/scans/${id(scanId)}/cancel${toQuery({ project_id: projectId })}`),
  pause: (scanId: string, projectId: string) =>
    post<Scan>(`/scans/${id(scanId)}/pause${toQuery({ project_id: projectId })}`),
  resume: (scanId: string, projectId: string) =>
    post<Scan>(`/scans/${id(scanId)}/resume${toQuery({ project_id: projectId })}`),
  cancelAll: (projectId: string) =>
    post<ScanCancelAll>(`/scans/cancel-all${toQuery({ project_id: projectId })}`),
  remove: (scanId: string, projectId: string) =>
    del<void>(`/scans/${id(scanId)}${toQuery({ project_id: projectId })}`),
  rescanSchema: () => get<RescanSchema>('/scans/rescan/schema'),
  rescanPreview: (projectId: string, body: RescanCreate) =>
    post<RunPreview>(`/scans/rescan/preview${toQuery({ project_id: projectId })}`, body),
  rescan: (projectId: string, body: RescanCreate) =>
    post<FocusedRun>(`/scans/rescan${toQuery({ project_id: projectId })}`, body),
  rechecks: (scanId: string, projectId: string) =>
    get<import('@/types/api').Recheck[]>(`/scans/${id(scanId)}/rechecks${toQuery({ project_id: projectId })}`),
};

export const scanTagsApi = {
  list: (projectId: string) => get<ScanTagRead[]>(`/scan-tags${toQuery({ project_id: projectId })}`),
  assign: (projectId: string, scanIds: string[], add: string[], remove: string[] = []) =>
    post<{ scan_id: string; tags: { id: string; name: string }[] }[]>(
      `/scan-tags/assign${toQuery({ project_id: projectId })}`,
      { scan_ids: scanIds, add, remove },
    ),
};

export const contextsApi = {
  list: (projectId: string) => get<ScanContext[]>(`/contexts${toQuery({ project_id: projectId })}`),
};

export const activityApi = {
  list: (projectId: string, page = 1, size = 20) =>
    get<Page<ActivityLog>>(`/activity${toQuery({ page, size, project_id: projectId })}`),
};

export const updatesApi = {
  get: () => get<Updates>('/updates'),
  check: () => post<Updates>('/updates/check'),
};

export const enginesApi = {
  list: (projectId: string) => get<ScanEngine[]>(`/engines${toQuery({ project_id: projectId })}`),
  catalog: () => get<import('@/types/api').EngineCatalog>('/engines/catalog'),
};

export const surfaceApi = {
  overview: (projectId: string) =>
    get<SurfaceOverview>(`/surface/overview${toQuery({ project_id: projectId })}`),
  schemas: () => get<Record<string, import('@/types/api').QuerySchema>>('/surface/schemas'),
  remove: (projectId: string, body: { dimension: string; ids: string[]; key?: string | null }, scanId?: string) =>
    post<SurfaceDeleteResult>(`/surface/delete${toQuery({ project_id: projectId, scan_id: scanId })}`, body),
};

/**
 * Scope for result searches: a project, optionally one scan or one target. Without
 * either, the project's scope bar (`filter`) narrows the targets.
 */
export interface ResultScope {
  projectId: string;
  scanId?: string;
  targetId?: string;
  filter?: TargetScope;
}

export const scopeQuery = ({ projectId, scanId, targetId, filter }: ResultScope, extra = {}) =>
  toQuery({
    project_id: projectId,
    scan_id: scanId,
    ...(scanId ? {} : targetId ? { target_id: targetId } : scopeParams(filter)),
    ...extra,
  });

export const PAGE_SIZE = 50;

export const resultsApi = {
  webAssets: (scope: ResultScope, q: string, offset: number) =>
    post<SearchPage<WebAsset>>(`/subdomains/search${scopeQuery(scope)}`, {
      q: q || null,
      limit: PAGE_SIZE,
      offset,
    }),
  vulnerabilities: (scope: ResultScope, q: string, offset: number) =>
    post<SearchPage<Vulnerability>>(`/vulnerabilities/search${scopeQuery(scope)}`, {
      q: q || null,
      limit: PAGE_SIZE,
      offset,
    }),
  searchVulnerabilities: (scope: ResultScope, body: Record<string, unknown>) =>
    post<SearchPage<Vulnerability>>(`/vulnerabilities/search${scopeQuery(scope)}`, body),
  endpoints: (scope: ResultScope, q: string, offset: number) =>
    post<EndpointPage>(`/endpoints/search${scopeQuery(scope)}`, {
      q: q || null,
      page: Math.floor(offset / PAGE_SIZE) + 1,
      size: PAGE_SIZE,
    }),
  services: (scope: ResultScope, q: string, offset: number) =>
    post<SearchPage<Service>>(`/ports/search${scopeQuery(scope)}`, {
      q: q || null,
      limit: PAGE_SIZE,
      offset,
    }),
  ips: (scope: ResultScope, q: string, offset: number) =>
    post<SearchPage<IpGroup>>(`/ips/search${scopeQuery(scope)}`, {
      q: q || null,
      limit: PAGE_SIZE,
      offset,
    }),
  software: (scope: ResultScope, q: string, offset: number) =>
    post<SearchPage<SoftwareCve>>(`/software/search${scopeQuery(scope)}`, {
      q: q || null,
      limit: PAGE_SIZE,
      offset,
    }),
  secrets: (scope: ResultScope, q: string, offset: number) =>
    post<SearchPage<Secret>>(`/secrets/search${scopeQuery(scope)}`, {
      q: q || null,
      limit: PAGE_SIZE,
      offset,
    }),
  vulnerability: (scope: ResultScope, vulnId: string) =>
    get<Vulnerability>(`/vulnerabilities/${id(vulnId)}${scopeQuery(scope)}`),
  triage: (scope: ResultScope, fingerprint: string, state: string) =>
    patch<unknown>(`/vulnerabilities/triage/${id(fingerprint)}${scopeQuery(scope)}`, { state }),
  bulkTriage: (scope: ResultScope, body: BulkTriageBody) =>
    post<BulkTriageResult>(`/vulnerabilities/triage/bulk${scopeQuery(scope)}`, body),
  issues: (scope: ResultScope, body: Record<string, unknown>) =>
    post<IssuePage>(`/vulnerabilities/search/issues${scopeQuery(scope)}`, body),
};

type ComparePair = Record<string, unknown>;

export const compareApi = {
  summary: (params: ComparePair) => get<ScanComparison>(`/scans/compare${toQuery(params)}`),
  rows: (params: ComparePair) => get<ChangeRows>(`/scans/compare/rows${toQuery(params)}`),
  diff: (params: ComparePair) => getText(`/scans/compare/diff${toQuery(params)}`),
  comparable: (scanId: string, projectId: string) =>
    get<ComparableRun[]>(`/scans/${id(scanId)}/comparable${toQuery({ project_id: projectId })}`),
};

export const dimensionApi = {
  renders: (scope: ResultScope, body: Record<string, unknown>) =>
    post<RenderGroups>(`/subdomains/search/renders${scopeQuery(scope)}`, body),
  webTimeline: (scope: ResultScope, body: Record<string, unknown>) =>
    post<TimelineResult>(`/subdomains/timeline${scopeQuery(scope)}`, body),
  endpointTree: (scope: ResultScope, mode: string, body: Record<string, unknown>) =>
    post<EndpointTree>(`/endpoints/tree${scopeQuery(scope, { mode })}`, body),
  treeHosts: (scope: ResultScope, body: Record<string, unknown>) =>
    post<import('@/types/api').EndpointHostPage>(`/endpoints/tree/hosts${scopeQuery(scope)}`, body),
  mergedLeaves: (scope: ResultScope, body: Record<string, unknown>) =>
    post<import('@/types/api').MergedLeafPage>(`/endpoints/tree/leaves${scopeQuery(scope)}`, body),
  endpointsGone: (scope: ResultScope, body: Record<string, unknown>) =>
    post<GonePage>(`/endpoints/gone${scopeQuery(scope)}`, body),
  endpointsVerify: (scope: ResultScope, body: { host: string; dir_path: string | null; limit: number }) =>
    post<{ queued: number; unverified: number; accepted: boolean }>(
      `/endpoints/verify${scopeQuery(scope)}`,
      body,
    ),
  serviceTabs: (scope: ResultScope, body: Record<string, unknown>) =>
    post<QueryCounts>(`/ports/search/tabs${scopeQuery(scope)}`, body),
  serviceTimeline: (scope: ResultScope, body: Record<string, unknown>) =>
    post<ServiceTimelineResult>(`/ports/timeline${scopeQuery(scope)}`, body),
  ipTabs: (scope: ResultScope, body: Record<string, unknown>) =>
    post<QueryCounts>(`/ips/search/tabs${scopeQuery(scope)}`, body),
  vulnTimeline: (scope: ResultScope, body: Record<string, unknown>) =>
    post<import('@/types/api').FindingTimelineResult>(`/vulnerabilities/timeline${scopeQuery(scope)}`, body),
  vulnCoverage: (scope: ResultScope) => get<CoverageRow[]>(`/vulnerabilities/coverage${scopeQuery(scope)}`),
  endpointCoverage: (scope: ResultScope) => get<CoverageRow[]>(`/endpoints/coverage${scopeQuery(scope)}`),
  secretCoverage: (scope: ResultScope) => get<SecretCoverage>(`/secrets/coverage${scopeQuery(scope)}`),
  softwareCoverage: (scope: ResultScope) =>
    get<import('@/types/api').SoftwareCoverage>(`/software/coverage${scopeQuery(scope)}`),
  cloudStorage: (scope: ResultScope) => get<CloudBucketSummary>(`/cloud-storage${scopeQuery(scope)}`),
  correlationGraph: (scope: ResultScope) =>
    get<CorrelationGraph>(`/subdomains/correlation-graph${scopeQuery(scope)}`),
  interestScan: (scanId: string, body: Record<string, unknown> = {}) =>
    post<InterestPage>(`/interest/scan/${id(scanId)}`, { limit: 50, offset: 0, ...body }),
  interestCatalog: () => get<import('@/types/api').InterestCatalog>('/interest/catalog'),
  insights: (scope: ResultScope) => get<SubdomainInsights>(`/subdomains/insights${scopeQuery(scope)}`),
  tech: (scope: ResultScope, search = '', limit = 200) =>
    get<import('@/types/api').FacetEntry[]>(
      `/subdomains/tech${toQuery({
        project_id: scope.projectId,
        scan_id: scope.scanId,
        search: search.trim().slice(0, 100) || undefined,
        limit,
      })}`,
    ),
  vulnOverview: (scope: ResultScope) =>
    get<ScanVulnerabilitiesOverview>(`/vulnerabilities/overview${scopeQuery(scope)}`),
  structure: (scope: ResultScope) => get<ScanStructure>(`/endpoints/structure${scopeQuery(scope)}`),
  exposure: (scope: ResultScope) => get<ScanExposure>(`/ports/exposure${scopeQuery(scope)}`),
  hostBrief: (scope: ResultScope, host: string, hideStatic = true) =>
    get<import('@/types/api').HostBrief>(`/endpoints/host${scopeQuery(scope, { host, hide_static: hideStatic })}`),
  hosting: (scope: ResultScope) => get<HostingComposition>(`/subdomains/hosting${scopeQuery(scope)}`),
  hygiene: (scope: ResultScope) => get<HygieneSummary>(`/subdomains/hygiene${scopeQuery(scope)}`),
  domainPosture: (scope: ResultScope) => get<DomainPostureSummary>(`/domain-posture${scopeQuery(scope)}`),
  origins: (scope: ResultScope) => get<OriginExposure>(`/ports/origins${scopeQuery(scope)}`),
};

export const intelApi = {
  finding: (vulnId: string) => get<FindingIntel>(`/threat-intel/finding/${id(vulnId)}`),
};

export const notificationsApi = {
  list: (page: number, projectId?: string, size = 30) =>
    get<Page<AppNotification>>(`/notifications${toQuery({ page, size, project_id: projectId })}`),
  stats: (projectId?: string) =>
    get<NotificationStats>(`/notifications/stats${toQuery({ project_id: projectId })}`),
  markRead: (notificationId: string) => patch<unknown>(`/notifications/${id(notificationId)}/read`, {}),
  markAllRead: (projectId?: string) =>
    post<unknown>(`/notifications/read-all${toQuery({ project_id: projectId })}`, {}),
  remove: (notificationId: string) => del<void>(`/notifications/${id(notificationId)}`),
};

const viewerZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
};

export const whatsNewApi = {
  feed: (projectId: string, window?: string) =>
    get<NewFeed>(`/whats-new${toQuery({ project_id: projectId, tz: viewerZone(), window })}`),
  unseen: (projectId: string) =>
    get<NewUnseen>(`/whats-new/unseen${toQuery({ project_id: projectId, tz: viewerZone() })}`),
  caughtUp: (projectId: string) =>
    post<{ marked_at: string }>(`/whats-new/seen${toQuery({ project_id: projectId })}`, {}),
};
