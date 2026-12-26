import { eitherBank } from './bank-names';
import { formatTransactionTime } from './format';
import type { SmsImportStatus } from './sms-import';

export function importStatus(
  sms: SmsImportStatus & { enabled: boolean; ready: boolean },
  signedIn: boolean,
  expectsSms: boolean,
  banks?: string,
) {
  if (!sms.ready) return { label: 'Checking…', message: 'Checking bank SMS access.', action: 'wait' };
  if (!signedIn) return { label: 'Off', message: 'Sign in to track payments from bank SMS.', action: 'signin' };
  if (sms.authError)
    return { label: 'Needs attention', message: 'Sign in again to restart tracking.', action: 'signin' };
  if (!sms.enabled)
    return expectsSms
      ? { label: 'Needs attention', message: 'Allow SMS access to restart tracking.', action: 'setup' }
      : { label: 'Off', message: 'You’re adding expenses yourself.', action: 'setup' };
  const message = sms.pending
    ? `${sms.pending} bank ${sms.pending === 1 ? 'message' : 'messages'} waiting to be saved.`
    : sms.lastImportAt
      ? `Last tracked: ${formatTransactionTime(new Date(sms.lastImportAt).toISOString())}.`
      : `Waiting for a message from ${banks ? eitherBank(banks) : 'your bank'}.`;
  return { label: 'On', message, action: 'details' };
}
