import assert from 'node:assert/strict';
import test from 'node:test';
import { createWriteQueue } from './write-queue';

const rows = (...uuids: string[]) => uuids.map((uuid) => ({ uuid }));
/** A server that answers only when told to, and remembers the last value each payment was given. */
function slowServer() {
  const saved = new Map<string, string>();
  const waiting: (() => void)[] = [];
  return {
    saved,
    waiting,
    save: (uuid: string, value: string) =>
      new Promise<void>((resolve) =>
        waiting.push(() => {
          saved.set(uuid, value);
          resolve();
        }),
      ),
    async drain() {
      for (let quiet = 0; quiet < 3; quiet++) {
        await new Promise((resolve) => setImmediate(resolve));
        while (waiting.length) {
          waiting.shift()!();
          await new Promise((resolve) => setImmediate(resolve));
          quiet = 0;
        }
      }
    },
  };
}

test('a payment filed again keeps its new category while a slow undo is still running', async () => {
  const queue = createWriteQueue();
  const server = slowServer();
  queue.writeEach(rows('a', 'b'), (row) => server.save(row.uuid, 'Food'));
  await server.drain();
  queue.writeEach(rows('a', 'b'), (row) => server.save(row.uuid, 'none'));
  // The undo of "a" has not come back yet when "b" is filed somewhere else.
  void queue.write('b', () => server.save('b', 'Travel'));
  await server.drain();
  assert.equal(server.saved.get('a'), 'none');
  assert.equal(server.saved.get('b'), 'Travel');
});

test('settled waits for every payment of a group, not only the one being saved', async () => {
  const queue = createWriteQueue();
  const server = slowServer();
  queue.writeEach(rows('a', 'b', 'c'), (row) => server.save(row.uuid, 'Food'));
  let done = false;
  void queue.settled().then(() => (done = true));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(server.waiting.length, 1, 'payments are saved one at a time');
  server.waiting.shift()!();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(done, false);
  await server.drain();
  assert.equal(done, true);
  assert.equal(server.saved.size, 3);
});

test('a failed save does not hold up the rest', async () => {
  const queue = createWriteQueue();
  const results = await Promise.allSettled(
    queue.writeEach(rows('a', 'b', 'c'), async (row) => {
      if (row.uuid === 'b') throw new Error('offline');
      return row.uuid;
    }),
  );
  assert.deepEqual(
    results.map((result) => result.status),
    ['fulfilled', 'rejected', 'fulfilled'],
  );
  assert.equal(await queue.write('b', async () => 'again'), 'again');
});
