import { toQuery } from './url';
import { del, get, post } from './client';

export const EXPORT_FORMATS = ['csv', 'json', 'txt'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export const FORMAT_LABELS: Record<ExportFormat, string> = { csv: 'CSV', json: 'JSON', txt: 'Text' };

export type ExportStatus = 'queued' | 'running' | 'completed' | 'failed' | 'expired';
export const STATUS_LABELS: Record<ExportStatus, string> = {
  queued: 'Queued',
  running: 'Preparing',
  completed: 'Ready',
  failed: 'Failed',
  expired: 'Expired',
};
export const LIVE_STATUSES: readonly ExportStatus[] = ['queued', 'running'];

export const BUNDLE = 'bundle';

export interface ExportRead {
  id: string;
  project_id: string;
  dimension: string;
  scope: 'scan' | 'target' | 'project' | string;
  scan_id: string | null;
  target_id: string | null;
  subject: string;
  query: string;
  export_format: ExportFormat;
  include_evidence: boolean;
  status: ExportStatus;
  progress: number;
  step: string;
  error: string | null;
  filename: string | null;
  bytes_written: number;
  row_count: number;
  total_rows: number | null;
  capped: boolean;
  created_at: string;
  completed_at?: string | null;
  expires_at?: string | null;
}

export interface ExportCreate {
  dimension: string;
  scan_id?: string | null;
  target_id?: string | null;
  export_format: ExportFormat;
  filters?: Record<string, unknown>;
  include_evidence?: boolean;
}

export interface ExportListScope {
  projectId: string;
  scanId?: string;
  targetId?: string;
}

const id = encodeURIComponent;

export const exportsApi = {
  list: ({ projectId, scanId, targetId }: ExportListScope) =>
    get<ExportRead[]>(`/exports${toQuery({ project_id: projectId, scan_id: scanId, target_id: targetId })}`),
  get: (projectId: string, exportId: string) =>
    get<ExportRead>(`/exports/${id(exportId)}${toQuery({ project_id: projectId })}`),
  create: (projectId: string, body: ExportCreate) =>
    post<ExportRead>(`/exports${toQuery({ project_id: projectId })}`, body),
  rerun: (projectId: string, exportId: string) =>
    post<ExportRead>(`/exports/${id(exportId)}/rerun${toQuery({ project_id: projectId })}`),
  remove: (projectId: string, exportId: string) =>
    del<void>(`/exports/${id(exportId)}${toQuery({ project_id: projectId })}`),
  downloadPath: (exportId: string) => `/exports/${id(exportId)}/download`,
};

export function isLive(status: string): boolean {
  return (LIVE_STATUSES as readonly string[]).includes(status);
}

/** Poll while any export is still being written; stop once all have settled. */
export function exportPollInterval(rows: Pick<ExportRead, 'status'>[] | undefined, ms = 2000): number | false {
  return rows?.some((r) => isLive(r.status)) ? ms : false;
}

export function exportFilename(row: Pick<ExportRead, 'filename' | 'dimension' | 'export_format' | 'id'>): string {
  if (row.filename) return row.filename;
  const ext = row.dimension === BUNDLE ? 'zip' : row.export_format;
  return `${row.dimension}-${row.id.slice(0, 8)}.${ext}`;
}
