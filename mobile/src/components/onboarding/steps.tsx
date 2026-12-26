import { Check, Clock, MessageSquareText, ShieldCheck, type LucideIcon } from 'lucide-react-native';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, PermissionsAndroid, StyleSheet, Text, View } from 'react-native';
import {
  alwaysLocationLabel,
  hideFloatingGuide,
  installedFromFile,
  showFloatingGuide,
  type FloatingStep,
} from '../../lib/android-setup';
import { eitherBank } from '../../lib/bank-names';
import { haptic } from '../../lib/haptics';
import { smsGuide, type SmsGuide } from '../../lib/sms-guide';
import { usePaymentLocation } from '../../lib/sms-ingestion';
import type { SmsPermission } from '../../lib/sms-permission';
import { colors } from '../../theme';
import { locationLabels } from '../payment-location';
import { Button, Group, ListRow, TextLink, type } from '../ui';
import { PaymentExample } from './example';
import { AppInfoSketch, ChoiceSketch, Granted, GuideSteps, RowSketch } from './guide';

type Action = { busy: boolean; onContinue: () => void };

/** Opening the floating guide briefly pauses and resumes the app, which isn't a return from settings. */
const LEAVING_MS = 2500;

/** Runs once when the person comes back from a settings page opened with `leave`. */
function useReturn(onReturn: () => void) {
  const left = useRef(0);
  const back = useEffectEvent(() => {
    if (!left.current || Date.now() - left.current < LEAVING_MS) return;
    left.current = 0;
    void hideFloatingGuide();
    onReturn();
  });
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') back();
    });
    return () => {
      subscription.remove();
      void hideFloatingGuide();
    };
  }, []);
  return async (steps: FloatingStep[], permission: string, done: string, open: () => void) => {
    left.current = Date.now();
    await showFloatingGuide(steps, permission, done);
    open();
  };
}

/** Long enough to see the tick, short enough not to wait for it. */
const TICK_MS = 900;

/** Moves on by itself once access arrives while the step is open. Coming Back to a finished step stays put. */
function useMoveOn(done: boolean, onContinue: () => void) {
  const [before] = useState(done);
  const moveOn = useEffectEvent(onContinue);
  useEffect(() => {
    if (!done || before) return;
    haptic('saved');
    const timer = setTimeout(moveOn, TICK_MS);
    return () => clearTimeout(timer);
  }, [before, done]);
  return done && !before;
}

function Facts({ items }: { items: [LucideIcon, string][] }) {
  return (
    <View style={styles.facts}>
      {items.map(([Icon, text]) => (
        <View key={text} style={styles.fact}>
          <Icon size={20} color={colors.primaryInk} style={styles.factIcon} />
          <Text style={[type.body, styles.factText]}>{text}</Text>
        </View>
      ))}
    </View>
  );
}

export function Welcome({ shared, busy, onContinue, onPrivacy }: Action & { shared: boolean; onPrivacy: () => void }) {
  return (
    <>
      <Text style={type.title}>Your payments, written down for you</Text>
      <PaymentExample />
      <Text style={type.body}>
        TrackCrow turns bank messages into expenses, so you can see where your money goes.
      </Text>
      {shared ? <Text style={type.strong}>Sign in first. Then we’ll add the payment you shared.</Text> : null}
      <Button label="Sign in with Google" disabled={busy} onPress={onContinue} />
      <View style={styles.privacy}>
        <Text style={type.muted}>
          Your Google email and the payments you track are saved to your account.
        </Text>
        <TextLink label="Privacy policy" onPress={onPrivacy} />
      </View>
    </>
  );
}

/** Says everything the access is used for, right before Android asks. Automatic is the way we recommend. */
export function AutomaticPayments({
  banks,
  busy,
  onContinue,
  onManual,
  onRequest,
}: Action & { banks?: string; onManual: () => void; onRequest: () => void }) {
  return (
    <>
      <Text style={type.title}>Track payments automatically</Text>
      <Text style={type.body}>
        {banks ? (
          <>When <Text style={type.strong}>{eitherBank(banks)}</Text> texts you about a payment, TrackCrow adds it, even while the app is closed.</>
        ) : 'Checking which banks work…'}
      </Text>
      <TextLink label="My bank isn’t here" disabled={busy} onPress={onRequest} />
      <Facts
        items={[
          [MessageSquareText, 'Reads new messages from these banks only. Old messages and other chats stay unread.'],
          [ShieldCheck, 'Skips one-time passwords. A payment message waits on this phone until it reaches your TrackCrow account, and its text isn’t kept after that.'],
          [Check, 'Android will ask to “send and view SMS messages”. Tap Allow. TrackCrow never sends any.'],
        ]}
      />
      <Button label="Automatically track payments" disabled={busy || !banks} onPress={onContinue} />
      <Button label="I’ll add them myself" variant="quiet" disabled={busy} onPress={onManual} />
    </>
  );
}

