import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ReceiptText, Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '../../components/empty-state';
import { ImportNotice } from '../../components/overview/import-notice';
import { PaceChart } from '../../components/overview/pace-chart';
import { ReviewCard } from '../../components/overview/review-card';
import { TopCategories } from '../../components/overview/top-categories';
import { TabScreen } from '../../components/screen';
import { useToast } from '../../components/toast-host';
import { TransactionRow } from '../../components/transaction-row';
import { useFiling } from '../../components/transactions/actions';
import { useTransactionOptions } from '../../components/transactions/shared';
import { Button, Group, HeaderIconButton, InlineError, MARK_INSET, SectionHeader, Skeleton, TextLink, type } from '../../components/ui';
import {
  fetchCategorySpending,
  fetchRecentTransactions,
  fetchSummary,
  type Credentials,
} from '../../lib/api';
import { fetchPeriodSpending } from '../../lib/api/dashboard';
import { useCredentials } from '../../lib/credentials';
import { formatCurrency, getMonthToDate } from '../../lib/format';
import { onboarding } from '../../lib/onboarding';
import { collapseOverviewErrors, reviewSplit } from '../../lib/overview';
import { monthPace } from '../../lib/pace';
import { queryKeys } from '../../lib/query-keys';
import { useSmsIngestion } from '../../lib/sms-ingestion';
import { dateRange, istDateKey, monthPeriod } from '../../lib/transaction-dates';
import { colors, fonts, space } from '../../theme';

const RECENT = 5;
const openPayment = ({ uuid }: { uuid: string }) =>
  router.push({ pathname: '/transactions/[id]', params: { id: uuid } });

export default function OverviewScreen() {
  const { state } = useCredentials();
  if (state.status === 'ready') return <Overview credentials={state.credentials} />;
  return (
    <TabScreen title="Overview">
      {state.status === 'missing' ? (
        <View style={styles.signIn}>
          <Text style={type.body}>Sign in to see where your month stands.</Text>
          <Button label="Sign in" onPress={() => router.navigate('/settings')} />
        </View>
      ) : null}
    </TabScreen>
  );
}

