import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildComparisonCopy,
  categoryComparisonState,
  chartAxisTicks,
  chartBucketTitle,
  chartScale,
  formatCompactCurrency,
  formatComparisonRange,
  formatShortRange,
  formatWholePercent,
  paymentCountLabel,
  placeCapLabels,
  scaledBarHeight,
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

test('chartScale caps rent day while keeping ordinary days proportional and small days visible', () => {
  // 29 ordinary days (₹30 to ₹1,200) plus one ₹42,000 rent day.
  const values = [
    30, 80, 150, 200, 300, 400, 500, 600, 750, 900,
    1000, 1200, 250, 350, 450, 550, 650, 800, 950, 1100,
    120, 240, 360, 480, 600, 720, 840, 960, 42000, 300,
  ];
  const scale = chartScale(values);
  assert.equal(scale.capped, true);
  assert.deepEqual(scale.cappedIndices, [28]);
  assert.equal(scale.bars[28].capped, true);
  assert.equal(scale.bars[28].ratio, 1);
  // Tallest ordinary day (₹1,200) uses 80% of the chart height; ₹600 is exactly half of ₹1,200.
  assert.equal(scale.cap, 1500);
  assert.equal(scale.bars[11].ratio, 0.8);
  assert.equal(scale.bars[7].ratio, 0.4);
  assert.equal(scale.bars[4].ratio, 0.2);
  // Very small days stay visible yet strictly smaller than larger ordinary days.
  const tiny = scaledBarHeight(scale.bars[0], 128);
  const small = scaledBarHeight(scale.bars[1], 128);
  const medium = scaledBarHeight(scale.bars[3], 128);
  const high = scaledBarHeight(scale.bars[11], 128);
  assert.ok(tiny >= 3 && tiny < small && small < medium && medium < high && high < 128);
});

test('chartScale caps two big days and caps at most three outliers', () => {
  const twoBig = [200, 300, 450, 600, 800, 1000, 1200, 28000, 42000, 500];
  const twoScale = chartScale(twoBig);
  assert.equal(twoScale.capped, true);
  assert.deepEqual(twoScale.cappedIndices, [7, 8]);
  assert.equal(twoScale.cap, 1500);

  // Two big days with a gap between them still cap both at the first large gap.
  const tiered = [150, 250, 400, 600, 800, 1000, 10000, 50000];
  const tieredScale = chartScale(tiered);
  assert.deepEqual(tieredScale.cappedIndices, [6, 7]);
  assert.equal(tieredScale.cap, 1250);

  // Four similar big days are never split arbitrarily to cap only three of them.
  const fourBig = [100, 200, 300, 400, 500, 600, 20000, 22000, 24000, 26000];
  const fourScale = chartScale(fourBig);
  assert.equal(fourScale.capped, false);
  assert.deepEqual(fourScale.cappedIndices, []);
  assert.equal(fourScale.cap, 26000);
});

test('chartScale leaves ordinary, equal, single-payment, and all-zero series unchanged', () => {
  const ordinary = [200, 400, 650, 900, 1100, 1400, 1800];
  const ordinaryScale = chartScale(ordinary);
  assert.equal(ordinaryScale.capped, false);
  assert.equal(ordinaryScale.cap, 1800);
  assert.equal(ordinaryScale.bars[1].ratio, 400 / 1800);
  assert.equal(ordinaryScale.bars[6].ratio, 1);

  const equal = Array.from({ length: 30 }, () => 500);
  const equalScale = chartScale(equal);
  assert.equal(equalScale.capped, false);
  assert.equal(equalScale.cap, 500);
  assert.ok(equalScale.bars.every((bar) => bar.ratio === 1 && !bar.capped));

  const onePayment = Array.from({ length: 30 }, (_, index) => (index === 14 ? 42000 : 0));
  const oneScale = chartScale(onePayment);
  assert.equal(oneScale.capped, false);
  assert.equal(oneScale.cap, 42000);
  assert.equal(oneScale.bars[14].ratio, 1);
  assert.equal(oneScale.bars[0].ratio, 0);
  assert.equal(chartScale([42000]).capped, false);

  const allZero = Array.from({ length: 30 }, () => 0);
  const zeroScale = chartScale(allZero);
  assert.equal(zeroScale.capped, false);
  assert.equal(zeroScale.cap, 0);
  assert.ok(zeroScale.bars.every((bar) => bar.ratio === 0 && scaledBarHeight(bar, 128) === 2));
  assert.equal(chartScale([]).max, 0);
});

test('chartScale handles 7, 30, 31, 90 and 365 buckets cleanly', () => {
  for (const count of [7, 30, 31, 90, 365]) {
    const withOutlier = Array.from({ length: count }, (_, i) => (i === 2 ? 42000 : 150 + (i % 7) * 150));
    const scale = chartScale(withOutlier);
    assert.equal(scale.bars.length, count);
    assert.equal(scale.capped, true);
    assert.deepEqual(scale.cappedIndices, [2]);
    // Ordinary max is 150 + 6 * 150 = 1050, so ordinary bars use up to 80% of height.
    const ordinaryMaxRatio = Math.max(...scale.bars.filter((b) => !b.capped).map((b) => b.ratio));
    assert.ok(Math.abs(ordinaryMaxRatio - 0.8) < 1e-9);

    const smooth = Array.from({ length: count }, (_, i) => 200 + (i % 7) * 150);
    const smoothScale = chartScale(smooth);
    assert.equal(smoothScale.bars.length, count);
    assert.equal(smoothScale.capped, false);
    assert.equal(smoothScale.cap, 1100);
  }
});

