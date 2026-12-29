import {
  LIVE_SCAN_STATUSES,
  type ChangeRow,
  type ChangeRows,
  type ComparableRun,
  type DimensionDelta,
  type Scan,
} from '@/types/api';

export const VERBS = ['appeared', 'changed', 'disappeared', 'unconfirmed', 'unchanged'] as const;
export type Verb = (typeof VERBS)[number];
export const LISTED_VERBS: Verb[] = ['appeared', 'changed', 'disappeared', 'unconfirmed'];

export const VERB_LABELS: Record<Verb, string> = {
  appeared: 'New',
  changed: 'Changed',
  disappeared: 'Gone',
  unconfirmed: 'Unconfirmed',
  unchanged: 'Same',
};

export const COMPARE_PAGE_SIZE = 50;
export const COMPARE_TAB_ALL = 'all';
export const MAX_COMPARE_PAGE = 200;
export const MAX_RESCAN_ASSETS = 5000;

/** The run pair every compare endpoint takes; with no baseline the server picks the previous run. */
export function compareParams(projectId: string, current: string, baseline?: string | null) {
  return { project_id: projectId, current, baseline: baseline || undefined };
}

export function rowsParams(
  base: ReturnType<typeof compareParams>,
  dimension: string,
  verbs: Verb | Verb[],
  page: number,
  size = COMPARE_PAGE_SIZE,
) {
  return {
    ...base,
    dimension,
    verb: Array.isArray(verbs) ? verbs : [verbs],
    page,
    size,
  };
}

export function diffParams(
  base: ReturnType<typeof compareParams>,
  dimension: string,
  verbs: Verb[],
) {
  return {
    ...base,
    dimension: dimension === COMPARE_TAB_ALL ? undefined : dimension,
    verb: verbs,
  };
}

/** How many listed rows a dimension has under the selected verbs. */
export function listedCount(delta: DimensionDelta, verbs: Verb[] = LISTED_VERBS): number {
  return verbs.reduce((n, verb) => n + countFor(delta, verb), 0);
}

/** Load every changed row of the selected verbs across dimensions. `/scans/compare/rows` requires a dimension. */
export async function loadAllCompareRows(
  fetchRows: (params: Record<string, unknown>) => Promise<ChangeRows>,
  base: ReturnType<typeof compareParams>,
  dimensions: DimensionDelta[],
  verbs: Verb[],
): Promise<ChangeRows> {
  const wanted = dimensions.filter(
    (d) => d.verdict.comparability !== 'not_covered' && listedCount(d, verbs) > 0,
  );
  const items: ChangeRow[] = [];
  for (const delta of wanted) {
    let page = 1;
    for (;;) {
      const result = await fetchRows(rowsParams(base, delta.dimension, verbs, page));
      items.push(...result.items);
      const next = nextRowsPage(result);
      if (!next) break;
      page = next;
    }
  }
  items.sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || a.title.localeCompare(b.title));
  const expected = wanted.reduce((n, d) => n + listedCount(d, verbs), 0);
  return {
    dimension: COMPARE_TAB_ALL,
    items,
    total: expected,
    page: 1,
    size: items.length || COMPARE_PAGE_SIZE,
  };
}

/** The page after this one, or undefined once every row has loaded. */
export function nextRowsPage(last: Pick<ChangeRows, 'page' | 'size' | 'total'>): number | undefined {
  if (last.page >= MAX_COMPARE_PAGE) return undefined;
  return last.page * last.size < last.total ? last.page + 1 : undefined;
}

export function compareRowsCapped(last: Pick<ChangeRows, 'page' | 'size' | 'total'>): boolean {
  return last.page >= MAX_COMPARE_PAGE && last.page * last.size < last.total;
}

/** How many rows a dimension lists under one verb. */
export function countFor(delta: DimensionDelta, verb: Verb): number {
  return delta[verb];
}

/** The first verb with rows, so a dimension opens on something to read. */
export function defaultVerb(delta: DimensionDelta): Verb {
  return VERBS.find((v) => v !== 'unchanged' && countFor(delta, v) > 0) ?? 'appeared';
}