const guides: Record<SmsGuide, {
  title: string;
  text: string;
  steps: Parameters<typeof GuideSteps>[0]['steps'];
  floating: FloatingStep[];
}> = {
  ask: {
    title: 'SMS access is off',
    text: 'TrackCrow can’t track payments automatically without it. Android will ask once more.',
    steps: [],
    floating: [],
  },
  restricted: {
    title: 'Android is holding SMS back',
    text: 'It does this for apps that didn’t come from Google Play. You can allow it for TrackCrow if you trust where you got it.',
    steps: [
      { text: 'In App info, tap the menu at the top right.', sketch: <AppInfoSketch /> },
      { text: 'Choose this.', spoken: 'Choose Allow restricted settings.', sketch: <RowSketch label="Allow restricted settings" /> },
      { text: 'Come back here. Android will then ask about SMS.' },
    ],
    floating: [
      { text: 'Tap the menu at the top right', label: 'App info', menu: true },
      { text: 'Choose this, then go back', label: 'Allow restricted settings' },
    ],
  },
  settings: {
    title: 'Turn on SMS in settings',
    text: 'Android won’t ask again, so it takes three taps.',
    steps: [
      { text: 'In App info, tap Permissions.', sketch: <RowSketch label="Permissions" /> },
      { text: 'Tap SMS.', sketch: <RowSketch label="SMS" /> },
      { text: 'Choose Allow, then come back here.', sketch: <ChoiceSketch options={['Allow', 'Don’t allow']} pick="Allow" /> },
    ],
    floating: [
      { text: 'Tap Permissions', label: 'Permissions' },
      { text: 'Tap SMS', label: 'SMS' },
      { text: 'Choose Allow', label: 'Allow' },
    ],
  },
};

export function PermissionHelp({
  permission,
  rapid,
  busy,
  onContinue,
  onManual,
  onSettings,
}: Action & { permission: SmsPermission; rapid: boolean; onManual: () => void; onSettings: () => void }) {
  const [fromFile] = useState(installedFromFile);
  const [chosen, setChosen] = useState<SmsGuide | null>(null);
  const [returned, setReturned] = useState(false);
  const kind = chosen ?? smsGuide({ permission, instant: rapid, fromFile });
  const granted = permission === 'granted';
  const moving = useMoveOn(granted, onContinue);
  const leave = useReturn(() => {
    setReturned(true);
    // Allowing restricted settings only lets Android ask, so ask right away.
    if (kind === 'restricted') onContinue();
  });

  if (moving) return <Granted title="SMS access is on" />;
  if (granted)
    return (
      <>
        <Text style={type.title}>SMS access is on</Text>
        <Button label="Continue" disabled={busy} onPress={onContinue} />
      </>
    );
  const guide = guides[kind];
  return (
    <>
      <Text style={type.title}>{guide.title}</Text>
      <Text style={type.body}>{guide.text}</Text>
      {guide.steps.length ? <GuideSteps key={kind} steps={guide.steps} /> : null}
      {returned && !busy ? (
        <Text accessibilityRole="alert" style={type.error}>SMS access is still off. Try the steps again.</Text>
      ) : null}
      {kind === 'ask' ? (
        <Button label="Ask again" disabled={busy} onPress={onContinue} />
      ) : (
        <Button
          label="Open App info"
          disabled={busy}
          onPress={() => {
            setReturned(false);
            void leave(guide.floating, PermissionsAndroid.PERMISSIONS.RECEIVE_SMS, 'SMS access is on', onSettings);
          }}
        />
      )}
      <Button label="Add payments myself" variant="quiet" disabled={busy} onPress={onManual} />
      {/* Android restricts only apps that came from a file, so nobody else needs the other steps. */}
      {kind === 'restricted' ? (
        <View style={styles.centered}><TextLink label="I don’t see that choice" onPress={() => setChosen('settings')} /></View>
      ) : fromFile ? (
        <View style={styles.centered}><TextLink label="Android says it’s restricted" onPress={() => setChosen('restricted')} /></View>
      ) : null}
    </>
  );
}

