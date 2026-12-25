import assert from 'node:assert/strict';
import test from 'node:test';
import { ruleSentence } from './rule-summary';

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
    'Ignore new SMS',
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
