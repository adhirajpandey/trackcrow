import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Credentials } from './api';
import { createCredentialStore } from './credential-store';

const google: Credentials = {
  apiUrl: 'https://example.com',
  token: 'saved-token',
  method: 'google',
  email: 'person@example.com',
};

/** `failures` counts how many of the next native calls reject, as a key store that is not ready does. */
function setup() {
  const values = new Map<string, string>();
  const calls: string[] = [];
  const waits: number[] = [];
  const state = { failures: 0, starts: true, refuses: (_name: string) => false };
  async function call<T>(name: string, work: () => T): Promise<T> {
    calls.push(name);
    if (state.failures > 0 || state.refuses(name)) {
      if (state.failures > 0) state.failures -= 1;
      throw new Error("Could not decrypt the value for key 'trackcrow.token' under keychain 'key_v1'");
    }
    return work();
  }
  const store = createCredentialStore(
    () => {
      if (!state.starts) throw new Error('AndroidKeyStore not found');
      return {
        getItemAsync: (key) => call(`get ${key}`, () => values.get(key) ?? null),
        setItemAsync: (key, value) => call(`set ${key}`, () => void values.set(key, value)),
        deleteItemAsync: (key) => call(`delete ${key}`, () => void values.delete(key)),
      };
    },
    async (ms) => void waits.push(ms),
  );
  return { store, values, calls, waits, state };
}

test('a saved sign-in reads back, and the token is saved last', async () => {
  const { store, calls } = setup();
  await store.store(google);
  assert.equal(calls.at(-1), 'set trackcrow.token');
  assert.deepEqual(await store.read(), google);
});

test('nothing saved means signed out, without an error or a retry', async () => {
  const { store, waits } = setup();
  assert.equal(await store.read(), null);
  assert.deepEqual(waits, []);
});

test('a read that fails for a moment is tried again', async () => {
  const { store, waits, state } = setup();
  await store.store(google);
  state.failures = 4;
  assert.deepEqual(await store.read(), google);
  assert.deepEqual(waits, [100]);
});

test('a read that keeps failing stops, says so plainly, and keeps the token', async () => {
  const { store, values, calls, waits, state } = setup();
  await store.store(google);
  const saved = new Map(values);
  calls.length = 0;
  state.failures = Infinity;
  await assert.rejects(store.read(), { message: 'Your phone could not read the saved sign-in.' });
  assert.deepEqual(waits, [100, 400]);
  assert.ok(calls.every((call) => call.startsWith('get ')));
  assert.deepEqual(values, saved);

  state.failures = 0;
  assert.deepEqual(await store.read(), google);
});

test('a key store that does not start is a failed read, not a crash', async () => {
  const { store, state } = setup();
  state.starts = false;
  await assert.rejects(store.read(), { message: 'Your phone could not read the saved sign-in.' });
});

test('an unusable key store is found before the working sign-in is touched', async () => {
  const { store, values, state } = setup();
  await store.store(google);
  const saved = new Map(values);
  state.failures = Infinity;
  await assert.rejects(store.assertWritable(), { message: 'Your phone could not save the sign-in. Try again.' });
  assert.deepEqual(values, saved);
});

test('a failed save never leaves a token behind', async () => {
  const { store, values, state } = setup();
  state.failures = Infinity;
  await assert.rejects(store.store(google), { message: 'Your phone could not save the sign-in. Try again.' });
  assert.equal(values.has('trackcrow.token'), false);
});

test('signing out needs only the token to go', async () => {
  const { store, state } = setup();
  await store.store(google);
  state.refuses = (name) => name.startsWith('delete ') && name !== 'delete trackcrow.token';
  await store.clear();
  assert.equal(await store.read(), null);
});

test('a sign-out that could not remove the token says so', async () => {
  const { store, state } = setup();
  await store.store(google);
  state.failures = Infinity;
  await assert.rejects(store.clear(), /sign out once more/);
});
