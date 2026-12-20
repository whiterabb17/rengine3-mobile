import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyRound } from 'lucide-react-native';
import { verifyTwoFactor } from '@/api/auth';
import { MFA_TOKEN_TTL_MS, usePendingLogin } from '@/auth/pendingLogin';
import { Button, Card, Input, Text } from '@/components/ui';
import { useColors } from '@/theme/ThemeProvider';

export default function TwoFactorScreen() {
  const c = useColors();
  const pending = usePendingLogin((s) => s.pending);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const expired = !pending || Date.now() - pending.startedAt > MFA_TOKEN_TTL_MS;

  const submit = async () => {
    if (!pending || !code.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await verifyTwoFactor(pending, pending.mfaToken, code);
      usePendingLogin.getState().set(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: c.background }]}>
      <View style={styles.content}>
        <View style={styles.brand}>
          <View style={[styles.icon, { backgroundColor: c.accent }]}>
            <KeyRound size={24} color={c.primary} />
          </View>
          <Text variant="title">Two-factor code</Text>
          <Text tone="muted" style={styles.center}>
            Enter the six-digit code from your authenticator app, or one of your backup codes.
          </Text>
        </View>
        <Card>
          {expired ? (
            <Text tone="destructive">This sign-in expired. Go back and enter your password again.</Text>
          ) : (
            <>
              <Input
                label="Code"
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                autoFocus
                mono
                maxLength={20}
                onSubmitEditing={submit}
                error={error}
              />
              <Button title="Verify" onPress={submit} loading={busy} disabled={!code.trim()} size="lg" />
            </>
          )}
          <Button
            title="Back"
            variant="ghost"
            disabled={busy}
            onPress={() => {
              usePendingLogin.getState().set(null);
              router.back();
            }}
          />
        </Card>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flex: 1, padding: 20, gap: 20, justifyContent: 'center' },
  brand: { alignItems: 'center', gap: 10 },
  icon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
});
