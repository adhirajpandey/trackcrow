import assert from 'node:assert/strict';
import test from 'node:test';
import type { Transaction } from './api/transactions';
import { changeMessage, filedLine, paymentInput, realChange, recordedLine, reverseChange } from './payment-change';

const txn = {
  uuid: 'txn',
  amount: 428.5,
  type: 'UPI',
  source: 'SMS',
  timestamp: '2026-09-30T18:31:29.123Z',
  categoryUuid: 'food',
  subcategoryUuid: 'delivery',
  classificationSource: 'RULE',
  accountUuid: 'account',
  reference: 'ref',
  remarks: null,
  locationRaw: null,
  recipientDisplayName: 'Hilltop Bakery',
} as Transaction;

test('one change sends the whole payment with its seconds and category intact', () => {
  assert.deepEqual(paymentInput(txn, { remarks: 'Bread' }), {
    amount: 428.5,
    type: 'UPI',
    timestamp: '2026-09-30T18:31:29.123Z',
    categoryUuid: 'food',
    subcategoryUuid: 'delivery',
    accountUuid: 'account',
    reference: 'ref',
    remarks: 'Bread',
    locationRaw: null,
  });
});

test('values that did not change are dropped', () => {
  assert.equal(realChange(txn, { amount: 428.5, timestamp: txn.timestamp }), null);
  assert.deepEqual(realChange(txn, { amount: 500, timestamp: txn.timestamp }), { amount: 500 });
  assert.deepEqual(realChange(txn, { accountUuid: null }), { accountUuid: null });
});

test('undo restores only what changed, to the second', () => {
  assert.deepEqual(reverseChange(txn, { amount: 1, timestamp: '2026-10-01T00:00:00.000Z' }), {
    amount: 428.5,
    timestamp: '2026-09-30T18:31:29.123Z',
  });
  assert.deepEqual(reverseChange(txn, { remarks: 'Bread' }), { remarks: null });
});

test('messages say what happened', () => {
  assert.equal(changeMessage({ remarks: 'Bread' }), 'Note saved.');
  assert.equal(changeMessage({ accountUuid: null }), 'Account removed.');
  assert.equal(changeMessage({ amount: 1, timestamp: 'x' }), 'Amount and date saved.');
});

test('source lines stay quiet for a manual choice and skip a repeated name', () => {
  assert.equal(filedLine('RULE'), 'Filed by your rule');
  assert.equal(filedLine('MANUAL'), undefined);
  assert.equal(recordedLine({ ...txn, recipientRaw: 'hilltop@upi' }), 'From a bank SMS as hilltop@upi');
  assert.equal(recordedLine({ ...txn, recipientRaw: 'Hilltop Bakery' }), 'From a bank SMS');
  assert.equal(recordedLine({ ...txn, source: 'MANUAL', recipientRaw: 'x' }), 'Added by you');
});
