import type { ChangeRows, DimensionDelta } from '@/types/api';

export const VERBS = ['appeared', 'changed', 'disappeared', 'unconfirmed', 'unchanged'] as const;
export type Verb = (typeof VERBS)[number];

export const VERB_LABELS: Record<Verb, string> = {
  appeared: 'New',
  changed: 'Changed',
  disappeared: 'Gone',
  unconfirmed: 'Unconfirmed',
  unchanged: 'Same',
};

export const COMPARE_PAGE_SIZE = 50;

/** The run pair every compare endpoint takes; with no baseline the server picks the previous run. */
export function compareParams(projectId: string, current: string, baseline?: string | null) {
  return { project_id: projectId, current, baseline: baseline || undefined };
}

export function rowsParams(
  base: ReturnType<typeof compareParams>,
  dimension: string,
  verb: Verb,
  page: number,
  size = COMPARE_PAGE_SIZE,
) {
  return { ...base, dimension, verb: [verb], page, size };
}

/** The page after this one, or undefined once every row has loaded. */
export function nextRowsPage(last: Pick<ChangeRows, 'page' | 'size' | 'total'>): number | undefined {
  return last.page * last.size < last.total ? last.page + 1 : undefined;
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
