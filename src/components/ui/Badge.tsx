import { StyleSheet, View, type ViewStyle } from 'react-native';
import { useColors } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius, severityOf } from '@/theme/tokens';
import { Text } from './Text';

type Tone = 'default' | 'secondary' | 'outline' | 'success' | 'warning' | 'destructive' | 'info';

interface Props {
  label: string;
  tone?: Tone;
  style?: ViewStyle;
}

export function Badge({ label, tone = 'secondary', style }: Props) {
  const c = useColors();
  const map = {
    default: { bg: c.primary, fg: c.primaryForeground, border: c.primary },
    secondary: { bg: c.secondary, fg: c.secondaryForeground, border: c.secondary },
    outline: { bg: 'transparent', fg: c.foreground, border: c.border },
    success: { bg: c.success + '22', fg: c.success, border: c.success + '44' },
    warning: { bg: c.warning + '22', fg: c.warning, border: c.warning + '44' },
    destructive: { bg: c.destructive + '22', fg: c.destructive, border: c.destructive + '44' },
    info: { bg: c.info + '22', fg: c.info, border: c.info + '44' },
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: map.bg, borderColor: map.border }, style]}>
      <Text style={[styles.label, { color: map.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function SeverityBadge({ severity, count }: { severity: string; count?: number }) {
  const c = useColors();
  const sev = c.severity[severityOf(severity)];
  const text = count === undefined ? severity : `${count} ${severity}`;
  return (
    <View style={[styles.badge, { backgroundColor: sev.wash, borderColor: sev.solid + '55' }]}>
      <View style={[styles.dot, { backgroundColor: sev.solid }]} />
      <Text style={[styles.label, { color: sev.ink, textTransform: 'capitalize' }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  label: { fontFamily: fonts.sansMedium, fontSize: fontSize['2xs'] },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
