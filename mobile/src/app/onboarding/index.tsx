import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { EllipsisVertical, KeyRound } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BackHandler, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { AccountNames, BankRequest } from '../../components/onboarding/forms';
import {
  AutomaticPayments,
  Done,
  PaymentLocationStep,
  PermissionHelp,
  Welcome,
} from '../../components/onboarding/steps';
import { StackScreen } from '../../components/screen';
import { SelectSheet } from '../../components/select-sheet';
import { useToast } from '../../components/toast-host';
import { Button, HeaderIconButton, InlineError, Skeleton, type } from '../../components/ui';
import { openAppInfo } from '../../lib/android-setup';
import { fetchAccounts } from '../../lib/api/accounts';
import { useCredentials } from '../../lib/credentials';
import { debugLog } from '../../lib/debug-log';
import { haptic } from '../../lib/haptics';
import {
  DEFAULT_API_URL,
  onboarding,
  privacyPolicyUrl,
  sanitizeSetupHistory,
  setupProgress,
  setupStep,
  stepBack,
  type SetupState,
  type SetupStep,
} from '../../lib/onboarding';
import { queryKeys } from '../../lib/query-keys';
import { readCachedSmsConfig } from '../../lib/sms-config';
import { useSmsIngestion } from '../../lib/sms-ingestion';
import { colors, radii } from '../../theme';
import { pendingShare, subscribeToShare } from '../+native-intent';

