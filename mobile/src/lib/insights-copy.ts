import type { CategorySpend } from './api/dashboard';
import { formatCurrency } from './format';
import type { DayRange, Granularity, InsightPeriod, TrendBucket } from './insights-ranges';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function parseKey(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return { year, month, day };
}

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function weekdayShort(key: string) {
  return SHORT_WEEKDAYS[new Date(`${key}T00:00:00Z`).getUTCDay()];
}

export function paymentCountLabel(count: number) {
  if (count === 0) return 'No payments';
  return `${count} ${count === 1 ? 'payment' : 'payments'}`;
}

export function formatWholePercent(part: number, total: number) {
  if (total <= 0 || part <= 0) return '0%';
  const raw = (part / total) * 100;
  if (raw < 1) return '<1%';
  return `${Math.round(raw)}%`;
}

/** Formats a comparison date range in plain prose, e.g. "1 to 25 November" or "October". */
export function formatComparisonRange(range: DayRange, reference: DayRange): string {
  const start = parseKey(range.startDate);
  const end = parseKey(range.endDate);
  const refYear = parseKey(reference.endDate).year;
  const sameMonth = start.year === end.year && start.month === end.month;
  if (sameMonth) {
    const yearSuffix = start.year !== refYear ? ` ${start.year}` : '';
    const monthName = LONG_MONTHS[start.month - 1];
    if (start.day === end.day) return `${start.day} ${monthName}${yearSuffix}`;
    if (start.day === 1 && end.day === daysInMonth(start.year, start.month)) {
      return `${monthName}${yearSuffix}`;
    }
    return `${start.day} to ${end.day} ${monthName}${yearSuffix}`;
  }
  if (start.year === end.year && start.month === 1 && start.day === 1 && end.month === 12 && end.day === 31) {
    return String(start.year);
  }
  const startYear = start.year !== end.year ? ` ${start.year}` : '';
  const endYear = end.year !== refYear || start.year !== end.year ? ` ${end.year}` : '';
  return `${start.day} ${SHORT_MONTHS[start.month - 1]}${startYear} to ${end.day} ${SHORT_MONTHS[end.month - 1]}${endYear}`;
}

/** Short label for the Custom period chip, e.g. "1 to 15 Nov" or "15 Oct to 12 Nov". */
export function formatShortRange(range: DayRange): string {
  const start = parseKey(range.startDate);
  const end = parseKey(range.endDate);
  if (start.year === end.year && start.month === end.month) {
    if (start.day === end.day) return `${start.day} ${SHORT_MONTHS[start.month - 1]}`;
    return `${start.day} to ${end.day} ${SHORT_MONTHS[start.month - 1]}`;
  }
  if (start.year === end.year) {
    return `${start.day} ${SHORT_MONTHS[start.month - 1]} to ${end.day} ${SHORT_MONTHS[end.month - 1]}`;
  }
  return `${start.day} ${SHORT_MONTHS[start.month - 1]} ${start.year} to ${end.day} ${SHORT_MONTHS[end.month - 1]} ${end.year}`;
}

export type ComparisonCopy = {
  lead: string;
  rest: string;
  /** `less` is highlighted in primaryInk; `more` and `neutral` stay neutral (never red). */
  tone: 'less' | 'more' | 'neutral';
};

/** What this period is compared with, naming the actual dates used, e.g. "October" or "1 Jul to 25 Sep". */
export function previousPeriodPhrase(previousDays: DayRange, currentDays: DayRange): string {
  return formatComparisonRange(previousDays, currentDays);
}

