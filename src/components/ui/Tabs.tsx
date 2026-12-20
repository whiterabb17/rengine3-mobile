import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useColors } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius } from '@/theme/tokens';
import { Text } from './Text';

export interface TabItem<K extends string> {
  key: K;
  label: string;
  count?: number;
}

interface Props<K extends string> {
  items: readonly TabItem<K>[];
  value: K;
  onChange: (key: K) => void;
}

export function Tabs<K extends string>({ items, value, onChange }: Props<K>) {
  const c = useColors();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.list, { backgroundColor: c.muted }]}
    >
      {items.map((item) => {
        const active = item.key === value;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(item.key)}
            style={[
              styles.tab,
              active && { backgroundColor: c.background, borderColor: c.border },
            ]}
          >
            <View style={styles.row}>
              <Text
                style={{
                  fontFamily: fonts.sansMedium,
                  fontSize: fontSize.xs,
                  color: active ? c.foreground : c.mutedForeground,
                }}
              >
                {item.label}
              </Text>
              {item.count !== undefined ? (
                <Text variant="mono" tone="muted">
                  {item.count}
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 3, borderRadius: radius.md, gap: 2 },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
