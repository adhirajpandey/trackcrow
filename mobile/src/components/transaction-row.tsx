import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Transaction } from '../lib/api/transactions';
import { categoryPath } from '../lib/category-visuals';
import { formatCurrency, formatTransactionTime, paymentRowDetail, type PaymentMeta } from '../lib/format';
import { colors, fonts, minTarget } from '../theme';
import { CategoryMark, paymentTypes } from './category-mark';
import { ripple, type } from './ui';

export type TransactionRowData = Pick<
  Transaction,
  'uuid' | 'recipientDisplayName' | 'amount' | 'timestamp' | 'type' | 'category' | 'subcategory'
> & { accountName?: string | null; remarks?: string | null };

/**
 * One payment: what it was for, who was paid, how much. Tapping opens it; tapping the category mark
 * files it, so an unfiled payment is one tap from the category sheet.
 */
export const TransactionRow = memo(function TransactionRow<T extends TransactionRowData>({
  transaction: txn,
  onPress,
  onFile,
  disabled = false,
  meta = 'time',
  hideRecipient = false,
  testID,
}: {
  transaction: T;
  onPress?: (transaction: T) => void;
  onFile?: (transaction: T) => void;
  disabled?: boolean;
  /** `category` shows the clock, for lists already grouped by day. `date` shows the day alone. */
  meta?: PaymentMeta;
  /** On a recipient's own page the date is the title. */
  hideRecipient?: boolean;
  testID?: string;
}) {
  const path = categoryPath(txn.category, txn.subcategory);
  const time = formatTransactionTime(txn.timestamp);
  const title = hideRecipient ? time : txn.recipientDisplayName;
  const detail = paymentRowDetail(path, time, meta, hideRecipient, txn.remarks);
  const announcement = [
    txn.recipientDisplayName,
    `${txn.amount} rupees`,
    path ?? 'no category',
    paymentTypes[txn.type]?.label ?? txn.type,
    txn.accountName,
    time,
    txn.remarks,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole={onFile ? 'button' : undefined}
        accessibilityElementsHidden={!onFile}
        importantForAccessibility={onFile ? 'yes' : 'no-hide-descendants'}
        accessibilityLabel={
          path
            ? `Change category for ${txn.recipientDisplayName}: ${path}`
            : `Add category for ${txn.recipientDisplayName}`
        }
        accessibilityState={{ disabled }}
        disabled={disabled || (!onFile && !onPress)}
        onPress={() => (onFile ?? onPress)?.(txn)}
        style={styles.mark}
      >
        <CategoryMark category={txn.category} />
      </Pressable>
      <Pressable
        accessible
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={announcement}
        android_ripple={onPress ? ripple : undefined}
        disabled={!onPress}
        onPress={() => onPress?.(txn)}
        testID={testID}
        style={styles.body}
      >
        <View style={styles.heading}>
          <Text style={[type.strong, styles.title]} numberOfLines={hideRecipient ? undefined : 2}>
            {title}
          </Text>
          <Text style={type.number}>{formatCurrency(txn.amount)}</Text>
        </View>
        <View style={styles.detail}>
          <Text style={[type.muted, styles.category, !path && styles.toFile]} numberOfLines={1}>
            {detail.category}
          </Text>
          {detail.when ? <Text style={type.muted}>{detail.when}</Text> : null}
          {detail.note ? (
            <Text style={[type.muted, styles.flex]} numberOfLines={1}>
              {detail.note}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}) as <T extends TransactionRowData>(props: {
  transaction: T;
  onPress?: (transaction: T) => void;
  onFile?: (transaction: T) => void;
  disabled?: boolean;
  meta?: PaymentMeta;
  hideRecipient?: boolean;
  testID?: string;
}) => React.JSX.Element;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch' },
  mark: { minWidth: minTarget, justifyContent: 'center', paddingLeft: 16, paddingRight: 12 },
  body: {
    flex: 1,
    minHeight: 62,
    justifyContent: 'center',
    paddingRight: 16,
    paddingVertical: 10,
  },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  title: { flexGrow: 1, flexBasis: '40%' },
  detail: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' },
  // Notes take spare space only. The category can shrink, the timestamp cannot.
  flex: { flex: 1, minWidth: 0 },
  category: { flexShrink: 1 },
  toFile: { fontFamily: fonts.semibold, color: colors.reviewInk },
});
