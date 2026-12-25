import { MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Switch, Text, View } from 'react-native';
import type { PaymentLocationState } from '../lib/payment-location';
import { usePaymentLocation } from '../lib/sms-ingestion';
import { colors } from '../theme';
import { ConfirmDialog } from './confirm-dialog';
import { Button, ListRow, type } from './ui';

export const PAYMENT_LOCATION_SUMMARY = 'Save your location with each new bank SMS payment.';

export const locationLabels: Record<PaymentLocationState, string> = {
  off: 'Off',
  on: 'On',
  needs_background: 'On, needs “Allow all the time”',
  blocked: 'Blocked in Android settings',
};

/** Turns payment location on, explaining background access before Android asks for it. */
export function usePaymentLocationSetup(onSettled?: () => void) {
  const location = usePaymentLocation();
  const [explaining, setExplaining] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function askBackground() {
    setBusy(true);
    setError(null);
    try {
      // When Android will no longer prompt, its settings screen is the only way to grant it.
      if (!(await location.requestBackground())) await Linking.openSettings();
    } catch {
      // Keep the dialog open so the failure is visible; dismissing it still settles.
      setError(
        'Could not open Android settings. Allow location “All the time” in App info under Permissions.',
      );
      return;
    } finally {
      setBusy(false);
    }
    setExplaining(false);
    onSettled?.();
  }

  return {
    location,
    busy,
    async turnOn() {
      const state = await location.enable();
      if (state === 'needs_background') setExplaining(true);
      else onSettled?.();
    },
    explainBackground: () => {
      setError(null);
      setExplaining(true);
    },
    dialog: (
      <ConfirmDialog
        open={explaining}
        title="Allow location all the time"
        message={
          error ??
          'Bank SMS usually arrive while TrackCrow is closed. Android only shares location with a closed app when you choose “Allow all the time” on the next screen.'
        }
        confirmLabel="Continue"
        busy={busy}
        onConfirm={() => void askBackground()}
        onClose={() => {
          setError(null);
          setExplaining(false);
          onSettled?.();
        }}
      />
    ),
  };
}

export function PaymentLocationRow() {
  const { location, busy, turnOn, explainBackground, dialog } = usePaymentLocationSetup();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const warn = location.state === 'needs_background' || location.state === 'blocked';
  const openSettings = () =>
    void Linking.openSettings().catch(() =>
      setError('Could not open Android settings. Open App info under Permissions.'),
    );

  async function toggle(value: boolean) {
    setError(null);
    setSaving(true);
    try {
      if (value) await turnOn();
      else await location.disable();
    } catch {
      setError('Could not change payment location. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View>
      <ListRow
        title="Payment location"
        leading={<MapPin size={22} color={colors.foreground} />}
        subtitle={
          <Text style={type.muted}>
            {location.ready ? locationLabels[location.state] : 'Checking…'}
            {warn ? '' : '. ' + PAYMENT_LOCATION_SUMMARY}
          </Text>
        }
        trailing={
          <Switch
            accessibilityLabel="Attach location to imported payments"
            accessibilityHint={PAYMENT_LOCATION_SUMMARY}
            value={location.enabled}
            disabled={!location.ready || saving || busy}
            onValueChange={(value) => void toggle(value)}
            trackColor={{ false: colors.secondary, true: colors.primary }}
            thumbColor={location.enabled ? colors.primaryInk : colors.card}
          />
        }
      />
      {warn ? (
        <Button
          label={location.state === 'blocked' ? 'Open Android settings' : 'Allow all the time'}
          variant="quiet"
          disabled={busy}
          onPress={location.state === 'blocked' ? openSettings : explainBackground}
        />
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={[type.error, { padding: 16 }]}>
          {error}
        </Text>
      ) : null}
      {dialog}
    </View>
  );
}
