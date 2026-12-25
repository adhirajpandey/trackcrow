import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Linking, Text, View } from 'react-native';
import { AccountNames, BankRequest } from '../../components/onboarding/forms';
import {
  BankSms,
  Done,
  PaymentLocationStep,
  PermissionHelp,
  Welcome,
} from '../../components/onboarding/steps';
import { StackScreen } from '../../components/screen';
import { Button, InlineError, Skeleton, type } from '../../components/ui';
import { fetchAccounts } from '../../lib/api/accounts';
import { useCredentials } from '../../lib/credentials';
import { debugLog } from '../../lib/debug-log';
import {
  DEFAULT_API_URL,
  onboarding,
  setupStep,
  type SetupStep,
  type SetupState,
} from '../../lib/onboarding';
import { queryKeys } from '../../lib/query-keys';
import { readCachedSmsConfig } from '../../lib/sms-config';
import { useSmsIngestion } from '../../lib/sms-ingestion';
import { colors } from '../../theme';

const progress: Record<SetupStep, number> = {
  welcome: 15,
  sms: 35,
  unsupported: 50,
  permission: 50,
  location: 65,
  accounts: 85,
  done: 100,
};

export default function OnboardingScreen() {
  const { state, signInWithGoogle } = useCredentials();
  const credentials = state.status === 'ready' ? state.credentials : null;
  const apiUrl = credentials?.apiUrl ?? DEFAULT_API_URL;
  const sms = useSmsIngestion();
  const cache = useQueryClient();
  const [history, setHistory] = useState<SetupStep[]>([]);
  const [mode, setMode] = useState<SetupState['mode']>('manual');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rapid, setRapid] = useState(false);
  const accounts = useQuery({
    queryKey: queryKeys.accounts(apiUrl),
    queryFn: ({ signal }) => fetchAccounts(credentials!, signal),
    enabled: Boolean(credentials) && history.at(-1) === 'accounts',
  });
  const step = setupStep(history, Boolean(credentials), accounts.data);
  const banks = useQuery({
    queryKey: ['setup-banks', apiUrl],
    queryFn: () => readCachedSmsConfig(apiUrl),
    enabled: step === 'sms',
    staleTime: 0,
    // Sign-in starts the config refresh in parallel with the first cache read.
    refetchInterval: (query) => (step === 'sms' && query.state.dataUpdateCount < 6 ? 2000 : false),
  });
  useEffect(() => {
    debugLog.write('onboarding.step', { step });
  }, [step]);

  const canCancel = router.canGoBack() && onboarding.canCancel(apiUrl);
  const back = useCallback(() => {
    if (busy) return true;
    if (!history.length) {
      if (!canCancel) return false;
      setBusy(true);
      void onboarding
        .cancel(apiUrl)
        .then(() => router.back())
        .catch(() => {
          setError('Could not leave setup. Try again.');
          setBusy(false);
        });
      return true;
    }
    setError(null);
    setHistory((steps) => steps.slice(0, -1));
    return true;
  }, [apiUrl, busy, canCancel, history.length]);
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', back);
      return () => subscription.remove();
    }, [back]),
  );

  function next(value: SetupStep) {
    setError(null);
    if (step !== value) setHistory((steps) => [...steps, value]);
  }
  async function work(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not complete this step. Try again.');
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
    await onboarding.save(apiUrl, { complete: false, mode: 'manual' });
    setMode('manual');
    next(destination);
  }
  const manual = () => void work(() => chooseManual('accounts'));
  async function allow() {
    const start = Date.now();
    const result = await sms.grant();
    setRapid(Date.now() - start < 1000);
    setMode(result === 'granted' ? 'sms' : 'manual');
    next(result === 'granted' ? 'location' : 'permission');
  }
  async function finish() {
    await onboarding.save(apiUrl, { complete: true, mode });
    cache.clear();
    router.replace('/');
  }
  return (
    <StackScreen key={step} title="Setup" hideBack={!history.length && !canCancel} onBack={back}>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Setup progress"
        accessibilityValue={{ min: 0, max: 100, now: progress[step] }}
        style={{ height: 5, borderRadius: 4, backgroundColor: colors.well, marginBottom: 12 }}
      >
        <View
          style={{
            height: 5,
            borderRadius: 4,
            backgroundColor: colors.foreground,
            width: `${progress[step]}%`,
          }}
        />
      </View>
      {state.status === 'loading' ? <Skeleton height={160} /> : null}
      {step === 'welcome' && state.status !== 'loading' ? (
        <Welcome busy={busy} onContinue={() => void work(signIn)} />
      ) : null}
      {step === 'sms' ? (
        <BankSms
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
      {step === 'unsupported' && credentials ? (
        <BankRequest credentials={credentials} busy={busy} work={work} onContinue={() => next('accounts')} />
      ) : null}
      {step === 'permission' ? (
        <PermissionHelp
          busy={busy}
          rapid={rapid}
          permission={sms.permission}
          onContinue={() => void work(allow)}
          onSettings={() => void work(() => Linking.openSettings())}
          onManual={manual}
        />
      ) : null}
      {step === 'location' ? (
        <PaymentLocationStep busy={busy} work={work} onContinue={() => next('accounts')} />
      ) : null}
      {step === 'accounts' && credentials ? (
        accounts.data ? (
          <AccountNames
            accounts={accounts.data.filter(({ name }) => !name.trim())}
            credentials={credentials}
            busy={busy}
            work={work}
            onContinue={() => next('done')}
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
      {step === 'done' ? (
        <Done busy={busy} automatic={mode === 'sms'} onContinue={() => void work(finish)} />
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={type.error}>
          {error}
        </Text>
      ) : null}
    </StackScreen>
  );
}
