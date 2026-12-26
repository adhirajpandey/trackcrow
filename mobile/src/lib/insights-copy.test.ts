import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildComparisonCopy,
  chartAxisTicks,
  chartBucketTitle,
  formatComparisonRange,
  formatShortRange,
  formatWholePercent,
  paymentCountLabel,
} from './insights-copy';
import { trendBuckets } from './insights-ranges';

test('formats comparison ranges cleanly without symbols', () => {
  const ref = { startDate: '2026-12-01', endDate: '2026-12-25' };
  assert.equal(formatComparisonRange({ startDate: '2026-11-01', endDate: '2026-11-25' }, ref), '1 to 25 November');
  assert.equal(formatComparisonRange({ startDate: '2026-11-01', endDate: '2026-11-30' }, ref), 'November');
  assert.equal(formatComparisonRange({ startDate: '2026-11-01', endDate: '2026-11-01' }, ref), '1 November');
  assert.equal(
    formatComparisonRange(
      { startDate: '2025-12-01', endDate: '2025-12-10' },
      { startDate: '2026-01-01', endDate: '2026-01-10' },
    ),
    '1 to 10 December 2025',
  );
  assert.equal(
    formatComparisonRange(
      { startDate: '2025-01-01', endDate: '2025-12-31' },
      { startDate: '2026-01-01', endDate: '2026-12-31' },
    ),
    '2025',
  );
  assert.equal(formatShortRange({ startDate: '2026-11-01', endDate: '2026-11-15' }), '1 to 15 Nov');
  assert.equal(formatShortRange({ startDate: '2026-10-15', endDate: '2026-11-12' }), '15 Oct to 12 Nov');
});

test('builds neutral comparison sentences for less, more, same, and zero', () => {
  const currentDays = { startDate: '2026-12-01', endDate: '2026-12-25' };
  const previousDays = { startDate: '2026-11-01', endDate: '2026-11-25' };
  assert.deepEqual(
    buildComparisonCopy({ total: 21432, previousTotal: 23552, period: 'this-month', currentDays, previousDays }),
    { lead: '₹2,120 less', rest: 'than 1 to 25 November', tone: 'less' },
  );
  assert.deepEqual(
    buildComparisonCopy({
      total: 42180,
      previousTotal: 40000,
      period: 'last-3-months',
      currentDays: { startDate: '2026-10-01', endDate: '2026-12-25' },
      previousDays: { startDate: '2026-07-01', endDate: '2026-09-25' },
    }),
    { lead: '₹2,180 more', rest: 'than 1 Jul to 25 Sep', tone: 'more' },
  );
  assert.deepEqual(
    buildComparisonCopy({
      total: 2180,
      previousTotal: 0,
      period: 'last-month',
      currentDays: { startDate: '2026-11-01', endDate: '2026-11-30' },
      previousDays: { startDate: '2026-10-01', endDate: '2026-10-31' },
    }),
    { lead: '₹2,180 more', rest: 'than October', tone: 'more' },
  );
  assert.deepEqual(
    buildComparisonCopy({ total: 500, previousTotal: 500, period: 'this-month', currentDays, previousDays }),
    { lead: 'Same', rest: 'as 1 to 25 November', tone: 'neutral' },
  );
  assert.deepEqual(
    buildComparisonCopy({ total: 0, previousTotal: 0, period: 'this-month', currentDays, previousDays }),
    { lead: '', rest: 'No payments here or in 1 to 25 November', tone: 'neutral' },
  );
});

test('formats chart bucket titles and sparse axis ticks for day, week, and month', () => {
  const days = trendBuckets({ startDate: '2026-12-01', endDate: '2026-12-31' }, 'day', []);
  assert.equal(chartBucketTitle(days[21], 'day'), 'Tue 22 Dec');
  assert.deepEqual(
    chartAxisTicks(days, 'day'),
    [
      { index: 0, label: '1' },
      { index: 7, label: '8' },
      { index: 14, label: '15' },
      { index: 21, label: '22' },
      { index: 30, label: '31' },
    ],
  );

  const weeks = trendBuckets({ startDate: '2026-10-01', endDate: '2026-12-25' }, 'week', []);
  assert.equal(chartBucketTitle(weeks[0], 'week'), '1 to 4 Oct');
  const weekTicks = chartAxisTicks(weeks, 'week');
  assert.equal(weekTicks.length, 5);
  assert.equal(weekTicks[0].index, 0);
  assert.equal(weekTicks[weekTicks.length - 1].index, weeks.length - 1);

  const months = trendBuckets({ startDate: '2026-01-01', endDate: '2026-12-25' }, 'month', []);
  assert.equal(chartBucketTitle(months[10], 'month'), 'November 2026');
  const monthTicks = chartAxisTicks(months, 'month');
  assert.equal(monthTicks.length, 6);
  assert.equal(monthTicks[0].label, 'Jan');
  assert.equal(monthTicks[monthTicks.length - 1].label, 'Dec');
});

test('formats payment counts and whole percentages', () => {
  assert.equal(paymentCountLabel(0), 'No payments');
  assert.equal(paymentCountLabel(1), '1 payment');
  assert.equal(paymentCountLabel(11), '11 payments');
  assert.equal(formatWholePercent(9268, 21432), '43%');
  assert.equal(formatWholePercent(10, 5000), '<1%');
  assert.equal(formatWholePercent(0, 5000), '0%');
});
