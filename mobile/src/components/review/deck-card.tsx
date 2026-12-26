import { Linking, PixelRatio, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInRight, useReducedMotion } from 'react-native-reanimated';
import type { Transaction } from '../../lib/api/transactions';
import { typedCurrency } from '../../lib/expense-defaults';
import { formatTransactionTime } from '../../lib/format';
import { isPin, openMap } from '../../lib/maps-links';
import { colors } from '../../theme';
import { paymentTypes } from '../category-mark';
import { useToast } from '../toast-host';
import { Panel, TextLink, type } from '../ui';

/** Everything that helps place a payment, before the choice of where to file it. */
export function DeckCard({
  transaction: txn,
  context,
  position,
  groupSize,
  larger,
  failed,
  largestFirst,
  onNote,
}: {
  transaction: Transaction;
  /** How this recipient was filed before. Empty while it loads. */
  context: string | null;
  position: number;
  groupSize: number;
  /** Well above what they are usually paid. */
  larger: boolean;
  failed: boolean;
  largestFirst: boolean;
  onNote: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const toast = useToast();
  const pin = txn.locationRaw && isPin(txn.locationRaw);
  const place = pin ? null : txn.locationRaw;
  async function showPin() {
    if (!(await openMap(txn.locationRaw, (url) => Linking.openURL(url)))) toast({ message: 'Couldn’t open Maps.' });
  }
  const method = paymentTypes[txn.type]?.label ?? txn.type;
  const paidWith = txn.accountName && txn.accountName !== method ? `${method} from ${txn.accountName}` : method;
  const lines = [
    context ?? 'Couldn’t load their past payments',
    position ? `${position} of ${groupSize} to them still to file` : null,
  ].filter(Boolean);
  return (
    <Animated.View key={txn.uuid} entering={reducedMotion ? undefined : FadeInRight.duration(180)}>
      <Panel style={styles.card}>
        <View accessible accessibilityLiveRegion="polite" style={styles.facts}>
          {largestFirst ? <Text style={type.caption}>Largest first</Text> : null}
          {failed ? <Text style={type.error}>Couldn’t file this payment</Text> : null}
          <Text style={type.amount} numberOfLines={1} adjustsFontSizeToFit>
            {typedCurrency(txn.amount)}
          </Text>
          <Text style={type.name} numberOfLines={2}>
            {txn.recipientDisplayName}
          </Text>
          <Text style={type.muted}>
            {[formatTransactionTime(txn.timestamp), paidWith, place && `near ${place}`].filter(Boolean).join(', ')}
          </Text>
        </View>
        {pin ? (
          <View style={styles.map}>
            <TextLink label="Open map" accessibilityLabel="Open map for this payment" onPress={showPin} />
          </View>
        ) : null}
        <View style={styles.divider} />
        <View style={styles.context}>
          <View style={styles.flex}>
            {larger ? <Text style={[type.strong, styles.larger]}>Larger than usual for them</Text> : null}
            {/* A long note may not push the answer off the screen. */}
            {txn.remarks ? <Text style={type.muted} numberOfLines={2}>“{txn.remarks}”</Text> : null}
            <Text style={type.muted}>{lines.join('\n')}</Text>
          </View>
          <TextLink
            label={txn.remarks ? 'Edit note' : 'Add note'}
            accessibilityLabel={`${txn.remarks ? 'Edit' : 'Add'} note for ${txn.recipientDisplayName}`}
            onPress={onNote}
          />
        </View>
      </Panel>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20 },
  facts: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12 },
  map: { paddingHorizontal: 20, minHeight: 48, justifyContent: 'center', alignItems: 'flex-start' },
  divider: { height: 1, marginHorizontal: 20, backgroundColor: colors.line },
  // The note link drops below the text when large type leaves too little room beside it.
  context: { minHeight: 52, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 4, paddingHorizontal: 20, paddingVertical: 10 },
  flex: { flexGrow: 1, flexShrink: 1, flexBasis: '55%', minWidth: 190 * Math.max(1, PixelRatio.getFontScale() * 0.75) },
  larger: { color: colors.reviewInk },
});
