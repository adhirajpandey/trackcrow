import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLastPayments } from './last-payments';

const savedAt = Date.parse('2026-12-14T18:42:00+05:30');
function memory() {
  return {
    raw: null as string | null,
    async getItem() { return this.raw; },
    async setItem(_key: string, value: string) { this.raw = value; },
    async removeItem() { this.raw = null; },
  };
}
const payments = (count: number) => Array.from({ length: count }, (_, i) => ({
  uuid: String(i), amount: 30, type: 'UPI' as const, timestamp: new Date(savedAt).toISOString(),
  recipientDisplayName: 'Shop', category: null, subcategory: null,
  remarks: 'excluded', reference: 'excluded', locationRaw: 'excluded', accountName: 'excluded',
}));

test('the next start opens the newest page without private details', async () => {
  const storage = memory();
  await createLastPayments(storage, '1').session().save(payments(60), 137, savedAt);
  assert.doesNotMatch(storage.raw!, /excluded|remarks|reference|locationRaw|accountName/);
  const next = createLastPayments(storage, '1');
  await next.load();
  assert.equal(next.session().snapshot?.payments.length, 50);
  assert.equal(next.session().snapshot?.total, 137);
});

test('an older answer never replaces a newer one', async () => {
  const session = createLastPayments(memory(), '1').session();
  await session.save(payments(2), 2, savedAt);
  await session.save(payments(1), 1, savedAt - 1);
  assert.equal(session.snapshot?.total, 2);
});

test('sign-out clears the list for screens still open and for the next start', async () => {
  const storage = memory();
  const store = createLastPayments(storage, '1');
  const session = store.session();
  await session.save(payments(1), 1, savedAt);
  await store.clear();
  assert.equal(session.snapshot, null);
  assert.equal(storage.raw, null);
  await session.save(payments(1), 1, savedAt + 1);
  assert.equal(storage.raw, null);
});

test('drops a copy from another version or one that cannot be read', async () => {
  for (const raw of ['{', JSON.stringify({ version: '0', savedAt, total: 0, payments: [] }), JSON.stringify({ version: '1', savedAt, total: 1, payments: [{}] })]) {
    const storage = { ...memory(), raw };
    const store = createLastPayments(storage, '1');
    await store.load();
    assert.equal(store.session().snapshot, null);
    assert.equal(storage.raw, null);
  }
});