/** Neutral one-sentence comparison for the Insights hero. More spending is never red. */
export function buildComparisonCopy({
  total,
  previousTotal,
  currentDays,
  previousDays,
}: {
  total: number;
  previousTotal: number;
  period?: InsightPeriod;
  currentDays: DayRange;
  previousDays: DayRange;
}): ComparisonCopy {
  const target = previousPeriodPhrase(previousDays, currentDays);
  if (previousTotal <= 0) {
    if (total <= 0) return { lead: '', rest: `No payments here or in ${target}`, tone: 'neutral' };
    return { lead: `${formatCurrency(total)} more`, rest: `than ${target}`, tone: 'more' };
  }
  const diff = total - previousTotal;
  if (Math.round(diff) === 0) {
    return { lead: 'Same', rest: `as ${target}`, tone: 'neutral' };
  }
  const less = diff < 0;
  const word = less ? 'less' : 'more';
  // Rupees, as on Overview: "157% more" is harder to picture than the amount.
  return {
    lead: `${formatCurrency(Math.abs(diff))} ${word}`,
    rest: `than ${target}`,
    tone: less ? 'less' : 'more',
  };
}

/** Full readable label for a selected chart bar, e.g. "Tue 22 Dec", "16 to 22 Nov", "November 2026". */
export function chartBucketTitle(bucket: TrendBucket, granularity: Granularity): string {
  const start = parseKey(bucket.startDate);
  const end = parseKey(bucket.endDate);
  if (granularity === 'month') {
    return `${LONG_MONTHS[start.month - 1]} ${start.year}`;
  }
  if (granularity === 'day') {
    return `${weekdayShort(bucket.startDate)} ${start.day} ${SHORT_MONTHS[start.month - 1]}`;
  }
  if (bucket.startDate === bucket.endDate) {
    return `${start.day} ${SHORT_MONTHS[start.month - 1]}`;
  }
  if (start.month === end.month && start.year === end.year) {
    return `${start.day} to ${end.day} ${SHORT_MONTHS[start.month - 1]}`;
  }
  return `${start.day} ${SHORT_MONTHS[start.month - 1]} to ${end.day} ${SHORT_MONTHS[end.month - 1]}`;
}

export type AxisTick = { index: number; label: string };

/** Picks sparse, non-overlapping axis labels for day, week, and month bar charts. */
export function chartAxisTicks(buckets: TrendBucket[], granularity: Granularity): AxisTick[] {
  const n = buckets.length;
  if (n === 0) return [];
  const multiMonth =
    parseKey(buckets[0].startDate).month !== parseKey(buckets[n - 1].startDate).month ||
    parseKey(buckets[0].startDate).year !== parseKey(buckets[n - 1].startDate).year;
  const multiYear = parseKey(buckets[0].startDate).year !== parseKey(buckets[n - 1].startDate).year;

  const formatTick = (bucket: TrendBucket) => {
    const { year, month, day } = parseKey(bucket.startDate);
    if (granularity === 'month') {
      return multiYear ? `${SHORT_MONTHS[month - 1]} ${String(year).slice(2)}` : SHORT_MONTHS[month - 1];
    }
    if (granularity === 'week') {
      return `${day} ${SHORT_MONTHS[month - 1]}`;
    }
    return multiMonth ? `${day} ${SHORT_MONTHS[month - 1]}` : String(day);
  };

  if (n <= 6) {
    return buckets.map((bucket, index) => ({ index, label: formatTick(bucket) }));
  }

  const maxTicks = granularity === 'month' ? 6 : 5;
  const indices: number[] = [];
  if (granularity === 'day' && !multiMonth && n >= 22) {
    // Anchor on clean week boundaries (1, 8, 15, 22, last) like the mock.
    for (let index = 0; index < n - 3; index += 7) indices.push(index);
    indices.push(n - 1);
  } else {
    const steps = maxTicks - 1;
    for (let i = 0; i <= steps; i++) {
      const idx = Math.round((i * (n - 1)) / steps);
      if (indices[indices.length - 1] !== idx) indices.push(idx);
    }
  }
  return indices.map((index) => ({ index, label: formatTick(buckets[index]) }));
}

const MAX_CAPPED_BARS = 3;
const OUTLIER_GAP_RATIO = 3.5;
/** Tallest uncapped bar fills 80% of the chart, leaving clear headroom below capped bars. */
const ORDINARY_HEADROOM = 0.8;

export type ScaledBar = {
  value: number;
  /** True linear fraction in [0, 1] relative to `cap` (`1` when capped, `0` when non-positive). */
  ratio: number;
  capped: boolean;
};

