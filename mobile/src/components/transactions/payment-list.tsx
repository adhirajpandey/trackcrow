import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight, ReceiptText, Search, SearchX, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChoiceChip } from '../choice-chip';
import { EmptyState } from '../empty-state';
import { OfflineLine } from '../offline-line';
import { StackScreen, TabScreen } from '../screen';
import { SearchField } from '../search-field';
import { SelectSheet } from '../select-sheet';
import { TransactionRow } from '../transaction-row';
import { useFiling } from './actions';
import { addActions } from './add-actions';
import { FilterSheet } from './filter-sheet';
import { PeriodRangeSheet } from './period-range-sheet';
import {
  TransactionSession,
  errorMessage,
  useReviewCount,
  useTransactionOptions,
} from './shared';
import { HeaderIconButton, InlineError, ListRow, MARK_INSET, Skeleton, type } from '../ui';
import type { Credentials } from '../../lib/api/client';
import { fetchSummary } from '../../lib/api/dashboard';
import { fetchTransactions, type Transaction, type TransactionFilters } from '../../lib/api/transactions';
import { formatCount, formatCurrency } from '../../lib/format';
import { formatShortRange } from '../../lib/insights-copy';
import { useCredentials } from '../../lib/credentials';
import { updatedLabel } from '../../lib/last-figures';
import { queryKeys } from '../../lib/query-keys';
import { useSmsIngestion } from '../../lib/sms-ingestion';
import { dateRange, dayHeading, monthPeriod } from '../../lib/transaction-dates';
import { ledgerItems, type LedgerItem } from '../../lib/transaction-days';
import { decodeFilters, encodeFilters } from '../../lib/transaction-filters';
import { colors, radii, space } from '../../theme';

/**
 * The total is the first row, not the list's header. FlashList only learns a header's height when it scrolls, so
 * after a new search it pinned the first day on top of itself.
 */
type Row = { kind: 'total'; key: 'total' } | LedgerItem;
const TOTAL: Row = { kind: 'total', key: 'total' };
const PAGE = 50;
const sorts = [
  { value: 'timestamp-desc', label: 'Newest first', chip: 'Newest' },
  { value: 'timestamp-asc', label: 'Oldest first', chip: 'Oldest' },
  { value: 'amount-desc', label: 'Largest first', chip: 'Largest' },
  { value: 'amount-asc', label: 'Smallest first', chip: 'Smallest' },
];
const openPayment = ({ uuid }: { uuid: string }) =>
  router.push({ pathname: '/transactions/[id]', params: { id: uuid } });

/**
 * The filterable list of payments. The tab shows it plain; drill-downs from Insights or a recipient push it as
 * a page of its own, so Back returns to where the person was. Both read their filters from the route.
 */
export function PaymentList({ page = false }: { page?: boolean }) {
  return (
    <TransactionSession>
      {(credentials) => <Payments credentials={credentials} page={page} />}
    </TransactionSession>
  );
}

/** The plain list, newest first: the only one kept for next time. */
const isPlain = ({ sortBy, sortOrder, ...narrowing }: TransactionFilters) =>
  sortBy !== 'amount' && sortOrder !== 'asc' && Object.keys(narrowing).length === 0;

function categoryLabel({ category = [], subcategory = [], classificationSource = [] }: TransactionFilters) {
  const named = category.filter((name) => name !== 'Uncategorized');
  if (subcategory.length === 1) return subcategory[0];
  if (named.length === 1 && category.length === 1) return named[0];
  const count = named.length + subcategory.length + classificationSource.length;
  return count ? `${count} filters` : 'Category';
}

