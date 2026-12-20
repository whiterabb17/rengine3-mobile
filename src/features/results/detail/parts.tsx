import * as Clipboard from 'expo-clipboard';
import { Copy } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Chip, Text, toast } from '@/components/ui';
import { copySensitiveText } from '@/utils/clipboard';
import { useColors } from '@/theme/ThemeProvider';
import { radius } from '@/theme/tokens';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="label" tone="muted">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** `sensitive` text (secret values) is cleared from the clipboard after a minute. */
export async function copyText(text: string, label = 'Value', sensitive = false) {
  if (sensitive) await copySensitiveText(text);
  else await Clipboard.setStringAsync(text);
  toast.success(`${label} copied`);
}

/** A label and value; a tap copies the value. */
export function KV({ label, value, mono }: { label: string; value: ReactNode; mono?: boolean }) {
  if (value === null || value === undefined || value === '') return null;
  const text = typeof value === 'string' || typeof value === 'number' ? String(value) : null;
  const body = (
    <View style={styles.kv}>
      <Text variant="caption" tone="muted" style={styles.k}>
        {label}
      </Text>
      {text !== null ? (
        <Text variant={mono ? 'mono' : 'body'} style={styles.v} selectable>
          {text}
        </Text>
      ) : (
        <View style={styles.v}>{value}</View>
      )}
    </View>
  );
  if (text === null) return body;
  return (
    <Pressable onLongPress={() => void copyText(text, label)} accessibilityHint="Long press to copy">
      {body}
    </Pressable>
  );
}

/** A monospace block that scrolls sideways and copies on demand. */
export function CodeBlock({
  text,
  label,
  max = 4000,
  sensitive = false,
}: {
  text: string;
  label: string;
  max?: number;
  sensitive?: boolean;
}) {
  const c = useColors();
  const shown = text.length > max ? `${text.slice(0, max)}\n… ${text.length - max} more characters` : text;
  return (
    <View style={[styles.code, { backgroundColor: c.codeSurface, borderColor: c.border }]}>
      <Pressable onPress={() => void copyText(text, label, sensitive)} hitSlop={8} style={styles.copy} accessibilityLabel={`Copy ${label}`}>
        <Copy size={14} color={c.mutedForeground} />
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Text variant="mono" style={{ color: c.codeFg }} selectable>
          {shown}
        </Text>
      </ScrollView>
    </View>
  );
}

/** Chips that narrow the list to the value when tapped. */
export function FilterChips({
  items,
  onFilter,
}: {
  items: { label: string; token: string }[];
  onFilter: (token: string) => void;
}) {
  if (!items.length) return null;
  return (
    <View style={styles.wrap}>
      {items.map((i) => (
        <Chip key={i.token} label={i.label} onPress={() => onFilter(i.token)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 6 },
  kv: { flexDirection: 'row', gap: 12, paddingVertical: 3 },
  k: { width: 96 },
  v: { flex: 1 },
  code: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: 10 },
  copy: { alignSelf: 'flex-end', marginBottom: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
