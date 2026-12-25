import assert from 'node:assert/strict';
import test from 'node:test';
import { ledgerItems, type LedgerItem } from './transaction-days';
import type { Transaction } from './api/transactions';
const row = (uuid: string, timestamp: string, amount: number) => ({ uuid, timestamp, amount }) as Transaction;
const days = (items: LedgerItem[]) =>
  items.flatMap((item) => (item.kind === 'day' ? [{ day: item.day, total: item.total }] : []));
const rows = [
  row('a', '2026-09-30T19:00:00Z', 400),
  row('b', '2026-09-30T18:30:00Z', 12.5),
  row('b', '2026-09-30T18:30:00Z', 12.5),
  row('c', '2026-09-30T18:29:00Z', 100),
];
test('groups by IST day, drops repeats across pages, and adds up each day', () => {
  const items = ledgerItems(rows);
  assert.deepEqual(days(items), [
    { day: '2026-10-01', total: 412.5 },
    { day: '2026-09-30', total: 100 },
  ]);
  assert.equal(items.length, 5);
});
test('leaves out the total of a day that may continue on the next page', () => {
  assert.deepEqual(days(ledgerItems(rows, { hasMore: true })), [
    { day: '2026-10-01', total: 412.5 },
    { day: '2026-09-30', total: null },
  ]);
});
test('marks the first and last payment of each day', () => {
  const edges = ledgerItems(rows).flatMap((item) =>
    item.kind === 'transaction' ? [[item.key, item.first, item.last]] : [],
  );
  assert.deepEqual(edges, [
    ['a', true, false],
    ['b', false, true],
    ['c', true, true],
  ]);
});
test('sorting by amount keeps the server order in one run without days', () => {
  const items = ledgerItems(
    [
      row('a', '2026-10-01T00:00:00Z', 400),
      row('b', '2026-09-30T00:00:00Z', 200),
      row('c', '2026-10-01T01:00:00Z', 100),
    ],
    { byDay: false },
  );
  assert.deepEqual(
    items.map((item) => [item.key, item.kind === 'transaction' && item.first, item.kind === 'transaction' && item.last]),
    [
      ['a', true, false],
      ['b', false, false],
      ['c', false, true],
    ],
  );
});
test('empty lists have no items', () => assert.deepEqual(ledgerItems([]), []));
