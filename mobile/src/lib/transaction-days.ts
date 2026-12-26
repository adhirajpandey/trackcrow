import type { Transaction } from './api/transactions';
import { istDateKey } from './transaction-dates';
export type LedgerItem =
  /** `total` is null while the day may still have payments on the next page. */
  | { kind: 'day'; key: string; day: string; total: number | null }
  | { kind: 'transaction'; key: string; transaction: Transaction; first: boolean; last: boolean };

/**
 * Turns loaded pages into list items. By time, payments sit under their day. By amount, days would
 * alternate, so the list is one run without headers.
 */
export function ledgerItems(
  transactions: Transaction[],
  { byDay = true, hasMore = false }: { byDay?: boolean; hasMore?: boolean } = {},
): LedgerItem[] {
  const rows = [...new Map(transactions.map((row) => [row.uuid, row])).values()];
  const days = rows.map((row) => (byDay ? istDateKey(row.timestamp) : ''));
  const totals = new Map<string, number>();
  rows.forEach((row, index) => totals.set(days[index], (totals.get(days[index]) ?? 0) + row.amount));
  return rows.flatMap((transaction, index): LedgerItem[] => {
    const day = days[index];
    const first = day !== days[index - 1];
    const item: LedgerItem = {
      kind: 'transaction',
      key: transaction.uuid,
      transaction,
      first,
      last: day !== days[index + 1],
    };
    if (!byDay || !first) return [item];
    const open = hasMore && day === days.at(-1);
    return [{ kind: 'day', key: `day:${day}`, day, total: open ? null : totals.get(day)! }, item];
  });
}
