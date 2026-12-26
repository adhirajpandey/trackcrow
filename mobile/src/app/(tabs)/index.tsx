import { focusManager, useQuery } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ReceiptText, Search } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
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
  OFFLINE_MESSAGE,
  type Credentials,
} from '../../lib/api';
import { fetchPeriodSpending } from '../../lib/api/dashboard';
import { useCredentials } from '../../lib/credentials';
import { formatCurrency, getMonthToDate } from '../../lib/format';
import { overviewFigures, RECENT, type FigureSession } from '../../lib/last-figures';
import { onboarding, supportsBankSms } from '../../lib/onboarding';
import { collapseOverviewErrors, reviewSplit, type ReviewCounts } from '../../lib/overview';
import { monthPace } from '../../lib/pace';
import { queryKeys } from '../../lib/query-keys';
import { useSmsIngestion } from '../../lib/sms-ingestion';
import { dateRange, istDateKey, monthPeriod } from '../../lib/transaction-dates';
import { colors, fonts, space } from '../../theme';

const openPayment = ({ uuid }: { uuid: string }) =>
  router.push({ pathname: '/transactions/[id]', params: { id: uuid } });

export default function OverviewScreen() {
  const { state } = useCredentials();
  if (state.status === 'ready')
    return <Overview key={state.figures.generation} credentials={state.credentials} figures={state.figures} />;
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

function Overview({ credentials: c, figures }: { credentials: Credentials; figures: FigureSession }) {
  const toast = useToast();
  const [now, setNow] = useState(() => new Date());
  const today = istDateKey(now);
  useEffect(() => {
    const updateDay = () => {
      const current = new Date();
      if (istDateKey(current) !== today) setNow(current);
    };
    const timer = setTimeout(updateDay, dateRange(today, today)!.endDate.getTime() + 1 - Date.now());
    const unsubscribe = focusManager.subscribe((active) => { if (active) updateDay(); });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [today]);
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
  const queries = { summary, previous, allTime, daily, dailyBefore, categories, recent };
  const [shownCounts, setShownCounts] = useState<ReviewCounts | null>(null);
  const data = overviewFigures(queries, figures.snapshot, now, shownCounts);
  const { counts } = data;
  useEffect(() => {
    void figures.save(queries, today);
  });
  if (counts !== shownCounts) setShownCounts(counts);
  const options = useTransactionOptions(c);
  const filing = useFiling(c, options.categories.data ?? []);

  const pace = useMemo(
    () =>
      data.daily
        ? monthPace(
            { ...period, today, spending: data.daily },
            { ...before, spending: data.dailyBefore ?? [] },
          )
        : null,
    [data.daily, data.dailyBefore, period, before, today],
  );
  const [refreshing, setRefreshing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const allQueries = [...Object.values(queries), options.categories, options.accounts];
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
  const fresh = data.summary?.transactionCount === 0;
  const offline = data.updated && errors.banner === OFFLINE_MESSAGE;
  const updated = errors.banner ? null : data.updated;
  const sorted = data.categories?.some((row) => row.category !== 'Uncategorized');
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
      {offline ? (
        <View style={styles.offline}>
          <Text style={[type.muted, styles.status]}>{`Can't connect. ${data.updated}`}</Text>
          <TextLink
            label={retrying ? 'Trying again…' : 'Try again'}
            disabled={retrying}
            onPress={() => void retryFailed()}
          />
        </View>
      ) : errors.banner ? (
        <InlineError
          message={data.updated ? `${errors.banner} ${data.updated}` : errors.banner}
          actionLabel={retrying ? 'Trying again…' : 'Try again'}
          disabled={retrying}
          onRetry={() => void retryFailed()}
          style={styles.banner}
        />
      ) : updated && (!data.summary || fresh) ? (
        <Text style={type.caption}>{updated}</Text>
      ) : null}
      {data.summary ? (
        <View>
          {errors.sections.summary ? (
            <InlineError
              message={errors.sections.summary}
              onRetry={() => void summary.refetch()}
              style={styles.banner}
            />
          ) : null}
          {fresh ? (
            <FreshMonth
              apiUrl={c.apiUrl}
              brandNew={data.brandNew}
              hasReview={Boolean(counts && counts.total > 0)}
            />
          ) : (
            <View>
              <Text
                style={type.hero}
                numberOfLines={1}
                adjustsFontSizeToFit
                accessibilityLabel={`${formatCurrency(data.summary.totalSpend)} spent in ${month.monthName}`}
              >
                {formatCurrency(data.summary.totalSpend)}
              </Text>
              <Comparison current={data.summary.totalSpend} previous={data.previous?.totalSpend} />
              <View style={pace && styles.chartGap}>
                {updated ? <Text style={type.caption}>{updated}</Text> : null}
              </View>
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

      {counts && counts.total > 0 ? (
        <View style={styles.section}>
          <ReviewCard count={counts.total} detail={reviewSplit(counts)} />
        </View>
      ) : null}

      {errors.sections.categories || (data.categories && sorted) ? (
        <View style={styles.section}>
          {errors.sections.categories ? (
            <InlineError
              message={errors.sections.categories}
              onRetry={() => void categories.refetch()}
              style={data.categories && sorted ? styles.sectionError : undefined}
            />
          ) : null}
          {data.categories && sorted ? (
            <>
              <SectionHeader
                title="Where it went"
                right={<TextLink label="Insights" onPress={() => router.navigate('/(tabs)/insights')} />}
              />
              <TopCategories spending={data.categories} period={period} />
            </>
          ) : null}
        </View>
      ) : null}

      {data.recent?.length || errors.sections.recent ? (
        <View style={styles.section}>
          {errors.sections.recent ? (
            <InlineError
              message={errors.sections.recent}
              onRetry={() => void recent.refetch()}
              style={data.recent?.length ? styles.sectionError : undefined}
            />
          ) : null}
          {data.recent?.length ? (
            <>
              <SectionHeader
                title="Latest payments"
                right={<TextLink label="See all" onPress={() => router.navigate('/(tabs)/transactions')} />}
              />
              <Group inset={MARK_INSET}>
                {data.recent.map((txn) => (
                  <TransactionRow
                    key={txn.uuid}
                    transaction={txn}
                    onPress={openPayment}
                    onFile={() => {
                      const live = recent.data?.find((row) => row.uuid === txn.uuid);
                      if (live && options.categories.data) filing.choose(live);
                      else toast({ message: 'Could not file this payment. Check your connection and try again.' });
                    }}
                    disabled={filing.busy || Boolean(recent.data && options.categories.isPending)}
                  />
                ))}
              </Group>
            </>
          ) : null}
        </View>
      ) : recent.isPending && !data.recent ? (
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

const smsSupported = supportsBankSms(Constants.expoConfig?.extra);

function FreshMonth({ apiUrl, brandNew, hasReview }: { apiUrl: string; brandNew: boolean; hasReview: boolean }) {
  const sms = useSmsIngestion();
  const toast = useToast();
  const importing = smsSupported && sms.enabled && !sms.authError;
  const message = importing
    ? brandNew
      ? 'New bank payments will show up here. You can also add one yourself.'
      : 'No payments this month yet. New bank payments will show up here.'
    : smsSupported
      ? brandNew
        ? 'Add your first expense to see where your money goes, or turn on bank SMS.'
        : 'No payments this month yet. Add an expense or turn on bank SMS.'
      : brandNew
        ? 'Add your first expense to see where your money goes.'
        : 'No payments this month yet. Add one to start tracking.';
  return (
    <EmptyState
      icon={ReceiptText}
      title={brandNew ? 'Your ledger is ready' : 'A fresh month'}
      message={message}
      action={{
        label: brandNew ? 'Add your first expense' : 'Add an expense',
        variant: hasReview ? 'secondary' : 'primary',
        onPress: () => router.push('/transactions/new'),
      }}
      secondaryAction={
        importing || !smsSupported
          ? undefined
          : {
              label: 'Set up bank SMS',
              variant: 'quiet',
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
  // Use the space above the chart so the total and plot stay in place as live figures arrive.
  chartGap: { minHeight: type.caption.lineHeight },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 48 },
  status: { flex: 1 },
  section: { marginTop: space.section },
  sectionError: { marginBottom: 12 },
  comparison: { ...type.body, color: colors.mutedForeground },
  difference: { fontFamily: fonts.bold, color: colors.foreground, fontVariant: ['tabular-nums'] },
});