test('formats compact rupee labels and places capped labels without overlap or edge clipping', () => {
  assert.equal(formatCompactCurrency(850), '₹850');
  assert.equal(formatCompactCurrency(1000), '₹1K');
  assert.equal(formatCompactCurrency(4500), '₹4.5K');
  assert.equal(formatCompactCurrency(42000), '₹42K');
  assert.equal(formatCompactCurrency(99500), '₹1L');
  assert.equal(formatCompactCurrency(150000), '₹1.5L');
  assert.equal(formatCompactCurrency(1200000), '₹12L');
  assert.equal(formatCompactCurrency(12000000), '₹1.2Cr');

  // Adjacent capped bars on the left edge at 320dp chart width (360dp phone) and 1.5x font width.
  const leftCluster = placeCapLabels(
    [
      { index: 0, label: '₹42K', center: 5, width: 60 },
      { index: 1, label: '₹28K', center: 15, width: 60 },
      { index: 2, label: '₹15K', center: 25, width: 60 },
    ],
    320,
    4,
  );
  assert.equal(leftCluster.length, 3);
  for (let i = 0; i < leftCluster.length; i++) {
    assert.ok(leftCluster[i].left >= 0);
    assert.ok(leftCluster[i].left + leftCluster[i].width <= 320);
    if (i > 0) {
      assert.ok(leftCluster[i].left >= leftCluster[i - 1].left + leftCluster[i - 1].width + 4);
    }
  }

  // Adjacent capped bars on the right edge never clip past totalWidth.
  const rightCluster = placeCapLabels(
    [
      { index: 28, label: '₹15K', center: 295, width: 60 },
      { index: 29, label: '₹28K', center: 305, width: 60 },
      { index: 30, label: '₹42K', center: 315, width: 60 },
    ],
    320,
    4,
  );
  for (let i = 0; i < rightCluster.length; i++) {
    assert.ok(rightCluster[i].left >= 0);
    assert.ok(rightCluster[i].left + rightCluster[i].width <= 320);
    if (i > 0) {
      assert.ok(rightCluster[i].left >= rightCluster[i - 1].left + rightCluster[i - 1].width + 4);
    }
  }
});

test('categoryComparisonState blocks comparisons when over 10% of payments or money is unfiled in either period', () => {
  const filed = [
    { category: 'Food', totalSpend: 6000, transactionCount: 20 },
    { category: 'Travel', totalSpend: 4000, transactionCount: 10 },
  ];

  // Missing previous or current period returns none.
  assert.deepEqual(categoryComparisonState({ current: filed, previous: [], previousLabel: 'October' }), {
    status: 'none',
  });
  assert.deepEqual(categoryComparisonState({ current: [], previous: filed, previousLabel: 'October' }), {
    status: 'none',
  });

  // Exactly 10% of payments and 10% of money is allowed.
  const exactTen = [
    { category: 'Food', totalSpend: 9000, transactionCount: 90 },
    { category: 'Uncategorized', totalSpend: 1000, transactionCount: 10 },
  ];
  assert.deepEqual(categoryComparisonState({ current: exactTen, previous: filed, previousLabel: 'October' }), {
    status: 'ready',
  });

  // Over 10% of payments in the current period withholds deltas and targets current.
  const mostlyUnfiled = [
    { category: 'Food', totalSpend: 5000, transactionCount: 27 },
    { category: 'Uncategorized', totalSpend: 12000, transactionCount: 76 },
  ];
  assert.deepEqual(categoryComparisonState({ current: mostlyUnfiled, previous: filed, previousLabel: 'October' }), {
    status: 'unfiled',
    target: 'current',
    unfiledCount: 76,
    totalCount: 103,
    message: "76 of 103 payments are still to file, so categories can’t be compared yet.",
    actionLabel: 'File them',
  });

  // Under 10% of payments (1 of 20 = 5%) but over 10% of money (₹42,000 of ₹50,000 = 84%).
  const oneBigUnfiled = [
    { category: 'Food', totalSpend: 8000, transactionCount: 19 },
    { category: 'Uncategorized', totalSpend: 42000, transactionCount: 1 },
  ];
  assert.deepEqual(categoryComparisonState({ current: oneBigUnfiled, previous: filed, previousLabel: 'October' }), {
    status: 'unfiled',
    target: 'current',
    unfiledCount: 1,
    totalCount: 20,
    message: "₹42,000 of ₹50,000 is still to file, so categories can’t be compared yet.",
    actionLabel: 'File it',
  });

  // Current period is filed, but previous period has over 10% unfiled -> names and targets previous period.
  const previousUnfiled = [
    { category: 'Food', totalSpend: 9000, transactionCount: 50 },
    { category: 'Uncategorized', totalSpend: 8000, transactionCount: 45 },
  ];
  assert.deepEqual(
    categoryComparisonState({ current: filed, previous: previousUnfiled, previousLabel: 'October' }),
    {
      status: 'unfiled',
      target: 'previous',
      unfiledCount: 45,
      totalCount: 95,
      message: "45 of 95 payments in October are still to file, so categories can’t be compared yet.",
      actionLabel: 'File them',
    },
  );
});
