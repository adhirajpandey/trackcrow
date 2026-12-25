import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Transaction } from '../lib/api/transactions';
import { categoryPath } from '../lib/category-visuals';
import { formatCurrency, formatTransactionTime } from '../lib/format';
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
  /** `category` leaves out the time, for lists already grouped by day. `date` shows the day alone. */
  meta?: 'time' | 'date' | 'category';
  /** On a recipient's own page the date is the title. */
  hideRecipient?: boolean;
  testID?: string;
}) {
  const path = categoryPath(txn.category, txn.subcategory);
  const time = formatTransactionTime(txn.timestamp);
  const title = hideRecipient ? time : txn.recipientDisplayName;
  const when = hideRecipient || meta === 'category' ? null : meta === 'date' ? time.split(',')[0] : time;
  const detail = [path, when, txn.remarks].filter(Boolean).join(', ');
  const announcement = [
    txn.recipientDisplayName,
    `${txn.amount} rupees`,
    path ?? 'no category',
    paymentTypes[txn.type]?.label ?? txn.type,
    txn.accountName,
    time,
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
        <View style={styles.text}>
          <Text style={type.strong} numberOfLines={1}>
            {title}
          </Text>
          {path ? (
            <Text style={type.muted} numberOfLines={1}>
              {detail}
            </Text>
          ) : (
            <Text style={type.muted} numberOfLines={1}>
              <Text style={styles.toFile}>To file</Text>
              {detail ? `, ${detail}` : ''}
            </Text>
          )}
        </View>
        <Text style={type.number}>{formatCurrency(txn.amount)}</Text>
      </Pressable>
    </View>
  );
}) as <T extends TransactionRowData>(props: {
  transaction: T;
  onPress?: (transaction: T) => void;
  onFile?: (transaction: T) => void;
  disabled?: boolean;
  meta?: 'time' | 'date' | 'category';
  hideRecipient?: boolean;
  testID?: string;
}) => React.JSX.Element;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch' },
  mark: { minWidth: minTarget, justifyContent: 'center', paddingLeft: 16, paddingRight: 12 },
  body: {
    flex: 1,
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingRight: 16,
    paddingVertical: 10,
  },
  text: { flex: 1, minWidth: 0 },
  toFile: { fontFamily: fonts.semibold, color: colors.reviewInk },
});
