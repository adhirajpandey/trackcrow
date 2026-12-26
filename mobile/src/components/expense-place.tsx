import { useFocusEffect } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { openAppInfo } from '../lib/android-setup';
import { isAboutNow } from '../lib/expense-place';
import { expensePlace } from '../lib/expense-place-native';
import { useSmsIngestion } from '../lib/sms-ingestion';
import { istDateTime } from '../lib/transaction-dates';
import { colors } from '../theme';
import { useToast } from './toast-host';
import { Button, ListRow, TextLink, Toggle, type } from './ui';

const BLOCKED = 'Location is off for TrackCrow in Android settings.';
const openSettings = () => openAppInfo().catch(() => undefined);

/**
 * Where the phone is, for an expense added by hand. It's for people without automatic bank SMS, which
 * saves the location itself. `fresh` is false for a pasted message, which can be days old without saying so.
 */
export function useExpensePlace(time: string, fresh: boolean) {
  const sms = useSmsIngestion();
  const byHand = sms.ready && !sms.enabled;
  const [openedAt] = useState(() => istDateTime(new Date().toISOString()));
  const [found, setFound] = useState<string | null>(null);
  const [always, setAlways] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; settings?: boolean } | null>(null);
  const toast = useToast();
  const usable = byHand && isAboutNow(time, openedAt);

  useEffect(() => {
    if (!byHand) return;
    let current = true;
    void expensePlace.state().then((state) => { if (current) setAlways(state === 'on'); }, () => undefined);
    if (fresh)
      void expensePlace.findQuietly().then((place) => { if (current && place) setFound(place); }, () => undefined);
    return () => { current = false; };
  }, [byHand, fresh]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    try {
      await action();
    } catch {
      setProblem({ message: 'Could not find where you are. Try again, or type the place.' });
    } finally {
      setBusy(false);
    }
  }
  const find = () => run(async () => {
    const result = await expensePlace.find();
    if (result.status === 'found') setFound(result.place);
    else if (result.status === 'blocked') setProblem({ message: BLOCKED, settings: true });
    else if (result.status === 'not_found')
      setProblem({ message: 'Could not find where you are. Try again, or type the place.' });
  });
  const keep = () => run(async () => {
    if ((await expensePlace.turnOn()) !== 'granted') return;
    setAlways(true);
    toast({ message: 'Your place is saved with each expense you add. Turn it off in More.' });
  });

  return {
    /** Coordinates, or an empty string. Dropped when the payment is moved to another time. */
    place: usable && found ? found : '',
    /** Actions for under the Place row, for a form without a typed place. */
    actions: usable ? (
      <View style={styles.actions}>
        {found ? (
          <>
            <TextLink label="Remove place" onPress={() => setFound(null)} />
            {always ? null : <TextLink label="Save it every time" disabled={busy} onPress={() => void keep()}
              accessibilityLabel="Save my place with every expense I add" />}
          </>
        ) : (
          <TextLink label={busy ? 'Finding where you are…' : 'Use where I am now'} disabled={busy} onPress={() => void find()} />
        )}
        {problem ? <Text accessibilityRole="alert" style={type.error}>{problem.message}</Text> : null}
        {problem?.settings ? <TextLink label="Open Android settings" onPress={() => void openSettings()} /> : null}
      </View>
    ) : null,
  };
}

/** The switch in More. */
export function ExpensePlaceRow() {
  const [state, setState] = useState<'off' | 'on' | 'blocked' | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const refresh = useCallback(() => expensePlace.state().then(setState, () => setState('off')), []);
  useFocusEffect(useCallback(() => {
    void refresh();
    // Android settings can change the permission while the app is in the background.
    const subscription = AppState.addEventListener('change', (next) => { if (next === 'active') void refresh(); });
    return () => subscription.remove();
  }, [refresh]));

  async function toggle(on: boolean) {
    setBusy(true);
    setProblem(null);
    try {
      if (!on) await expensePlace.turnOff();
      else if ((await expensePlace.turnOn()) === 'blocked') setProblem(BLOCKED);
    } catch {
      setProblem('Could not change this. Try again.');
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  const blocked = state === 'blocked' || problem === BLOCKED;
  return (
    <View>
      <ListRow
        title="Save where I paid"
        subtitle={state === 'blocked' ? BLOCKED : 'With each expense you add by hand. TrackCrow checks only while you’re adding one.'}
        leading={<MapPin size={22} color={colors.foreground} />}
        trailing={
          <Toggle
            accessibilityLabel="Save where I paid"
            value={state === 'on' || state === 'blocked'}
            disabled={!state || busy}
            onValueChange={(on) => void toggle(on)}
          />
        }
      />
      {problem ? <Text accessibilityRole="alert" style={[type.error, styles.problem]}>{problem}</Text> : null}
      {blocked ? <Button label="Open Android settings" variant="quiet" onPress={() => void openSettings()} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 8 },
  problem: { paddingHorizontal: 16, paddingBottom: 12 },
});