export type ChartScale = {
  max: number;
  cap: number;
  capped: boolean;
  cappedIndices: number[];
  bars: ScaledBar[];
};

/**
 * Scales chart values linearly, capping at most 3 extreme outliers so ordinary days use most
 * of the chart height while staying strictly proportional.
 */
export function chartScale(values: number[]): ChartScale {
  const clean = values.map((value) => (Number.isFinite(value) && value > 0 ? value : 0));
  const max = clean.reduce((hi, value) => (value > hi ? value : hi), 0);
  if (max <= 0) {
    return {
      max: 0,
      cap: 0,
      capped: false,
      cappedIndices: [],
      bars: clean.map((value) => ({ value, ratio: 0, capped: false })),
    };
  }

  const positive = clean.filter((value) => value > 0).sort((a, b) => a - b);
  const count = positive.length;
  const maxOutliers = count <= 1 ? 0 : count === 2 ? 1 : Math.min(MAX_CAPPED_BARS, Math.floor((count - 1) / 2));

  let outlierCount = 0;
  // Scan ascending so we pick the first large gap that leaves at most `maxOutliers` bars above it.
  for (let k = maxOutliers; k >= 1; k--) {
    const ordinaryMax = positive[count - k - 1];
    const outlierMin = positive[count - k];
    if (outlierMin / ordinaryMax >= OUTLIER_GAP_RATIO) {
      outlierCount = k;
      break;
    }
  }

  if (outlierCount === 0) {
    return {
      max,
      cap: max,
      capped: false,
      cappedIndices: [],
      bars: clean.map((value) => ({ value, ratio: value > 0 ? value / max : 0, capped: false })),
    };
  }

  const ordinaryMax = positive[count - outlierCount - 1];
  const outlierMin = positive[count - outlierCount];
  const cap = Math.min(ordinaryMax / ORDINARY_HEADROOM, (ordinaryMax + outlierMin) / 2);
  const cappedIndices: number[] = [];
  const bars = clean.map((value, index) => {
    if (value <= 0) return { value: 0, ratio: 0, capped: false };
    if (value >= outlierMin) {
      cappedIndices.push(index);
      return { value, ratio: 1, capped: true };
    }
    return { value, ratio: value / cap, capped: false };
  });

  return { max, cap, capped: true, cappedIndices, bars };
}

/** Converts a scaled bar to dp height, keeping tiny positive days visible yet smaller than larger days. */
export function scaledBarHeight(bar: ScaledBar, plotHeight: number): number {
  if (plotHeight <= 0 || bar.value <= 0) return 2;
  if (bar.capped) return plotHeight;
  return Math.max(3, Math.round(bar.ratio * plotHeight));
}

function compactUnit(value: number, divisor: number, decimalLimit: number, unit: string): string {
  const scaled = value < decimalLimit ? Math.round((value / divisor) * 10) / 10 : Math.round(value / divisor);
  const text = Number.isInteger(scaled) ? String(scaled) : scaled.toFixed(1).replace(/\.0$/, '');
  return `${text}${unit}`;
}

/** Short rupee form for capped chart labels, e.g. `₹850`, `₹4.5K`, `₹42K`, `₹1.5L`, `₹1.2Cr`. */
export function formatCompactCurrency(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs < 995) return formatCurrency(Math.round(value));
  if (abs < 99_500) return `${sign}₹${compactUnit(abs, 1_000, 9_950, 'K')}`;
  if (abs < 9_950_000) return `${sign}₹${compactUnit(abs, 100_000, 995_000, 'L')}`;
  return `${sign}₹${compactUnit(abs, 10_000_000, 99_500_000, 'Cr')}`;
}

export type CapLabelInput = {
  index: number;
  label: string;
  center: number;
  width: number;
};

export type PlacedCapLabel = {
  index: number;
  label: string;
  left: number;
  width: number;
};

