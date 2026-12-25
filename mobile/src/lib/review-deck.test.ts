import assert from 'node:assert/strict';
import test from 'node:test';
import {
  batchProgress,
  batchSizeFor,
  dropStep,
  emptyDeck,
  filedCount,
  orderDeck,
  pendingRows,
  returnCards,
  revisitSkipped,
  skippedCount,
  startNextBatch,
  syncDeck,
  takeStep,
  type DeckRow,
  type DeckState,
} from './review-deck';

const empty: DeckState = emptyDeck;

const row = (uuid: string, recipientUuid = uuid): DeckRow => ({ uuid, recipientUuid });
const filed = (...uuids: string[]) => ({ kind: 'filed' as const, uuids });
const skipped = (...uuids: string[]) => ({ kind: 'skipped' as const, uuids });
const many = (count: number) => Array.from({ length: count }, (_, index) => row(`r${index}`));

test('keeps payments to one recipient together and drops repeats', () => {
  const rows = [row('a1', 'a'), row('b1', 'b'), row('a2', 'a'), row('b1', 'b'), row('c1', 'c')];
  assert.deepEqual(
    orderDeck(rows).map((item) => item.uuid),
    ['a1', 'a2', 'b1', 'c1'],
  );
});

test('the card on screen stays put when another page adds earlier rows', () => {
  let order = orderDeck([row('a1', 'a'), row('b1', 'b')]);
  let deck = syncDeck(empty, order, 3);
  deck = takeStep(deck, order, filed('a1'));
  assert.equal(deck.currentId, 'b1');
  order = orderDeck([row('a1', 'a'), row('b1', 'b'), row('a2', 'a')]);
  deck = syncDeck(deck, order, 3);
  assert.equal(deck.currentId, 'b1');
  deck = takeStep(deck, order, filed('b1'));
  assert.equal(deck.currentId, 'a2');
});

test('undo walks back through filed and skipped cards one at a time', () => {
  const order = many(3);
  let deck = syncDeck(empty, order, 3);
  deck = takeStep(deck, order, filed('r0'));
  deck = takeStep(deck, order, skipped('r1'));
  assert.equal(deck.currentId, 'r2');
  deck = dropStep(deck);
  assert.equal(deck.currentId, 'r1');
  deck = dropStep(deck);
  assert.equal(deck.currentId, 'r0');
  assert.equal(filedCount(deck) + skippedCount(deck), 0);
  assert.equal(dropStep(deck), deck);
});

test('filing several at once is one step', () => {
  const order = orderDeck([row('a1', 'a'), row('a2', 'a'), row('b1', 'b')]);
  let deck = takeStep(syncDeck(empty, order, 3), order, filed('a1', 'a2'));
  assert.equal(filedCount(deck), 2);
  assert.equal(deck.currentId, 'b1');
  deck = dropStep(deck);
  assert.equal(pendingRows(deck, order).length, 3);
});

test('a failed save returns only its own card', () => {
  const order = many(3);
  let deck = takeStep(syncDeck(empty, order, 3), order, filed('r0', 'r1', 'r2'));
  assert.equal(deck.currentId, null);
  deck = returnCards(deck, ['r1']);
  assert.equal(deck.currentId, 'r1');
  assert.equal(filedCount(deck), 2);
  const other = returnCards({ ...deck, currentId: 'r1' }, ['r0']);
  assert.equal(other.currentId, 'r1');
});

test('long queues come in batches and short ones in one go', () => {
  assert.equal(batchSizeFor(4), 4);
  assert.equal(batchSizeFor(25), 25);
  assert.equal(batchSizeFor(26), 20);
  const order = many(60);
  let deck = syncDeck(empty, order, 317);
  for (let index = 0; index < 20; index++) deck = takeStep(deck, order, filed(`r${index}`));
  assert.deepEqual(batchProgress(deck), { done: 20, size: 20, complete: true });
  deck = startNextBatch(deck, 317);
  assert.deepEqual(batchProgress(deck), { done: 0, size: 20, complete: false });
  deck = dropStep(deck);
  assert.equal(batchProgress(deck).done, 0);
  assert.equal(deck.currentId, 'r19');
});

test('skipped cards can be gone through again', () => {
  const order = many(3);
  let deck = syncDeck(empty, order, 3);
  deck = takeStep(deck, order, skipped('r0'));
  deck = takeStep(deck, order, filed('r1'));
  deck = takeStep(deck, order, skipped('r2'));
  assert.equal(batchProgress(deck).complete, true);
  deck = revisitSkipped(deck, order);
  assert.deepEqual([deck.currentId, deck.batchSize, skippedCount(deck)], ['r0', 2, 0]);
});
