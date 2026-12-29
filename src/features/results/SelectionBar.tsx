import * as Clipboard from 'expo-clipboard';
import { Copy, EyeOff, RefreshCw, Share2, Trash2, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ListRow, Sheet, Text, toast } from '@/components/ui';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';
import { formatCount } from '@/utils/format';
import type { HideOption, ValueOption } from './dimensions';
import { hideTokens } from './query';

interface Props<T> {
  items: T[];
  noun: string;
  nounPlural: string;
  copy: ValueOption<T>[];
  hide: HideOption<T>[];
  onHide: (tokens: string[]) => void;
  onExport?: () => void;
  onDelete?: () => void;
  onRescan?: () => void;
  onClear: () => void;
  /** Dimension-specific actions, e.g. bulk triage. */
  extra?: ReactNode;
}

type Menu = 'copy' | 'hide' | null;

/** Actions for the rows picked with a long press: copy values, hide them, export, clear. */
export function SelectionBar<T>({ items, noun, nounPlural, copy, hide, onHide, onExport, onDelete, onRescan, onClear, extra }: Props<T>) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [menu, setMenu] = useState<Menu>(null);
  const count = items.length;

  const copyValues = async (option: ValueOption<T>) => {
    const values = [...new Set(option.values(items).filter((v) => v !== null && v !== undefined && v !== ''))];
    setMenu(null);
    if (!values.length) {
      toast.show(`No ${option.label} in the selection`);
      return;
    }
    await Clipboard.setStringAsync(values.join('\n'));
    toast.success(`${formatCount(values.length)} ${option.label} copied`);
  };

  const hideValues = (option: HideOption<T>) => {
    const tokens = hideTokens(option.field, option.values(items));
    setMenu(null);
    if (!tokens.length) return;
    onHide(tokens);
  };

  return (
    <>
      <View
        style={[
          styles.bar,
          { backgroundColor: c.popover, borderColor: c.border, paddingBottom: insets.bottom + 8 },
        ]}
      >
        <Pressable onPress={onClear} hitSlop={10} accessibilityLabel="Clear selection">
          <X size={20} color={c.mutedForeground} />
        </Pressable>
        <Text
          variant="label"
          style={styles.count}
          numberOfLines={1}
          accessibilityLabel={`${count} ${count === 1 ? noun : nounPlural} selected`}
        >
          {formatCount(count)}
        </Text>
        <Action icon={Copy} label="Copy" onPress={() => setMenu('copy')} />
        {hide.length ? <Action icon={EyeOff} label="Hide" onPress={() => setMenu('hide')} /> : null}
        {onExport ? <Action icon={Share2} label="Export" onPress={onExport} /> : null}
        {onRescan ? <Action icon={RefreshCw} label="Rescan" onPress={onRescan} /> : null}
        {onDelete ? <Action icon={Trash2} label="Delete" onPress={onDelete} /> : null}
        {extra}
      </View>

      <Sheet visible={menu === 'copy'} onClose={() => setMenu(null)} title="Copy">
        {copy.map((o) => (
          <ListRow key={o.label} title={`Copy ${o.label}`} chevron={false} onPress={() => void copyValues(o)} />
        ))}
      </Sheet>
      <Sheet visible={menu === 'hide'} onClose={() => setMenu(null)} title="Hide from this view">
        <Text variant="caption" tone="muted">
          Adds a -field:value clause to the query so matching rows drop out.
        </Text>
        {hide.map((o) => (
          <ListRow key={o.label} title={`Hide all ${o.label}`} chevron={false} onPress={() => hideValues(o)} />
        ))}
      </Sheet>
    </>
  );
}

function Action({ icon: Icon, label, onPress }: { icon: typeof Copy; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.action, { backgroundColor: c.secondary }]}
    >
      <Icon size={15} color={c.foreground} />
      <Text variant="caption" weight="medium">
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  count: { flex: 1 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.md,
  },
});
