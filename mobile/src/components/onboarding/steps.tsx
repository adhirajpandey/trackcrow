import { router } from 'expo-router';
import { Image, Text } from 'react-native';
import type { SmsPermission } from '../../lib/sms-permission';
import { PAYMENT_LOCATION_SUMMARY, usePaymentLocationSetup } from '../payment-location';
import { Button, InfoNote, type } from '../ui';

type Action = { busy: boolean; onContinue: () => void };

export function Welcome({ busy, onContinue }: Action) {
  return (
    <>
      <Image source={require('../../../assets/brand.png')} style={{ width: 104, height: 104 }} />
      <Text style={type.title}>Welcome to TrackCrow</Text>
      <Text style={type.body}>
        TrackCrow shows where your money goes by tracking expenses you add yourself or import from bank SMS.
      </Text>
      <Button label="Sign in with Google" disabled={busy} onPress={onContinue} />
      <Button
        label="Use an access token instead"
        variant="quiet"
        disabled={busy}
        onPress={() => router.push({ pathname: '/settings', params: { advanced: '1', setup: '1' } })}
      />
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
        Android asks for broad SMS access. TrackCrow filters out one-time passwords on this phone. The server
        extracts payment details and discards the text.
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
          If no prompt appeared after installing an APK, Android may be blocking access. In App info, open the
          three-dot menu, choose Allow restricted settings, then return and try again.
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

export function Done({ busy, onContinue, automatic }: Action & { automatic: boolean }) {
  return (
    <>
      <Text style={type.title}>You’re ready</Text>
      <Text style={type.body}>
        {automatic
          ? 'New payments from supported bank SMS will appear in your ledger automatically.'
          : 'Tap Add on Overview to record your first expense.'}
      </Text>
      <Button label="Open Overview" disabled={busy} onPress={onContinue} />
    </>
  );
}