/** Places at most 3 capped-bar labels inside [0, totalWidth] without overlapping each other or the edges. */
export function placeCapLabels(
  items: CapLabelInput[],
  totalWidth: number,
  gap = 4,
): PlacedCapLabel[] {
  if (!items.length || totalWidth <= 0) return [];
  const sorted = [...items].sort((a, b) => a.center - b.center);
  const placed = sorted.map((item) => {
    const width = Math.min(item.width, totalWidth);
    const left = Math.max(0, Math.min(totalWidth - width, item.center - width / 2));
    return { index: item.index, label: item.label, left, width };
  });

  for (let i = 1; i < placed.length; i++) {
    const minLeft = placed[i - 1].left + placed[i - 1].width + gap;
    if (placed[i].left < minLeft) placed[i].left = minLeft;
  }

  const last = placed[placed.length - 1];
  if (last.left + last.width > totalWidth) {
    last.left = Math.max(0, totalWidth - last.width);
    for (let i = placed.length - 2; i >= 0; i--) {
      const maxLeft = placed[i + 1].left - placed[i].width - gap;
      if (placed[i].left > maxLeft) placed[i].left = Math.max(0, maxLeft);
    }
  }

  return placed;
}

export type CategoryComparisonState =
  | { status: 'none' }
  | { status: 'ready' }
  | {
      status: 'unfiled';
      target: 'current' | 'previous';
      unfiledCount: number;
      totalCount: number;
      message: string;
      actionLabel: string;
    };

function unfiledShare(rows: CategorySpend[]) {
  let totalCount = 0;
  let totalSpend = 0;
  let unfiledCount = 0;
  let unfiledSpend = 0;
  for (const row of rows) {
    totalCount += row.transactionCount;
    totalSpend += row.totalSpend;
    if (row.category === 'Uncategorized') {
      unfiledCount += row.transactionCount;
      unfiledSpend += row.totalSpend;
    }
  }
  const overCount = totalCount > 0 && unfiledCount * 10 > totalCount;
  const overSpend = totalSpend > 0 && Math.round(unfiledSpend * 100) * 10 > Math.round(totalSpend * 100);
  return { totalCount, totalSpend, unfiledCount, unfiledSpend, overCount, overSpend, blocked: overCount || overSpend };
}

function unfiledComparisonMessage(
  share: ReturnType<typeof unfiledShare>,
  periodQualifier?: string,
): string {
  const scope = periodQualifier ? ` in ${periodQualifier}` : '';
  if (share.overCount) {
    if (share.unfiledCount === 1 && share.totalCount === 1) {
      return `1 payment${scope} is still to file, so categories can’t be compared yet.`;
    }
    const verb = share.unfiledCount === 1 ? 'is' : 'are';
    return `${share.unfiledCount} of ${share.totalCount} payments${scope} ${verb} still to file, so categories can’t be compared yet.`;
  }
  return `${formatCurrency(share.unfiledSpend)} of ${formatCurrency(share.totalSpend)}${scope} is still to file, so categories can’t be compared yet.`;
}

/**
 * Withholds per-category differences when more than 10% of payments or of money in either period
 * is still to file, returning one quiet prompt pointing to the unfiled period instead.
 */
export function categoryComparisonState({
  current,
  previous,
  previousLabel,
}: {
  current?: CategorySpend[];
  previous?: CategorySpend[];
  previousLabel: string;
}): CategoryComparisonState {
  if (!current?.length || !previous?.length) return { status: 'none' };

  const currentShare = unfiledShare(current);
  if (currentShare.blocked) {
    return {
      status: 'unfiled',
      target: 'current',
      unfiledCount: currentShare.unfiledCount,
      totalCount: currentShare.totalCount,
      message: unfiledComparisonMessage(currentShare),
      actionLabel: currentShare.unfiledCount === 1 ? 'File it' : 'File them',
    };
  }

  const previousShare = unfiledShare(previous);
  if (previousShare.blocked) {
    return {
      status: 'unfiled',
      target: 'previous',
      unfiledCount: previousShare.unfiledCount,
      totalCount: previousShare.totalCount,
      message: unfiledComparisonMessage(previousShare, previousLabel),
      actionLabel: previousShare.unfiledCount === 1 ? 'File it' : 'File them',
    };
  }

  return { status: 'ready' };
}
