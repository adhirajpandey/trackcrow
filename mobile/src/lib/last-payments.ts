import type { Transaction } from './api';
import { createSavedView, type SavedStorage } from './saved-view';

const KEY = 'trackcrow.lastPayments';
/** One page of the list, as Transactions first shows it. */
const KEPT = 50;

// Notes, places, accounts and references stay out of storage, as they do for Overview.
export type SavedPayment = Pick<
  Transaction, 'uuid' | 'recipientDisplayName' | 'amount' | 'timestamp' | 'type' | 'category' | 'subcategory'
>;
type Snapshot = { version: string; savedAt: number; total: number; payments: SavedPayment[] };

function decode(raw: string, version: string): Snapshot | null {
  try {
    const value: Snapshot = JSON.parse(raw);
    const nullableText = (text: unknown) => text === null || typeof text === 'string';
    const valid = value.version === version && Number.isFinite(value.savedAt) && Number.isInteger(value.total) &&
      Array.isArray(value.payments) && value.payments.length <= KEPT &&
      value.payments.every((row) => typeof row.uuid === 'string' && typeof row.recipientDisplayName === 'string' &&
        Number.isFinite(row.amount) && Number.isFinite(Date.parse(row.timestamp)) && typeof row.type === 'string' &&
        nullableText(row.category) && nullableText(row.subcategory));
    return valid ? value : null;
  } catch {
    return null;
  }
}

/** The newest payments, so Transactions still opens without internet. */
export function createLastPayments(storage: SavedStorage, version: string) {
  const view = createSavedView(storage, KEY, (raw) => decode(raw, version));
  return {
    load: view.load,
    clear: view.clear,
    session() {
      const kept = view.session();
      return {
        get snapshot() {
          return kept.snapshot;
        },
        save(payments: SavedPayment[], total: number, savedAt: number) {
          if (savedAt <= (kept.snapshot?.savedAt ?? 0)) return;
          return kept.save({
            version, savedAt, total,
            payments: payments.slice(0, KEPT).map(
              ({ uuid, recipientDisplayName, amount, timestamp, type, category, subcategory }) =>
                ({ uuid, recipientDisplayName, amount, timestamp, type, category, subcategory }),
            ),
          });
        },
      };
    },
  };
}

export type PaymentSession = ReturnType<ReturnType<typeof createLastPayments>['session']>;
