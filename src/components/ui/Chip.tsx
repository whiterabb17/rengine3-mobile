import type { LucideIcon } from 'lucide-react-native';
import { X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useColors } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius } from '@/theme/tokens';
import { Text } from './Text';

interface Props {
  label: string;
  onPress?: () => void;
  /** Shows a trailing ✕; the whole chip removes on press. */
  onRemove?: () => void;
  selected?: boolean;
  icon?: LucideIcon;
  count?: number | null;
  /** A data-driven dot color, e.g. a tag's own color. */
  dot?: string | null;
  mono?: boolean;
  accessibilityLabel?: string;
}

/** A compact pill for filters, scope and quick toggles. */
export function Chip({
  label,
  onPress,
  onRemove,
  selected,
  icon: Icon,
  count,
  dot,
  mono,
  accessibilityLabel,
}: Props) {
  const c = useColors();
  const fg = selected ? c.primary : c.foreground;
  const handler = onRemove ?? onPress;
  return (
    <Pressable
      onPress={handler}
      disabled={!handler}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={accessibilityLabel ?? (onRemove ? `Remove ${label}` : label)}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? c.primary + '1f' : pressed ? c.accent : c.secondary,
          borderColor: selected ? c.primary + '66' : c.border,
        },
      ]}
    >
      {dot ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
      {Icon ? <Icon size={13} color={fg} /> : null}
      <Text
        numberOfLines={1}
        style={[styles.label, { color: fg, fontFamily: mono ? fonts.mono : fonts.sansMedium }]}
      >
        {label}
      </Text>
      {count != null ? (
        <Text style={[styles.count, { color: c.mutedForeground }]}>{count.toLocaleString()}</Text>
      ) : null}
      {onRemove ? <X size={12} color={c.mutedForeground} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 260,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  label: { fontSize: fontSize.xs, flexShrink: 1 },
  count: { fontFamily: fonts.mono, fontSize: fontSize['2xs'] },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
