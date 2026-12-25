import { categoryPath } from './category-visuals';

export type FiledPayment = {
  uuid: string;
  category: string | null;
  subcategory: string | null;
  categoryUuid: string | null;
  subcategoryUuid: string | null;
};
export type FiledPair = {
  categoryUuid: string;
  subcategoryUuid: string | null;
  category: string;
  path: string;
  count: number;
};
export type FilingHistory = { pairs: FiledPair[]; filed: number };

export const samePair = (
  a: { categoryUuid: string | null; subcategoryUuid?: string | null } | null | undefined,
  b: { categoryUuid: string | null; subcategoryUuid?: string | null } | null | undefined,
) => Boolean(a && b) && a!.categoryUuid === b!.categoryUuid && (a!.subcategoryUuid ?? null) === (b!.subcategoryUuid ?? null);

/** How a recipient's payments were filed so far, most used first. */
export function filingHistory(payments: FiledPayment[]): FilingHistory {
  const pairs = new Map<string, FiledPair>();
  let filed = 0;
  for (const row of payments) {
    if (!row.categoryUuid || !row.category) continue;
    filed++;
    const key = `${row.categoryUuid}/${row.subcategoryUuid ?? ''}`;
    const pair = pairs.get(key);
    if (pair) pair.count++;
    else
      pairs.set(key, {
        categoryUuid: row.categoryUuid,
        subcategoryUuid: row.subcategoryUuid,
        category: row.category,
        path: categoryPath(row.category, row.subcategory)!,
        count: 1,
      });
  }
  return { pairs: [...pairs.values()].sort((a, b) => b.count - a.count), filed };
}

/** The one place every earlier payment went, once there are at least two of them. */
export function settledPair({ pairs, filed }: FilingHistory): FiledPair | null {
  return pairs.length === 1 && filed >= 2 ? pairs[0] : null;
}

/** One line of context, such as "Usually Food, Lunch (5 of 6 times)". */
export function historyLine({ pairs, filed }: FilingHistory): string {
  if (!filed) return 'First payment to file for them';
  const [top] = pairs;
  if (filed === 1) return `Filed under ${top.path} once before`;
  if (pairs.length === 1) return `Filed under ${top.path} all ${filed} times before`;
  return `Usually ${top.path} (${top.count} of ${filed} times)`;
}
