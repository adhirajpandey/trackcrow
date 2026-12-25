import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categoryHues, categoryPath, categoryVisual, uncategorizedVisual } from './category-visuals';

test('default categories have distinct icons and colors', () => {
  const visuals = ['Food', 'Essentials', 'Transport', 'Shopping'].map(categoryVisual);
  assert.deepEqual(
    visuals.map((visual) => visual.icon),
    ['food', 'essentials', 'transport', 'shopping'],
  );
  assert.equal(new Set(visuals.map((visual) => visual.background)).size, 4);
});

test('a custom category keeps the same look and never borrows the to-file color', () => {
  const first = categoryVisual('Badge collecting');
  assert.deepEqual(first, categoryVisual('Badge collecting'));
  assert.equal(first.icon, 'other');
  assert.ok(Object.values(categoryHues).some((hue) => hue.background === first.background));
  assert.notEqual(first.background, uncategorizedVisual.background);
});

test('a missing category and the Uncategorized bucket look the same', () => {
  assert.deepEqual(categoryVisual(null), categoryVisual('Uncategorized'));
});

test('matching ignores case and does not catch parts of unrelated words', () => {
  assert.equal(categoryVisual('GROCERIES').icon, 'essentials');
  for (const name of ['Cards and stamps', 'Theatre', 'Parents', 'Chemistry', 'Refunds'])
    assert.equal(categoryVisual(name).icon, 'other', name);
});

test('categoryPath joins the pair', () => {
  assert.equal(categoryPath('Food', 'Lunch'), 'Food, Lunch');
  assert.equal(categoryPath('Food', null), 'Food');
  assert.equal(categoryPath(null, 'Lunch'), null);
});
