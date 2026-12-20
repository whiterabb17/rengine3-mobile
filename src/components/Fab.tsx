import { Pressable, StyleSheet } from 'react-native';
import { Plus } from 'lucide-react-native';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { Text } from './ui';

export function Fab({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.fab,
        { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1, shadowColor: '#000' },
      ]}
    >
      <Plus size={18} color={c.primaryForeground} />
      <Text weight="semibold" style={{ color: c.primaryForeground }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    height: 46,
    borderRadius: radius.full,
    elevation: 4,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
});
