import { referenceWindow, type BankImport } from '../bank-message';
import { ApiError, postJson, type Credentials } from './client';
import { fetchTransactions } from './transactions';

export type ImportResult =
  | { status: 'CREATED'; uuid: string }
  | { status: 'DUPLICATE'; uuid: string | null; previousStatus?: string }
  | { status: 'IGNORED' }
  | { status: 'UNREADABLE' };

export async function importBankMessage(c: Credentials, attempt: BankImport, signal?: AbortSignal): Promise<ImportResult> {
  const { message, hints: { reference, timestamp }, idempotencyKey, repeat } = attempt;
  if (reference && !repeat) {
    const dates = referenceWindow(timestamp);
    // Search doesn't cover references. An incomplete check must fail closed, even on later pages.
    for (let page = 1; ; page++) {
      const result = await fetchTransactions(c, { ...dates, page, size: 100 }, signal);
      const match = result.transactions.find((txn) => txn.reference?.trim() === reference);
      if (match) return { status: 'DUPLICATE', uuid: match.uuid };
      if (!result.hasNext) break;
    }
  }

  try {
    return await postJson<ImportResult>(c, '/api/imports/sms', {
      data: { message, timestamp, idempotencyKey },
      metadata: { storeMessageBody: false },
    }, signal);
  } catch (error) {
    if (error instanceof ApiError && error.status === 422) return { status: 'UNREADABLE' };
    throw error;
  }
}
