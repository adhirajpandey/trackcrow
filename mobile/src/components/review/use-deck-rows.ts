import { useCallback, useEffect, useRef, useState } from 'react';
import type { Credentials } from '../../lib/api/client';
import { fetchTransactions, type Transaction } from '../../lib/api/transactions';
import { LARGEST, startsWithLargest } from '../../lib/review-deck';

const PAGE = 100;

/**
 * A snapshot of the payments to file. It is held locally instead of in the query cache, because
 * filing changes what the server returns and a refetch would pull cards away mid-review.
 */
export function useDeckRows(c: Credentials, startDate?: string, endDate?: string) {
  const [rows, setRows] = useState<Transaction[]>([]);
  const [largest, setLargest] = useState<Transaction[]>([]);
  const initialized = useRef(false);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<unknown>(null);
  const request = useRef<AbortController | null>(null);

  const read = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const filters = { category: ['Uncategorized'], startDate, endDate, sortOrder: 'desc' as const };
      // Asked for together with the first page, so the first card doesn't wait for two trips.
      const top = initialized.current
        ? null
        : fetchTransactions(c, { ...filters, sortBy: 'amount', size: LARGEST, page: 1 }, controller.signal).catch(() => null);
      for (let page = 1; ; page++) {
        const result = await fetchTransactions(
          c,
          { ...filters, sortBy: 'timestamp', size: PAGE, page },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        // Pick the first five before revealing any card. Retries and end-of-deck reads keep this snapshot.
        if (!initialized.current) {
          const extra = startsWithLargest(result.total) ? await top : null;
          if (controller.signal.aborted) return;
          if (extra) setLargest(extra.transactions.filter((row) => !row.categoryUuid));
          initialized.current = true;
        }
        if (page === 1) setTotal((current) => Math.max(current, result.total));
        setRows((current) => {
          const known = new Set(current.map((row) => row.uuid));
          return [...current, ...result.transactions.filter((row) => !row.categoryUuid && !known.has(row.uuid))];
        });
        setStatus('ready');
        if (!result.hasNext) return;
      }
    } catch (failure) {
      if (controller.signal.aborted) return;
      setError(failure);
      // Cards already on hand stay usable; the missing pages load when the pile runs out.
      setStatus((current) => (current === 'ready' ? current : 'error'));
    }
  }, [c, startDate, endDate]);

  useEffect(() => {
    // Every state change in here waits for a response first.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void read();
    return () => request.current?.abort();
  }, [read]);

  const load = useCallback(() => {
    setStatus('loading');
    return read();
  }, [read]);

  /** Applies a change made on another screen. `null` means the card no longer belongs here. */
  const replace = useCallback((uuid: string, next: Transaction | null) => {
    const update = (current: Transaction[]) =>
      next ? current.map((row) => (row.uuid === uuid ? next : row)) : current.filter((row) => row.uuid !== uuid);
    setRows(update);
    setLargest(update);
    if (!next) setTotal((current) => Math.max(0, current - 1));
  }, []);

  return { rows, largest, total, status, error, load, replace };
}
