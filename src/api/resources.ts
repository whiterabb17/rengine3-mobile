import type {
  ChangeRows,
  ComparableRun,
  ScanComparison,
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
  SurfaceOverview,
  Tag,
  Target,
  TargetCreate,
  TargetValidation,
  Vulnerability,
  WebAsset,
} from '@/types/api';
import { scopeParams, type TargetScope } from '@/store/useScopeStore';
import { del, get, patch, post } from './client';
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
};

export interface ScanListParams {
  projectId: string;
  targetId?: string;
  status?: ScanStatus[];
  search?: string;
  page?: number;
  size?: number;
}

export const scansApi = {
  list: ({ projectId, targetId, status, search, page = 1, size = 30 }: ScanListParams) =>
    get<Page<Scan>>(
      `/scans${toQuery({
        project_id: projectId,
        target_id: targetId,
        status,
        search: search?.trim(),
        sort_by: 'started',
        sort_dir: 'desc',
        page,
        size,
      })}`,
    ),
  stats: (projectId: string) => get<ScanStats>(`/scans/stats${toQuery({ project_id: projectId })}`),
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
  cancel: (scanId: string, projectId: string) =>
    post<Scan>(`/scans/${id(scanId)}/cancel${toQuery({ project_id: projectId })}`),
  pause: (scanId: string, projectId: string) =>
    post<Scan>(`/scans/${id(scanId)}/pause${toQuery({ project_id: projectId })}`),
  resume: (scanId: string, projectId: string) =>
    post<Scan>(`/scans/${id(scanId)}/resume${toQuery({ project_id: projectId })}`),
};

export const enginesApi = {
  list: (projectId: string) => get<ScanEngine[]>(`/engines${toQuery({ project_id: projectId })}`),
};

export const surfaceApi = {
  overview: (projectId: string) =>
    get<SurfaceOverview>(`/surface/overview${toQuery({ project_id: projectId })}`),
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
  comparable: (scanId: string, projectId: string) =>
    get<ComparableRun[]>(`/scans/${id(scanId)}/comparable${toQuery({ project_id: projectId })}`),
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
