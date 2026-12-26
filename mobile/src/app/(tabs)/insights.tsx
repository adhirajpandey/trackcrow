import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChartNoAxesColumn } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { ChoiceChip } from '../../components/choice-chip';
import { EmptyState } from '../../components/empty-state';
import { CategoryBreakdown, SpendingChart } from '../../components/insights/charts';
import { TabScreen } from '../../components/screen';
import { useToast } from '../../components/toast-host';
import { TransactionRow } from '../../components/transaction-row';
import { PeriodRangeSheet } from '../../components/transactions/period-range-sheet';
import { TransactionSession, errorMessage } from '../../components/transactions/shared';
import { Group, InfoNote, InlineError, MARK_INSET, SectionHeader, Skeleton, TextLink, type } from '../../components/ui';
import type { Credentials } from '../../lib/api/client';
import { fetchCategorySpending, fetchPeriodSpending, fetchSummary } from '../../lib/api/dashboard';
import { fetchTransactions } from '../../lib/api/transactions';
import { formatCurrency } from '../../lib/format';
import {
  buildComparisonCopy,
  categoryComparisonState,
  formatShortRange,
  paymentCountLabel,
  previousPeriodPhrase,
} from '../../lib/insights-copy';
import {
  insightGranularity,
  insightPeriods,
  insightRange,
  previousInsightRange,
  rangeDays,
  trendBuckets,
  type DayRange,
  type InsightPeriod,
} from '../../lib/insights-ranges';
import { queryKeys } from '../../lib/query-keys';
import { readCachedSmsConfig } from '../../lib/sms-config';
import { dateRange, istDateKey } from '../../lib/transaction-dates';
import { encodeFilters } from '../../lib/transaction-filters';
import { colors, fonts, space } from '../../theme';

export default function InsightsScreen() {
  return <TransactionSession>{(credentials) => <Insights credentials={credentials} />}</TransactionSession>;
}

