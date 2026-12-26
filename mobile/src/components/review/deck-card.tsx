import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInRight, useReducedMotion } from 'react-native-reanimated';
import type { Transaction } from '../../lib/api/transactions';
import { typedCurrency } from '../../lib/expense-defaults';
import { formatTransactionTime } from '../../lib/format';
import { isPin } from '../../lib/maps-links';
import { colors } from '../../theme';
import { paymentTypes } from '../category-mark';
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
  const place = txn.locationRaw && !isPin(txn.locationRaw) ? txn.locationRaw : null;
  const method = paymentTypes[txn.type]?.label ?? txn.type;
  const paidWith = txn.accountName && txn.accountName !== method ? `${method} from ${txn.accountName}` : method;
  const lines = [
    txn.remarks ? `“${txn.remarks}”` : null,
    context ?? 'Their past payments did not load',
    position ? `${position} of ${groupSize} from them` : null,
  ].filter(Boolean);
  return (
    <Animated.View key={txn.uuid} entering={reducedMotion ? undefined : FadeInRight.duration(180)}>
      <Panel style={styles.card}>
        <View accessible accessibilityLiveRegion="polite" style={styles.facts}>
          {largestFirst ? <Text style={type.caption}>Largest first</Text> : null}
          {failed ? <Text style={type.error}>Couldn’t save this payment</Text> : null}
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
        <View style={styles.divider} />
        <View style={styles.context}>
          <View style={styles.flex}>
            {larger ? <Text style={[type.strong, styles.larger]}>Larger than usual for them</Text> : null}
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
  divider: { height: 1, marginHorizontal: 20, backgroundColor: colors.line },
  context: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingVertical: 10 },
  flex: { flex: 1 },
  larger: { color: colors.reviewInk },
});
