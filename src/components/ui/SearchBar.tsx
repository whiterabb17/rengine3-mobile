import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { useColors } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius } from '@/theme/tokens';

interface Props {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  mono?: boolean;
  /** Fire onChange only on submit, for query-language searches. */
  submitOnly?: boolean;
  /** Live draft text, including while submitOnly is on. */
  onDraft?: (value: string) => void;
  debounceMs?: number;
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search',
  mono,
  submitOnly,
  onDraft,
  debounceMs = 350,
}: Props) {
  const c = useColors();
  const [draft, setDraft] = useState(value);

  useEffect(() => setDraft(value), [value]);

  useEffect(() => {
    if (submitOnly || draft === value) return;
    const timer = setTimeout(() => onChange(draft), debounceMs);
    return () => clearTimeout(timer);
  }, [draft, submitOnly, debounceMs, value, onChange]);

  return (
    <View style={[styles.wrap, { backgroundColor: c.card, borderColor: c.input }]}>
      <Search size={16} color={c.mutedForeground} />
      <TextInput
        value={draft}
        onChangeText={(next) => {
          setDraft(next);
          onDraft?.(next);
        }}
        onSubmitEditing={() => onChange(draft)}
        placeholder={placeholder}
        placeholderTextColor={c.mutedForeground}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        style={[
          styles.input,
          { color: c.foreground, fontFamily: mono ? fonts.mono : fonts.sans },
        ]}
      />
      {draft ? (
        <Pressable
          hitSlop={10}
          accessibilityLabel="Clear search"
          onPress={() => {
            setDraft('');
            onDraft?.('');
            onChange('');
          }}
        >
          <X size={16} color={c.mutedForeground} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  input: { flex: 1, fontSize: fontSize.sm, paddingVertical: 0 },
});
