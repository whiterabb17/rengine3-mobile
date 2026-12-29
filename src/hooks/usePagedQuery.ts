import { useInfiniteQuery, type QueryKey } from '@tanstack/react-query';
import type { Page, SearchPage } from '@/types/api';

/** Infinite paging for `Page[...]` endpoints (page/size). */
export function usePagedQuery<T>(
  queryKey: QueryKey,
  fetchPage: (page: number) => Promise<Page<T>>,
  enabled = true,
) {
  const query = useInfiniteQuery({
    queryKey,
    enabled,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
  });
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;
  return { ...query, items, total };
}

/** Infinite paging for the offset/limit search endpoints of the result dimensions. */
export function useSearchQuery<T>(
  queryKey: QueryKey,
  fetchPage: (offset: number) => Promise<SearchPage<T>>,
  enabled = true,
  refetchInterval: number | false = false,
) {
  const query = useInfiniteQuery({
    queryKey,
    enabled,
    refetchInterval,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((n, p) => n + p.items.length, 0);
      return last.items.length && loaded < last.total ? loaded : undefined;
    },
  });
  const first = query.data?.pages[0];
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  return {
    ...query,
    items,
    total: first?.total ?? 0,
    capped: first?.total_capped ?? false,
    queryError: first?.error ? [first.error.message, first.error.hint].filter(Boolean).join(' ') : null,
  };
}
