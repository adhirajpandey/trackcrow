import assert from 'node:assert/strict';
import test from 'node:test';
import { distinctRuleName, ruleSentence } from './rule-summary';

test('describes categorize, ignore, and repair rules as plain sentences', () => {
  assert.equal(
    ruleSentence({
      actionStatus: 'VALID',
      action: {
        type: 'CATEGORIZE',
        categoryUuid: 'food',
        categoryName: 'Food',
        subcategoryUuid: 'breakfast',
        subcategoryName: 'Breakfast',
      },
    }),
    'File under Food, Breakfast',
  );
  assert.equal(
    ruleSentence({
      actionStatus: 'VALID',
      action: {
        type: 'IGNORE',
        categoryUuid: null,
        categoryName: null,
        subcategoryUuid: null,
        subcategoryName: null,
      },
    }),
    'Ignore new bank messages',
  );
  assert.equal(
    ruleSentence({
      actionStatus: 'NEEDS_REPAIR',
      action: {
        type: 'CATEGORIZE',
        categoryUuid: 'deleted',
        categoryName: null,
        subcategoryUuid: null,
        subcategoryName: null,
      },
    }),
    'Needs repair, saved category is missing',
  );
  assert.equal(
    ruleSentence({
      actionStatus: 'NEEDS_REPAIR',
      action: {
        type: 'CATEGORIZE',
        categoryUuid: 'food',
        categoryName: 'Food',
        subcategoryUuid: 'deleted-sub',
        subcategoryName: null,
      },
    }),
    'Needs repair, saved subcategory is missing',
  );
});

test('rule names add context without repeating the recipient, action or automatic names', () => {
  const file = { type: 'CATEGORIZE', categoryName: 'Food', subcategoryName: 'Lunch' } as const;
  const show = (name: string) => distinctRuleName(name, 'Shop', 'File under Food, Lunch', file, false);
  for (const name of [' shop ', 'File under Food, Lunch', 'File Shop under Food', 'Shop → Food · Lunch']) {
    assert.equal(show(name), null);
  }
  assert.equal(show(' Office lunches '), 'Office lunches');
  assert.equal(distinctRuleName('Food', 'Shop', 'Needs repair', file, true), 'Food');
  const ignore = { type: 'IGNORE', categoryName: null, subcategoryName: null } as const;
  assert.equal(distinctRuleName('Ignore Shop', 'Shop', 'Ignore new bank messages', ignore, false), null);
});
