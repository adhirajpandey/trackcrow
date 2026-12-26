import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLastFigures, overviewFigures, updatedLabel } from './last-figures';

const day = '2026-12-14';
const time = Date.parse(day + 'T18:42:00+05:30');
const version = '1.0.0';

function memory() {
  return {
    raw: null as string | null,
    writes: 0,
    async getItem() { return this.raw; },
    async setItem(_key: string, value: string) { this.raw = value; this.writes++; },
    async removeItem() { this.raw = null; },
  };
}

function loaded(dataUpdatedAt = time, totalSpend = 90) {
  function result<T>(data: T) {
    return { data, dataUpdatedAt, isSuccess: true, fetchStatus: 'idle' as const, isFetching: false, isError: false, isPending: false };
  }
  const summary = { totalSpend, transactionCount: 3, categorizedCount: 1, uncategorizedCount: 2, averageSpend: 30 };
  const daily = { period: day, totalSpend, transactionCount: 3 };
  return {
    summary: result(summary),
    previous: result({ ...summary, totalSpend: 65 }),
    allTime: result({ ...summary, transactionCount: 10, uncategorizedCount: 9 }),
    daily: result([daily]),
    dailyBefore: result([{ ...daily, period: '2026-11-14' }]),
    categories: result([{ category: 'Travel', totalSpend, transactionCount: 1, extra: 'excluded' }]),
    recent: result(Array.from({ length: 6 }, (_, i) => ({
      uuid: String(i), amount: 30, type: 'UPI' as const, timestamp: new Date(time).toISOString(),
      recipientDisplayName: 'Shop', category: null, subcategory: null, accountName: 'excluded',
      accountUuid: 'excluded', remarks: 'excluded', locationRaw: 'excluded', reference: 'excluded',
    }))),
  };
}

const pending = {
  data: undefined, dataUpdatedAt: 0, isSuccess: false, fetchStatus: 'fetching' as const,
  isFetching: true, isPending: true, isError: false,
};
const loading = {
  summary: pending, previous: pending, allTime: pending, daily: pending, dailyBefore: pending,
  categories: pending, recent: pending,
};

test('cold launch the next day fills the whole screen without persisting private payment details', async () => {
  const storage = memory();
  await createLastFigures(storage, version).session().save(loaded(), day);
  assert.doesNotMatch(storage.raw!, /excluded|reference|remarks|account|locationRaw/);
  const next = createLastFigures(storage, version);
  await next.load();
  const saved = next.session().snapshot;
  assert.equal(saved?.month, '2026-12');
  const data = overviewFigures(loading, saved, new Date(time + 86_400_000), null);
  assert.equal(data.updated, 'Updated yesterday, 18:42');
  assert.equal(data.summary?.totalSpend, 90);
  assert.equal(data.previous?.totalSpend, 65);
  assert.equal(data.daily?.[0].period, day);
  assert.equal(data.dailyBefore?.[0].period, '2026-11-14');
  assert.equal(data.categories?.[0].category, 'Travel');
  assert.deepEqual(data.counts, { total: 9, month: 2 });
  assert.equal(data.recent?.length, 5);
  assert.equal(data.recent?.[4].uuid, '4');
});

test('a saved empty ledger is ready to display while the first queries are pending', async () => {
  const session = createLastFigures(memory(), version).session();
  const empty = loaded();
  const zero = { totalSpend: 0, transactionCount: 0, categorizedCount: 0, uncategorizedCount: 0, averageSpend: 0 };
  empty.summary.data = empty.allTime.data = empty.previous.data = zero;
  empty.recent.data = [];
  empty.daily.data = empty.dailyBefore.data = [];
  empty.categories.data = [];
  await session.save(empty, day);
  const data = overviewFigures(loading, session.snapshot, new Date(time), null);
  assert.equal(data.brandNew, true);
  assert.equal(data.summary?.transactionCount, 0);
  assert.deepEqual(data.recent, []);
  assert.deepEqual(data.counts, { total: 0, month: 0 });
});

test('a new IST month keeps only the all-time review count and latest payments', async () => {
  const session = createLastFigures(memory(), version).session();
  await session.save(loaded(), day);
  const data = overviewFigures(loading, session.snapshot, new Date('2026-12-31T18:30:00Z'), { total: 9, month: 2 });
  assert.deepEqual(data.counts, { total: 9, month: undefined });
  assert.equal(data.recent?.length, 5);
  assert.equal(data.summary, undefined);
  assert.equal(data.previous, undefined);
  assert.equal(data.daily, undefined);
  assert.equal(data.dailyBefore, undefined);
  assert.equal(data.categories, undefined);
  assert.equal(data.updated, 'Updated 14 Dec');
});

