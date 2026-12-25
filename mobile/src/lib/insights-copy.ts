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

function previousPeriodPhrase(period: InsightPeriod, previousDays: DayRange, currentDays: DayRange): string {
  if (period === 'last-3-months') return 'the 3 months before';
  if (period === 'last-6-months') return 'the 6 months before';
  if (period === 'last-12-months') return 'the 12 months before';
  return formatComparisonRange(previousDays, currentDays);
}

/** Neutral one-sentence comparison for the Insights hero. More spending is never red. */
export function buildComparisonCopy({
  total,
  previousTotal,
  period,
  currentDays,
  previousDays,
}: {
  total: number;
  previousTotal: number;
  period: InsightPeriod;
  currentDays: DayRange;
  previousDays: DayRange;
}): ComparisonCopy {
  const target = previousPeriodPhrase(period, previousDays, currentDays);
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
  const pct = Math.round((Math.abs(diff) / previousTotal) * 100);
  // Show rupee difference when percentage would round to 0% or blow past 999%.
  const magnitude = pct >= 1 && pct <= 999 ? `${pct}%` : formatCurrency(Math.abs(diff));
  return {
    lead: `${magnitude} ${word}`,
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
