import type { RecipientDetail } from './api/recipients';
import type { Transaction, TransactionType } from './api/transactions';
import { formatCurrency } from './format';

export type Payee = { uuid: string; displayName: string };
export type CategoryChoice = {
  categoryUuid: string;
  subcategoryUuid: string | null;
  category: string;
  subcategory: string | null;
};

/** The pair picked most often for a payee. A tie goes to the one used most recently. */
export function usualCategory(
  payments: Pick<
    RecipientDetail['linkedTransactions'][number],
    'timestamp' | 'category' | 'subcategory' | 'categoryUuid' | 'subcategoryUuid'
  >[],
): CategoryChoice | null {
  const pairs = new Map<string, { choice: CategoryChoice; count: number; latest: number }>();
  for (const { categoryUuid, subcategoryUuid, category, subcategory, timestamp } of payments) {
    if (!categoryUuid || !category) continue;
    const key = `${categoryUuid}:${subcategoryUuid ?? ''}`;
    const pair = pairs.get(key) ?? {
      choice: { categoryUuid, subcategoryUuid, category, subcategory },
      count: 0,
      latest: 0,
    };
    pair.count++;
    pair.latest = Math.max(pair.latest, Date.parse(timestamp));
    pairs.set(key, pair);
  }
  const [top] = [...pairs.values()].sort((a, b) => b.count - a.count || b.latest - a.latest);
  return top?.choice ?? null;
}

/** People paid lately, newest first, each once. */
export function recentPayees(payments: Transaction[], limit: number): Payee[] {
  const payees = new Map<string, Payee>();
  for (const txn of payments) {
    if (payees.size === limit) break;
    if (!payees.has(txn.recipientUuid))
      payees.set(txn.recipientUuid, { uuid: txn.recipientUuid, displayName: txn.recipientDisplayName });
  }
  return [...payees.values()];
}

/** Expects payments newest first. */
export function manualDefaults(payments: Transaction[]): { type: TransactionType; accountUuid: string | null } {
  const last = payments.find((txn) => txn.source === 'MANUAL');
  return { type: last?.type ?? 'UPI', accountUuid: last?.accountUuid ?? null };
}

/** Keeps typed or pasted text to a plain rupee amount with at most two decimals. */
export function cleanAmount(text: string): string {
  const [whole, ...rest] = text.replace(/[^\d.]/g, '').split('.');
  const rupees = whole.replace(/^0+(?=\d)/, '').slice(0, 9);
  return rest.length ? `${rupees || '0'}.${rest.join('').slice(0, 2)}` : rupees;
}

/** Like formatCurrency, but keeps the paise someone just typed. */
export function typedCurrency(amount: number): string {
  const paise = Math.round(amount * 100);
  const rest = paise % 100;
  return `${formatCurrency(Math.floor(paise / 100))}${rest ? `.${String(rest).padStart(2, '0')}` : ''}`;
}

/** Shrinks the amount so it always fits on one line, whatever the system text size. */
export function amountFontSize(length: number, width: number, fontScale: number): number {
  const DIGIT_WIDTH = 0.66;
  const characters = Math.max(length, 1) + 1;
  return Math.max(16, Math.min(56, Math.floor(width / (characters * DIGIT_WIDTH * fontScale))));
}

/** What is still needed before saving, in plain words. */
export function missingLine(amount: string, hasPayee: boolean): string | null {
  const valid = Number(amount) > 0;
  if (!amount) return hasPayee ? 'Enter an amount to save.' : 'Enter an amount and who you paid.';
  if (!valid) return 'Enter an amount above zero.';
  return hasPayee ? null : 'Choose who you paid.';
}

/** Short confirmation shown after adding a manual expense. */
export function addedExpenseMessage(
  amount: number,
  target: { category?: string | null; payee?: string | null },
): string {
  const sum = typedCurrency(amount);
  const category = target.category?.trim();
  if (category) return `${sum} added to ${category}`;
  const payee = target.payee?.trim();
  if (payee) return `${sum} added for ${payee}`;
  return `${sum} added`;
}
