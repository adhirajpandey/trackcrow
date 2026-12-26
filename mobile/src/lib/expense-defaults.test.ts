import assert from 'node:assert/strict';
import test from 'node:test';
import type { Transaction } from './api/transactions';
import {
  addedExpenseMessage,
  amountFontSize,
  cleanAmount,
  manualDefaults,
  missingLine,
  recentPayees,
  typedCurrency,
  usualCategory,
} from './expense-defaults';

const filed = (category: string | null, subcategory: string | null, day: number) => ({
  category,
  subcategory,
  categoryUuid: category,
  subcategoryUuid: subcategory,
  timestamp: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`,
});

test('the usual category is the most frequent pair, not the most frequent category', () => {
  const usual = usualCategory([
    filed('Food', 'Lunch', 20),
    filed('Food', 'Dinner', 19),
    filed('Shopping', null, 18),
    filed('Shopping', null, 17),
    filed(null, null, 16),
    filed(null, null, 15),
    filed(null, null, 14),
  ]);
  assert.deepEqual(usual, {
    categoryUuid: 'Shopping',
    subcategoryUuid: null,
    category: 'Shopping',
    subcategory: null,
  });
});

test('a tie goes to the latest pair, in any order, and unfiled payees have none', () => {
  assert.equal(usualCategory([filed('Food', 'Snacks', 3), filed('Food', 'Lunch', 9)])?.subcategory, 'Lunch');
  assert.equal(usualCategory([filed(null, null, 1)]), null);
  assert.equal(usualCategory([]), null);
});

const payment = (recipientUuid: string, source: 'MANUAL' | 'SMS', rest: Partial<Transaction> = {}) =>
  ({ recipientUuid, recipientDisplayName: recipientUuid.toUpperCase(), source, type: 'CARD', accountUuid: null, ...rest }) as Transaction;

test('recent payees are unique, newest first and limited', () => {
  const payments = [payment('a', 'SMS'), payment('b', 'SMS'), payment('a', 'SMS'), payment('c', 'SMS')];
  assert.deepEqual(recentPayees(payments, 2), [
    { uuid: 'a', displayName: 'A' },
    { uuid: 'b', displayName: 'B' },
  ]);
  assert.equal(recentPayees(payments, 6).length, 3);
});

test('defaults come from the latest manual payment only', () => {
  const payments = [
    payment('a', 'SMS', { accountUuid: 'sms' }),
    payment('b', 'MANUAL', { type: 'CASH', accountUuid: 'wallet' }),
    payment('c', 'MANUAL', { accountUuid: 'older' }),
  ];
  assert.deepEqual(manualDefaults(payments), { type: 'CASH', accountUuid: 'wallet' });
  assert.deepEqual(manualDefaults(payments.slice(0, 1)), { type: 'UPI', accountUuid: null });
});

test('amount text stays a plain number', () => {
  assert.equal(cleanAmount('₹1,25,000'), '125000');
  assert.equal(cleanAmount('12.345'), '12.34');
  assert.equal(cleanAmount('1.2.3'), '1.23');
  assert.equal(cleanAmount('.5'), '0.5');
  assert.equal(cleanAmount('007'), '7');
  assert.equal(cleanAmount('0'), '0');
  assert.equal(cleanAmount('12.'), '12.');
});

test('typed amounts keep their paise', () => {
  assert.equal(typedCurrency(240), '₹240');
  assert.equal(typedCurrency(125000.5), '₹1,25,000.50');
  assert.equal(typedCurrency(0.05), '₹0.05');
});

test('long amounts and large system text shrink the number', () => {
  assert.equal(amountFontSize(3, 320, 1), 56);
  assert.ok(amountFontSize(12, 320, 1) < 40);
  assert.ok(amountFontSize(6, 320, 2) < amountFontSize(6, 320, 1));
});

test('the missing value is named', () => {
  assert.equal(missingLine('', false), 'Enter an amount and who you paid.');
  assert.equal(missingLine('', true), 'Enter an amount to save.');
  assert.equal(missingLine('0', true), 'Enter an amount above zero.');
  assert.equal(missingLine('240', false), 'Choose who you paid.');
  assert.equal(missingLine('240', true), null);
});

test('added expense confirmation names category when chosen, else payee', () => {
  assert.equal(addedExpenseMessage(120, { category: 'Food', payee: 'Swiggy' }), '₹120 added to Food');
  assert.equal(
    addedExpenseMessage(120.5, { category: 'Food, Lunch', payee: 'Swiggy' }),
    '₹120.50 added to Food, Lunch',
  );
  assert.equal(addedExpenseMessage(120, { category: null, payee: 'Swiggy' }), '₹120 added for Swiggy');
  assert.equal(addedExpenseMessage(120, {}), '₹120 added');
});
