import { forwardRef } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useColors } from '@/theme/ThemeProvider';
import { fonts, fontSize, radius } from '@/theme/tokens';
import { Text } from './Text';

interface Props extends TextInputProps {
  label?: string;
  hint?: string;
  error?: string | null;
  mono?: boolean;
}

export const Input = forwardRef<TextInput, Props>(function Input(
  { label, hint, error, mono, style, ...rest },
  ref,
) {
  const c = useColors();
  return (
    <View style={styles.wrap}>
      {label ? <Text variant="label">{label}</Text> : null}
      <TextInput
        ref={ref}
        placeholderTextColor={c.mutedForeground}
        autoCapitalize="none"
        autoCorrect={false}
        style={[
          styles.input,
          {
            color: c.foreground,
            backgroundColor: c.background,
            borderColor: error ? c.destructive : c.input,
            fontFamily: mono ? fonts.mono : fonts.sans,
          },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <Text variant="caption" tone="destructive">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  input: {
    height: 42,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: 12,
    fontSize: fontSize.sm,
  },
});
