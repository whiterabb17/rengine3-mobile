import { SCAN_STATUSES, type Intensity, type Scan, type ScanStatus } from '@/types/api';

const SCAN_QUERY_FIELDS = ['target', 'engine', 'tag', 'status', 'severity', 'is'] as const;
export const SCAN_QUERY_FLAGS = ['partial', 'added'] as const;
const ACTIONABLE_SEVERITIES = ['critical', 'high', 'medium'];

export interface ScanQueryToken {
  raw: string;
  field: string | null;
  value: string;
  negated: boolean;
}

export interface ParsedScanQuery {
  tokens: ScanQueryToken[];
  search: string;
  engines: string[];
  tags: string[];
  statuses: ScanStatus[];
  severities: string[];
  flags: Partial<Record<(typeof SCAN_QUERY_FLAGS)[number], boolean>>;
  error: string | null;
}

const TOKEN = /(-?)(?:([a-z]+):)?("((?:[^"\\]|\\.)*)"|\S+)/gi;

function strip(value: string): string {
  return value.startsWith('"') && value.endsWith('"')
    ? value.slice(1, -1).replace(/\\(.)/g, '$1')
    : value;
}

/** Same quoting the web scan query uses for engine and tag names. */
export function quoteScanValue(value: string): string {
  return /[\s"\\]/.test(value) ? `"${value.replace(/["\\]/g, '\\$&')}"` : value;
}

export function scanQueryToken(field: string, value: string): string {
  return `${field}:${quoteScanValue(value)}`;
}

export function toggleScanQueryToken(text: string, field: string, value: string): string {
  const tokens = tokenizeScanQuery(text);
  const has = tokens.some((t) => t.field === field && t.value === value);
  if (has) return tokens.filter((t) => !(t.field === field && t.value === value)).map((t) => t.raw).join(' ');
  return `${text} ${scanQueryToken(field, value)}`.trim();
}

export function tokenizeScanQuery(text: string): ScanQueryToken[] {
  const out: ScanQueryToken[] = [];
  for (const m of text.matchAll(TOKEN)) {
    const field = m[2]?.toLowerCase() ?? null;
    out.push({ raw: m[0], field, value: strip(m[3]), negated: m[1] === '-' && field !== null });
  }
  return out;
}

/** Parse the scan-list query language used by the web scans page. */
export function parseScanQuery(text: string, severities: string[] = ACTIONABLE_SEVERITIES): ParsedScanQuery {
  const parsed: ParsedScanQuery = {
    tokens: [],
    search: '',
    engines: [],
    tags: [],
    statuses: [],
    severities: [],
    flags: {},
    error: null,
  };
  const words: string[] = [];
  for (const t of tokenizeScanQuery(text)) {
    parsed.tokens.push(t);
    if (t.field === null) {
      words.push(t.raw);
      continue;
    }
    const v = t.value.toLowerCase();
    switch (t.field) {
      case 'target':
        words.push(t.value);
        break;
      case 'engine':
        parsed.engines.push(t.value);
        break;
      case 'tag':
        parsed.tags.push(t.value);
        break;
      case 'status':
        if (!(SCAN_STATUSES as readonly string[]).includes(v))
          parsed.error ??= `Unknown status ${t.value}. Values: ${SCAN_STATUSES.join(', ')}.`;
        else parsed.statuses.push(v as ScanStatus);
        break;
      case 'severity':
        if (!severities.includes(v))
          parsed.error ??= `Unknown severity ${t.value}. Values: ${severities.join(', ')}.`;
        else parsed.severities.push(v);
        break;
      case 'is':
        if (!(SCAN_QUERY_FLAGS as readonly string[]).includes(v))
          parsed.error ??= `Unknown value is:${t.value}. Values: ${SCAN_QUERY_FLAGS.join(', ')}.`;
        else parsed.flags[v as (typeof SCAN_QUERY_FLAGS)[number]] = !t.negated;
        break;
      default:
        parsed.error ??= `Unknown field ${t.field}. Fields: ${SCAN_QUERY_FIELDS.join(', ')}.`;
    }
  }
  parsed.search = words.join(' ');
  return parsed;
}

const INTENSITIES = ['passive', 'normal', 'aggressive'] as const;

/** Launch params that restore the engine, context, and intensity of a finished run. */
export function rerunLaunchParams(scan: Pick<Scan, 'target_id' | 'engine_id' | 'context_id' | 'execution_config'>) {
  const params: { targetId: string; engineId?: string; contextId?: string; intensity?: Intensity } = {
    targetId: scan.target_id,
  };
  if (scan.engine_id) params.engineId = scan.engine_id;
  if (scan.context_id) params.contextId = scan.context_id;
  const intensity = scan.execution_config?.intensity;
  if (intensity && (INTENSITIES as readonly string[]).includes(intensity)) params.intensity = intensity as Intensity;
  return params;
}
