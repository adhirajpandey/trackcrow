import assert from 'node:assert/strict';
import test from 'node:test';
import { filingHistory, historyLine, samePair, settledPair, type FiledPayment } from './filing-history';

let id = 0;
const paid = (category: string | null, subcategory: string | null = null): FiledPayment => ({
  uuid: `p${id++}`,
  category,
  subcategory,
  categoryUuid: category && `c-${category}`,
  subcategoryUuid: subcategory && `s-${subcategory}`,
});

test('counts each category and subcategory pair, most used first', () => {
  const history = filingHistory([paid('Food', 'Lunch'), paid('Food', 'Dinner'), paid('Food', 'Lunch'), paid(null)]);
  assert.equal(history.filed, 3);
  assert.deepEqual(
    history.pairs.map((pair) => [pair.path, pair.count]),
    [
      ['Food, Lunch', 2],
      ['Food, Dinner', 1],
    ],
  );
});

test('a recipient is settled only when two or more payments went to one place', () => {
  assert.equal(settledPair(filingHistory([paid('Food')])), null);
  assert.equal(settledPair(filingHistory([paid('Food'), paid('Food', 'Lunch')])), null);
  assert.equal(settledPair(filingHistory([paid('Food', 'Lunch'), paid('Food', 'Lunch'), paid(null)]))?.path, 'Food, Lunch');
});

test('describes the history in one line', () => {
  assert.equal(historyLine(filingHistory([paid(null)])), 'First payment to file for them');
  assert.equal(historyLine(filingHistory([paid('Food')])), 'Filed under Food once before');
  assert.equal(historyLine(filingHistory([paid('Food'), paid('Food')])), 'Filed under Food all 2 times before');
  assert.equal(
    historyLine(filingHistory([paid('Food'), paid('Fun'), paid('Food')])),
    'Usually Food (2 of 3 times)',
  );
});

test('compares pairs by category and subcategory', () => {
  assert.equal(samePair({ categoryUuid: 'a' }, { categoryUuid: 'a', subcategoryUuid: null }), true);
  assert.equal(samePair({ categoryUuid: 'a', subcategoryUuid: 'x' }, { categoryUuid: 'a' }), false);
  assert.equal(samePair(null, { categoryUuid: 'a' }), false);
});
