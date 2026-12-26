import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categoryHues, categoryPath, categoryVisual, darkCategoryHues, uncategorizedVisual } from './category-visuals';

test('default categories have distinct icons and colors', () => {
  const visuals = ['Food', 'Essentials', 'Transport', 'Shopping'].map((name) => categoryVisual(name));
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

test('the dark theme changes the colors, not the icon or hue', () => {
  for (const name of ['Food', 'Badge collecting', null]) {
    assert.equal(categoryVisual(name, 'dark').icon, categoryVisual(name).icon);
    assert.notEqual(categoryVisual(name, 'dark').background, categoryVisual(name).background);
  }
  assert.equal(categoryVisual('Food', 'dark').ink, darkCategoryHues.orange.ink);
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

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

for (const [theme, hues, surfaces] of [
  ['light', categoryHues, ['#fffdf7', '#f2ebdf', '#ede4d3']],
  ['dark', darkCategoryHues, ['#27251f', '#2d2b24', '#36332b']],
] as const) {
  test(`${theme} bars contrast with the card, muted and well tracks, including To file`, () => {
    for (const [name, { bar }] of Object.entries({ ...hues, unfiled: categoryVisual(null, theme) })) {
      for (const surface of surfaces) {
        const ratio = contrast(bar, surface);
        assert.ok(ratio >= 3, `${name} on ${surface} is ${ratio.toFixed(2)}:1`);
      }
    }
  });

  test(`${theme} palette alternates lightness even without hue`, () => {
    const bars = Object.values(hues).map(({ bar }) => bar);
    bars.forEach((bar, index) => assert.ok(contrast(bar, bars[(index + 1) % bars.length]) >= 1.35, bar));
  });
}
