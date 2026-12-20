import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Text } from './Text';

interface Props {
  title: string;
  subtitle?: string | null;
  meta?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Multi-select highlight. */
  selected?: boolean;
  mono?: boolean;
  chevron?: boolean;
}

export function ListRow({
  title,
  subtitle,
  meta,
  leading,
  trailing,
  onPress,
  onLongPress,
  selected,
  mono,
  chevron = !!onPress,
}: Props) {
  const c = useColors();
  return (
    <Pressable
      disabled={!onPress && !onLongPress}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: selected ? c.primary + '14' : pressed ? c.accent : c.card,
          borderColor: selected ? c.primary : c.border,
        },
      ]}
    >
      {leading}
      <View style={styles.body}>
        <Text variant={mono ? 'mono' : 'label'} numberOfLines={1} style={mono ? styles.monoTitle : undefined}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
        {meta ? <View style={styles.meta}>{meta}</View> : null}
      </View>
      {trailing}
      {chevron ? <ChevronRight size={16} color={c.mutedForeground} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },
  body: { flex: 1, gap: 3 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  monoTitle: { fontSize: 13 },
});
