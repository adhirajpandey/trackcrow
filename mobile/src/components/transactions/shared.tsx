import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StackScreen } from '../screen';
import { Skeleton } from '../ui';
import { EmptyState } from '../empty-state';
import { fetchSummary } from '../../lib/api/dashboard';
import { fetchCategories } from '../../lib/api/categories';
import { fetchAccounts } from '../../lib/api/accounts';
import { formatApiError, type Credentials } from '../../lib/api/client';
import { useCredentials } from '../../lib/credentials';
import { queryKeys } from '../../lib/query-keys';
export function errorMessage(error: unknown, options?: { serverUrlHint?: boolean }) {
  return formatApiError(error, options);
}
/** Leaves an adding screen. After setup there is nothing behind it, so the first payment ends on Overview. */
export function leaveAdding(returnTo?: string) {
  const home = returnTo === 'overview' ? '/' : '/(tabs)/transactions';
  if (!router.canGoBack()) router.replace(home);
  else if (returnTo === 'overview') router.dismissTo(home);
  else router.back();
}

export function TransactionSession({ children }: { children: (credentials: Credentials) => ReactNode }) {
  const { state } = useCredentials();
  if (state.status === 'ready') return children(state.credentials);
  return (
    <StackScreen>
      {state.status === 'loading' ? (
        <Skeleton height={180} />
      ) : (
        <EmptyState
          title="Sign in to see this"
          message="Your payments live in your TrackCrow account."
          action={{ label: 'Sign in', onPress: () => router.navigate('/settings') }}
        />
      )}
    </StackScreen>
  );
}
/** Payments without a category, across all time. Feeds the tab badge and every way into Review. */
export function useReviewCount() {
  const { state } = useCredentials();
  const credentials = state.status === 'ready' ? state.credentials : null;
  const summary = useQuery({
    queryKey: queryKeys.summary(credentials?.apiUrl ?? ''),
    enabled: Boolean(credentials),
    queryFn: ({ signal }) => fetchSummary(credentials!, undefined, signal),
  });
  // Without internet the badge keeps the count Overview shows.
  const saved = state.status === 'ready' ? state.figures.snapshot?.allTime.uncategorizedCount : undefined;
  return summary.data?.uncategorizedCount ?? saved ?? 0;
}
export function useTransactionOptions(c: Credentials) {
  const categories = useQuery({
    queryKey: queryKeys.categories(c.apiUrl),
    queryFn: ({ signal }) => fetchCategories(c, signal),
  });
  const accounts = useQuery({
    queryKey: queryKeys.accounts(c.apiUrl),
    queryFn: ({ signal }) => fetchAccounts(c, signal),
  });
  return { categories, accounts };
}
export function useInvalidateLedger(c: Credentials) {
  const client = useQueryClient();
  return async () => {
    await Promise.all(
      [
        ['summary', c.apiUrl],
        ['category-spending', c.apiUrl],
        ['period-spending', c.apiUrl],
        ['transactions', c.apiUrl],
        ['transaction', c.apiUrl],
        ['recipients', c.apiUrl],
        ['recipient', c.apiUrl],
        ['rules', c.apiUrl],
      ].map((queryKey) => client.invalidateQueries({ queryKey })),
    );
  };
}
