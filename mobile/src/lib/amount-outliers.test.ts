import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amountOutliers, unusualAmong } from './amount-outliers';

const found = (...amounts: number[]) => [
  ...amountOutliers(amounts.map((amount, index) => ({ uuid: String(index), amount }))),
];

test('flags one large payment among similar ones', () => {
  assert.deepEqual(found(90, 90, 120, 85, 240, 90, 110), ['4']);
});

test('leaves everyday variation and small amounts alone', () => {
  assert.deepEqual(found(20, 20, 30, 20, 40, 20), []);
  assert.deepEqual(found(185, 160, 210, 175), []);
});

test('needs a wide gap to flag one of two payments', () => {
  assert.deepEqual(found(450, 1500), ['1']);
  assert.deepEqual(found(800, 1200), []);
});

test('has nothing to compare a single payment with', () => {
  assert.deepEqual(found(5000), []);
  assert.deepEqual(found(), []);
});

test('leaves large ones out of a bulk filing even when most of those waiting are large', () => {
  const row = (amount: number, index: number) => ({ uuid: `${index}:${amount}`, amount });
  const filed = Array.from({ length: 20 }, () => 100).map(row);
  const waiting = [62, 108, 289, 320, 325, 333].map((amount, index) => row(amount, 100 + index));
  assert.deepEqual([...unusualAmong(waiting, [])], []);
  assert.deepEqual([...unusualAmong(waiting, [...filed, ...waiting])], ['102:289', '103:320', '104:325', '105:333']);
});
