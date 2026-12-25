import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInRight, useReducedMotion } from 'react-native-reanimated';
import type { Transaction } from '../../lib/api/transactions';
import { formatCurrency, formatTransactionTime } from '../../lib/format';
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
  onNote,
}: {
  transaction: Transaction;
  /** How this recipient was filed before. Empty while it loads. */
  context: string | null;
  position: number;
  groupSize: number;
  onNote: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const place = txn.locationRaw && !isPin(txn.locationRaw) ? txn.locationRaw : null;
  const paidWith = `${paymentTypes[txn.type]?.label ?? txn.type}${txn.accountName ? ` from ${txn.accountName}` : ''}`;
  const lines = [
    txn.remarks ? `“${txn.remarks}”` : null,
    context ?? 'Their past payments did not load',
    position ? `${position} of ${groupSize} from them` : null,
  ].filter(Boolean);
  return (
    <Animated.View key={txn.uuid} entering={reducedMotion ? undefined : FadeInRight.duration(180)}>
      <Panel style={styles.card}>
        <View accessible accessibilityLiveRegion="polite" style={styles.facts}>
          <Text style={type.amount} numberOfLines={1} adjustsFontSizeToFit>
            {formatCurrency(txn.amount)}
          </Text>
          <Text style={type.name} numberOfLines={2}>
            {txn.recipientDisplayName}
          </Text>
          <Text style={type.muted}>{formatTransactionTime(txn.timestamp)}</Text>
          <Text style={type.muted}>{place ? `${paidWith}, near ${place}` : paidWith}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.context}>
          <Text style={[type.muted, styles.flex]}>
            {lines.join('\n')}
          </Text>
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
  facts: { padding: 20, paddingBottom: 16 },
  divider: { height: 1, marginHorizontal: 20, backgroundColor: colors.line },
  context: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingVertical: 12 },
  flex: { flex: 1 },
});
