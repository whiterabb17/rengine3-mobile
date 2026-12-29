// Per-weight paths keep the other font files out of the bundle.
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular';
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono/500Medium';
import { DarkTheme, DefaultTheme, ThemeProvider as NavThemeProvider } from '@react-navigation/native';
import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { loadProfile, restoreSession, switchServer } from '@/api/auth';
import { onFeatureRefused, onProjectLost } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import { isAuthTransitioning } from '@/auth/sessionFlags';
import { isSessionEnding, loadTokens } from '@/auth/tokenStore';
import { wipeSessionCaches } from '@/auth/wipe';
import { HeaderActions } from '@/components/HeaderActions';
import { toast, ToastHost } from '@/components/ui';
import { refusalReload } from '@/config/features';
import { useCurrentProject } from '@/hooks/useProject';
import { useAppSwitcherVeil } from '@/hooks/useSensitiveScreen';
import { useLiveEvents } from '@/live/useLiveEvents';
import { registerNotificationTask, unregisterNotificationTask } from '@/notifications/background';
import { configureNotifications, ensurePermission } from '@/notifications/local';
import { useServerStore } from '@/store/useServerStore';
import { clearMemoryTokens, useSessionStore } from '@/store/useSessionStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { clearStagedFiles } from '@/utils/files';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
  });
  const hydrated = useServerStore((s) => s.hydrated);
  const status = useSessionStore((s) => s.status);

  useEffect(() => {
    // Files staged for sharing last run may be gone from the share sheet but not from disk.
    clearStagedFiles();
  }, []);

  useEffect(() => {
    if (hydrated) void restoreSession();
  }, [hydrated]);

  useEffect(() => {
    if (loaded && status !== 'loading') void SplashScreen.hideAsync();
  }, [loaded, status]);

  if (!loaded || status === 'loading') return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <Shell />
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });

function Shell() {
  const { scheme, colors } = useTheme();
  const status = useSessionStore((s) => s.status);
  const segments = useSegments();

  useAuthRedirect(status, segments[0]);
  useSignedOutWipe(status);
  useAppSwitcherVeil();
  useGrantEviction();
  useScopeReset();
  useAccessReconcile();
  useLiveEvents();
  useNotificationSetup(status === 'signedIn');
  useTokenResync();

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.background,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };

  return (
    <NavThemeProvider value={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.foreground,
          headerTitleStyle: { fontFamily: fonts.sansSemibold },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
          headerBackButtonDisplayMode: 'minimal',
          headerRight: () => <HeaderActions />,
        }}
      >
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="scan/[id]" options={{ title: 'Scan' }} />
        <Stack.Screen name="scan/new" options={{ title: 'Start a scan', presentation: 'modal' }} />
        <Stack.Screen name="target/[id]" options={{ title: 'Target' }} />
        <Stack.Screen name="target/new" options={{ title: 'Add target', presentation: 'modal' }} />
        <Stack.Screen name="finding/[id]" options={{ title: 'Finding' }} />
        <Stack.Screen name="surface/[dimension]" options={{ title: 'Surface' }} />
        <Stack.Screen name="whats-new" options={{ title: "What's new" }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="settings/servers" options={{ title: 'Servers' }} />
        <Stack.Screen name="settings/about" options={{ title: 'About' }} />
      </Stack>
      <ToastHost />
    </NavThemeProvider>
  );
}

function useAuthRedirect(status: string, group: string | undefined) {
  useEffect(() => {
    const inAuth = group === '(auth)';
    if (status === 'signedOut' && !inAuth) {
      // Drop any lingering in-memory tokens immediately on redirect to `/login`, even if an
      // async teardown has not finished yet.
      clearMemoryTokens();
      router.replace('/login');
    } else if (status === 'signedIn' && inAuth) {
      router.replace('/');
    }
  }, [status, group]);
}

/** However a session ends (sign-out, revoked refresh token, switching to add a server), drop what it cached. */
function useSignedOutWipe(status: string) {
  useEffect(() => {
    if (status === 'signedOut') void wipeSessionCaches();
  }, [status]);
}

