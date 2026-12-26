import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { SearchX, SlidersHorizontal, UsersRound } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '../../components/empty-state';
import { RecipientFilterSheet } from '../../components/recipients/filter-sheet';
import { StackScreen } from '../../components/screen';
import { SearchField } from '../../components/search-field';
import { TransactionSession, errorMessage } from '../../components/transactions/shared';
import { Button, HeaderIconButton, InlineError, ListRow, Skeleton, type } from '../../components/ui';
import type { Credentials } from '../../lib/api/client';
import { fetchRecipients, type Recipient } from '../../lib/api/recipients';
import { formatCount, formatCurrency } from '../../lib/format';
import { paymentCountLabel } from '../../lib/insights-copy';
import { queryKeys } from '../../lib/query-keys';
import { defaultRecipientOptions, recipientListFilters } from '../../lib/recipient-filters';
import { colors, radii, space } from '../../theme';

export default function RecipientsScreen() {
  return <TransactionSession>{(c) => <Recipients credentials={c} />}</TransactionSession>;
}

function Recipients({ credentials: c }: { credentials: Credentials }) {
  const [search, setSearch] = useState('');
  const [q, setQuery] = useState('');
  const [options, setOptions] = useState(defaultRecipientOptions);
  const [filterOpen, setFilterOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const { filters: criteria, filtered } = recipientListFilters(options, q);
  const filters = { ...criteria, size: 30 };

  const query = useInfiniteQuery({
    queryKey: queryKeys.recipients(c.apiUrl, filters),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => fetchRecipients(c, { ...filters, page: pageParam }, signal),
    getNextPageParam: (page) => (page.hasNext ? page.page + 1 : undefined),
  });

  const recipients = query.data?.pages.flatMap((page) => page.recipients) ?? [];
  const total = query.data?.pages[0]?.total;
  const hasActiveFilters = filtered || Boolean(q);

  function clearFilters() {
    setSearch('');
    setQuery('');
    setOptions(defaultRecipientOptions);
  }

  return (
    <StackScreen
      title="Recipients"
      scroll={false}
      fallback="/(tabs)/more"
      actions={
        <HeaderIconButton
          icon={SlidersHorizontal}
          label={filtered ? 'Filter recipients, active' : 'Filter recipients'}
          active={filtered}
          onPress={() => setFilterOpen(true)}
        />
      }
    >
      <FlashList
        key={JSON.stringify(filters)}
        data={recipients}
        keyExtractor={(item) => item.uuid}
        keyboardShouldPersistTaps="handled"
        refreshing={query.isRefetching && !query.isFetchingNextPage}
        onRefresh={() => void query.refetch()}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View style={styles.header}>
            <SearchField
              label="Search recipients"
              placeholder="Name, alias or note"
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
            />
            {total !== undefined && total > 0 ? (
              <Text style={type.muted}>
                {formatCount(total)} {total === 1 ? 'recipient' : 'recipients'}
              </Text>
            ) : null}
            {query.isPending ? <Skeleton height={300} /> : null}
          </View>
        }
        renderItem={({ item, index }) => (
          <RecipientRow
            recipient={item}
            first={index === 0}
            last={index === recipients.length - 1}
          />
        )}
        ListEmptyComponent={
          query.isSuccess ? (
            <View style={styles.padded}>
              <EmptyState
                icon={hasActiveFilters ? SearchX : UsersRound}
                title={hasActiveFilters ? 'No matching recipients' : 'No recipients yet'}
                message={
                  filtered
                    ? 'Try another search or clear your filters.'
                    : hasActiveFilters
                      ? 'Try another name, alias or note.'
                      : 'People and shops appear here once you add an expense.'
                }
                action={
                  hasActiveFilters
                    ? { label: filtered ? 'Clear filters' : 'Clear search', onPress: clearFilters }
                    : {
                        label: 'Add an expense',
                        variant: 'primary',
                        onPress: () => router.push('/transactions/new'),
                      }
                }
              />
            </View>
          ) : null
        }
        ListFooterComponent={
          <View style={styles.footer}>
            {query.isError ? (
              <InlineError
                message={errorMessage(query.error)}
                onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}
              />
            ) : null}
            {query.hasNextPage ? (
              <Button
                label={query.isFetchingNextPage ? 'Loading…' : 'Load more recipients'}
                variant="secondary"
                disabled={query.isFetching}
                onPress={() => void query.fetchNextPage()}
              />
            ) : null}
          </View>
        }
      />
      {filterOpen ? (
        <RecipientFilterSheet
          value={options}
          onApply={(next) => {
            setOptions(next);
            setFilterOpen(false);
          }}
          onClose={() => setFilterOpen(false)}
        />
      ) : null}
    </StackScreen>
  );
}

function RecipientRow({
  recipient: item,
  first,
  last,
}: {
  recipient: Recipient;
  first: boolean;
  last: boolean;
}) {
  const count = paymentCountLabel(item.transactionCount);
  return (
    <View style={[styles.rowCard, first && styles.rowFirst, last && styles.rowLast]}>
      {!first ? <View style={styles.hairline} /> : null}
      <ListRow
        title={item.displayName}
        subtitle={count}
        value={formatCurrency(item.totalAmount)}
        accessibilityLabel={`${item.displayName}, ${count}, ${formatCurrency(item.totalAmount)} total paid`}
        onPress={() => router.push({ pathname: '/recipients/[id]', params: { id: item.uuid } })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.screen, paddingTop: 4, paddingBottom: 14, gap: 12 },
  padded: { paddingHorizontal: space.screen },
  footer: { paddingHorizontal: space.screen, paddingTop: 14, paddingBottom: 32, gap: 12 },
  rowCard: { marginHorizontal: space.screen, backgroundColor: colors.card, overflow: 'hidden' },
  rowFirst: { borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg },
  rowLast: { borderBottomLeftRadius: radii.lg, borderBottomRightRadius: radii.lg },
  hairline: { height: 1, marginLeft: 16, backgroundColor: colors.line },
});
