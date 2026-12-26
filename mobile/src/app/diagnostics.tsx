import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useCallback, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { openAppInfo } from '../lib/android-setup';
import { FormField, FormInput } from '../components/form-controls';
import { StackScreen } from '../components/screen';
import { locationLabels } from '../components/payment-location';
import { formatTransactionTime } from '../lib/format';
import { importStatus } from '../lib/import-status';
import { useSetupMode } from '../lib/onboarding';
import { Button, DetailRow, Group, InfoNote, ListRow, Panel, type } from '../components/ui';
import { ChevronRight } from 'lucide-react-native';
import { colors } from '../theme';
import { useBankNames } from '../lib/use-bank-names';
import { useToast } from '../components/toast-host';
import { useCredentials } from '../lib/credentials';
import { DEFAULT_API_URL, normalizeApiUrl } from '../lib/api/client';
import { sendDiagnosticReport, type DiagnosticReport } from '../lib/api/diagnostics';
import { debugLog } from '../lib/debug-log';
import { usePaymentLocation, useSmsIngestion } from '../lib/sms-ingestion';
import { validateSmsConfig } from '../lib/sms-config';

export default function DiagnosticsScreen() {
  const { state } = useCredentials();
  const sms = useSmsIngestion();
  const location = usePaymentLocation();
  const toast = useToast();
  const credentials = state.status === 'ready' ? state.credentials : null;
  const apiUrl = credentials?.apiUrl ?? DEFAULT_API_URL;
  const [config, setConfig] = useState({ version: 'Bundled default', lastFetch: null as number | null });
  const [note, setNote] = useState('');
  const [preview, setPreview] = useState<DiagnosticReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const page = useRef<ScrollView>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Promise.all([
        AsyncStorage.getItem(`trackcrow.smsConfig.v1:${normalizeApiUrl(apiUrl)}`),
        debugLog.read(),
      ])
        .then(([raw, entries]) => {
          const cached = raw ? JSON.parse(raw) : null;
          if (active)
            setConfig({
              version: validateSmsConfig(cached?.config) ? cached.config.configVersion : 'Bundled default',
              lastFetch:
                entries.filter((entry) => entry.event.startsWith('sms.config.fetch.')).at(-1)?.ts ??
                (Number.isSafeInteger(cached?.lastFetch) ? cached.lastFetch : null),
            });
        })
        .catch(() => {
          if (active) setConfig({ version: 'Bundled default', lastFetch: null });
        });
      return () => {
        active = false;
      };
    }, [apiUrl]),
  );
  const android = Platform.OS === 'android' ? Platform.constants : null;
  const device = {
    androidVersion: android?.Release ?? String(Platform.Version),
    model: android?.Model ?? 'Unknown',
    smsPermission: sms.permission,
    smsImportEnabled: sms.enabled,
    smsConfigVersion: config.version,
    smsConfigLastFetch: config.lastFetch,
    pendingQueueItems: sms.pending,
    lastImportAt: sms.lastImportAt,
    // Setting and permission state only; coordinates never enter a report.
    paymentLocationEnabled: location.enabled,
    paymentLocationState: location.state,
    signedIn: credentials !== null,
  };
  const appVersion = Constants.expoConfig?.version ?? 'unknown';
  const versionCode =
    Constants.platform?.android?.versionCode ?? Constants.expoConfig?.android?.versionCode ?? 0;
  async function buildPreview() {
    setBusy(true);
    setError(null);
    setPreview({
      kind: 'report',
      appVersion,
      versionCode,
      device,
      ...(note.trim() ? { note: note.trim() } : {}),
      entries: await debugLog.read(),
    });
    setBusy(false);
  }
  async function sendReport() {
    if (!credentials || !preview) return;
    setBusy(true);
    setError(null);
    try {
      await sendDiagnosticReport(credentials, preview);
      toast({ message: 'Diagnostic report sent.' });
      setPreview(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Couldn’t send the report. Try again.');
    } finally {
      setBusy(false);
    }
  }
  const setup = useSetupMode(apiUrl);
  const status = importStatus(sms, Boolean(credentials), setup.mode === 'sms', useBankNames(apiUrl));
  const details: [string, string][] = [
    ['App version', `${appVersion} (${versionCode})`],
    ['Device', `Android ${device.androidVersion}, ${device.model}`],
    [
      'SMS permission',
      sms.permission === 'granted' ? 'Allowed' : sms.permission === 'never_ask_again' ? 'Blocked' : 'Denied',
    ],
    ['Bank SMS', status.label],
    ['Bank list version', String(config.version)],
    ['Bank list checked', config.lastFetch ? formatTransactionTime(new Date(config.lastFetch).toISOString()) : 'Not recorded'],
    ['Payment location', locationLabels[location.state]],
    ['Waiting to be saved', String(sms.pending)],
    ['Last tracked', sms.lastImportAt ? formatTransactionTime(new Date(sms.lastImportAt).toISOString()) : 'Nothing yet'],
    ['Account', credentials ? 'Signed in' : 'Signed out'],
  ];
  return (
    <StackScreen title="Diagnostics" fallback="/(tabs)/more" scrollRef={page}>
      <Text style={type.heading}>{status.message}</Text>
      <Group>
        {details.map(([label, value]) => (
          <DetailRow key={label} label={label} value={value} />
        ))}
      </Group>
      <Button
        label="Open App info"
        variant="secondary"
        onPress={() =>
          void openAppInfo().catch(() => toast({ message: 'Couldn’t open Android settings.' }))
        }
      />
      <InfoNote>
        Nothing is sent until you tap Send report. The logs hold app events only, never SMS text or sign-in
        details. Your note is sent as written, so leave out personal and bank details.
      </InfoNote>
      <FormField label="Note" optional>
        <FormInput
          accessibilityLabel="Optional note"
          placeholder="What happened?"
          value={note}
          multiline
          maxLength={4000}
          editable={!busy}
          onChangeText={(value) => {
            setNote(value);
            setPreview(null);
          }}
        />
      </FormField>
      <Button
        label="Preview report"
        variant={preview ? 'secondary' : 'primary'}
        disabled={busy}
        onPress={() => void buildPreview()}
      />
      {error ? (
        <Text accessibilityRole="alert" style={type.error}>
          {error}
        </Text>
      ) : null}
      {preview ? (
        // The report is added below the button, usually off screen, so the page moves down to it.
        <View
          style={styles.report}
          onLayout={({ nativeEvent }) => page.current?.scrollTo({ y: nativeEvent.layout.y - 12, animated: true })}
        >
          {credentials ? (
            <Button
              label={busy ? 'Sending…' : 'Send report'}
              disabled={busy}
              onPress={() => void sendReport()}
            />
          ) : (
            <Button label="Sign in to send a report" onPress={() => router.push('/settings')} />
          )}
          <Text style={type.muted}>Press and hold the preview to copy it.</Text>
          <Panel style={{ padding: 12 }}>
            <Text selectable style={type.body}>
              {JSON.stringify(preview, null, 2)}
            </Text>
          </Panel>
        </View>
      ) : null}
      <Group>
        <ListRow
          title="Advanced connection"
          subtitle="For people who run their own TrackCrow server"
          trailing={<ChevronRight size={18} color={colors.mutedForeground} />}
          onPress={() => router.push({ pathname: '/settings', params: { advanced: '1' } })}
        />
      </Group>
    </StackScreen>
  );
}

const styles = StyleSheet.create({ report: { gap: 16 } });
