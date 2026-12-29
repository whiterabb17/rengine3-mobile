import { get, post } from '@/api/client';
import { PAGE_SIZE, scopeQuery, type ResultScope } from '@/api/resources';
import type { Dimension } from '@/config/surface';
import type { FacetEntry, QueryCounts, QueryGroups, QueryLeads, QuerySchema, SearchPage } from '@/types/api';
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
  tabs: (dimension: Dimension, scope: ResultScope, state: ExplorerState, screenshot = false) => {
    if (dimension === 'software' || dimension === 'secrets') {
      return Promise.resolve<QueryCounts>({ counts: {}, capped: {}, computed: false });
    }
    const body = filterBody(dimension, state);
    if (screenshot) body.screenshot = true;
    return post<QueryCounts>(
      `${DIMENSION_CONFIGS[dimension].path}/search/tabs${scopeQuery(scope)}`,
      body,
    );
  },
  leads: (dimension: Dimension, scope: ResultScope, state: ExplorerState, screenshot = false) => {
    const path = DIMENSION_CONFIGS[dimension].path;
    if (dimension === 'software' || dimension === 'secrets') {
      return Promise.resolve<QueryLeads>({ leads: [], total: 0 });
    }
    const body = filterBody(dimension, state);
    if (screenshot) body.screenshot = true;
    return post<QueryLeads>(`${path}/search/leads${scopeQuery(scope)}`, body);
  },
  counts: (
    dimension: Dimension,
    scope: ResultScope,
    queries: string[],
    state?: ExplorerState,
    screenshot = false,
  ) => {
    const path = DIMENSION_CONFIGS[dimension].path;
    const filter = state ? filterBody(dimension, state) : undefined;
    if (filter && screenshot) filter.screenshot = true;
    const body =
      dimension === 'software' || dimension === 'secrets'
        ? { queries }
        : { queries, filter };
    return post<QueryCounts>(`${path}/search/counts${scopeQuery(scope)}`, body);
  },
  webSearch: (scope: ResultScope, body: Record<string, unknown>) =>
    post<SearchPage<import('@/types/api').WebAsset>>(`/subdomains/search${scopeQuery(scope)}`, body),
};
