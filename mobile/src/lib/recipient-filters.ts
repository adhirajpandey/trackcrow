import type { RecipientFilters } from './api/recipients';

export type RecipientBounds = {
  minTransactionCount: string;
  maxTransactionCount: string;
  minTotalAmount: string;
  maxTotalAmount: string;
};
export const emptyRecipientBounds: RecipientBounds = {
  minTransactionCount: '', maxTransactionCount: '', minTotalAmount: '', maxTotalAmount: '',
};
export function parseRecipientBounds(draft: RecipientBounds): {
  filters: RecipientFilters; error?: string;
} {
  const filters: RecipientFilters = {};
  for (const key of Object.keys(draft) as (keyof RecipientBounds)[]) {
    const text = draft[key].trim();
    if (!text) continue;
    const value = Number(text);
    if (!/^\d+(\.\d+)?$/.test(text) || !Number.isFinite(value) || value < 0 ||
        (key.includes('Count') && !Number.isSafeInteger(value))) {
      return { filters: {}, error: 'Enter non-negative amounts and whole payment counts.' };
    }
    filters[key] = value;
  }
  if ((filters.minTransactionCount ?? 0) > (filters.maxTransactionCount ?? Infinity) ||
      (filters.minTotalAmount ?? 0) > (filters.maxTotalAmount ?? Infinity)) {
    return { filters: {}, error: 'Each maximum must be at least its minimum.' };
  }
  return { filters };
}

export type RecipientListOptions = {
  bounds: RecipientBounds;
  sortBy: NonNullable<RecipientFilters['sortBy']>;
  sortOrder: 'asc' | 'desc';
};

export const defaultRecipientOptions: RecipientListOptions = {
  bounds: emptyRecipientBounds,
  sortBy: 'transactionCount',
  sortOrder: 'desc',
};

export function recipientListFilters({ bounds, sortBy, sortOrder }: RecipientListOptions, search: string) {
  const q = search.trim();
  const { filters } = parseRecipientBounds(bounds);
  const filtered = Object.keys(filters).length > 0 ||
    sortBy !== defaultRecipientOptions.sortBy || sortOrder !== defaultRecipientOptions.sortOrder;

  // Only browsing implies a minimum. A maximum of zero explicitly asks for unpaid recipients.
  if (!q && filters.minTransactionCount === undefined && filters.maxTransactionCount !== 0) {
    filters.minTransactionCount = 1;
  }
  return { filters: { q, sortBy, sortOrder, ...filters }, filtered };
}
