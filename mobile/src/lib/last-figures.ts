import type { UseQueryResult } from '@tanstack/react-query';
import type { CategorySpend, DashboardSummary, PeriodSpend, Transaction } from './api';
import { clockTime } from './clock';
import { reviewCounts, type ReviewCounts } from './overview';
import { dayLabel, isDateKey, istDateKey, istDateTime } from './transaction-dates';
import { createWriteQueue } from './write-queue';

const KEY = 'trackcrow.lastFigures';
const WRITE_INTERVAL = 5_000;
export const RECENT = 5;

type Payment = Pick<Transaction, 'uuid' | 'recipientDisplayName' | 'amount' | 'timestamp' | 'type' | 'category' | 'subcategory'>;
type Figures = {
  summary: DashboardSummary;
  previous: DashboardSummary;
  allTime: DashboardSummary;
  daily: PeriodSpend[];
  dailyBefore: PeriodSpend[];
  categories: CategorySpend[];
  recent: Payment[];
};
type Queries = {
  [K in keyof Figures]: Pick<
    UseQueryResult<Figures[K]>, 'data' | 'dataUpdatedAt' | 'isSuccess' | 'fetchStatus' | 'isFetching' | 'isError' | 'isPending'
  >;
};
type Snapshot = Figures & { version: string; month: string; savedAt: number };
type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

export function updatedLabel(savedAt: number, now: Date) {
  const [day, time] = istDateTime(new Date(savedAt).toISOString()).split(' ');
  const [hours, minutes] = time.split(':').map(Number);
  const clock = clockTime(hours, minutes);
  if (day === istDateKey(now)) return `Updated ${clock}`;
  if (day === istDateKey(new Date(now.getTime() - 86_400_000))) return `Updated yesterday, ${clock}`;
  return `Updated ${dayLabel(day).slice(0, -5)}`;
}

/** The prior month's review total and recent payments still apply, but none of its breakdown does. */
export function overviewFigures(queries: Queries, snapshot: Snapshot | null, now: Date, shown: ReviewCounts | null) {
  const month = snapshot?.month === istDateKey(now).slice(0, 7) ? snapshot : null;
  const { allTime, summary } = queries;
  // Keep the saved pair together while the two live queries arrive separately.
  const counts = snapshot && (!allTime.data || (!summary.data && month))
    ? reviewCounts(shown, { count: snapshot.allTime.uncategorizedCount }, { count: month?.summary.uncategorizedCount })
    : reviewCounts(
        shown,
        { ...allTime, count: allTime.data?.uncategorizedCount },
        { ...summary, count: summary.data?.uncategorizedCount },
      );
  const usingSaved = snapshot && (
    !queries.allTime.data || !queries.recent.data ||
    (month && (!queries.summary.data || !queries.previous.data || !queries.daily.data ||
      !queries.dailyBefore.data || !queries.categories.data))
  );
  return {
    summary: queries.summary.data ?? month?.summary,
    previous: queries.previous.data ?? month?.previous,
    daily: queries.daily.data ?? month?.daily,
    dailyBefore: queries.dailyBefore.data ?? month?.dailyBefore,
    categories: queries.categories.data ?? month?.categories,
    recent: queries.recent.data ?? snapshot?.recent,
    brandNew: (queries.allTime.data ?? month?.allTime)?.transactionCount === 0,
    counts,
    updated: usingSaved ? updatedLabel(snapshot.savedAt, now) : null,
  };
}

function summaryFields({ totalSpend, transactionCount, categorizedCount, uncategorizedCount, averageSpend }: DashboardSummary) {
  return { totalSpend, transactionCount, categorizedCount, uncategorizedCount, averageSpend };
}
function dailyFields({ period, totalSpend, transactionCount }: PeriodSpend) {
  return { period, totalSpend, transactionCount };
}

