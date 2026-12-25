import assert from 'node:assert/strict';
import test from 'node:test';
import { monthPace, pacePoints } from './pace';

const spend = (period: string, totalSpend: number) => ({ period, totalSpend, transactionCount: 1 });
const february = { startDate: '2026-02-01', endDate: '2026-02-28', today: '2026-02-03' };
const january = { startDate: '2026-01-01', endDate: '2026-01-31' };

test('adds up each day and fills days without spending', () => {
  const pace = monthPace(
    { ...february, spending: [spend('2026-02-01', 100), spend('2026-02-03', 50)] },
    { ...january, spending: [spend('2026-01-02', 400)] },
  );
  assert.deepEqual(pace.current, [100, 100, 150]);
  assert.deepEqual(pace.previous.slice(0, 3), [0, 400, 400]);
  assert.deepEqual([pace.previous.length, pace.days, pace.max], [31, 31, 400]);
});

test('an empty pair of months stays on the baseline', () => {
  const pace = monthPace({ ...february, spending: [] }, { ...january, spending: [] });
  assert.equal(pace.max, 0);
  assert.ok(pacePoints(pace.current, pace, 300, 100).every((point) => point.y === 100));
});

test('spreads the days across the width and the highest total to the top', () => {
  const points = pacePoints([0, 50, 100], { days: 3, max: 100 }, 200, 80);
  assert.deepEqual(points, [
    { x: 0, y: 80 },
    { x: 100, y: 40 },
    { x: 200, y: 0 },
  ]);
});
