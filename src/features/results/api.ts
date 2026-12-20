import { get, post } from '@/api/client';
import { PAGE_SIZE, scopeQuery, type ResultScope } from '@/api/resources';
import type { Dimension } from '@/config/surface';
import type { FacetEntry, QueryGroups, QuerySchema, SearchPage } from '@/types/api';
import { DIMENSION_CONFIGS, filterBody, pageBody, type ExplorerState } from './dimensions';

type RawFacet = { value?: string; name?: string; key?: string; label?: string | null; count: number };

/** Facet payloads differ per dimension (`value`, `name` or `key`); this gives one shape. */
export function normalizeFacets(raw: Record<string, unknown>): Record<string, FacetEntry[]> {
  const out: Record<string, FacetEntry[]> = {};
  for (const [key, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    out[key] = (list as RawFacet[])
      .map((f) => {
        const value = String(f.value ?? f.name ?? f.key ?? '');
        return { value, label: f.label || value, count: f.count ?? 0 };
      })
      .filter((f) => f.value !== '');
  }
  return out;
}

export const explorerApi = {
  search: <T>(dimension: Dimension, scope: ResultScope, state: ExplorerState, offset: number) =>
    post<SearchPage<T>>(
      `${DIMENSION_CONFIGS[dimension].path}/search${scopeQuery(scope)}`,
      pageBody(dimension, state, offset, PAGE_SIZE),
    ),
  facets: async (dimension: Dimension, scope: ResultScope) =>
    normalizeFacets(
      await get<Record<string, unknown>>(`${DIMENSION_CONFIGS[dimension].path}/facets${scopeQuery(scope)}`),
    ),
  groups: (dimension: Dimension, scope: ResultScope, state: ExplorerState, groupBy: string) =>
    post<QueryGroups>(
      `${DIMENSION_CONFIGS[dimension].path}/search/groups${scopeQuery(scope, { group_by: groupBy })}`,
      filterBody(dimension, state),
    ),
  schemas: () => get<Record<string, QuerySchema>>('/surface/schemas'),
};