function Overview({ credentials: c }: { credentials: Credentials }) {
  // Recomputed on each refresh so the month rolls over while the app stays open.
  const [now, setNow] = useState(() => new Date());
  const month = useMemo(() => getMonthToDate(now), [now]);
  const period = useMemo(() => monthPeriod(0, now), [now]);
  const before = useMemo(() => monthPeriod(-1, now), [now]);
  const toDate = { startDate: month.startDate, endDate: month.endDate };
  const beforeToDate = { startDate: month.previousStartDate, endDate: month.previousEndDate };
  const beforeWhole = dateRange(before.startDate, before.endDate)!;

  const summary = useQuery({
    queryKey: queryKeys.summary(c.apiUrl, toDate),
    queryFn: ({ signal }) => fetchSummary(c, toDate, signal),
  });
  const previous = useQuery({
    queryKey: queryKeys.summary(c.apiUrl, beforeToDate),
    queryFn: ({ signal }) => fetchSummary(c, beforeToDate, signal),
  });
  const allTime = useQuery({
    queryKey: queryKeys.summary(c.apiUrl),
    queryFn: ({ signal }) => fetchSummary(c, undefined, signal),
  });
  const daily = useQuery({
    queryKey: queryKeys.periodSpending(c.apiUrl, toDate, 'day'),
    queryFn: ({ signal }) => fetchPeriodSpending(c, toDate, 'day', signal),
  });
  const dailyBefore = useQuery({
    queryKey: queryKeys.periodSpending(c.apiUrl, beforeWhole, 'day'),
    queryFn: ({ signal }) => fetchPeriodSpending(c, beforeWhole, 'day', signal),
  });
  const categories = useQuery({
    queryKey: queryKeys.categorySpending(c.apiUrl, toDate),
    queryFn: ({ signal }) => fetchCategorySpending(c, toDate, signal),
  });
  const recentFilters = { page: 1, size: RECENT, sortBy: 'timestamp', sortOrder: 'desc' } as const;
  const recent = useQuery({
    queryKey: queryKeys.transactions(c.apiUrl, recentFilters),
    queryFn: ({ signal }) => fetchRecentTransactions(c, RECENT, signal),
  });
  const toFile = allTime.data?.uncategorizedCount ?? 0;
  const split = reviewSplit(
    {
      count: allTime.data?.uncategorizedCount,
      isPending: allTime.isPending,
      isFetching: allTime.isFetching,
      isError: allTime.isError,
    },
    {
      count: summary.data?.uncategorizedCount,
      isPending: summary.isPending,
      isFetching: summary.isFetching,
      isError: summary.isError,
    },
  );
  const options = useTransactionOptions(c);
  const filing = useFiling(c, options.categories.data ?? []);

  const pace = useMemo(
    () =>
      daily.data
        ? monthPace(
            { ...period, today: istDateKey(now), spending: daily.data },
            { ...before, spending: dailyBefore.data ?? [] },
          )
        : null,
    [daily.data, dailyBefore.data, period, before, now],
  );
  const [refreshing, setRefreshing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const allQueries = [
    summary,
    previous,
    allTime,
    daily,
    dailyBefore,
    categories,
    recent,
    options.categories,
    options.accounts,
  ];
  async function refresh() {
    setRefreshing(true);
    setNow(new Date());
    await Promise.allSettled(allQueries.map((query) => query.refetch()));
    setRefreshing(false);
  }
  async function retryFailed() {
    const failed = allQueries.filter((query) => query.isError);
    if (!failed.length) return;
    setRetrying(true);
    try {
      await Promise.allSettled(failed.map((query) => query.refetch()));
    } finally {
      setRetrying(false);
    }
  }

  const errors = collapseOverviewErrors(
    {
      summary: summary.isError ? summary.error : null,
      categories: categories.isError ? categories.error : null,
      recent: recent.isError ? recent.error : null,
    },
    [previous, allTime, daily, dailyBefore, options.categories, options.accounts].map((query) =>
      query.isError ? query.error : null,
    ),
  );
  const previousMonth = new Date(`${before.startDate}T00:00:00Z`).getUTCMonth();
  const fresh = summary.data?.transactionCount === 0;
  const brandNew = allTime.data?.transactionCount === 0;
  const sorted = categories.data?.some((row) => row.category !== 'Uncategorized');
  return (
    <TabScreen
      title={month.monthName}
      actions={
        <>
          <Text style={type.muted}>
            {month.daysLeft === 0 ? 'Last day' : `${month.daysLeft} ${month.daysLeft === 1 ? 'day' : 'days'} left`}
          </Text>
          <HeaderIconButton
            icon={Search}
            label="Search payments"
            onPress={() => router.push({ pathname: '/payments', params: { search: '1' } })}
          />
        </>
      }
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} colors={[colors.foreground]} />
      }
    >
      <ImportNotice apiUrl={c.apiUrl} />
      {errors.banner ? (
        <InlineError
          message={errors.banner}
          actionLabel={retrying ? 'Trying again…' : 'Try again'}
          disabled={retrying}
          onRetry={() => void retryFailed()}
          style={styles.banner}
        />
      ) : null}
      {summary.data ? (
        <View>
          {errors.sections.summary ? (
            <InlineError
              message={errors.sections.summary}
              onRetry={() => void summary.refetch()}
              style={styles.banner}
            />
          ) : null}
          {fresh ? (
            <FreshMonth apiUrl={c.apiUrl} brandNew={brandNew} />
          ) : (
            <View>
              <Text
                style={type.hero}
                numberOfLines={1}
                adjustsFontSizeToFit
                accessibilityLabel={`${formatCurrency(summary.data.totalSpend)} spent in ${month.monthName}`}
              >
                {formatCurrency(summary.data.totalSpend)}
              </Text>
              <Comparison current={summary.data.totalSpend} previous={previous.data?.totalSpend} />
              {pace ? (
                <PaceChart
                  pace={pace}
                  month={month.monthName}
                  previousMonth={MONTHS[previousMonth]}
                  onPress={() => router.navigate('/(tabs)/insights')}
                />
              ) : daily.isPending ? (
                <Skeleton height={128} />
              ) : null}
            </View>
          )}
        </View>
      ) : summary.isPending ? (
        <Skeleton height={200} />
      ) : errors.sections.summary ? (
        <InlineError message={errors.sections.summary} onRetry={() => void summary.refetch()} />
      ) : null}

      {toFile > 0 ? (
        <View style={styles.section}>
          <ReviewCard count={toFile} detail={split} />
        </View>
      ) : null}

      {errors.sections.categories || (categories.data && sorted) ? (
        <View style={styles.section}>
          {errors.sections.categories ? (
            <InlineError
              message={errors.sections.categories}
              onRetry={() => void categories.refetch()}
              style={categories.data && sorted ? styles.sectionError : undefined}
            />
          ) : null}
          {categories.data && sorted ? (
            <>
              <SectionHeader
                title="Where it went"
                right={<TextLink label="Insights" onPress={() => router.navigate('/(tabs)/insights')} />}
              />
              <TopCategories spending={categories.data} period={period} />
            </>
          ) : null}
        </View>
      ) : null}

      {recent.data?.length || errors.sections.recent ? (
        <View style={styles.section}>
          {errors.sections.recent ? (
            <InlineError
              message={errors.sections.recent}
              onRetry={() => void recent.refetch()}
              style={recent.data?.length ? styles.sectionError : undefined}
            />
          ) : null}
          {recent.data?.length ? (
            <>
              <SectionHeader
                title="Latest payments"
                right={<TextLink label="See all" onPress={() => router.navigate('/(tabs)/transactions')} />}
              />
              <Group inset={MARK_INSET}>
                {recent.data.map((txn) => (
                  <TransactionRow
                    key={txn.uuid}
                    transaction={txn}
                    onPress={openPayment}
                    onFile={filing.choose}
                    disabled={filing.busy || !options.categories.data}
                  />
                ))}
              </Group>
            </>
          ) : null}
        </View>
      ) : recent.isPending ? (
        <Skeleton height={RECENT * 62} style={styles.section} />
      ) : null}
      {filing.sheets}
    </TabScreen>
  );
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function Comparison({ current, previous }: { current: number; previous: number | undefined }) {
  if (previous === undefined || previous <= 0) return null;
  const difference = Math.round(current - previous);
  if (!difference) return <Text style={styles.comparison}>The same as this time last month</Text>;
  return (
    <Text style={styles.comparison}>
      <Text style={[styles.difference, difference < 0 && { color: colors.primaryInk }]}>
        {formatCurrency(Math.abs(difference))} {difference > 0 ? 'more' : 'less'}
      </Text>{' '}
      than this time last month
    </Text>
  );
}

