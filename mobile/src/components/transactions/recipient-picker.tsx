import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import type { Credentials } from '../../lib/api/client';
import { createRecipient, fetchRecipients } from '../../lib/api/recipients';
import { fetchRecentTransactions } from '../../lib/api/transactions';
import { recentPayees, type Payee } from '../../lib/expense-defaults';
import { queryKeys } from '../../lib/query-keys';
import { colors } from '../../theme';
import { SearchField } from '../search-field';
import { Sheet } from '../sheet';
import { Button, Group, InlineError, ListRow, Skeleton, type } from '../ui';
import { errorMessage } from './shared';

export type SelectedRecipient = Payee;

const PAGE = 30;
const RECENT = 6;

/** The latest payments, for recent payees and the defaults of a new expense. */
export function useRecentPayments(c: Credentials) {
  return useQuery({
    queryKey: [...queryKeys.transactions(c.apiUrl), 'recent-recipients'],
    queryFn: ({ signal }) => fetchRecentTransactions(c, 50, signal),
  });
}

/** Search, pick, or add someone. The sheet closes before the pick is applied. */
export function RecipientPicker({
  credentials: c,
  title = 'Recipient',
  createLater = false,
  autoFocus = false,
  initialSearch = '',
  onSelect,
  onClose,
}: {
  credentials: Credentials;
  title?: string;
  /** Hands a new name back with an empty `uuid` instead of adding it, for a form that may be discarded. */
  createLater?: boolean;
  autoFocus?: boolean;
  initialSearch?: string;
  onSelect: (recipient: SelectedRecipient) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState(initialSearch);
  const [debounced, setDebounced] = useState(initialSearch.trim());
  const [open, setOpen] = useState(true);
  const picked = useRef<SelectedRecipient | null>(null);
  const client = useQueryClient();
  const name = search.trim();
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(name), 200);
    return () => clearTimeout(timer);
  }, [name]);
  const query = useInfiniteQuery({
    queryKey: [...queryKeys.recipients(c.apiUrl, { q: debounced, size: PAGE }), 'picker'],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => fetchRecipients(c, { q: debounced, page: pageParam, size: PAGE }, signal),
    getNextPageParam: (page) => (page.hasNext ? page.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
  const recentPayments = useRecentPayments(c);
  const create = useMutation({
    mutationFn: (displayName: string) => createRecipient(c, displayName),
    onSuccess: (recipient) => {
      void client.invalidateQueries({ queryKey: queryKeys.recipients(c.apiUrl) });
      select(recipient);
    },
  });
  function select(recipient: SelectedRecipient) {
    picked.current = { uuid: recipient.uuid, displayName: recipient.displayName };
    setOpen(false);
  }

  const needle = name.toLocaleLowerCase();
  const matches = (item: Payee) => item.displayName.toLocaleLowerCase().includes(needle);
  const recent = recentPayees(recentPayments.data ?? [], name ? Infinity : RECENT).filter(matches).slice(0, RECENT);
  const recentIds = new Set(recent.map((item) => item.uuid));
  // Until the server answers for this text, narrow the rows already here so typing feels instant.
  const settled = name === debounced && !query.isPlaceholderData;
  const everyone = (query.data?.pages.flatMap((page) => page.recipients) ?? []).filter(
    (item) => !recentIds.has(item.uuid) && (settled || matches(item)),
  );
  const known = [...recent, ...everyone].some((item) => item.displayName.toLocaleLowerCase() === needle);
  const busy = create.isPending || !open;
  return (
    <Sheet
      open={open}
      title={title}
      onClose={() => {
        if (picked.current) onSelect(picked.current);
        onClose();
      }}
    >
      <SearchField
        inSheet
        label="Search or add a name"
        placeholder="Search or add a name"
        value={search}
        onChangeText={(text) => {
          setSearch(text);
          if (create.isError) create.reset();
        }}
        autoFocus={autoFocus}
        autoCapitalize="words"
        autoCorrect={false}
      />
      <BottomSheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list}>
        {name && !known ? (
          <Group>
            <ListRow
              leading={<Plus size={22} color={colors.primaryInk} />}
              title={create.isPending ? 'Adding…' : `Add “${name}”`}
              titleColor={colors.primaryInk}
              disabled={busy}
              onPress={() => (createLater ? select({ uuid: '', displayName: name }) : create.mutate(name))}
            />
          </Group>
        ) : null}
        {create.isError ? (
          <Text accessibilityRole="alert" style={type.error}>
            {errorMessage(create.error)}
          </Text>
        ) : null}
        {recent.length ? (
          <View style={styles.section}>
            <Text style={type.label}>Recent</Text>
            <Group>
              {recent.map((item) => (
                <ListRow key={item.uuid} title={item.displayName} disabled={busy} onPress={() => select(item)} />
              ))}
            </Group>
          </View>
        ) : null}
        {everyone.length ? (
          <View style={styles.section}>
            {recent.length ? <Text style={type.label}>Everyone else</Text> : null}
            <Group>
              {everyone.map((item) => (
                <ListRow
                  key={item.uuid}
                  title={item.displayName}
                  subtitle={
                    item.transactionCount
                      ? `${item.transactionCount} ${item.transactionCount === 1 ? 'payment' : 'payments'}`
                      : 'No payments yet'
                  }
                  disabled={busy}
                  onPress={() => select(item)}
                />
              ))}
            </Group>
          </View>
        ) : null}
        {query.isPending ? <Skeleton height={186} /> : null}
        {query.isError ? (
          <InlineError
            message={errorMessage(query.error)}
            onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}
          />
        ) : null}
        {settled && query.isSuccess && !recent.length && !everyone.length ? (
          <Text style={type.muted}>
            {name ? `Nobody matches “${name}” yet.` : 'Nobody here yet. Type a name to add someone.'}
          </Text>
        ) : null}
        {settled && query.hasNextPage && !query.isError ? (
          <Button
            label={query.isFetchingNextPage ? 'Loading…' : 'Show more'}
            variant="secondary"
            compact
            disabled={query.isFetching}
            onPress={() => void query.fetchNextPage()}
          />
        ) : null}
      </BottomSheetScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: 16, paddingBottom: 24 },
  section: { gap: 6 },
});
