import { Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { useColors } from '@/theme/ThemeProvider';
import { fonts, fontSize } from '@/theme/tokens';

type Variant = 'title' | 'heading' | 'subheading' | 'body' | 'label' | 'caption' | 'mono';
type Tone = 'default' | 'muted' | 'primary' | 'destructive' | 'success' | 'warning' | 'info';

interface Props extends TextProps {
  variant?: Variant;
  tone?: Tone;
  weight?: 'regular' | 'medium' | 'semibold' | 'bold';
}

const VARIANTS: Record<Variant, TextStyle> = {
  title: { fontFamily: fonts.sansBold, fontSize: fontSize['2xl'], letterSpacing: -0.4 },
  heading: { fontFamily: fonts.sansSemibold, fontSize: fontSize.lg, letterSpacing: -0.2 },
  subheading: { fontFamily: fonts.sansSemibold, fontSize: fontSize.base },
  body: { fontFamily: fonts.sans, fontSize: fontSize.sm, lineHeight: 20 },
  label: { fontFamily: fonts.sansMedium, fontSize: fontSize.sm },
  caption: { fontFamily: fonts.sans, fontSize: fontSize.xs },
  mono: { fontFamily: fonts.mono, fontSize: fontSize.xs },
};

const WEIGHTS = {
  regular: fonts.sans,
  medium: fonts.sansMedium,
  semibold: fonts.sansSemibold,
  bold: fonts.sansBold,
} as const;

export function Text({ variant = 'body', tone = 'default', weight, style, ...rest }: Props) {
  const c = useColors();
  const color = {
    default: c.foreground,
    muted: c.mutedForeground,
    primary: c.primary,
    destructive: c.destructive,
    success: c.success,
    warning: c.warning,
    info: c.info,
  }[tone];
  const weightStyle = weight && variant !== 'mono' ? { fontFamily: WEIGHTS[weight] } : null;
  return <RNText style={[VARIANTS[variant], { color }, weightStyle, style]} {...rest} />;
}
