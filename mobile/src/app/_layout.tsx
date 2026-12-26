import {
  BricolageGrotesque_400Regular,
  BricolageGrotesque_500Medium,
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';
import { Kalam_400Regular } from '@expo-google-fonts/kalam';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack, router, useNavigationContainerRef, useSegments, type ErrorBoundaryProps } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { Component, useEffect, useState, type ReactNode } from 'react';
import { PermissionsAndroid, Platform, ScrollView, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView, SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';

import { LiveLedger } from '../components/live-ledger';
import { ToastHost } from '../components/toast-host';
import { SessionBoundary } from '../components/session-boundary';
import { BehindSheets } from '../components/sheet';
import { ApiError } from '../lib/api/client';
import { onboarding, shouldSkipOnboarding, DEFAULT_API_URL } from '../lib/onboarding';
import { CredentialsProvider, useCredentials } from '../lib/credentials';
import { SmsIngestionProvider } from '../lib/sms-ingestion';
import { Button, type } from '../components/ui';
import { debugLog } from '../lib/debug-log';
import { colors, dark, space } from '../theme';

export default function Layout() {
  const reducedMotion = useReducedMotion();
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            retry: (count, error) =>
              !(error instanceof ApiError && [401, 403].includes(error.status ?? 0)) && count < 1,
          },
        },
      }),
  );
  const [fontsLoaded] = useFonts({
    BricolageGrotesque_400Regular,
    BricolageGrotesque_500Medium,
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    Kalam_400Regular,
  });

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        {fontsLoaded ? (
          <QueryClientProvider client={queryClient}>
            <CredentialsProvider>
              <SmsIngestionProvider>
                <LiveLedger />
                <BottomSheetModalProvider>
                  <ToastHost>
                    <BehindSheets>
                      <SessionBoundary>
                        <FirstRunRedirect />
                        <Stack
                          screenLayout={({ children }) => <ScreenBoundary>{children}</ScreenBoundary>}
                          screenOptions={{
                            animation: reducedMotion ? 'none' : 'slide_from_right',
                            headerShown: false,
                            contentStyle: { backgroundColor: colors.background },
                          }}
                        >
                          <Stack.Screen name="(tabs)" />
                          <Stack.Screen name="onboarding/index" options={{ animation: 'none' }} />
                          <Stack.Screen
                            name="transactions/new"
                            options={{ animation: reducedMotion ? 'none' : 'slide_from_bottom' }}
                          />
                        </Stack>
                      </SessionBoundary>
                    </BehindSheets>
                  </ToastHost>
                </BottomSheetModalProvider>
              </SmsIngestionProvider>
            </CredentialsProvider>
          </QueryClientProvider>
        ) : (
          <View style={{ flex: 1, backgroundColor: colors.background }} />
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function FirstRunRedirect() {
  const { state } = useCredentials();
  const segments = useSegments();
  const inSetup = segments[0] === 'onboarding';
  const inSettings = segments[0] === 'settings';
  const apiUrl = state.status === 'ready' ? state.credentials.apiUrl : DEFAULT_API_URL;
  useEffect(() => {
    if (state.status === 'loading' || inSetup || inSettings) return;
    let active = true;
    async function check() {
      const setup = await onboarding.read(apiUrl);
      const granted =
        Platform.OS === 'android' &&
        (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS));
      const decided = !!(await AsyncStorage.getItem('trackcrow.smsPermissionDecision'));
      if (!active) return;
      if (shouldSkipOnboarding(setup, state.status === 'ready', granted, decided)) {
        if (!setup) await onboarding.save(apiUrl, { complete: true, mode: granted ? 'sms' : 'manual' });
      } else router.replace('/onboarding');
    }
    void check().catch(() => {
      if (active) router.replace('/onboarding');
    });
    return () => {
      active = false;
    };
  }, [state.status, apiUrl, inSetup, inSettings]);
  return null;
}

// Keep the navigator alive when a page fails, so retry can preserve the route
// and Overview can discard it even if rendering that page always fails.
class ScreenBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    return this.state.error ? (
      <ErrorBoundary error={this.state.error} retry={async () => this.setState({ error: undefined })} />
    ) : this.props.children;
  }
}

// Also exported for failures above the Stack, outside the session and toast providers.
export function ErrorBoundary({ retry, error }: ErrorBoundaryProps) {
  const navigation = useNavigationContainerRef();
  useEffect(() => {
    debugLog.write('screen.error', undefined, 'error');
  }, [error]);

  async function overview() {
    // A failed root layout must remount before it can accept navigation actions.
    if (!navigation.isReady()) await retry();
    if (navigation.isReady()) navigation.resetRoot({ index: 0, routes: [{ name: '(tabs)' }] });
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.screen, gap: 16 }}>
        <Text accessibilityRole="header" style={type.title}>This screen couldn’t open</Text>
        <Text style={type.body}>Try loading it again or return to Overview.</Text>
        <Button label="Try again" onPress={() => void retry()} />
        <Button label="Go to Overview" variant="secondary" onPress={() => void overview()} />
      </ScrollView>
    </SafeAreaView>
  );
}