function Payments({ credentials: c, page }: { credentials: Credentials; page: boolean }) {
  const params = useLocalSearchParams();
  const serialized = JSON.stringify(decodeFilters(params));
  // Stable filters keep debounce, memoized grouping, and query keys independent of renders.
  const filters: TransactionFilters = useMemo(() => JSON.parse(serialized), [serialized]);
  const routeQuery = filters.q ?? '';
  const [searchDraft, setSearchDraft] = useState(() => ({ routeQuery, value: routeQuery }));
  if (searchDraft.routeQuery !== routeQuery) setSearchDraft({ routeQuery, value: routeQuery });
  const search = searchDraft.value;
  const [searching, setSearching] = useState(params.search === '1');
  const [sheet, setSheet] = useState<'period' | 'dates' | 'filter' | 'sort' | null>(null);
  const [now, setNow] = useState(() => new Date());
  const toFile = useReviewCount();
  const options = useTransactionOptions(c);
  const filing = useFiling(c, options.categories.data ?? []);

  useEffect(() => {
    if (search.trim() === routeQuery) return;
    const timer = setTimeout(() => router.setParams(encodeFilters({ ...filters, q: search.trim() })), 300);
    return () => clearTimeout(timer);
  }, [search, routeQuery, filters]);
  const query = useInfiniteQuery({
    queryKey: [...queryKeys.transactions(c.apiUrl, { ...filters, size: PAGE }), 'infinite'],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => fetchTransactions(c, { ...filters, page: pageParam, size: PAGE }, signal),
    getNextPageParam: (last) => (last.hasNext ? last.page + 1 : undefined),
  });
  const byDay = filters.sortBy !== 'amount';
  const session = useCredentials().state;
  const kept = session.status === 'ready' && isPlain(filters) ? session.payments : null;
  // Last time's list stands in until this one arrives, so the tab still opens without internet.
  const saved = query.data ? null : (kept?.snapshot ?? null);
  useEffect(() => {
    const first = query.data?.pages[0];
    if (first) void kept?.save(first.transactions, first.total, query.dataUpdatedAt);
  }, [kept, query.data, query.dataUpdatedAt]);
  const items = useMemo(() => {
    // Saved rows hold only what a row shows. They can be opened, but not filed.
    const rows = ledgerItems(query.data?.pages.flatMap((page) => page.transactions) ?? (saved?.payments as Transaction[] | undefined) ?? [], {
      byDay,
      hasMore: saved ? saved.total > saved.payments.length : query.hasNextPage,
    });
    return rows.length ? [TOTAL, ...rows] : [];
  }, [query.data, saved, query.hasNextPage, byDay]);
  const stickyHeaderIndices = useMemo(
    () => items.flatMap((item, index) => (item.kind === 'day' ? [index] : [])),
    [items],
  );

  const onlyToFile = filters.category?.length === 1 && filters.category[0] === 'Uncategorized';
  const hasFilters = Boolean(
    filters.category?.length ||
      filters.subcategory?.length ||
      filters.classificationSource?.length ||
      filters.recipientUuid,
  );
  const narrowed = hasFilters || Boolean(filters.q);
  // The server can add up a period, but not a filtered list. A sum only shows when it is the whole truth.
  const range = filters.startDate && filters.endDate ? dateRange(filters.startDate, filters.endDate) : null;
  const summary = useQuery({
    queryKey: queryKeys.summary(c.apiUrl, range ?? undefined),
    queryFn: ({ signal }) => fetchSummary(c, range ?? undefined, signal),
    enabled: !narrowed,
  });
  const count = query.data?.pages[0]?.total ?? saved?.total;
  const loadedSum = items.reduce((sum, item) => (item.kind === 'transaction' ? sum + item.transaction.amount : sum), 0);
  const sum = narrowed ? (query.data && !query.hasNextPage ? loadedSum : undefined) : summary.data?.totalSpend;

  // Without the newest payments, say so above the list. A page that fails further down says so there.
  const refreshFailed = query.isError && !query.isFetchNextPageError;
  const rowState = useMemo(
    () => [filing.busy, sum, count, onlyToFile, saved, refreshFailed, query.isFetching],
    [filing.busy, sum, count, onlyToFile, saved, refreshFailed, query.isFetching],
  );

  const periods = [0, -1, -2].map((offset) => monthPeriod(offset, now));
  const activePeriod = periods.find(
    (period) => filters.startDate === period.startDate && filters.endDate === period.endDate,
  );
  const periodLabel =
    activePeriod?.label ??
    (range ? formatShortRange({ startDate: filters.startDate!, endDate: filters.endDate! }) : 'All time');
  const sort = sorts.find(({ value }) => value === `${filters.sortBy}-${filters.sortOrder}`) ?? sorts[0];
  const recipientName = items.find((item) => item.kind === 'transaction')?.transaction.recipientDisplayName;
  const filterLabel = categoryLabel(filters);
  // The count covers every payment, so it only shows while the list does too.
  const toFileLabel = toFile && !range && !filters.recipientUuid && !filters.q ? `To file ${toFile}` : 'To file';

  function apply(next: TransactionFilters) {
    router.setParams(encodeFilters(next));
    setSheet(null);
  }
  function closeSearch() {
    setSearching(false);
    setSearchDraft({ routeQuery: '', value: '' });
    if (routeQuery) router.setParams(encodeFilters({ ...filters, q: '' }));
  }
  const showSearch = searching || Boolean(routeQuery);

  const Screen = page ? StackScreen : TabScreen;

  return (
    <Screen
      title="Transactions"
      scroll={false}
      actions={
        <HeaderIconButton
          icon={showSearch ? X : Search}
          label={showSearch ? 'Close search' : 'Search payments'}
          onPress={() => (showSearch ? closeSearch() : setSearching(true))}
        />
      }
    >
      {showSearch ? (
        <View style={styles.search}>
          <SearchField
            autoFocus={searching}
            label="Search payments"
            placeholder="Name, note or reference"
            value={search}
            onChangeText={(value) => setSearchDraft({ routeQuery, value })}
            autoCapitalize="none"
            returnKeyType="search"
          />
        </View>
      ) : null}
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.chips}
        >
          <ChoiceChip
            role="button"
            menu
            label={periodLabel}
            accessibilityLabel={`Period, ${periodLabel}`}
            selected={Boolean(range)}
            onPress={() => setSheet('period')}
          />
          {filters.recipientUuid ? (
            <ChoiceChip
              role="button"
              clears
              selected
              label={recipientName ?? 'One recipient'}
              accessibilityLabel={`Only ${recipientName ?? 'one recipient'}. Tap to show everyone`}
              onPress={() => apply({ ...filters, recipientUuid: undefined })}
            />
          ) : null}
          {toFile || onlyToFile ? (
            <ChoiceChip
              role="button"
              tone="review"
              clears={onlyToFile}
              label={toFileLabel}
              accessibilityLabel={`${toFileLabel}${onlyToFile ? ', showing only these. Tap to show all' : ''}`}
              selected={onlyToFile}
              onPress={() =>
                apply({ ...filters, category: onlyToFile ? undefined : ['Uncategorized'], subcategory: undefined })
              }
            />
          ) : null}
          <ChoiceChip
            role="button"
            menu
            label={filterLabel}
            accessibilityLabel={`Filter, ${filterLabel}`}
            selected={filterLabel !== 'Category'}
            onPress={() => setSheet('filter')}
          />
          <ChoiceChip
            role="button"
            menu
            label={sort.chip}
            accessibilityLabel={`Sort, ${sort.label}`}
            selected={sort !== sorts[0]}
            onPress={() => setSheet('sort')}
          />
        </ScrollView>
      </View>
      <FlashList
        // A new search or filter is a new list, from the top. Scrolling the old one there leaves gaps.
        key={serialized}
        data={items}
        extraData={rowState}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.kind}
        stickyHeaderIndices={stickyHeaderIndices}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={({ item }) =>
          item.kind === 'total' ? (
            <View style={styles.header}>
              {!refreshFailed ? null : saved ? (
                <OfflineLine
                  updated={updatedLabel(saved.savedAt, now)}
                  retrying={query.isFetching}
                  onRetry={() => void query.refetch()}
                />
              ) : (
                <InlineError message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
              )}
              <View accessible style={styles.total}>
                <Text style={type.name}>
                  {sum === undefined ? `${formatCount(count ?? 0)} ${count === 1 ? 'payment' : 'payments'}` : formatCurrency(sum)}
                </Text>
                {sum === undefined ? null : (
                  <Text style={type.muted}>
                    {formatCount(count ?? 0)} {count === 1 ? 'payment' : 'payments'}
                  </Text>
                )}
                {saved && !refreshFailed ? <Text style={type.muted}>{updatedLabel(saved.savedAt, now)}</Text> : null}
              </View>
              {onlyToFile ? (
                <View style={styles.review}>
                  <ListRow
                    title="File them one by one"
                    subtitle="Usually one tap each"
                    trailing={<ChevronRight size={22} color={colors.reviewInk} />}
                    onPress={() =>
                      router.push({
                        pathname: '/review',
                        params: range ? { startDate: filters.startDate!, endDate: filters.endDate! } : {},
                      })
                    }
                  />
                </View>
              ) : null}
            </View>
          ) : item.kind === 'day' ? (
            <View style={styles.day}>
              <Text accessibilityRole="header" style={type.strong}>
                {dayHeading(item.day, now)}
              </Text>
              {item.total === null ? null : <Text style={[type.muted, styles.tabular]}>{formatCurrency(item.total)}</Text>}
            </View>
          ) : (
            <View style={[styles.row, item.first && styles.firstRow, item.last && styles.lastRow]}>
              {item.first ? null : <View style={styles.hairline} />}
              <TransactionRow
                transaction={item.transaction}
                meta={byDay ? 'category' : 'time'}
                onPress={openPayment}
                onFile={filing.choose}
                disabled={filing.busy || Boolean(saved) || !options.categories.data}
              />
            </View>
          )
        }
        refreshing={query.isRefetching && !query.isFetchingNextPage}
        onRefresh={() => {
          setNow(new Date());
          void query.refetch();
          if (!narrowed) void summary.refetch();
        }}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage();
        }}
        onEndReachedThreshold={0.6}
        ListEmptyComponent={
          query.isPending ? (
            <Skeleton height={320} style={styles.skeleton} />
          ) : query.isError ? null : (
            <NoPayments
              filtered={narrowed || Boolean(range)}
              onlySearch={Boolean(filters.q) && !hasFilters && !range}
              onlyToFile={onlyToFile}
              onClearSearch={() => {
                setSearchDraft({ routeQuery: '', value: '' });
                apply({ ...filters, q: '' });
              }}
              onClear={() => {
                setSearching(false);
                setSearchDraft({ routeQuery: '', value: '' });
                apply({ sortBy: filters.sortBy, sortOrder: filters.sortOrder });
              }}
            />
          )
        }
        ListFooterComponent={
          query.isError && !(refreshFailed && items.length) ? (
            <View style={styles.footer}>
              <InlineError
                message={errorMessage(query.error)}
                onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}
              />
            </View>
          ) : query.isFetchingNextPage ? (
            <ActivityIndicator accessibilityLabel="Loading more" color={colors.foreground} style={styles.footer} />
          ) : null
        }
      />
      {sheet === 'filter' ? (
        <FilterSheet
          filters={filters}
          categories={options.categories.data ?? []}
          onApply={apply}
          onClose={() => setSheet(null)}
        />
      ) : null}
      <SelectSheet
        open={sheet === 'period'}
        title="Show payments from"
        options={[
          { value: 'all', label: 'All time' },
          ...periods.map((period) => ({ value: period.startDate, label: period.label })),
          { value: 'custom', label: 'Choose dates' },
        ]}
        selected={activePeriod?.startDate ?? (range ? 'custom' : 'all')}
        onClose={() => setSheet(null)}
        onSelect={(value) => {
          const period = periods.find((item) => item.startDate === value);
          if (value === 'custom') setSheet('dates');
          else apply({ ...filters, startDate: period?.startDate, endDate: period?.endDate });
        }}
      />
      <SelectSheet
        open={sheet === 'sort'}
        title="Sort payments"
        options={sorts}
        selected={sort.value}
        onClose={() => setSheet(null)}
        onSelect={(value) => {
          const [sortBy, sortOrder] = value.split('-') as ['timestamp' | 'amount', 'asc' | 'desc'];
          apply({ ...filters, sortBy, sortOrder });
        }}
      />
      {sheet === 'dates' ? (
        <PeriodRangeSheet
          startDate={filters.startDate ?? periods[0].startDate}
          endDate={filters.endDate ?? periods[0].endDate}
          onApply={(startDate, endDate) => apply({ ...filters, startDate, endDate })}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {filing.sheets}
    </Screen>
  );
}

