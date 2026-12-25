import { useCallback, useEffect, useRef, useState } from 'react';
import type { Credentials } from '../../lib/api/client';
import { fetchTransactions, type Transaction } from '../../lib/api/transactions';

const PAGE = 100;

/**
 * A snapshot of the payments to file. It is held locally instead of in the query cache, because
 * filing changes what the server returns and a refetch would pull cards away mid-review.
 */
export function useDeckRows(c: Credentials, startDate?: string, endDate?: string) {
  const [rows, setRows] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<unknown>(null);
  const request = useRef<AbortController | null>(null);

  const read = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      for (let page = 1; ; page++) {
        const result = await fetchTransactions(
          c,
          { category: ['Uncategorized'], startDate, endDate, sortBy: 'timestamp', sortOrder: 'desc', size: PAGE, page },
          controller.signal,
        );
        if (controller.signal.aborted) return;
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
    setRows((current) =>
      next ? current.map((row) => (row.uuid === uuid ? next : row)) : current.filter((row) => row.uuid !== uuid),
    );
    if (!next) setTotal((current) => Math.max(0, current - 1));
  }, []);

  return { rows, total, status, error, load, replace };
}