function FreshMonth({ apiUrl, brandNew }: { apiUrl: string; brandNew: boolean }) {
  const sms = useSmsIngestion();
  const toast = useToast();
  const importing = sms.enabled && !sms.authError;
  return (
    <EmptyState
      icon={ReceiptText}
      title={brandNew ? 'Your ledger is ready' : 'A fresh month'}
      message={
        importing
          ? 'New bank payments show up here by themselves. Tap + to add one yourself.'
          : 'Tap + to add your first expense, or let bank SMS do it for you.'
      }
      action={
        importing
          ? undefined
          : {
              label: 'Set up bank SMS',
              onPress: () =>
                // The same reset as Run setup again in More.
                void onboarding
                  .clear(apiUrl)
                  .then(() => router.push('/onboarding'))
                  .catch(() => toast({ message: 'Setup did not open. Try again.' })),
            }
      }
    />
  );
}

const styles = StyleSheet.create({
  signIn: { gap: 16, paddingTop: 8 },
  banner: { marginBottom: 16 },
  section: { marginTop: space.section },
  sectionError: { marginBottom: 12 },
  comparison: { ...type.body, color: colors.mutedForeground },
  difference: { fontFamily: fonts.bold, color: colors.foreground, fontVariant: ['tabular-nums'] },
});