function NoPayments({
  filtered,
  onlySearch,
  onlyToFile,
  onClearSearch,
  onClear,
}: {
  filtered: boolean;
  onlySearch: boolean;
  onlyToFile: boolean;
  onClearSearch: () => void;
  onClear: () => void;
}) {
  const sms = useSmsIngestion();
  if (onlyToFile)
    return (
      <EmptyState
        icon={ReceiptText}
        title="Nothing to file"
        message="Every payment here has a category."
        action={{ label: 'Show all payments', onPress: onClear }}
      />
    );
  if (onlySearch)
    return (
      <EmptyState
        icon={SearchX}
        title="No payments match"
        message="Try another name or note."
        action={{ label: 'Clear search', onPress: onClearSearch }}
      />
    );
  if (filtered)
    return (
      <EmptyState
        icon={SearchX}
        title="No payments match"
        message="Try another word, period or category."
        action={{ label: 'Clear filters', onPress: onClear }}
      />
    );
  const importing = sms.enabled && !sms.authError;
  return (
    <EmptyState
      icon={ReceiptText}
      title="No payments yet"
      message={
        importing
          ? 'Payments from your bank SMS, and ones you add, will appear here.'
          : 'Payments you paste or add will appear here.'
      }
      {...addActions(false)}
    />
  );
}

const styles = StyleSheet.create({
  search: { paddingHorizontal: space.screen, paddingTop: 4 },
  chips: { gap: 8, paddingHorizontal: space.screen, paddingVertical: 8 },
  list: { paddingBottom: 32 },
  header: { paddingHorizontal: space.screen, paddingTop: 8, paddingBottom: 4, gap: 12 },
  total: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  review: { borderRadius: radii.lg, overflow: 'hidden', backgroundColor: colors.uncategorized },
  day: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: space.screen,
    paddingTop: 14,
    paddingBottom: 8,
    backgroundColor: colors.background,
  },
  tabular: { fontVariant: ['tabular-nums'] },
  row: { marginHorizontal: space.screen, overflow: 'hidden', backgroundColor: colors.card },
  firstRow: { borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg },
  lastRow: { borderBottomLeftRadius: radii.lg, borderBottomRightRadius: radii.lg, marginBottom: 6 },
  hairline: { height: 1, marginLeft: MARK_INSET, backgroundColor: colors.line },
  skeleton: { marginHorizontal: space.screen, marginTop: 16 },
  footer: { marginHorizontal: space.screen, marginVertical: 16 },
});