export default function OnboardingScreen() {
  const { state, signInWithGoogle } = useCredentials();
  const credentials = state.status === 'ready' ? state.credentials : null;
  const apiUrl = credentials?.apiUrl ?? DEFAULT_API_URL;
  const sms = useSmsIngestion();
  const cache = useQueryClient();
  const toast = useToast();
  const reducedMotion = useReducedMotion();
  const scrollRef = useRef<ScrollView>(null);

  const [history, setHistory] = useState<SetupStep[]>([]);
  const [mode, setMode] = useState<SetupState['mode']>('manual');
  const [hydratedUrl, setHydratedUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rapid, setRapid] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const ready = state.status !== 'loading' && hydratedUrl === apiUrl;

  useEffect(() => {
    if (state.status === 'loading') return;
    let active = true;
    void onboarding
      .read(apiUrl)
      .then((saved) => {
        if (!active) return;
        if (saved && !saved.complete) {
          setMode(saved.mode);
          setHistory(sanitizeSetupHistory(saved.history));
        } else {
          setMode('manual');
          setHistory([]);
        }
        setHydratedUrl(apiUrl);
      })
      .catch(() => {
        if (!active) return;
        setMode('manual');
        setHistory([]);
        setHydratedUrl(apiUrl);
      });
    return () => {
      active = false;
    };
  }, [apiUrl, state.status]);

  const accounts = useQuery({
    queryKey: queryKeys.accounts(apiUrl),
    queryFn: ({ signal }) => fetchAccounts(credentials!, signal),
    enabled: ready && Boolean(credentials) && history.at(-1) === 'accounts',
  });
  const step = setupStep(history, Boolean(credentials), accounts.data);
  const progress = setupProgress(step);
  const barWidth = useSharedValue(progress.percent);

  useEffect(() => {
    barWidth.value = withTiming(progress.percent, { duration: reducedMotion ? 0 : 200 });
  }, [barWidth, progress.percent, reducedMotion]);

  const barStyle = useAnimatedStyle(() => ({
    width: `${barWidth.value}%`,
  }));

  const banks = useQuery({
    queryKey: ['setup-banks', apiUrl],
    queryFn: () => readCachedSmsConfig(apiUrl),
    enabled: ready && (step === 'sms' || step === 'done'),
    staleTime: 0,
    // Sign-in starts the config refresh in parallel with the first cache read.
    refetchInterval: (query) => (step === 'sms' && query.state.dataUpdateCount < 6 ? 2000 : false),
  });
  useEffect(() => {
    if (!ready) return;
    debugLog.write('onboarding.step', { step });
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [ready, step]);

  const persistProgress = useCallback(
    (nextHistory: SetupStep[], nextMode: SetupState['mode']) => {
      void onboarding
        .save(apiUrl, { complete: false, mode: nextMode, history: nextHistory })
        .catch(() => undefined);
    },
    [apiUrl],
  );

  // A message shared before sign-in waits here, and the app opens it when setup ends.
  const shared = Boolean(useSyncExternalStore(subscribeToShare, pendingShare, pendingShare));
  const canCancel = router.canGoBack() && onboarding.canCancel(apiUrl);
  const canStepBack = history.length > 0 && step !== 'welcome';
  const back = useCallback(() => {
    if (busy) return true;
    if (!canStepBack) {
      if (!canCancel) return false;
      setBusy(true);
      void onboarding
        .cancel(apiUrl)
        .then(() => router.back())
        .catch(() => {
          setError('Couldn’t leave setup. Try again.');
          setBusy(false);
        });
      return true;
    }
    setError(null);
    const previous = stepBack(history, accounts.data);
    setHistory(previous);
    persistProgress(previous, mode);
    return true;
  }, [accounts.data, apiUrl, busy, canCancel, canStepBack, history, mode, persistProgress]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', back);
      return () => subscription.remove();
    }, [back]),
  );

  function next(value: SetupStep, nextMode: SetupState['mode'] = mode) {
    setError(null);
    const updated = step === value ? history : [...history, value];
    setHistory(updated);
    persistProgress(updated, nextMode);
  }
  async function work(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Couldn’t finish this step. Try again.');
    } finally {
      setBusy(false);
    }
  }
  async function signIn() {
    await onboarding.save(apiUrl, { complete: false, mode: 'manual' });
    const result = await signInWithGoogle(apiUrl);
    if (result.status === 'signed-in') cache.clear();
  }
  async function chooseManual(destination: 'unsupported' | 'accounts') {
    const updated = step === destination ? history : [...history, destination];
    await onboarding.save(apiUrl, { complete: false, mode: 'manual', history: updated });
    setMode('manual');
    setHistory(updated);
    setError(null);
  }
  const manual = () => void work(() => chooseManual('accounts'));
  async function allow() {
    const start = Date.now();
    const result = await sms.grant();
    setRapid(Date.now() - start < 1000);
    if (result === 'granted') haptic('saved');
    const nextMode: SetupState['mode'] = result === 'granted' ? 'sms' : 'manual';
    const destination: SetupStep = result === 'granted' ? 'location' : 'permission';
    const updated = step === destination ? history : [...history, destination];
    await onboarding.save(apiUrl, { complete: false, mode: nextMode, history: updated });
    setMode(nextMode);
    setHistory(updated);
    setError(null);
  }
  async function finish(destination: 'overview' | 'add' | 'paste' = 'overview') {
    await onboarding.save(apiUrl, { complete: true, mode });
    cache.clear();
    if (destination === 'overview') router.replace('/');
    else
      router.replace({
        pathname: destination === 'paste' ? '/transactions/message' : '/transactions/new',
        params: { returnTo: 'overview' },
      });
  }
  function openPrivacy() {
    void Linking.openURL(privacyPolicyUrl(apiUrl)).catch(() =>
      toast({ message: 'Couldn’t open the privacy policy.' }),
    );
  }

  return (
    <StackScreen
      title="Setup"
      scrollRef={scrollRef}
      hideBack={!canStepBack && !canCancel}
      onBack={back}
      actions={
        ready && step === 'welcome' ? (
          <HeaderIconButton
            icon={EllipsisVertical}
            label="More options"
            disabled={busy}
            onPress={() => setMenuOpen(true)}
          />
        ) : undefined
      }
    >
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`Setup progress, ${progress.label}`}
        accessibilityValue={{ min: 0, max: 100, now: progress.percent }}
        style={styles.progress}
      >
        <Text style={type.caption}>{progress.label}</Text>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, barStyle]} />
        </View>
      </View>
      {!ready ? <Skeleton height={160} /> : null}
      {ready && step === 'welcome' ? (
        <Welcome
          shared={shared}
          busy={busy}
          onContinue={() => void work(signIn)}
          onPrivacy={openPrivacy}
        />
      ) : null}
      {ready && step === 'sms' ? (
        <AutomaticPayments
          busy={busy}
          banks={banks.data}
          onContinue={() => {
            if (sms.permission === 'never_ask_again') next('permission');
            else void work(allow);
          }}
          onManual={manual}
          onRequest={() => void work(() => chooseManual('unsupported'))}
        />
      ) : null}
      {ready && step === 'unsupported' && credentials ? (
        <BankRequest credentials={credentials} busy={busy} work={work} onContinue={() => next('accounts')} />
      ) : null}
      {ready && step === 'permission' ? (
        <PermissionHelp
          busy={busy}
          rapid={rapid}
          permission={sms.permission}
          onContinue={() => void work(allow)}
          onSettings={() => void work(() => openAppInfo())}
          onManual={manual}
        />
      ) : null}
      {ready && step === 'location' ? (
        <PaymentLocationStep
          busy={busy}
          work={(action) => void work(action)}
          onSettings={() => void work(() => openAppInfo())}
          onContinue={() => next('accounts')}
        />
      ) : null}
      {ready && step === 'accounts' && credentials ? (
        accounts.data ? (
          <AccountNames
            accounts={accounts.data.filter(({ name }) => !name.trim())}
            credentials={credentials}
            busy={busy}
            work={work}
            onContinue={() => {
              void cache.invalidateQueries({ queryKey: queryKeys.accounts(apiUrl) });
              next('done');
            }}
          />
        ) : (
          <>
            {accounts.isError ? (
              <InlineError message="Couldn’t load accounts." onRetry={() => void accounts.refetch()} />
            ) : (
              <Skeleton height={100} />
            )}
            <Button label="Skip" variant="secondary" onPress={() => next('done')} />
          </>
        )
      ) : null}
      {ready && step === 'done' ? (
        <Done
          shared={shared}
          busy={busy}
          automatic={mode === 'sms'}
          banks={banks.data}
          onAdd={() => void work(() => finish('add'))}
          onPaste={() => void work(() => finish('paste'))}
          onAutomatic={history.includes('unsupported') ? undefined : () => next('sms')}
          onContinue={() => void work(() => finish('overview'))}
        />
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={type.error}>
          {error}
        </Text>
      ) : null}
      <SelectSheet
        open={menuOpen}
        title="More options"
        options={[
          {
            value: 'token',
            label: 'Use an access token',
            description: 'Connect with a custom server or token',
            icon: KeyRound,
          },
        ]}
        onClose={() => setMenuOpen(false)}
        onSelect={(value) => {
          if (value === 'token') {
            router.push({ pathname: '/settings', params: { advanced: '1', setup: '1' } });
          }
        }}
      />
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  progress: { gap: 4, marginBottom: 4 },
  track: {
    height: 6,
    borderRadius: radii.pill,
    overflow: 'hidden',
    backgroundColor: colors.well,
  },
  fill: {
    height: '100%',
    borderRadius: radii.pill,
    backgroundColor: colors.foreground,
  },
});
