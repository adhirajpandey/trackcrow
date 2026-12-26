import { ApiError, formatApiError, isNetworkError, isTimeoutError } from './api/client';

export type CollapsedErrors<K extends string = string> = {
  banner: string | null;
  sections: Partial<Record<K, string>>;
  collapsedSections: K[];
};

type ErrorGroup = {
  kind: 'offline' | 'shared';
  key: string;
  message: string;
};

function classifyError(error: unknown): ErrorGroup | null {
  if (isNetworkError(error)) {
    return { kind: 'offline', key: 'network', message: formatApiError(error) };
  }
  if (isTimeoutError(error)) {
    return { kind: 'shared', key: 'timeout', message: formatApiError(error) };
  }
  if (error instanceof ApiError && error.status !== null) {
    if (error.status === 401 || error.status === 403 || error.status === 429) {
      return { kind: 'shared', key: `status:${error.status}`, message: formatApiError(error) };
    }
    if (error.status >= 500) {
      const bucket = error.status === 503 ? 503 : 500;
      return { kind: 'shared', key: `status:${bucket}`, message: formatApiError(error) };
    }
  }
  return null;
}

/**
 * Collapses repeated connection or server-outage errors across Overview sections into one banner.
 * Offline errors always collapse into the banner; timeouts and shared status errors collapse when
 * two or more sections hit the same failure, so a single section keeps its own message.
 */
export function collapseOverviewErrors<K extends string>(
  sectionErrors: Partial<Record<K, unknown>>,
  backgroundErrors: readonly unknown[] = [],
): CollapsedErrors<K> {
  const entries = (Object.entries(sectionErrors) as [K, unknown][]).filter(([, error]) => error != null);
  const classified = entries.map(([section, error]) => ({
    section,
    error,
    group: classifyError(error),
  }));

  const counts = new Map<string, { group: ErrorGroup; count: number }>();
  for (const item of classified) {
    if (!item.group) continue;
    const existing = counts.get(item.group.key);
    if (existing) existing.count += 1;
    else counts.set(item.group.key, { group: item.group, count: 1 });
  }

  let winner: ErrorGroup | null = null;
  const offline = counts.get('network');
  if (offline) {
    winner = offline.group;
  } else {
    let bestCount = 1;
    for (const { group, count } of counts.values()) {
      if (count > bestCount) {
        bestCount = count;
        winner = group;
      }
    }
  }

  const sections: Partial<Record<K, string>> = {};
  const collapsedSections: K[] = [];
  for (const { section, error, group } of classified) {
    if (winner && group?.key === winner.key) {
      collapsedSections.push(section);
    } else {
      sections[section] = formatApiError(error);
    }
  }

  let banner = winner?.message ?? null;
  if (!banner) {
    const backgroundOffline = backgroundErrors.find(isNetworkError);
    if (backgroundOffline) banner = formatApiError(backgroundOffline);
  }

  return { banner, sections, collapsedSections };
}

export type SummaryCountState = {
  count: number | undefined;
  isPending?: boolean;
  isFetching?: boolean;
  isError?: boolean;
};
/** `month` is missing until this month's own figure has loaded. */
export type ReviewCounts = { total: number; month?: number };

/**
 * The to-file counts the review card shows. The all-time and monthly figures load separately, so while
 * one is newer than the other the card keeps the last pair that belonged together. That way it never
 * shows a wrong split, and never blinks on a refresh.
 */
export function reviewCounts(
  shown: ReviewCounts | null,
  allTime: SummaryCountState,
  thisMonth: SummaryCountState,
): ReviewCounts | null {
  const { count: total } = allTime;
  if (total === undefined) return shown;
  const outOfStep =
    Boolean(allTime.isFetching) !== Boolean(thisMonth.isFetching) ||
    Boolean(allTime.isError) !== Boolean(thisMonth.isError);
  const month = thisMonth.isPending ? undefined : thisMonth.count;
  if (month !== undefined && outOfStep && shown?.month !== undefined) return shown;
  const next = month === undefined || outOfStep || month > total ? undefined : month;
  return shown?.total === total && shown.month === next ? shown : { total, month: next };
}

export function reviewSplit({ total, month }: ReviewCounts): string | null {
  if (month === undefined || total <= 0) return null;
  if (month === total) return 'All from this month';
  if (month === 0) return 'All from earlier months';
  return `${month} this month, ${total - month} earlier`;
}
