import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createExpensePlace, isAboutNow } from './expense-place';

function fixture({ on = false, access = false, answer = 'granted' as 'granted' | 'denied' | 'blocked', place = '12.5,77.5' as string | null } = {}) {
  const calls: string[] = [];
  const state = { on, access };
  const expensePlace = createExpensePlace({
    readOn: async () => state.on,
    writeOn: async (next) => { state.on = next; },
    hasAccess: async () => state.access,
    requestAccess: async () => {
      calls.push('request');
      state.access = answer === 'granted';
      return answer;
    },
    locate: async () => {
      calls.push('locate');
      return place;
    },
  });
  return { expensePlace, calls, state };
}

test('uses the phone’s place only for a payment made about now', () => {
  assert.equal(isAboutNow('2026-12-26 15:00', '2026-12-26 15:00'), true);
  assert.equal(isAboutNow('2026-12-26 14:50', '2026-12-26 15:00'), true);
  assert.equal(isAboutNow('2026-12-26 14:49', '2026-12-26 15:00'), false);
  assert.equal(isAboutNow('2026-12-25 15:00', '2026-12-26 15:00'), false);
  assert.equal(isAboutNow('', '2026-12-26 15:00'), false);
});

test('opening the form never prompts or reads a location while it is off or not allowed', async () => {
  for (const options of [{ on: false, access: true }, { on: true, access: false }]) {
    const { expensePlace, calls } = fixture(options);
    assert.equal(await expensePlace.findQuietly(), null);
    assert.deepEqual(calls, []);
  }
  const { expensePlace } = fixture({ on: true, access: true });
  assert.equal(await expensePlace.findQuietly(), '12.5,77.5');
});

test('asking for the place once does not turn it on for every expense', async () => {
  const { expensePlace, state, calls } = fixture();
  assert.deepEqual(await expensePlace.find(), { status: 'found', place: '12.5,77.5' });
  assert.deepEqual(calls, ['request', 'locate']);
  assert.equal(state.on, false);
  assert.equal(await expensePlace.state(), 'off');
});

test('says why there is no place', async () => {
  assert.deepEqual(await fixture({ answer: 'denied' }).expensePlace.find(), { status: 'denied' });
  assert.deepEqual(await fixture({ answer: 'blocked' }).expensePlace.find(), { status: 'blocked' });
  assert.deepEqual(await fixture({ place: null }).expensePlace.find(), { status: 'not_found' });
});

test('stays off when Android refuses, and reports access taken away later', async () => {
  const refused = fixture({ answer: 'denied' });
  assert.equal(await refused.expensePlace.turnOn(), 'denied');
  assert.equal(await refused.expensePlace.state(), 'off');

  const allowed = fixture();
  assert.equal(await allowed.expensePlace.turnOn(), 'granted');
  assert.equal(await allowed.expensePlace.state(), 'on');
  allowed.state.access = false;
  assert.equal(await allowed.expensePlace.state(), 'blocked');
  await allowed.expensePlace.turnOff();
  assert.equal(await allowed.expensePlace.state(), 'off');
});