/** The dimensions that moved, busiest first; the rest follow in server order. */
export function orderDimensions(dimensions: DimensionDelta[]): DimensionDelta[] {
  const listed = (d: DimensionDelta) => d.appeared + d.changed + d.disappeared + d.unconfirmed;
  return [...dimensions].sort((a, b) => listed(b) - listed(a));
}

export function isComparable(comparability: string): boolean {
  return comparability === 'like_for_like';
}

const COMPARE_REFUSAL = {
  DIFFERENT_TARGET: 'Both runs must cover the same target.',
  UNFINISHED: 'This run has not finished.',
  FOCUSED_AGAINST_FULL: 'A focused run is compared with its parent run only. Open the focused run.',
  FULL_AGAINST_FOCUSED: 'A full run cannot be compared with a focused run. Select two full runs.',
  SAME_RUN: 'Select two different runs.',
  NO_STAGES: 'This run ran no stages.',
  NO_EARLIER_RUN: 'No earlier run of this target to compare with.',
} as const;

/** Why this run cannot open compare with its previous run. Empty when compare can open. */
export function compareCurrentReason(scan: Scan): string {
  if (LIVE_SCAN_STATUSES.includes(scan.status)) return COMPARE_REFUSAL.UNFINISHED;
  if (scan.staged === false) return COMPARE_REFUSAL.NO_STAGES;
  if (scan.is_first_scan) return COMPARE_REFUSAL.NO_EARLIER_RUN;
  return '';
}

function earlierComparable(scan: Scan, runs: ComparableRun[]): ComparableRun | undefined {
  const at = Date.parse(scan.started_at ?? scan.created_at);
  return runs.find((row) => {
    if (!row.comparable || row.scope !== scan.scope) return false;
    if (Number.isNaN(at) || !row.started_at) return true;
    const other = Date.parse(row.started_at);
    return Number.isNaN(other) || other < at;
  });
}

/** Why scan detail cannot open compare. Empty when an earlier same-scope run exists. */
export function compareDetailReason(scan: Scan, runs: ComparableRun[]): string {
  if (LIVE_SCAN_STATUSES.includes(scan.status)) return COMPARE_REFUSAL.UNFINISHED;
  if (scan.staged === false) return COMPARE_REFUSAL.NO_STAGES;
  if (earlierComparable(scan, runs)) return '';
  if (scan.scope !== 'full') return COMPARE_REFUSAL.FOCUSED_AGAINST_FULL;
  return COMPARE_REFUSAL.NO_EARLIER_RUN;
}

export function scanHasFinished(scan: Scan): boolean {
  return !LIVE_SCAN_STATUSES.includes(scan.status);
}

/** Why two selected runs can or cannot be compared, matching the web scans page. */
export function compareEligibility(scans: Scan[]): {
  ok: boolean;
  reason: string;
  baseline?: Scan;
  current?: Scan;
} {
  if (scans.length !== 2) return { ok: false, reason: 'Select exactly two runs.' };
  const [baseline, current] = [...scans].sort(
    (a, b) => Date.parse(a.started_at ?? a.created_at) - Date.parse(b.started_at ?? b.created_at),
  );
  if (baseline.id === current.id) return { ok: false, reason: COMPARE_REFUSAL.SAME_RUN };
  if (baseline.target_id !== current.target_id) return { ok: false, reason: COMPARE_REFUSAL.DIFFERENT_TARGET };
  if (LIVE_SCAN_STATUSES.includes(baseline.status) || LIVE_SCAN_STATUSES.includes(current.status)) {
    return { ok: false, reason: COMPARE_REFUSAL.UNFINISHED };
  }
  if (baseline.scope !== current.scope) {
    return {
      ok: false,
      reason: current.scope === 'full' ? COMPARE_REFUSAL.FOCUSED_AGAINST_FULL : COMPARE_REFUSAL.FULL_AGAINST_FOCUSED,
    };
  }
  if (baseline.staged === false) return { ok: false, reason: COMPARE_REFUSAL.NO_STAGES };
  return { ok: true, reason: '', baseline, current };
}
