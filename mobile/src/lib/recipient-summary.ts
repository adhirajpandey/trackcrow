import { formatCount, formatCurrency } from './format';
import { istDateKey } from './transaction-dates';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function monthYear(timestamp: string) {
  const [year, month] = istDateKey(timestamp).split('-').map(Number);
  return `${SHORT_MONTHS[month - 1]} ${year}`;
}

/** One-line recipient summary, e.g. "5 payments since Aug 2026, usually ₹176". */
export function recipientSummaryLine({
  transactionCount,
  firstPaidAt,
  averagePayment,
}: {
  transactionCount: number;
  firstPaidAt: string | null;
  averagePayment: number;
}) {
  if (transactionCount <= 0) return 'No payments yet';
  const since = firstPaidAt ? monthYear(firstPaidAt) : null;
  if (transactionCount === 1) {
    return since ? `1 payment in ${since}` : '1 payment';
  }
  const head = `${formatCount(transactionCount)} payments${since ? ` since ${since}` : ''}`;
  return averagePayment > 0 ? `${head}, usually ${formatCurrency(averagePayment)}` : head;
}

export function formatAliasType(aliasType: string) {
  if (aliasType === 'UPI_ID') return 'UPI ID';
  if (aliasType === 'CARD_MERCHANT') return 'Card merchant';
  if (aliasType === 'TEXT') return 'Text';
  return aliasType.replaceAll('_', ' ');
}
