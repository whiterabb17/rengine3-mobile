import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ShieldAlert } from 'lucide-react-native';
import { signIn, switchServer } from '@/api/auth';
import { isHttps, normalizeServerUrl } from '@/api/url';
import { usePendingLogin } from '@/auth/pendingLogin';
import { currentAuthPhase } from '@/auth/sessionFlags';
import { Button, Card, Input, ListRow, Logo, Text } from '@/components/ui';
import { useServerStore } from '@/store/useServerStore';
import { clearMemoryTokens, useSessionStore } from '@/store/useSessionStore';
import { useColors } from '@/theme/ThemeProvider';

export default function LoginScreen() {
  // Hard backstop: landing on the login page always clears any tokens still in memory, even if an
  // internal teardown function has not finished its async steps yet.
  useEffect(() => {
    const phase = currentAuthPhase();
    if (phase === 'signingIn' || phase === 'restoring') return;
    clearMemoryTokens();
    if (useSessionStore.getState().status === 'signedIn') {
      useSessionStore.setState({ status: 'signedOut', serverId: null, tokens: null, user: null, about: null });
    }
  }, []);
  const c = useColors();
  const servers = useServerStore((s) => s.servers);
  const activeId = useServerStore((s) => s.activeId);
  // No active server means the user chose to add one, so the form starts empty.
  const remembered = servers.find((s) => s.id === activeId);

  const [serverUrl, setServerUrl] = useState(remembered?.url ?? '');
  const [username, setUsername] = useState(remembered?.username ?? '');
  const [password, setPassword] = useState('');
  const [allowHttp, setAllowHttp] = useState(remembered?.allowHttp ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const insecure = serverUrl.trim() !== '' && !isHttps(serverUrl);
  const ready = serverUrl.trim() && username.trim() && password && (!insecure || allowHttp);

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const url = normalizeServerUrl(serverUrl);
    try {
      const result = await signIn({ serverUrl: url, username: username.trim(), password, allowHttp });
      if (result.kind === 'mfa') {
        usePendingLogin.getState().set({
          serverUrl: url,
          allowHttp,
          username: username.trim(),
          mfaToken: result.mfaToken,
          startedAt: Date.now(),
        });
        router.push('/two-factor');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setPassword('');
    }
  };

  const others = servers.filter((s) => s.id !== activeId);

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: c.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <Logo size={52} />
            <Text variant="title">Sign in to reNgine</Text>
            <Text tone="muted" style={styles.center}>
              Use the address of your reNgine 3 server and the account you sign in to the web app with.
            </Text>
          </View>

          <Card>
            <Input
              label="Server"
              placeholder="rengine.example.com"
              value={serverUrl}
              onChangeText={(v) => {
                setServerUrl(v);
                setAllowHttp(false);
              }}
              keyboardType="url"
              textContentType="URL"
              autoCapitalize="none"
              autoCorrect={false}
              mono
            />
            {insecure ? (
              <View style={[styles.warn, { backgroundColor: c.warning + '1a', borderColor: c.warning + '55' }]}>
                <ShieldAlert size={16} color={c.warning} />
                <View style={[styles.flex, styles.warnBody]}>
                  <Text variant="caption" style={{ color: c.warning }}>
                    This address is not https. Your password and session travel unencrypted, and a
                    server outside debug mode marks its cookies Secure. Prefer the https address your
                    reverse proxy serves.
                  </Text>
                  <View style={styles.allow}>
                    <Text variant="caption" style={[styles.flex, { color: c.warning }]}>
                      Allow unencrypted http for this server
                    </Text>
                    <Switch
                      value={allowHttp}
                      onValueChange={setAllowHttp}
                      accessibilityLabel="Allow unencrypted http for this server"
                    />
                  </View>
                </View>
              </View>
            ) : null}
            <Input
              label="Username"
              value={username}
              onChangeText={setUsername}
              textContentType="username"
              autoComplete="username"
            />
            <Input
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              textContentType="password"
              autoComplete="password"
              onSubmitEditing={submit}
              returnKeyType="go"
              error={error}
            />
            <Button title="Sign in" onPress={submit} loading={busy} disabled={!ready} size="lg" />
          </Card>

          {others.length ? (
            <View style={styles.saved}>
              <Text variant="label" tone="muted">
                Saved servers
              </Text>
              {others.map((s) => (
                <ListRow
                  key={s.id}
                  title={s.label}
                  subtitle={`${s.username} · ${s.url}`}
                  chevron
                  onPress={busy ? undefined : () => {
                    // A server with a live session opens straight away; otherwise fill the form.
                    setServerUrl(s.url);
                    setAllowHttp(!!s.allowHttp);
                    setUsername(s.username);
                    setError(null);
                    void switchServer(s.id);
                  }}
                />
              ))}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 20, gap: 20, flexGrow: 1, justifyContent: 'center' },
  brand: { alignItems: 'center', gap: 10 },
  center: { textAlign: 'center' },
  warn: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  warnBody: { gap: 8 },
  allow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  saved: { gap: 8 },
});
