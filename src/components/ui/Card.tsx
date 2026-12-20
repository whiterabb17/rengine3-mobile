import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Text } from './Text';

interface Props {
  children: ReactNode;
  title?: string;
  action?: ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
  padded?: boolean;
}

export function Card({ children, title, action, onPress, style, padded = true }: Props) {
  const c = useColors();
  const body = (
    <>
      {title || action ? (
        <View style={styles.header}>
          {title ? <Text variant="subheading">{title}</Text> : <View />}
          {action}
        </View>
      ) : null}
      {children}
    </>
  );
  const base = [
    styles.card,
    { backgroundColor: c.card, borderColor: c.border, padding: padded ? 14 : 0 },
    style,
  ];
  if (!onPress) return <View style={base}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [...base, pressed && { backgroundColor: c.accent }]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
