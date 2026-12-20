import { BUNDLE, type ExportCreate, type ExportFormat } from '@/api/exports';

/** Builds the request body: a bundle takes no filter, a list takes its filter and any selected ids. */
export function buildExport(args: {
  dimension: string;
  format: ExportFormat;
  evidence: boolean;
  scanId?: string | null;
  targetId?: string | null;
  filters?: Record<string, unknown>;
  ids?: string[];
}): ExportCreate {
  const filters = { ...(args.filters ?? {}) };
  if (args.ids?.length) filters.ids = args.ids;
  return {
    dimension: args.dimension,
    export_format: args.format,
    scan_id: args.scanId ?? null,
    target_id: args.targetId ?? null,
    filters: args.dimension === BUNDLE ? {} : filters,
    include_evidence: args.evidence,
  };
}
