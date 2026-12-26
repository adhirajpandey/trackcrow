import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery } from '@tanstack/react-query';
import { SearchX, WandSparkles } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChoiceChip } from '../../components/choice-chip';
import { EmptyState } from '../../components/empty-state';
import { useInvalidateRecipientsAndRules } from '../../components/recipients/shared';
import { openRule } from '../../components/rules/open-rule';
import { useRuleCount } from '../../components/rules/use-rule-count';
import { StackScreen } from '../../components/screen';
import { SearchField } from '../../components/search-field';
import { useToast } from '../../components/toast-host';
import { TransactionSession, errorMessage } from '../../components/transactions/shared';
import { Button, InlineError, Skeleton, Toggle, ripple, type } from '../../components/ui';
import { ApiError, type Credentials } from '../../lib/api/client';
import { fetchRules, updateRule, type Rule, type RuleFilters } from '../../lib/api/rules';
import { queryKeys } from '../../lib/query-keys';
import { distinctRuleName, ruleSentence } from '../../lib/rule-summary';
import { colors, fonts, radii, space } from '../../theme';

type Status = RuleFilters['status'];

const statusOptions: [Status, string][] = [
  [undefined, 'All'],
  ['enabled', 'On'],
  ['disabled', 'Paused'],
  ['needsRepair', 'Needs repair'],
];

export default function RulesScreen() {
  return <TransactionSession>{(c) => <Rules credentials={c} />}</TransactionSession>;
}

function Rules({ credentials: c }: { credentials: Credentials }) {
  const [search, setSearch] = useState('');
  const [q, setQuery] = useState('');
  const [status, setStatus] = useState<Status>();
  const [optimistic, setOptimistic] = useState<Record<string, boolean>>({});
  const [pendingIds, setPendingIds] = useState<Record<string, boolean>>({});
  const toast = useToast();
  const invalidate = useInvalidateRecipientsAndRules(c.apiUrl);

  const counts = {
    all: useRuleCount(c, undefined).data,
    enabled: useRuleCount(c, 'enabled').data,
    disabled: useRuleCount(c, 'disabled').data,
    needsRepair: useRuleCount(c, 'needsRepair').data,
  };

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const filters = { q, status, size: 30 };
  const query = useInfiniteQuery({
    queryKey: queryKeys.rules(c.apiUrl, filters),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => fetchRules(c, { ...filters, page: pageParam }, signal),
    getNextPageParam: (page) => (page.hasNext ? page.page + 1 : undefined),
  });

  async function handleToggle(rule: Rule) {
    if (pendingIds[rule.uuid]) return;
    const current = optimistic[rule.uuid] ?? rule.isEnabled;
    const next = !current;
    setOptimistic((prev) => ({ ...prev, [rule.uuid]: next }));
    setPendingIds((prev) => ({ ...prev, [rule.uuid]: true }));
    try {
      const result = await updateRule(c, rule.uuid, { isEnabled: next });
      await invalidate();
      toast({ message: result.isEnabled ? 'Rule turned on.' : 'Rule paused.' });
    } catch (error) {
      setOptimistic((prev) => {
        const copy = { ...prev };
        delete copy[rule.uuid];
        return copy;
      });
      if (error instanceof ApiError && error.code === 'RULE_RECIPIENT_CONFLICT') {
        openRule(rule.uuid, { enable: '1' });
        toast({ message: 'This recipient already has an active rule. Save here to replace it.' });
      } else {
        toast({ message: errorMessage(error) });
      }
    } finally {
      setPendingIds((prev) => {
        const copy = { ...prev };
        delete copy[rule.uuid];
        return copy;
      });
      setOptimistic((prev) => {
        const copy = { ...prev };
        delete copy[rule.uuid];
        return copy;
      });
    }
  }

  const visibleStatuses = statusOptions.filter(([value]) => {
    if (value === undefined || status === value) return true;
    const count = counts[value];
    return count !== undefined && count > 0;
  });

  const rules = query.data?.pages.flatMap((page) => page.rules) ?? [];
  const hasFilters = Boolean(q) || Boolean(status);

  return (
    <StackScreen
      title="Rules"
      scroll={false}
      fallback="/(tabs)/more"
      actions={
        <Button label="New rule" compact variant="quiet" onPress={() => openRule('new')} />
      }
    >
      <FlashList
        key={JSON.stringify(filters)}
        data={rules}
        keyExtractor={(item) => item.uuid}
        keyboardShouldPersistTaps="handled"
        refreshing={query.isRefetching && !query.isFetchingNextPage}
        onRefresh={() => void query.refetch()}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage();
        }}
        ListHeaderComponent={
          <View style={styles.header}>
            <SearchField
              label="Search rules"
              placeholder="Search rules"
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipsScroll}
              contentContainerStyle={styles.chipsContent}
            >
              {visibleStatuses.map(([value, label]) => {
                const count = counts[value ?? 'all'];
                const chipLabel = count !== undefined && count > 0 ? `${label} ${count}` : label;
                return (
                  <ChoiceChip
                    key={label}
                    role="tab"
                    label={chipLabel}
                    selected={status === value}
                    onPress={() => setStatus(value)}
                  />
                );
              })}
            </ScrollView>
            {query.isPending ? <Skeleton height={280} /> : null}
          </View>
        }
        renderItem={({ item, index }) => (
          <RuleRow
            rule={item}
            enabled={optimistic[item.uuid] ?? item.isEnabled}
            pending={Boolean(pendingIds[item.uuid])}
            first={index === 0}
            last={index === rules.length - 1}
            onToggle={() => void handleToggle(item)}
          />
        )}
        ListEmptyComponent={
          query.isSuccess ? (
            <View style={styles.padded}>
              <EmptyState
                icon={hasFilters ? SearchX : WandSparkles}
                title={hasFilters ? 'No matching rules' : 'No rules yet'}
                message={
                  status
                    ? 'Try another search or show all rules.'
                    : hasFilters
                      ? 'Try another name or clear your search.'
                      : 'Rules file or ignore future payments from a recipient automatically.'
                }
                action={
                  hasFilters
                    ? {
                        label: status ? 'Clear filters' : 'Clear search',
                        onPress: () => {
                          setSearch('');
                          setQuery('');
                          setStatus(undefined);
                        },
                      }
                    : { label: 'New rule', variant: 'primary', onPress: () => openRule('new') }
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
                label={query.isFetchingNextPage ? 'Loading…' : 'Load more rules'}
                variant="secondary"
                disabled={query.isFetching}
                onPress={() => void query.fetchNextPage()}
              />
            ) : null}
          </View>
        }
      />
    </StackScreen>
  );
}

