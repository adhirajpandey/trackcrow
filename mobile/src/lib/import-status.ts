import { formatTransactionTime } from './format';
import type { SmsImportStatus } from './sms-import';

export function importStatus(
  sms: SmsImportStatus & { enabled: boolean; ready: boolean },
  signedIn: boolean,
  expectsSms: boolean,
) {
  if (!sms.ready) return { label: 'Checking…', message: 'Checking bank SMS access.', action: 'wait' };
  if (!signedIn) return { label: 'Off', message: 'Sign in to import bank SMS.', action: 'signin' };
  if (sms.authError)
    return { label: 'Needs attention', message: 'Sign in again to resume imports.', action: 'signin' };
  if (!sms.enabled)
    return expectsSms
      ? { label: 'Needs attention', message: 'Allow SMS access to resume imports.', action: 'setup' }
      : { label: 'Off', message: 'You’re adding expenses yourself.', action: 'setup' };
  const message = sms.pending
    ? `${sms.pending} waiting to upload.`
    : sms.lastImportAt
      ? `Last import: ${formatTransactionTime(new Date(sms.lastImportAt).toISOString())}.`
      : 'Waiting for your first bank SMS.';
  return { label: 'On', message, action: 'details' };
}
