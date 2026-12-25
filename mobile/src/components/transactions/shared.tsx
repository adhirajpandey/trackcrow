import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { Text } from 'react-native';
import type { ReactNode } from 'react';
import { StackScreen } from '../screen';
import { Skeleton, type } from '../ui';
import { EmptyState } from '../empty-state';
import { fetchSummary } from '../../lib/api/dashboard';
import { fetchCategories } from '../../lib/api/categories';
import { fetchAccounts } from '../../lib/api/accounts';
import type { Credentials } from '../../lib/api/client';
import { useCredentials } from '../../lib/credentials';
import { queryKeys } from '../../lib/query-keys';
export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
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
  return summary.data?.uncategorizedCount ?? 0;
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

// Interim wrappers while screens move to StackScreen.
export const contentStyle = { padding: 20, gap: 12, paddingBottom: 32 };
export function TransactionPage({ title, heading, headingAction, children, footer, fallback = '/(tabs)/transactions' }: { title: string; heading?: string; headingAction?: ReactNode; children: ReactNode; footer?: ReactNode; fallback?: Href }) {
  return (
    <StackScreen title={heading ?? title} actions={headingAction} footer={footer} fallback={fallback}>
      {children}
    </StackScreen>
  );
}
export function PageHeading({ heading }: { heading: string; onBack?: () => void }) {
  return <Text style={type.heading}>{heading}</Text>;
}
