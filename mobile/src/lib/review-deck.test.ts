import assert from 'node:assert/strict';
import test from 'node:test';
import { amountOutliers } from './amount-outliers';
import { ApiError } from './api/client';
import {
  batchProgress,
  batchSizeFor,
  dropStep,
  emptyDeck,
  filedCount,
  startsWithLargest,
  orderDeck,
  pendingRows,
  ruleAfterSave,
  saveChoice,
  sessionChoice,
  settleStep,
  stepOutcome,
  revisitSkipped,
  skippedCount,
  startNextBatch,
  syncDeck,
  takeStep,
  type DeckRow,
  type DeckState,
  type DeckStep,
  type DeckPair,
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
  deck = settleStep(deck, deck.steps[0], ['r1']);
  assert.equal(deck.currentId, 'r1');
  assert.equal(filedCount(deck), 2);
  const other = settleStep(deck, deck.steps[0], ['r0']);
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

const food = { categoryUuid: 'f', subcategoryUuid: null, category: 'Food', path: 'Food' };
const travel = { ...food, categoryUuid: 't', category: 'Travel', path: 'Travel' };
type Step = DeckStep & { recipientUuid: string; pair?: DeckPair };
const attempt = (pair: DeckPair, ...ids: string[]): Step => ({
  ...filed(...ids), recipientUuid: 'a', pair, saving: true, attempt: new AbortController(),
});
const start: DeckState<Step> = emptyDeck;
const choice = (deck: DeckState<Step>) => sessionChoice(deck.steps, 'a');

test('a group counts at once, then a partial failure leaves only saved cards and marks returned cards until skipped or retried', () => {
  const rows = many(8);
  const group = attempt(food, ...rows.map((item) => item.uuid));
  let deck = takeStep(start, rows, group);
  assert.deepEqual(choice(deck), { pair: food, count: 8 });
  assert.equal(filedCount(deck), 8);
  assert.equal(stepOutcome(group), '8 filed under Food');
  deck = settleStep(deck, group, ['r6', 'r2']);
  assert.deepEqual(choice(deck), { pair: food, count: 6 });
  assert.equal(stepOutcome(deck.steps[0]), '6 filed under Food');
  assert.equal(deck.currentId, 'r2');
  deck = takeStep(deck, rows, { ...skipped('r2'), recipientUuid: 'a' });
  assert.deepEqual(deck.failed, ['r6']);
  const retry = attempt(travel, 'r6');
  deck = takeStep(deck, rows, retry);
  assert.deepEqual(deck.failed, []);
  assert.deepEqual(choice(deck), { pair: travel, count: 1 });
  assert.deepEqual(choice(settleStep(deck, retry, ['r6'])), { pair: food, count: 6 });
});

test('undo then refile ignores either late result from the first attempt', () => {
  const rows = many(2);
  const first = attempt(food, 'r0');
  const second = attempt(travel, 'r0');
  const undone = dropStep(takeStep(start, rows, first));
  const retry = takeStep(undone, rows, second);
  for (const failures of [[], ['r0']]) {
    assert.equal(settleStep(retry, first, failures), retry);
  }
  const saved = settleStep(retry, second, []);
  assert.deepEqual(choice(saved), { pair: travel, count: 1 });
  assert.equal(choice(dropStep(saved, second)), undefined);
});

test('same payee uses tap order when the second save finishes first, including undo and failure', () => {
  const first = attempt(food, 'r0');
  const second = attempt(travel, 'r1');
  const both = takeStep(takeStep(start, many(3), first), many(3), second);
  const latest = settleStep(both, second, []);
  assert.deepEqual(choice(settleStep(latest, first, ['r0'])), { pair: travel, count: 1 });
  const saved = settleStep(latest, first, []);
  assert.deepEqual(choice(saved), { pair: travel, count: 1 });
  assert.deepEqual(choice(dropStep(saved)), { pair: food, count: 1 });
  assert.equal(choice(dropStep(settleStep(latest, first, ['r0']))), undefined);
  assert.deepEqual(choice(settleStep(settleStep(both, second, ['r1']), first, [])), { pair: food, count: 1 });
});

test('Always creates a rule only for a successful save that was not undone', async () => {
  let rules = 0;
  const make = async () => String(++rules);
  const controller = new AbortController();
  assert.equal(await ruleAfterSave(Promise.resolve(['r0']), controller.signal, make), null);
  const pending = ruleAfterSave(Promise.resolve([]), controller.signal, make);
  controller.abort();
  assert.equal(await pending, null);
  assert.equal(await ruleAfterSave(Promise.resolve([]), new AbortController().signal, make), '1');
});

test('a stale suggestion retries once and counts just the final result', async () => {
  for (const fail of [true, false]) {
    const calls: boolean[] = [];
    const step = attempt(food, 'r0');
    const deck = takeStep(start, many(2), step);
    const failed = await saveChoice(true, async (suggested) => {
      calls.push(suggested);
      if (suggested || fail) throw new ApiError('Conflict', 409);
    }).then(() => [], () => ['r0']);
    assert.deepEqual(calls, [true, false]);
    assert.deepEqual(choice(settleStep(deck, step, failed)), fail ? undefined : { pair: food, count: 1 });
  }
});

test('only queues over ten promote the largest cards, with ordinary ordering on fallback', () => {
  assert.equal(startsWithLargest(10), false);
  assert.equal(startsWithLargest(11), true);
  const rows = [row('a1', 'a'), row('b1', 'b'), row('a2', 'a')];
  assert.deepEqual(orderDeck(rows, []).map((item) => item.uuid), ['a1', 'a2', 'b1']);
});

test('largest cards stay in amount order across pages, undo and failure, without duplicates', () => {
  const largest = [row('old', 'z'), row('a1', 'a'), ...many(3)];
  const rows = [row('a1', 'a'), row('b1', 'b'), row('a2', 'a')];
  const order = orderDeck(rows, largest);
  const step = filed('old');
  let deck = takeStep(syncDeck(empty, order, 12), order, step);
  const more = orderDeck([...rows, row('b2', 'b'), ...largest], largest);
  assert.deepEqual(more.map((item) => item.uuid), ['old', 'a1', 'r0', 'r1', 'r2', 'a2', 'b1', 'b2']);
  deck = syncDeck(deck, more, 12);
  assert.equal(deck.currentId, 'a1');
  assert.equal(dropStep(deck).currentId, 'old');
  const returned = settleStep(deck, step, ['old']);
  assert.equal(returned.currentId, 'a1');
  assert.deepEqual(pendingRows(returned, more), more);
});

test('file all can span the promoted cards and ordinary rows while excluding an outlier', () => {
  const rows = [90, 95, 100, 900].map((amount) => ({ ...row(String(amount), 'a'), amount }));
  const order = orderDeck(rows, [rows[3], rows[2]]);
  const unusual = amountOutliers(order);
  const alike = order.filter((item) => !unusual.has(item.uuid)).map((item) => item.uuid);
  assert.deepEqual(alike, ['100', '90', '95']);
  assert.deepEqual(pendingRows(takeStep(empty, order, filed(...alike)), order), [rows[3]]);
});

test('round progress includes skips without reducing the total still to file', () => {
  const rows = many(30);
  let deck = syncDeck(empty, rows, rows.length);
  deck = takeStep(deck, rows, skipped('r0', 'r1'));
  deck = takeStep(deck, rows, filed('r2', 'r3', 'r4'));
  assert.deepEqual(batchProgress(deck), { done: 5, size: 20, complete: false });
  assert.equal(rows.length - filedCount(deck), 27);
});