function Insights({ credentials: c }: { credentials: Credentials }) {
  const toast = useToast();
  const reducedMotion = useReducedMotion();
  const [period, setPeriod] = useState<InsightPeriod>('this-month');
  const [custom, setCustom] = useState<DayRange>();
  const [customOpen, setCustomOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const chipScroll = useRef<ScrollView>(null);
  const chipLayouts = useRef<Partial<Record<InsightPeriod, { x: number; width: number }>>>({});
  const [chipViewportWidth, setChipViewportWidth] = useState(0);

  const days = insightRange(period, new Date(), custom);
  const range = dateRange(days.startDate, days.endDate)!;
  const previousDays = previousInsightRange(period, days);
  const previousRange = dateRange(previousDays.startDate, previousDays.endDate)!;
  const granularity = insightGranularity(days);

  useEffect(() => {
    const layout = chipLayouts.current[period];
    if (!layout || !chipViewportWidth) return;
    const x = Math.max(0, layout.x + layout.width / 2 - chipViewportWidth / 2);
    chipScroll.current?.scrollTo({ x, animated: !reducedMotion });
  }, [period, custom, chipViewportWidth, reducedMotion]);

  const summary = useQuery({
    queryKey: queryKeys.summary(c.apiUrl, range),
    queryFn: ({ signal }) => fetchSummary(c, range, signal),
  });
  const previous = useQuery({
    queryKey: queryKeys.summary(c.apiUrl, previousRange),
    queryFn: ({ signal }) => fetchSummary(c, previousRange, signal),
  });
  const categories = useQuery({
    queryKey: queryKeys.categorySpending(c.apiUrl, range),
    queryFn: ({ signal }) => fetchCategorySpending(c, range, signal),
  });
  const previousCategories = useQuery({
    queryKey: queryKeys.categorySpending(c.apiUrl, previousRange),
    queryFn: ({ signal }) => fetchCategorySpending(c, previousRange, signal),
  });
  const trend = useQuery({
    queryKey: queryKeys.periodSpending(c.apiUrl, range, granularity),
    queryFn: ({ signal }) => fetchPeriodSpending(c, range, granularity, signal),
  });
  const filters = { ...days, size: 5, sortBy: 'amount' as const, sortOrder: 'desc' as const };
  const largest = useQuery({
    queryKey: queryKeys.transactions(c.apiUrl, filters),
    // Transactions accepts IST date keys; dashboard endpoints accept ISO timestamps.
    queryFn: ({ signal }) => fetchTransactions(c, filters, signal),
  });
  const banks = useQuery({
    queryKey: ['sms-coverage', c.apiUrl],
    queryFn: () => readCachedSmsConfig(c.apiUrl),
  });

  function openTransactions(selected = days, category?: string) {
    router.push({
      pathname: '/payments',
      params: encodeFilters({
        ...selected,
        ...(category ? { category: [category] } : {}),
        sortBy: 'amount',
        sortOrder: 'desc',
      }),
    });
  }

  async function refresh() {
    setRefreshing(true);
    try {
      await Promise.all([
        summary.refetch(),
        previous.refetch(),
        categories.refetch(),
        previousCategories.refetch(),
        trend.refetch(),
        largest.refetch(),
        banks.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }

  const total = summary.data?.totalSpend ?? 0;
  const count = summary.data?.transactionCount ?? 0;
  const emptyPeriod = summary.isSuccess && count === 0;
  // One message when nothing could load, instead of one per section.
  const unreachable = summary.isError && trend.isError && categories.isError && largest.isError;
  const previousTotal = previous.data?.totalSpend ?? 0;
  const avgPerDay = rangeDays(days) > 0 ? Math.round(total / rangeDays(days)) : 0;
  const comparison = buildComparisonCopy({
    total,
    previousTotal,
    period,
    currentDays: days,
    previousDays,
  });
  const buckets = trendBuckets(days, granularity, trend.data ?? []);
  const hasTrendSpend = Boolean(trend.data?.some((row) => row.transactionCount > 0));
  const previousLabel = previousPeriodPhrase(previousDays, days);
  const categoryComparison = categoryComparisonState({
    current: categories.data,
    previous: previousCategories.data,
    previousLabel,
  });

  return (
    <TabScreen
      title="Insights"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={styles.content}>
        <ScrollView
          ref={chipScroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsScroll}
          contentContainerStyle={styles.chipsContent}
          onLayout={(event) => setChipViewportWidth(event.nativeEvent.layout.width)}
        >
          {insightPeriods.map(([value, label]) => {
            const chipLabel = value === 'custom' && period === 'custom' && custom ? formatShortRange(days) : label;
            return (
              <View
                key={value}
                onLayout={(event) => {
                  chipLayouts.current[value] = {
                    x: event.nativeEvent.layout.x,
                    width: event.nativeEvent.layout.width,
                  };
                  if (value === period && chipViewportWidth > 0) {
                    const x = Math.max(
                      0,
                      event.nativeEvent.layout.x + event.nativeEvent.layout.width / 2 - chipViewportWidth / 2,
                    );
                    chipScroll.current?.scrollTo({ x, animated: false });
                  }
                }}
              >
                <ChoiceChip
                  label={chipLabel}
                  selected={period === value}
                  menu={value === 'custom'}
                  onPress={() => (value === 'custom' ? setCustomOpen(true) : setPeriod(value))}
                />
              </View>
            );
          })}
        </ScrollView>

        {unreachable ? (
          <InlineError message={errorMessage(summary.error)} disabled={refreshing} onRetry={() => void refresh()} />
        ) : emptyPeriod ? (
          <EmptyState
            icon={ChartNoAxesColumn}
            title="No spending in this period"
            message="Your trend, categories and largest payments will appear here once you add an expense."
            action={{
              label: 'Add an expense',
              variant: 'primary',
              onPress: () => router.push('/transactions/new'),
            }}
          />
        ) : (
          <>
            <View style={styles.hero}>
              {summary.isPending ? (
                <Skeleton height={106} />
              ) : summary.isError ? (
                <InlineError message={errorMessage(summary.error)} onRetry={() => void summary.refetch()} />
              ) : (
                <>
                  <Text
                    style={type.amount}
                    adjustsFontSizeToFit
                    numberOfLines={1}
                    accessibilityLabel={`${formatCurrency(total)} spent`}
                  >
                    {formatCurrency(total)}
                  </Text>
                  {previous.isPending ? (
                    <Skeleton height={20} style={styles.comparisonSkeleton} />
                  ) : previous.isError ? (
                    <InlineError message={errorMessage(previous.error)} onRetry={() => void previous.refetch()} />
                  ) : (
                    <Text style={type.muted}>
                      {comparison.lead ? (
                        <Text style={[styles.comparisonLead, comparison.tone === 'less' && styles.comparisonLess]}>
                          {comparison.lead}{' '}
                        </Text>
                      ) : null}
                      {comparison.rest}
                    </Text>
                  )}
                  <Text style={type.muted}>
                    {count > 0
                      ? `${paymentCountLabel(count)}, ${formatCurrency(avgPerDay)} a day`
                      : 'No payments in this period'}
                  </Text>
                </>
              )}
            </View>

            <View style={styles.section}>
              {trend.isPending ? (
                <Skeleton height={212} />
              ) : trend.isError ? (
                <InlineError message={errorMessage(trend.error)} onRetry={() => void trend.refetch()} />
              ) : hasTrendSpend ? (
                <SpendingChart
                  key={`${days.startDate}:${days.endDate}:${granularity}`}
                  buckets={buckets}
                  granularity={granularity}
                  onSelectBucket={(bucket) => openTransactions(bucket)}
                />
              ) : (
                <EmptyState
                  title="No spending yet"
                  message="The trend will appear when this period has payments."
                />
              )}
            </View>

            <View style={styles.section}>
              <View>
                <SectionHeader title="Categories" />
                {categoryComparison.status === 'ready' ? (
                  <Text style={type.muted}>Compared with {previousLabel}</Text>
                ) : categoryComparison.status === 'unfiled' ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${categoryComparison.message} Open payments to file`}
                    hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                    onPress={() =>
                      router.push({
                        pathname: '/review',
                        params: encodeFilters(categoryComparison.target === 'current' ? days : previousDays),
                      })
                    }
                    style={({ pressed }) => [styles.quietNotice, pressed && styles.pressed]}
                  >
                    <Text style={type.muted}>
                      {categoryComparison.message}{' '}
                      <Text style={styles.quietAction}>{categoryComparison.actionLabel}</Text>
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {categories.isPending ? (
                <Skeleton height={180} />
              ) : categories.isError ? (
                <InlineError message={errorMessage(categories.error)} onRetry={() => void categories.refetch()} />
              ) : categories.data?.length ? (
                <CategoryBreakdown
                  spending={categories.data}
                  previous={categoryComparison.status === 'ready' ? previousCategories.data : undefined}
                  onSelect={(category) =>
                    category === 'Uncategorized'
                      ? router.push({ pathname: '/review', params: encodeFilters(days) })
                      : openTransactions(days, category)
                  }
                />
              ) : (
                <EmptyState
                  title="No category spending"
                  message="Payments in this period will appear here."
                />
              )}
            </View>

            <View style={styles.section}>
              <SectionHeader
                title="Largest payments"
                right={largest.data?.transactions.length ? <TextLink label="See all" onPress={() => openTransactions()} /> : null}
              />
              {largest.isPending ? (
                <Skeleton height={240} />
              ) : largest.isError ? (
                <InlineError message={errorMessage(largest.error)} onRetry={() => void largest.refetch()} />
              ) : largest.data?.transactions.length ? (
                <Group inset={MARK_INSET}>
                  {largest.data.transactions.map((txn) => (
                    <TransactionRow
                      key={txn.uuid}
                      transaction={txn}
                      meta="date"
                      onPress={(item) => router.push({ pathname: '/transactions/[id]', params: { id: item.uuid } })}
                    />
                  ))}
                </Group>
              ) : (
                <EmptyState title="No payments" message="Choose another period to explore your spending." />
              )}
            </View>

            <InfoNote>Covers bank SMS from {banks.data ?? 'Kotak, HDFC'} and payments you add yourself.</InfoNote>
          </>
        )}
      </View>

      {customOpen ? (
        <PeriodRangeSheet
          startDate={days.startDate}
          endDate={days.endDate}
          onClose={() => setCustomOpen(false)}
          onApply={(startDate, endDate) => {
            setCustomOpen(false);
            if (dateRange(startDate, endDate)) {
              setCustom({ startDate, endDate });
              setPeriod('custom');
            } else if (!startDate && !endDate && largest.data?.firstTxnDate) {
              const allDays = {
                startDate: istDateKey(largest.data.firstTxnDate),
                endDate: istDateKey(new Date()),
              };
              if (dateRange(allDays.startDate, allDays.endDate)) {
                setCustom(allDays);
                setPeriod('custom');
              }
            } else {
              toast({ message: 'Choose a start and end date for Insights.' });
            }
          }}
        />
      ) : null}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.section, paddingTop: 4 },
  chipsScroll: { marginHorizontal: -space.screen },
  chipsContent: { paddingHorizontal: space.screen, gap: 8 },
  hero: { gap: 4, marginTop: -8 },
  comparisonSkeleton: { width: '70%', borderRadius: 8 },
  comparisonLead: { fontFamily: fonts.semibold, color: colors.foreground },
  comparisonLess: { color: colors.primaryInk },
  section: { gap: 12 },
  quietNotice: { minHeight: 32, justifyContent: 'center' },
  quietAction: { fontFamily: fonts.semibold, color: colors.primaryInk },
  pressed: { opacity: 0.6 },
});
