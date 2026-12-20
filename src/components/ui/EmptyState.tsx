import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Inbox } from 'lucide-react-native';
import { useColors } from '@/theme/ThemeProvider';
import { Button } from './Button';
import { Text } from './Text';

interface Props {
  title: string;
  description?: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ title, description, icon, actionLabel, onAction }: Props) {
  const c = useColors();
  return (
    <View style={styles.wrap}>
      <View style={[styles.icon, { backgroundColor: c.muted }]}>
        {icon ?? <Inbox size={22} color={c.mutedForeground} />}
      </View>
      <Text variant="subheading" style={styles.center}>
        {title}
      </Text>
      {description ? (
        <Text tone="muted" style={styles.center}>
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} variant="outline" size="sm" onPress={onAction} />
      ) : null}
    </View>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  return (
    <EmptyState
      title="Could not load"
      description={message}
      actionLabel={onRetry ? 'Try again' : undefined}
      onAction={onRetry}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 8, paddingVertical: 40, paddingHorizontal: 24 },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
});
