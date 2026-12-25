import type { Transaction, TransactionInput } from './api/transactions';

export type PaymentInput = Omit<TransactionInput, 'recipientUuid'>;
/** The values a tap can change. Categories go through filing, which tracks their source. */
export type PaymentChange = Partial<Omit<PaymentInput, 'categoryUuid' | 'subcategoryUuid'>>;

type ChangeKey = keyof PaymentChange;

/** The whole update for one change, so every other value and the exact timestamp stay as they are. */
export function paymentInput(txn: Transaction, change: PaymentChange = {}): PaymentInput {
  return {
    amount: txn.amount,
    type: txn.type,
    timestamp: txn.timestamp,
    categoryUuid: txn.categoryUuid,
    subcategoryUuid: txn.subcategoryUuid,
    accountUuid: txn.accountUuid,
    reference: txn.reference,
    remarks: txn.remarks,
    locationRaw: txn.locationRaw,
    ...change,
  };
}

/** Drops values that match the payment already; null when nothing is left to save. */
export function realChange(txn: Transaction, change: PaymentChange): PaymentChange | null {
  const entries = Object.entries(change).filter(([key, value]) => value !== txn[key as ChangeKey]);
  return entries.length ? (Object.fromEntries(entries) as PaymentChange) : null;
}

/** What puts a change back. */
export function reverseChange(txn: Transaction, change: PaymentChange): PaymentChange {
  return Object.fromEntries(Object.keys(change).map((key) => [key, txn[key as ChangeKey]])) as PaymentChange;
}

const nouns: Record<ChangeKey, string> = {
  amount: 'Amount',
  timestamp: 'Date',
  type: 'Payment method',
  accountUuid: 'Account',
  remarks: 'Note',
  reference: 'Reference',
  locationRaw: 'Place',
};

/** "Note saved." or "Account removed." */
export function changeMessage(change: PaymentChange): string {
  const keys = Object.keys(change) as ChangeKey[];
  if (keys.length > 1) return 'Amount and date saved.';
  return `${nouns[keys[0]]} ${change[keys[0]] === null ? 'removed' : 'saved'}.`;
}

/** How a category got there. Nothing for the person's own choice. */
export function filedLine(source: Transaction['classificationSource']): string | undefined {
  if (source === 'RULE') return 'Filed by your rule';
  if (source === 'SUGGESTION') return 'Filed from a suggestion';
}

export function recordedLine(txn: {
  source: Transaction['source'];
  recipientRaw: string;
  recipientDisplayName: string;
}): string {
  if (txn.source === 'MANUAL') return 'Added by you';
  const raw = txn.recipientRaw.trim();
  return raw && raw !== txn.recipientDisplayName ? `From a bank SMS as ${raw}` : 'From a bank SMS';
}