export function PaymentLocationStep({
  busy,
  onContinue,
  onSettings,
  work,
}: Action & { onSettings: () => void; work: (action: () => Promise<void>) => void }) {
  const location = usePaymentLocation();
  const [always] = useState(alwaysLocationLabel);
  const on = location.state === 'on';
  // The first reading arrives after the step opens, so "already on" isn't an answer given here.
  const [asked, setAsked] = useState(false);
  const leave = useReturn(() => undefined);
  const moving = useMoveOn(on && asked, onContinue);
  const skip = () =>
    work(async () => {
      if (location.enabled) await location.disable();
      onContinue();
    });

  if (moving) return <Granted title="Location is on" />;
  if (on)
    return (
      <>
        <Text style={type.title}>Location is on</Text>
        <Text style={type.body}>Each payment your bank texts you about keeps where it happened.</Text>
        <Button label="Continue" disabled={busy} onPress={onContinue} />
        <Button label="Turn off" variant="quiet" disabled={busy} onPress={skip} />
      </>
    );
  if (location.state === 'needs_background')
    return (
      <>
        <Text style={type.title}>One more tap for location</Text>
        <Text style={type.body}>
          Bank messages usually arrive while TrackCrow is closed. Android shares your location then only with this
          choice.
        </Text>
        <GuideSteps
          steps={[
            {
              text: 'On the next screen, choose this.',
              spoken: `On the next screen, choose ${always}.`,
              sketch: <ChoiceSketch options={[always, 'Allow only while using the app', 'Don’t allow']} pick={always} />,
            },
            { text: 'Then go back to TrackCrow.' },
          ]}
        />
        <Button
          label="Open the setting"
          disabled={busy}
          onPress={() => {
            setAsked(true);
            void leave(
              [{ text: 'Choose this', label: always }],
              PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION,
              'Location is on',
              () => work(async () => {
                if (!(await location.requestBackground())) onSettings();
              }),
            );
          }}
        />
        <Button label="Continue without location" variant="quiet" disabled={busy} onPress={skip} />
      </>
    );
  const ask = () => {
    setAsked(true);
    work(async () => void (await location.enable()));
  };
  if (location.state === 'blocked' && location.canAsk)
    return (
      <>
        <Text style={type.title}>Location is off</Text>
        <Text style={type.body}>TrackCrow can’t save where you paid without it. Android will ask once more.</Text>
        <Button label="Ask again" disabled={busy} onPress={ask} />
        <Button label="Continue without location" variant="quiet" disabled={busy} onPress={skip} />
      </>
    );
  if (location.state === 'blocked')
    return (
      <>
        <Text style={type.title}>Turn on location in settings</Text>
        <Text style={type.body}>Android won’t ask again, so it takes three taps.</Text>
        <GuideSteps
          steps={[
            { text: 'In App info, tap Permissions.', sketch: <RowSketch label="Permissions" /> },
            { text: 'Tap Location.', sketch: <RowSketch label="Location" /> },
            {
              text: 'Choose this, then come back here.',
              spoken: `Choose ${always}, then come back here.`,
              sketch: <ChoiceSketch options={[always, 'Allow only while using the app', 'Don’t allow']} pick={always} />,
            },
          ]}
        />
        <Button
          label="Open App info"
          disabled={busy}
          onPress={() => {
            setAsked(true);
            void leave(
              [
                { text: 'Tap Permissions', label: 'Permissions' },
                { text: 'Tap Location', label: 'Location' },
                { text: 'Choose this', label: always },
              ],
              PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION,
              'Location is on',
              onSettings,
            );
          }}
        />
        <Button label="Continue without location" variant="quiet" disabled={busy} onPress={skip} />
      </>
    );
  return (
    <>
      <Text style={type.title}>Remember where you paid</Text>
      <Text style={type.body}>
        TrackCrow can save your location with each payment your bank texts you about, even when the app is closed or not
        in use. It helps when you don’t recognise a name.
      </Text>
      <Facts
        items={[
          [Clock, 'Checked only when a payment message arrives, never in between.'],
          [ShieldCheck, 'Saved with the payment in your account. Turn it off any time in More.'],
        ]}
      />
      <Button
        label="Turn on location"
        disabled={busy || !location.ready}
        onPress={ask}
      />
      <Button label="Not now" variant="quiet" disabled={busy} onPress={skip} />
    </>
  );
}

export function Done({
  shared,
  busy,
  onContinue,
  onAdd,
  onPaste,
  onAutomatic,
  automatic,
  banks,
}: Action & {
  banks?: string;
  /** A shared message is waiting and opens after setup. */
  shared: boolean;
  automatic: boolean;
  onAdd: () => void;
  onPaste: () => void;
  /** Left out when their bank isn't supported yet. */
  onAutomatic?: () => void;
}) {
  const location = usePaymentLocation();
  if (automatic)
    return (
      <>
        <Text style={type.title}>You’re ready</Text>
        <Text style={type.body}>
          Pay as you always do. The next payment {banks ? eitherBank(banks) : 'your bank'} texts you about shows up here by itself.
        </Text>
        <Group>
          <ListRow title="Bank SMS" value="On" trailing={<Check size={20} color={colors.primaryInk} />} />
          <ListRow
            title="Location"
            value={locationLabels[location.state]}
            trailing={location.state === 'on' ? <Check size={20} color={colors.primaryInk} /> : undefined}
          />
        </Group>
        <Button label={shared ? 'Add the payment you shared' : 'Open Overview'} disabled={busy} onPress={onContinue} />
        {shared ? null : <Button label="Try it with your last bank message" variant="quiet" disabled={busy} onPress={onPaste} />}
      </>
    );
  if (shared)
    return (
      <>
        <Text style={type.title}>You’re ready</Text>
        <Text style={type.body}>Next, we’ll read the message you shared.</Text>
        <Button label="Add the payment you shared" disabled={busy} onPress={onContinue} />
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
      {onAutomatic ? (
        <View style={styles.centered}>
          <TextLink label="Automatically track payments instead" disabled={busy} onPress={onAutomatic} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  facts: { gap: 12 },
  fact: { flexDirection: 'row', gap: 12 },
  factIcon: { marginTop: 1 },
  factText: { flex: 1 },
  centered: { alignItems: 'center' },
  privacy: { alignItems: 'flex-start', gap: 4, paddingTop: 4 },
});