function RuleRow({
  rule,
  enabled,
  pending,
  first,
  last,
  onToggle,
}: {
  rule: Rule;
  enabled: boolean;
  pending: boolean;
  first: boolean;
  last: boolean;
  onToggle: () => void;
}) {
  const repair = rule.actionStatus === 'NEEDS_REPAIR';
  const subtitle = ruleSentence(rule);
  const name = distinctRuleName(rule.name, rule.recipient.displayName, subtitle, rule.action, repair);
  const label = [rule.recipient.displayName, name, subtitle].filter(Boolean).join('. ');
  return (
    <View
      style={[
        styles.rowCard,
        repair && styles.rowRepair,
        first && styles.rowFirst,
        last && styles.rowLast,
      ]}
    >
      {!first ? <View style={styles.hairline} /> : null}
      <View style={styles.rowInner}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}. ${enabled ? 'On' : 'Paused'}. Open rule editor`}
          android_ripple={ripple}
          onPress={() => openRule(rule.uuid)}
          style={styles.rowBody}
        >
          <Text style={type.strong} numberOfLines={1}>
            {rule.recipient.displayName}
          </Text>
          {name ? <Text style={type.body}>{name}</Text> : null}
          <Text style={repair ? styles.repairText : type.muted}>
            {subtitle}
          </Text>
        </Pressable>
        {/* A broken rule can't be switched on until it has a category again. */}
        {repair ? (
          <Button
            label="Fix"
            compact
            variant="quiet"
            accessibilityLabel={`Fix rule for ${rule.recipient.displayName}`}
            onPress={() => openRule(rule.uuid)}
          />
        ) : (
          <View style={styles.switchWrap}>
            <Toggle
              accessibilityLabel={`Turn ${enabled ? 'off' : 'on'} rule for ${rule.recipient.displayName}`}
              value={enabled}
              disabled={pending}
              onValueChange={onToggle}
            />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: space.screen, paddingTop: 4, paddingBottom: 14, gap: 12 },
  chipsScroll: { marginHorizontal: -space.screen },
  chipsContent: { paddingHorizontal: space.screen, gap: 8 },
  padded: { paddingHorizontal: space.screen },
  footer: { paddingHorizontal: space.screen, paddingTop: 14, paddingBottom: 32, gap: 12 },
  rowCard: { marginHorizontal: space.screen, backgroundColor: colors.card, overflow: 'hidden' },
  rowRepair: { backgroundColor: colors.uncategorized },
  rowFirst: { borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg },
  rowLast: { borderBottomLeftRadius: radii.lg, borderBottomRightRadius: radii.lg },
  hairline: { height: 1, marginLeft: 16, backgroundColor: colors.line },
  rowInner: { flexDirection: 'row', alignItems: 'center' },
  rowBody: {
    flex: 1,
    minWidth: 0,
    minHeight: 62,
    justifyContent: 'center',
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 10,
  },
  repairText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.reviewInk,
  },
  switchWrap: { paddingRight: 12, justifyContent: 'center' },
});