test('live sections replace saved ones in place, keeping the saved review split until both counts arrive', async () => {
  const session = createLastFigures(memory(), version).session();
  await session.save(loaded(), day);
  const now = new Date(time + 1000);
  const live = loaded(now.getTime(), 120);
  live.summary.data.uncategorizedCount = 1;
  live.allTime.data.uncategorizedCount = 8;
  const initial = overviewFigures(loading, session.snapshot, now, null);
  const partial = overviewFigures({ ...loading, summary: live.summary }, session.snapshot, now, initial.counts);
  assert.equal(partial.summary?.totalSpend, 120);
  assert.equal(partial.previous?.totalSpend, 65);
  assert.equal(partial.counts, initial.counts);
  assert.equal(partial.updated, 'Updated 18:42');
  assert.equal(overviewFigures({ ...live, summary: pending }, session.snapshot, now, initial.counts).counts, initial.counts);
  const complete = overviewFigures({ ...live, recent: { ...live.recent, data: [] } }, session.snapshot, now, partial.counts);
  assert.equal(complete.updated, null);
  assert.deepEqual(complete.recent, []);
  assert.deepEqual(complete.counts, { total: 8, month: 1 });
});

test('partial, failed and mixed refreshes never replace the last complete snapshot', async () => {
  const storage = memory();
  const session = createLastFigures(storage, version).session();
  const first = loaded();
  await session.save({ ...first, recent: pending }, day);
  assert.equal(storage.raw, null);
  await session.save(first, day);
  const next = loaded(time + 6000, 240);
  await session.save({ ...next, daily: { ...next.daily, isSuccess: false, isError: true } }, day);
  await session.save({ ...next, previous: { ...next.previous, fetchStatus: 'fetching' } }, day);
  await session.save({ ...next, categories: first.categories }, day);
  await session.save({ ...next, recent: { ...next.recent, dataUpdatedAt: time - 86_400_000 } }, day);
  assert.equal(session.snapshot?.summary.totalSpend, 90);
  assert.equal(storage.writes, 1);
});

test('sign-out waits for a native write and old screens cannot save again for the next account', async () => {
  const storage = memory();
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  const store = createLastFigures({
    ...storage,
    async setItem(key, value) {
      started.resolve();
      await finish.promise;
      await storage.setItem(key, value);
    },
    removeItem: () => storage.removeItem(),
  }, version);
  const first = store.session();
  const writing = first.save(loaded(), day);
  await started.promise;
  const clearing = store.clear();
  assert.equal(first.snapshot, null);
  finish.resolve();
  await Promise.all([writing, clearing]);
  assert.equal(storage.raw, null);
  const second = store.session();
  assert.equal(store.session().snapshot, null);
  await second.save(loaded(time + 1000, 42), day);
  await first.save(loaded(time + 9000, 999), day);
  assert.equal(first.snapshot, null);
  assert.equal(second.snapshot?.summary.totalSpend, 42);
  assert.equal(JSON.parse(storage.raw!).summary.totalSpend, 42);
});

test('quick full refreshes coalesce into one trailing save, cancelled on account change', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: time });
  const storage = memory();
  const store = createLastFigures(storage, version);
  const session = store.session();
  await session.save(loaded(), day);
  await session.save(loaded(time + 500, 100), day);
  await session.save(loaded(time + 1000, 110), day);
  t.mock.timers.tick(4999);
  assert.equal(storage.writes, 1);
  t.mock.timers.tick(1);
  await store.load();
  assert.equal(storage.writes, 2);
  assert.equal(session.snapshot?.summary.totalSpend, 110);
  await session.save(loaded(time + 5500, 120), day);
  await store.clear();
  t.mock.timers.tick(5000);
  await store.load();
  assert.equal(storage.writes, 2);
  assert.equal(storage.raw, null);
});

test('unreadable, malformed and old-version data is silently discarded', async () => {
  const storage = memory();
  await createLastFigures(storage, version).session().save(loaded(), day);
  const valid = JSON.parse(storage.raw!);
  for (const raw of [
    '{', 'null', '{}', JSON.stringify({ ...valid, version: '0.9.9' }),
    JSON.stringify({ ...valid, recent: [{}] }), JSON.stringify({ ...valid, daily: [null] }),
    JSON.stringify({ ...valid, summary: { totalSpend: '90' } }), JSON.stringify({ ...valid, savedAt: 'bad' }),
  ]) {
    storage.raw = raw;
    const store = createLastFigures(storage, version);
    await store.load();
    assert.equal(store.session().snapshot, null);
    assert.equal(storage.raw, null);
  }
});

test('Updated switches at midnight in India, including the turn of the year', () => {
  const saved = Date.parse('2026-12-31T18:29:59Z');
  assert.equal(updatedLabel(saved, new Date(saved)), 'Updated 23:59');
  assert.equal(updatedLabel(saved, new Date(saved + 1000)), 'Updated yesterday, 23:59');
  assert.equal(updatedLabel(saved, new Date(saved + 86_401_000)), 'Updated 31 Dec');
  assert.equal(updatedLabel(saved + 1000, new Date(saved + 5000)), 'Updated 00:00');
});
