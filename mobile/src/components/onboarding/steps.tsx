import { StyleSheet, Text, View } from 'react-native';
import type { SmsPermission } from '../../lib/sms-permission';
import { Crow } from '../crow';
import { PAYMENT_LOCATION_SUMMARY, usePaymentLocationSetup } from '../payment-location';
import { Button, InfoNote, TextLink, type } from '../ui';

type Action = { busy: boolean; onContinue: () => void };

export function Welcome({
  busy,
  smsSupported,
  onContinue,
  onPrivacy,
}: Action & { smsSupported: boolean; onPrivacy: () => void }) {
  return (
    <>
      <Crow />
      <Text style={type.title}>Welcome to TrackCrow</Text>
      <Text style={type.body}>
        {smsSupported
          ? 'See where your money goes from expenses you add or new bank SMS.'
          : 'Record your expenses and see where your money goes.'}
      </Text>
      <Button label="Sign in with Google" disabled={busy} onPress={onContinue} />
      <View style={styles.privacy}>
        <Text style={type.muted}>
          Your Google email and the expenses you track are saved to your account.
        </Text>
        <TextLink label="Privacy policy" accessibilityLabel="Privacy policy" onPress={onPrivacy} />
      </View>
    </>
  );
}

export function BankSms({
  banks,
  busy,
  onContinue,
  onManual,
  onRequest,
}: Action & {
  banks?: string;
  onManual: () => void;
  onRequest: () => void;
}) {
  return (
    <>
      <Text style={type.title}>Track expenses from bank SMS</Text>
      <Text style={type.body}>
        TrackCrow reads only new messages from supported banks, starting now. It never reads old SMS.
      </Text>
      <Text style={type.strong}>Supported banks</Text>
      <Text style={type.body}>{banks ?? 'Checking banks…'}</Text>
      <InfoNote>
        Android asks for broad SMS access. TrackCrow skips one-time passwords on this phone, saves only the
        payment details and discards the message text.
      </InfoNote>
      <Button label="Turn on bank SMS" disabled={busy || !banks} onPress={onContinue} />
      <Button label="I'll add expenses myself" variant="secondary" disabled={busy} onPress={onManual} />
      <Button label="My bank isn't here" variant="quiet" disabled={busy} onPress={onRequest} />
    </>
  );
}

export function PermissionHelp({
  permission,
  rapid,
  busy,
  onContinue,
  onManual,
  onSettings,
}: Action & {
  permission: SmsPermission;
  rapid: boolean;
  onManual: () => void;
  onSettings: () => void;
}) {
  const blocked = permission === 'never_ask_again';
  const granted = permission === 'granted';
  return (
    <>
      <Text style={type.title}>{granted ? 'SMS access is ready' : 'SMS access is off'}</Text>
      <Text style={type.body}>
        {granted
          ? 'Continue to import new bank messages.'
          : blocked
            ? 'Android won’t ask again. Open app settings, choose Permissions, then allow SMS.'
            : 'Android didn’t grant SMS access. Ask again and choose Allow to import new bank messages.'}
      </Text>
      {!granted && (rapid || blocked) ? (
        <InfoNote>
          If no prompt appeared, Android may be blocking access. In App info, open the three-dot menu, choose
          Allow restricted settings, then return and try again.
        </InfoNote>
      ) : null}
      {!granted && (blocked || rapid) ? (
        <Button
          label="Open app settings"
          variant={blocked ? 'primary' : 'quiet'}
          disabled={busy}
          onPress={onSettings}
        />
      ) : null}
      <Button
        label={granted ? 'Continue' : blocked ? 'Retry after changing settings' : 'Ask again'}
        variant={!granted && blocked ? 'quiet' : 'primary'}
        disabled={busy}
        onPress={onContinue}
      />
      <Button label="I'll add expenses myself" variant="secondary" disabled={busy} onPress={onManual} />
    </>
  );
}

export function PaymentLocationStep({
  busy,
  onContinue,
  work,
}: Action & { work: (action: () => Promise<void>) => void }) {
  const setup = usePaymentLocationSetup(onContinue);
  const enabled = setup.location.state === 'on';
  return (
    <>
      <Text style={type.title}>Remember where you paid?</Text>
      <Text style={type.body}>{PAYMENT_LOCATION_SUMMARY}</Text>
      <InfoNote>
        For messages that arrive while TrackCrow is closed, choose “Allow all the time” in Android. You can
        change this later in More.
      </InfoNote>
      <Button
        label={enabled ? 'Keep location on' : 'Turn on'}
        disabled={busy || setup.busy}
        onPress={enabled ? onContinue : () => work(setup.turnOn)}
      />
      <Button
        label={enabled ? 'Turn off' : 'Not now'}
        variant="secondary"
        disabled={busy || setup.busy}
        onPress={() =>
          work(async () => {
            if (setup.location.enabled) await setup.location.disable();
            onContinue();
          })
        }
      />
      {setup.dialog}
    </>
  );
}

export function Done({
  busy,
  onContinue,
  onAdd,
  automatic,
}: Action & { automatic: boolean; onAdd: () => void }) {
  return (
    <>
      <Text style={type.title}>You’re ready</Text>
      <Text style={type.body}>
        {automatic
          ? 'New payments from supported bank SMS will appear on Overview automatically.'
          : 'Add your first expense to see it counted on Overview.'}
      </Text>
      {automatic ? (
        <Button label="Open Overview" disabled={busy} onPress={onContinue} />
      ) : (
        <>
          <Button label="Add your first expense" disabled={busy} onPress={onAdd} />
          <Button label="Look around first" variant="quiet" disabled={busy} onPress={onContinue} />
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  privacy: { alignItems: 'flex-start', gap: 4, paddingTop: 4 },
});