// Project every response, including nested rows. The API can return more than its mobile types declare.
function completeSnapshot(queries: Queries, day: string, version: string, lastSaved: number): Snapshot | null {
  const results = Object.values(queries);
  if (results.some((q) => !q.isSuccess || q.fetchStatus !== 'idle' || !q.data || q.dataUpdatedAt <= lastSaved))
    return null;
  const times = results.map((q) => q.dataUpdatedAt);
  const savedAt = Math.max(...times);
  if (istDateKey(new Date(Math.min(...times))) !== day || istDateKey(new Date(savedAt)) !== day) return null;
  return {
    version,
    savedAt,
    month: day.slice(0, 7),
    summary: summaryFields(queries.summary.data!),
    previous: summaryFields(queries.previous.data!),
    allTime: summaryFields(queries.allTime.data!),
    daily: queries.daily.data!.map(dailyFields),
    dailyBefore: queries.dailyBefore.data!.map(dailyFields),
    categories: queries.categories.data!.map(({ category, totalSpend, transactionCount }) => ({
      category, totalSpend, transactionCount,
    })),
    recent: queries.recent.data!.slice(0, RECENT).map(
      ({ uuid, amount, type, timestamp, recipientDisplayName, category, subcategory }) =>
        ({ uuid, amount, type, timestamp, recipientDisplayName, category, subcategory }),
    ),
  };
}

function decode(raw: string, version: string): Snapshot | null {
  try {
    const value: Snapshot = JSON.parse(raw);
    const nullableText = (text: unknown) => text === null || typeof text === 'string';
    const spending = (row: CategorySpend | PeriodSpend) =>
      Number.isFinite(row.totalSpend) && Number.isInteger(row.transactionCount);
    if (
      value.version !== version || !Number.isFinite(value.savedAt) ||
      value.month !== istDateKey(new Date(value.savedAt)).slice(0, 7) ||
      ![value.summary, value.previous, value.allTime].every((row) =>
        Object.values(summaryFields(row)).every(Number.isFinite)) ||
      ![value.daily, value.dailyBefore].every((rows) =>
        Array.isArray(rows) && rows.every((row) => spending(row) && isDateKey(row.period))) ||
      !Array.isArray(value.categories) || !value.categories.every((row) => spending(row) && typeof row.category === 'string') ||
      !Array.isArray(value.recent) || value.recent.length > RECENT ||
      !value.recent.every((row) => typeof row.uuid === 'string' && typeof row.recipientDisplayName === 'string' &&
        Number.isFinite(row.amount) && typeof row.timestamp === 'string' && Number.isFinite(Date.parse(row.timestamp)) &&
        typeof row.type === 'string' && nullableText(row.category) && nullableText(row.subcategory))
    ) return null;
    return value;
  } catch {
    return null;
  }
}

export function createLastFigures(storage: Storage, version: string) {
  const queue = createWriteQueue();
  let generation = 0;
  let snapshot: Snapshot | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastWrite = 0;

  function session() {
    const owner = generation;
    function persist() {
      timer = undefined;
      if (owner !== generation || !snapshot) return;
      lastWrite = Date.now();
      const data = JSON.stringify(snapshot);
      return queue.write(KEY, () => storage.setItem(KEY, data)).catch(() => undefined);
    }
    return {
      generation: owner,
      get snapshot() {
        return owner === generation ? snapshot : null;
      },
      save(queries: Queries, day: string) {
        if (owner !== generation) return;
        const next = completeSnapshot(queries, day, version, snapshot?.savedAt ?? 0);
        if (!next) return;
        snapshot = next;
        if (timer) return;
        const wait = lastWrite + WRITE_INTERVAL - Date.now();
        if (wait <= 0) return persist();
        timer = setTimeout(persist, wait);
      },
    };
  }

  return {
    session,
    async load() {
      const owner = generation;
      await queue.write(KEY, async () => {
        const raw = await storage.getItem(KEY);
        if (owner !== generation || raw === null) return;
        snapshot = decode(raw, version);
        if (!snapshot) await storage.removeItem(KEY);
      }).catch(() => undefined);
    },
    clear() {
      // Invalidate mounted screens immediately. Delete after even a native write already in progress.
      generation++;
      snapshot = null;
      clearTimeout(timer);
      timer = undefined;
      lastWrite = 0;
      return queue.write(KEY, () => storage.removeItem(KEY));
    },
  };
}

export type FigureSession = ReturnType<ReturnType<typeof createLastFigures>['session']>;