/** When grants change, rows cached under the old grants (secret values, evidence) must not be served again. */
function useGrantEviction() {
  const client = useQueryClient();
  const grants = useSessionStore((s) =>
    s.user ? [...(s.user.effective_features ?? [])].sort().join(',') : null,
  );
  const previous = useRef(grants);
  useEffect(() => {
    if (previous.current !== null && grants !== null && previous.current !== grants) {
      // Reset, not remove: a screen that is still open re-reads under the new grants instead of
      // keeping the rows it already holds.
      void client.resetQueries({
        predicate: (q) => /^(detail|finding|results|compare|scan-command)/.test(String(q.queryKey[0])),
      });
    }
    if (grants !== null) previous.current = grants;
  }, [client, grants]);
}

/** Cached rows belong to one server and one project; drop them when either changes. */
function useScopeReset() {
  const client = useQueryClient();
  const serverId = useSessionStore((s) => s.serverId);
  const projectId = useCurrentProject()?.id;
  const previous = useRef({ serverId, projectId });
  useEffect(() => {
    const before = previous.current;
    if (before.serverId !== serverId) {
      client.clear();
    } else if (before.projectId && before.projectId !== projectId) {
      client.removeQueries({
        predicate: (q) => q.queryKey[0] !== 'projects',
        type: 'inactive',
      });
    }
    previous.current = { serverId, projectId };
  }, [client, serverId, projectId]);
}

/** Keeps grants and project membership current when the server refuses a request. */
function useAccessReconcile() {
  const client = useQueryClient();
  const serverId = useSessionStore((s) => s.serverId);
  const reload = useMemo(() => refusalReload(() => loadProfile()), []);

  useEffect(() => reload.reset(), [reload, serverId]);

  useEffect(() => {
    const offRefused = onFeatureRefused((message) => void reload.refused(message));
    const offLost = onProjectLost(() => {
      void client.invalidateQueries({ queryKey: ['projects'] });
      toast.show('That project is no longer available.');
    });
    return () => {
      offRefused();
      offLost();
    };
  }, [client, reload]);
}

function useNotificationSetup(signedIn: boolean) {
  const enabled = useSettingsStore((s) => s.notificationsEnabled);
  const minutes = useSettingsStore((s) => s.pollMinutes);
  const coldHandled = useRef(false);

  useEffect(() => {
    configureNotifications();
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    // Project selection is handled by ProjectGate / NotificationsScreen after validating the
    // project against the server's loaded project list, so we never write an unchecked id.
    const follow = async (response: Notifications.NotificationResponse | null) => {
      const data = response?.notification.request.content.data;
      const url = typeof data?.url === 'string' ? data.url : null;
      if (!url) return;
      const notifServerId =
        typeof data?.serverId === 'string' && data.serverId ? data.serverId : null;
      const currentServerId = useSessionStore.getState().serverId;
      if (notifServerId && notifServerId !== currentServerId) {
        if (isSessionEnding(notifServerId)) return;
        const exists = useServerStore.getState().servers.some((s) => s.id === notifServerId);
        if (!exists || !(await loadTokens(notifServerId))) return;
        if (!(await switchServer(notifServerId))) {
          if (currentServerId) await switchServer(currentServerId);
          return;
        }
      }
      router.push(url as never);
    };
    if (!coldHandled.current) {
      coldHandled.current = true;
      void Notifications.getLastNotificationResponseAsync().then((response) => {
        if (!response) return;
        void Notifications.clearLastNotificationResponseAsync();
        void follow(response);
      });
    }
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      void follow(response);
    });
    return () => sub.remove();
  }, [signedIn]);

  useEffect(() => {
    if (!signedIn || !enabled) {
      void unregisterNotificationTask();
      return;
    }
    void (async () => {
      if (await ensurePermission()) await registerNotificationTask(minutes);
    })();
  }, [signedIn, enabled, minutes]);
}

/** The background task may rotate tokens while the app sleeps; pick them up on return. */
function useTokenResync() {
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (next) => {
      if (next !== 'active') return;
      if (isAuthTransitioning()) return;
      const { status, serverId, tokens } = useSessionStore.getState();
      if (status !== 'signedIn' || !serverId || !tokens || isSessionEnding(serverId)) return;
      const stored = await loadTokens(serverId);
      // An auth transition, teardown, server switch or refresh may have run while reading the keystore.
      if (isAuthTransitioning() || isSessionEnding(serverId)) return;
      const now = useSessionStore.getState();
      if (now.status !== 'signedIn' || now.serverId !== serverId || now.tokens?.access !== tokens.access) {
        return;
      }
      if (stored && stored.access !== tokens.access) useSessionStore.setState({ tokens: stored });
    });
    return () => sub.remove();
  }, []);
}
