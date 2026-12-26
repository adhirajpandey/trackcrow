import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { clockTime, setTwelveHour } from './clock';
import { formatTransactionTime } from './format';

afterEach(() => setTwelveHour(false));

test('times follow the phone', () => {
  assert.deepEqual([clockTime(0, 5), clockTime(12, 0), clockTime(19, 8)], ['00:05', '12:00', '19:08']);
  setTwelveHour(true);
  assert.deepEqual([clockTime(0, 5), clockTime(12, 0), clockTime(19, 8)], ['12:05 am', '12:00 pm', '7:08 pm']);
  assert.equal(
    formatTransactionTime('2026-12-26T13:38:00.000Z', new Date('2026-12-26T14:00:00.000Z')),
    'Today, 7:08 pm',
  );
});
