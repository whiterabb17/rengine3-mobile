import type {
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
  Page,
  Project,
  Scan,
  ScanActivity,
  ScanBatchCreate,
  ScanEngine,
  ScanStats,
  ScanStatus,
  SearchPage,
  Secret,
  Service,
  SoftwareCve,
  SurfaceOverview,
  Target,
  TargetCreate,
  TargetValidation,
  Vulnerability,
  WebAsset,
} from '@/types/api';
import { del, get, patch, post } from './client';
import { toQuery } from './url';

const id = encodeURIComponent;

export const projectsApi = {
  list: () => get<Project[]>('/projects'),
};

export const dashboardApi = {
  overview: (projectId: string, window: DashboardWindow) =>
    get<DashboardOverview>(`/dashboard/overview${toQuery({ project_id: projectId, window })}`),
  activity: (projectId: string, window: DashboardWindow) =>
    get<DashboardActivity>(`/dashboard/activity${toQuery({ project_id: projectId, window })}`),
  readiness: () => get<DashboardReadiness>('/dashboard/readiness'),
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

/** Scope for result searches: a project, optionally one scan and one target. */
export interface ResultScope {
  projectId: string;
  scanId?: string;
  targetId?: string;
}

const scopeQuery = ({ projectId, scanId, targetId }: ResultScope) =>
  toQuery({ project_id: projectId, scan_id: scanId, target_id: targetId });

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
