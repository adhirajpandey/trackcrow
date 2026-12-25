import { ChevronRight, ClipboardPaste, MessageSquareText, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import type { SmsPermission } from '../../lib/sms-permission';
import { Crow } from '../crow';
import { PAYMENT_LOCATION_SUMMARY, usePaymentLocationSetup } from '../payment-location';
import { colors, radii } from '../../theme';
import { Button, Group, InfoNote, ListRow, MARK_INSET, TextLink, type } from '../ui';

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

/** Both ways work fully, so neither is drawn as the lesser one. */
export function PaymentSource({
  banks,
  busy,
  onContinue,
  onManual,
  onRequest,
}: Action & {
  server: string;
  banks?: string;
  onManual: () => void;
  onRequest: () => void;
}) {
  return (
    <>
      <Text style={type.title}>How should payments get in?</Text>
      <Group inset={MARK_INSET}>
        <SourceRow
          icon={MessageSquareText}
          title="Automatically from bank SMS"
          detail={banks ? `New messages from ${banks}. Android will ask for SMS access.` : 'Checking banks…'}
          disabled={busy || !banks}
          onPress={onContinue}
        />
        <SourceRow
          icon={ClipboardPaste}
          title="I’ll paste bank messages"
          detail="Copy a message and paste it in TrackCrow. There’s nothing to allow."
          disabled={busy}
          onPress={onManual}
        />
      </Group>
      <Text style={type.muted}>
        You can add an expense by hand either way, and change this later in More.
      </Text>
      <InfoNote>
        TrackCrow looks only at new messages from these banks, even while it’s closed. It skips one-time
        passwords on this phone, sends payment messages to your TrackCrow account to be read, and doesn’t
        keep the text.
      </InfoNote>
      <Button label="My bank isn’t here" variant="quiet" disabled={busy} onPress={onRequest} />
    </>
  );
}

function SourceRow({
  icon: Icon,
  title,
  detail,
  disabled,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <ListRow
      leading={
        <View style={styles.source}>
          <Icon size={20} color={colors.foreground} />
        </View>
      }
      title={title}
      subtitle={<Text style={type.muted}>{detail}</Text>}
      accessibilityLabel={`${title}. ${detail}`}
      trailing={<ChevronRight size={20} color={colors.mutedForeground} />}
      disabled={disabled}
      onPress={onPress}
    />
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
      <Button label="Paste bank messages instead" variant="secondary" disabled={busy} onPress={onManual} />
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
  onPaste,
  automatic,
}: Action & { automatic: boolean; onAdd: () => void; onPaste: () => void }) {
  if (automatic)
    return (
      <>
        <Text style={type.title}>You’re ready</Text>
        <Text style={type.body}>
          New payments from supported bank SMS will appear on Overview automatically.
        </Text>
        <Button label="Open Overview" disabled={busy} onPress={onContinue} />
      </>
    );
  return (
    <>
      <Text style={type.title}>Add your first payment</Text>
      <Text style={type.body}>
        Copy a payment message from your bank and paste it here, or type the amount yourself.
      </Text>
      <Button label="Paste a bank message" disabled={busy} onPress={onPaste} />
      <Button label="Add an expense by hand" variant="secondary" disabled={busy} onPress={onAdd} />
      <Button label="Look around first" variant="quiet" disabled={busy} onPress={onContinue} />
    </>
  );
}

const styles = StyleSheet.create({
  source: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.well,
  },
  privacy: { alignItems: 'flex-start', gap: 4, paddingTop: 4 },
});
