import { StyleSheet, View } from 'react-native';
import { useColors } from '@/theme/ThemeProvider';
import { SEVERITIES, type Severity } from '@/theme/tokens';
import { formatCount } from '@/utils/format';
import { Text } from './ui';

/** A stacked bar of finding counts by severity, with a legend underneath. */
export function SeverityBar({ counts }: { counts: Partial<Record<Severity, number>> }) {
  const c = useColors();
  const total = SEVERITIES.reduce((sum, s) => sum + (counts[s] ?? 0), 0);
  return (
    <View style={styles.wrap}>
      <View style={[styles.bar, { backgroundColor: c.muted }]}>
        {total > 0
          ? SEVERITIES.map((s) =>
              counts[s] ? (
                <View
                  key={s}
                  style={{ flex: counts[s], backgroundColor: c.severity[s].solid }}
                />
              ) : null,
            )
          : null}
      </View>
      <View style={styles.legend}>
        {SEVERITIES.map((s) => (
          <View key={s} style={styles.item}>
            <View style={[styles.dot, { backgroundColor: c.severity[s].solid }]} />
            <Text variant="caption" tone="muted" style={styles.cap}>
              {s}
            </Text>
            <Text variant="caption" weight="semibold">
              {formatCount(counts[s] ?? 0)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  bar: { height: 10, borderRadius: 5, overflow: 'hidden', flexDirection: 'row' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  cap: { textTransform: 'capitalize' },
});
