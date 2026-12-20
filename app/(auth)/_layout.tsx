import { Stack } from 'expo-router';
import { useSensitiveScreen } from '@/hooks/useSensitiveScreen';
import { useColors } from '@/theme/ThemeProvider';

export default function AuthLayout() {
  // Password and one-time-code fields: no screenshots or recordings.
  useSensitiveScreen();
  const c = useColors();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }} />
  );
}
