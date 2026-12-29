import type { Dimension } from '@/config/surface';
import type { RescanCreate } from '@/types/api';
import { filterBody, type ExplorerState } from './dimensions';

/** Dimensions a focused rescan can seed. Software CVEs are not a seed surface. */
export const RESCANNABLE: readonly Dimension[] = [
  'web_assets',
  'endpoints',
  'services',
  'ips',
  'vulnerabilities',
  'secrets',
];

/** Query selection is resolved through the dimension filter. Secrets cannot be selected that way. */
export const QUERY_RESCANNABLE: readonly Dimension[] = [
  'web_assets',
  'endpoints',
  'services',
  'ips',
  'vulnerabilities',
];

export const MAX_RUN_ASSETS = 5000;
export const MAX_RUN_TEMPLATES = 50;

export function canRescan(dimension: Dimension): boolean {
  return RESCANNABLE.includes(dimension);
}

export function canQueryRescan(dimension: Dimension): boolean {
  return QUERY_RESCANNABLE.includes(dimension);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

/** The host or address a selected row contributes, matching reNgine seed kinds. */
export function rescanSeed(dimension: Dimension, item: Record<string, unknown>): string {
  if (dimension === 'web_assets') return text(item.name);
  if (dimension === 'endpoints' || dimension === 'secrets') return text(item.host);
  if (dimension === 'services' || dimension === 'ips') return text(item.ip);
  if (dimension === 'vulnerabilities') {
    const at = text(item.matched_at);
    if (/^https?:\/\//i.test(at)) {
      try {
        const url = new URL(at);
        return `${url.protocol}//${url.host}`;
      } catch {
        // unreadable URL
      }
    }
    return text(item.host) || text(item.ip);
  }
  return '';
}

export function pickSelection(
  dimension: Dimension,
  items: Record<string, unknown>[],
  scanId?: string,
): NonNullable<RescanCreate['selection']> {
  const picks: { value: string; scan_id?: string | null }[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const value = rescanSeed(dimension, item);
    if (!value) continue;
    const rowScan = text(item.scan_id) || scanId || null;
    const key = `${value}:${rowScan ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    picks.push(rowScan ? { value, scan_id: rowScan } : { value });
    if (picks.length >= MAX_RUN_ASSETS) break;
  }
  return { dimension, picks };
}

const QUERY_DROP = new Set(['page', 'size', 'limit', 'offset', 'sort', 'order', 'direction']);

export function querySelection(
  dimension: Dimension,
  state: ExplorerState,
  scanId?: string,
): NonNullable<RescanCreate['selection']> {
  const filter: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(filterBody(dimension, state))) {
    if (!QUERY_DROP.has(key)) filter[key] = value;
  }
  return {
    dimension,
    query: { filter, scan_ids: scanId ? [scanId] : [] },
  };
}

export function scanRescanBody(
  scanId: string,
  dimension: Dimension = 'web_assets',
  extras?: Pick<RescanCreate, 'context_id' | 'intensity'>,
): RescanCreate {
  return {
    dimension,
    selection: {
      dimension,
      query: { filter: {}, scan_ids: [scanId] },
    },
    context_id: extras?.context_id,
    intensity: extras?.intensity,
  };
}

export function findingTemplates(items: Record<string, unknown>[]): string[] {
  return [...new Set(items.map((item) => text(item.template_id)).filter(Boolean))].slice(0, MAX_RUN_TEMPLATES);
}
