import type { PeriodSpend } from './api/dashboard';

export type Pace = {
  /** Running totals from day 1 to today. */
  current: number[];
  /** Running totals for every day of last month. */
  previous: number[];
  /** Days on the horizontal axis, so both months share one scale. */
  days: number;
  max: number;
};

function runningTotals(spending: PeriodSpend[], startDate: string, days: number) {
  const byDay = new Map(spending.map((entry) => [entry.period, entry.totalSpend]));
  const month = startDate.slice(0, 8);
  let total = 0;
  return Array.from({ length: days }, (_, index) => {
    total += byDay.get(`${month}${String(index + 1).padStart(2, '0')}`) ?? 0;
    return total;
  });
}

/** How this month is adding up, day by day, next to the whole of last month. Dates are IST `YYYY-MM-DD`. */
export function monthPace(
  current: { startDate: string; endDate: string; today: string; spending: PeriodSpend[] },
  previous: { startDate: string; endDate: string; spending: PeriodSpend[] },
): Pace {
  const dayOf = (key: string) => Number(key.slice(8));
  const now = runningTotals(current.spending, current.startDate, dayOf(current.today));
  const before = runningTotals(previous.spending, previous.startDate, dayOf(previous.endDate));
  return {
    current: now,
    previous: before,
    days: Math.max(dayOf(current.endDate), before.length),
    max: Math.max(now.at(-1) ?? 0, before.at(-1) ?? 0),
  };
}

/** Points for a line over `days` columns, from the left edge on day 1 to the right edge on the last. */
export function pacePoints(totals: number[], { days, max }: Pick<Pace, 'days' | 'max'>, width: number, height: number) {
  return totals.map((total, index) => ({
    x: days > 1 ? (index / (days - 1)) * width : 0,
    y: max > 0 ? height - (total / max) * height : height,
  }));
}
