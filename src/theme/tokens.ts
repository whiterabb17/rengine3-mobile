// Hex conversions of the oklch tokens in rengine3 frontend/src/app.css.
// Severity colours mirror shared/definitions/reports.py on the server.

export type ColorScheme = 'light' | 'dark';

export const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'] as const;
export type Severity = (typeof SEVERITIES)[number];

export interface SeverityColors {
  solid: string;
  wash: string;
  ink: string;
}

export interface Palette {
  background: string;
  foreground: string;
  card: string;
  popover: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  destructive: string;
  destructiveForeground: string;
  success: string;
  successForeground: string;
  warning: string;
  warningForeground: string;
  info: string;
  infoForeground: string;
  border: string;
  input: string;
  ring: string;
  codeSurface: string;
  codeFg: string;
  /** Full-screen media backdrop and the ink drawn on it, the same in both schemes. */
  scrim: string;
  onScrim: string;
  chart: [string, string, string, string, string];
  severity: Record<Severity, SeverityColors>;
}

const light: Palette = {
  background: '#ffffff',
  foreground: '#080a0f',
  card: '#ffffff',
  popover: '#ffffff',
  primary: '#3969d9',
  primaryForeground: '#f9fafd',
  secondary: '#f3f5f9',
  secondaryForeground: '#14171e',
  muted: '#f3f5f9',
  mutedForeground: '#676c77',
  accent: '#ebf0fa',
  accentForeground: '#14171e',
  destructive: '#d40924',
  destructiveForeground: '#ffffff',
  success: '#287c42',
  successForeground: '#fafafa',
  warning: '#7e5e00',
  warningForeground: '#fafafa',
  info: '#00708a',
  infoForeground: '#fafafa',
  border: '#e2e5ec',
  input: '#e2e5ec',
  ring: '#325cbd',
  codeSurface: '#f8f9fc',
  codeFg: '#3f424a',
  scrim: '#000000f2',
  onScrim: '#f9fafc',
  chart: ['#0091ad', '#008a39', '#943ca7', '#c85d00', '#cd3380'],
  severity: {
    critical: { solid: '#c10007', wash: '#ffe2e2', ink: '#c10007' },
    high: { solid: '#ff6900', wash: '#ffedd4', ink: '#ca3500' },
    medium: { solid: '#ffb900', wash: '#fef3c6', ink: '#973c00' },
    low: { solid: '#0084d1', wash: '#dff2fe', ink: '#0069a8' },
    info: { solid: '#737373', wash: '#f5f5f5', ink: '#525252' },
  },
};

// Dark washes are the ink at 12% opacity, as the web app's color-mix does.
const dark: Palette = {
  background: '#090a0e',
  foreground: '#f9fafc',
  card: '#15171c',
  popover: '#191c21',
  primary: '#6b9aff',
  primaryForeground: '#090d16',
  secondary: '#23262c',
  secondaryForeground: '#f9fafc',
  muted: '#23262c',
  mutedForeground: '#9ba1ad',
  accent: '#33373f',
  accentForeground: '#f9fafc',
  destructive: '#ff645f',
  destructiveForeground: '#fafafa',
  success: '#62bb78',
  successForeground: '#171717',
  warning: '#e7bf4a',
  warningForeground: '#171717',
  info: '#31bdda',
  infoForeground: '#171717',
  border: '#303339',
  input: '#393d45',
  ring: '#6e9bfb',
  codeSurface: '#111419',
  codeFg: '#ced1d6',
  scrim: '#000000f2',
  onScrim: '#f9fafc',
  chart: ['#21a3bc', '#139948', '#b25ec5', '#d97230', '#d8488c'],
  severity: {
    critical: { solid: '#fb2c36', wash: '#ff64671f', ink: '#ff6467' },
    high: { solid: '#ff8904', wash: '#ff89041f', ink: '#ff8904' },
    medium: { solid: '#ffd230', wash: '#ffd2301f', ink: '#ffd230' },
    low: { solid: '#00bcff', wash: '#00bcff1f', ink: '#00bcff' },
    info: { solid: '#737373', wash: '#a1a1a11f', ink: '#a1a1a1' },
  },
};

export const palettes: Record<ColorScheme, Palette> = { light, dark };

export const BRAND_BLUE = '#3969d9';

export const radius = { sm: 6, md: 8, lg: 10, xl: 14, full: 999 } as const;

export const spacing = (n: number) => n * 4;

export const fonts = {
  sans: 'DMSans_400Regular',
  sansMedium: 'DMSans_500Medium',
  sansSemibold: 'DMSans_600SemiBold',
  sansBold: 'DMSans_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoMedium: 'JetBrainsMono_500Medium',
} as const;

export const fontSize = {
  '2xs': 11,
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 30,
} as const;

export function severityOf(value: string | null | undefined): Severity {
  const v = (value ?? '').toLowerCase();
  return (SEVERITIES as readonly string[]).includes(v) ? (v as Severity) : 'info';
}
