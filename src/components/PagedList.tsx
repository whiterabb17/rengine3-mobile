import type { ReactElement, ReactNode } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useColors } from '@/theme/ThemeProvider';
import { EmptyState, ErrorState, SkeletonList } from './ui';

interface Props<T> {
  items: T[];
  renderItem: (item: T) => ReactElement;
  keyOf: (item: T) => string;
  isLoading: boolean;
  error: unknown;
  refetch: () => void;
  isRefetching: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  header?: ReactNode;
  emptyTitle: string;
  emptyDescription?: string;
}

export function PagedList<T>({
  items,
  renderItem,
  keyOf,
  isLoading,
  error,
  refetch,
  isRefetching,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  header,
  emptyTitle,
  emptyDescription,
}: Props<T>) {
  const c = useColors();
  return (
    <FlatList
      data={items}
      keyExtractor={keyOf}
      renderItem={({ item }) => renderItem(item)}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={header ? <View style={styles.header}>{header}</View> : null}
      ListEmptyComponent={
        isLoading ? (
          <SkeletonList rows={6} />
        ) : error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        )
      }
      ListFooterComponent={
        isFetchingNextPage ? <ActivityIndicator style={styles.footer} color={c.primary} /> : null
      }
      onEndReachedThreshold={0.4}
      onEndReached={() => {
        if (hasNextPage && !isFetchingNextPage) fetchNextPage();
      }}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching && !isFetchingNextPage}
          onRefresh={refetch}
          tintColor={c.primary}
          colors={[c.primary]}
          progressBackgroundColor={c.card}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 96 },
  header: { gap: 10, marginBottom: 12 },
  footer: { marginVertical: 16 },
});
