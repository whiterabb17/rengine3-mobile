import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useColors } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';
import { formatCount } from '@/utils/format';
import { Text } from './Text';

interface Props {
  label: string;
  value: number | string | null | undefined;
  hint?: string;
  icon?: ReactNode;
  accent?: string;
  onPress?: () => void;
}

export function StatCard({ label, value, hint, icon, accent, onPress }: Props) {
  const c = useColors();
  const display = typeof value === 'number' ? formatCount(value) : (value ?? '—');
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: pressed ? c.accent : c.card, borderColor: c.border },
      ]}
    >
      <View style={styles.top}>
        <Text variant="caption" tone="muted" numberOfLines={1} style={styles.flex}>
          {label}
        </Text>
        {icon}
      </View>
      <Text style={[styles.value, { color: accent ?? c.foreground }]}>{display}</Text>
      {hint ? (
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: '45%',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    gap: 4,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
  value: { fontFamily: fonts.sansSemibold, fontSize: 24, letterSpacing: -0.5 },
});
