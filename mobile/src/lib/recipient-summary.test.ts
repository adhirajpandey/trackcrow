import assert from 'node:assert/strict';
import test from 'node:test';
import { formatAliasType, recipientSummaryLine } from './recipient-summary';

test('formats recipient summary lines cleanly', () => {
  assert.equal(
    recipientSummaryLine({ transactionCount: 5, firstPaidAt: '2026-08-10T10:00:00Z', averagePayment: 176 }),
    '5 payments since Aug 2026, usually ₹176',
  );
  assert.equal(
    recipientSummaryLine({ transactionCount: 1, firstPaidAt: '2026-08-10T10:00:00Z', averagePayment: 176 }),
    '1 payment in Aug 2026',
  );
  assert.equal(
    recipientSummaryLine({ transactionCount: 0, firstPaidAt: null, averagePayment: 0 }),
    'No payments yet',
  );
});

test('formats alias types in sentence case', () => {
  assert.equal(formatAliasType('UPI_ID'), 'UPI ID');
  assert.equal(formatAliasType('CARD_MERCHANT'), 'Card merchant');
  assert.equal(formatAliasType('TEXT'), 'Text');
});
