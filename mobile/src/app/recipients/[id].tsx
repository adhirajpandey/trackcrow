import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Copy, EllipsisVertical, Eye, EyeOff, List, ListChecks } from 'lucide-react-native';
import { useState } from 'react';
import { Clipboard, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '../../components/empty-state';
import { AliasSheet } from '../../components/recipients/alias-sheet';
import { ApplyRecipientCategory } from '../../components/recipients/apply-category';
import { useInvalidateRecipientsAndRules } from '../../components/recipients/shared';
import { openRule } from '../../components/rules/open-rule';
import { StackScreen } from '../../components/screen';
import { SelectSheet } from '../../components/select-sheet';
import { TextEditSheet } from '../../components/text-edit-sheet';
import { useToast } from '../../components/toast-host';
import { TransactionRow } from '../../components/transaction-row';
import { IgnoreRecipient } from '../../components/transactions/actions';
import { TransactionSession, errorMessage } from '../../components/transactions/shared';
import {
  DetailRow,
  Group,
  HeaderIconButton,
  InlineError,
  ListRow,
  MARK_INSET,
  SectionHeader,
  Skeleton,
  TextLink,
  type,
} from '../../components/ui';
import type { Credentials } from '../../lib/api/client';
import { fetchRecipientDetail, updateRecipient, type RecipientDetail } from '../../lib/api/recipients';
import { fetchRule } from '../../lib/api/rules';
import { fetchTransactions } from '../../lib/api/transactions';
import { formatCurrency } from '../../lib/format';
import { queryKeys } from '../../lib/query-keys';
import { formatAliasType, recipientSummaryLine } from '../../lib/recipient-summary';
import { ruleSentence } from '../../lib/rule-summary';
import { encodeFilters } from '../../lib/transaction-filters';
import { colors, space } from '../../theme';

const previewSize = 5;

export default function RecipientDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  return <TransactionSession>{(c) => <Detail key={id} credentials={c} id={id ?? ''} />}</TransactionSession>;
}

function Detail({ credentials: c, id }: { credentials: Credentials; id: string }) {
  const query = useQuery({
    queryKey: queryKeys.recipient(c.apiUrl, id),
    queryFn: ({ signal }) => fetchRecipientDetail(c, id, signal),
  });
  if (query.isPending || query.isError) {
    return (
      <StackScreen title="Recipient" fallback="/recipients">
        {query.isPending ? (
          <Skeleton height={220} />
        ) : (
          <InlineError message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        )}
      </StackScreen>
    );
  }
  return <RecipientView credentials={c} recipient={query.data} onRefreshRecipient={() => query.refetch()} />;
}

function RecipientView({
  credentials: c,
  recipient,
  onRefreshRecipient,
}: {
  credentials: Credentials;
  recipient: RecipientDetail;
  onRefreshRecipient: () => Promise<unknown>;
}) {
  const [aliasOpen, setAliasOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [ignoring, setIgnoring] = useState(false);
  const [textField, setTextField] = useState<'name' | 'note' | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const toast = useToast();
  const invalidate = useInvalidateRecipientsAndRules(c.apiUrl);

  const txns = useQuery({
    queryKey: queryKeys.transactions(c.apiUrl, { recipientUuid: recipient.uuid, size: previewSize }),
    queryFn: ({ signal }) =>
      fetchTransactions(
        c,
        { recipientUuid: recipient.uuid, page: 1, size: previewSize, sortBy: 'timestamp', sortOrder: 'desc' },
        signal,
      ),
  });

  const rule = useQuery({
    queryKey: [...queryKeys.rules(c.apiUrl), 'detail', recipient.existingRuleUuid ?? ''],
    enabled: Boolean(recipient.existingRuleUuid),
    queryFn: ({ signal }) => fetchRule(c, recipient.existingRuleUuid!, signal),
  });

  const saveField = useMutation({
    mutationFn: (input: { displayName?: string; note?: string | null }) => updateRecipient(c, recipient.uuid, input),
    onError: (error) => toast({ message: errorMessage(error) }),
  });

  async function saveName(nextRaw: string) {
    const next = nextRaw.trim();
    const previous = recipient.displayName;
    if (!next || next === previous) return;
    try {
      await saveField.mutateAsync({ displayName: next });
      await invalidate();
      toast({
        message: 'Name updated.',
        undo: async () => {
          await updateRecipient(c, recipient.uuid, { displayName: previous });
          await invalidate();
        },
      });
    } catch {
      // Handled by mutation onError.
    }
  }

  async function saveNote(nextRaw: string) {
    const next = nextRaw.trim() || null;
    const previous = recipient.note ?? null;
    if (next === previous) return;
    try {
      await saveField.mutateAsync({ note: next });
      await invalidate();
      toast({
        message: next ? 'Note saved.' : 'Note removed.',
        undo: async () => {
          await updateRecipient(c, recipient.uuid, { note: previous });
          await invalidate();
        },
      });
    } catch {
      // Handled by mutation onError.
    }
  }

  async function refresh() {
    setRefreshing(true);
    try {
      await Promise.all([
        onRefreshRecipient(),
        txns.refetch(),
        recipient.existingRuleUuid ? rule.refetch() : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }

  const busy = saveField.isPending || ignoring;
  const viewAll = () =>
    router.navigate({ pathname: '/(tabs)/transactions', params: encodeFilters({ recipientUuid: recipient.uuid }) });
  const openRecipientRule = () =>
    openRule(recipient.existingRuleUuid ?? 'new', recipient.existingRuleUuid ? {} : { recipientUuid: recipient.uuid });

  const ruleValue = recipient.existingRuleUuid
    ? rule.data
      ? rule.data.actionStatus === 'NEEDS_REPAIR'
        ? 'Needs repair'
        : !rule.data.isEnabled
          ? `Paused, ${ruleSentence(rule.data).toLocaleLowerCase()}`
          : ruleSentence(rule.data)
      : 'View rule'
    : null;

  return (
    <StackScreen
      fallback="/recipients"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      actions={
        <HeaderIconButton
          icon={EllipsisVertical}
          label="More actions"
          disabled={busy}
          onPress={() => setActionsOpen(true)}
        />
      }
    >
      <View style={styles.hero}>
        <Text style={type.name}>{recipient.displayName}</Text>
        <Text
          style={type.amount}
          adjustsFontSizeToFit
          numberOfLines={1}
          accessibilityLabel={`${formatCurrency(recipient.stats.totalAmount)} total paid`}
        >
          {formatCurrency(recipient.stats.totalAmount)}
        </Text>
        <Text style={type.muted}>
          {recipientSummaryLine({
            transactionCount: recipient.transactionCount,
            firstPaidAt: recipient.stats.firstPaidAt,
            averagePayment: recipient.stats.averagePayment,
          })}
        </Text>
      </View>

      <ApplyRecipientCategory credentials={c} recipient={recipient} />

      <Group>
        <DetailRow
          label="Name"
          value={recipient.displayName}
          disabled={busy}
          onPress={() => setTextField('name')}
        />
        <DetailRow
          label="Note"
          value={recipient.note}
          placeholder="Add"
          disabled={busy}
          onPress={() => setTextField('note')}
        />
        <DetailRow
          label="Rule"
          value={ruleValue}
          placeholder="Make a rule"
          disabled={busy}
          onPress={openRecipientRule}
        />
      </Group>

      <View style={styles.section}>
        <SectionHeader
          title="Also known as"
          right={<TextLink label="Add" disabled={busy} onPress={() => setAliasOpen(true)} />}
        />
        {recipient.aliases.length ? (
          <Group>
            {recipient.aliases.map((alias) => (
              <ListRow
                key={alias.uuid}
                title={alias.value}
                subtitle={formatAliasType(alias.aliasType)}
                trailing={<Copy size={18} color={colors.mutedForeground} />}
                accessibilityLabel={`Copy alias ${alias.value}, ${formatAliasType(alias.aliasType)}`}
                onPress={() => {
                  try {
                    Clipboard.setString(alias.value);
                    toast({ message: 'Alias copied.' });
                  } catch {
                    toast({ message: 'Could not copy alias.' });
                  }
                }}
              />
            ))}
          </Group>
        ) : (
          <Text style={type.muted}>No aliases yet.</Text>
        )}
      </View>

      <View style={styles.section}>
        <SectionHeader
          title="Recent payments"
          right={recipient.transactionCount > 0 ? <TextLink label="See all" onPress={viewAll} /> : null}
        />
        {txns.isPending ? <Skeleton height={180} /> : null}
        {txns.isError ? <InlineError message={errorMessage(txns.error)} onRetry={() => void txns.refetch()} /> : null}
        {txns.data?.transactions.length ? (
          <Group inset={MARK_INSET}>
            {txns.data.transactions.map((txn) => (
              <TransactionRow
                key={txn.uuid}
                transaction={txn}
                hideRecipient
                onPress={(item) => router.push({ pathname: '/transactions/[id]', params: { id: item.uuid } })}
              />
            ))}
          </Group>
        ) : null}
        {txns.isSuccess && !txns.data.transactions.length ? (
          <EmptyState title="No payments yet" message="Payments to this recipient will appear here." />
        ) : null}
      </View>

      <SelectSheet
        open={actionsOpen}
        title="Recipient actions"
        options={[
          {
            value: 'transactions',
            label: 'See all payments',
            description: 'Open Transactions filtered to this recipient',
            icon: List,
          },
          recipient.existingRuleUuid
            ? { value: 'rule', label: 'View rule', description: 'Open the rule for this recipient', icon: Eye }
            : {
                value: 'rule',
                label: 'Make a rule',
                description: 'File or ignore future payments from this recipient',
                icon: ListChecks,
              },
          {
            value: 'ignore',
            label: 'Ignore future SMS',
            description: `Stop importing payments from ${recipient.displayName}`,
            icon: EyeOff,
          },
        ]}
        onClose={() => setActionsOpen(false)}
        onSelect={(action) => {
          if (action === 'transactions') viewAll();
          if (action === 'ignore') setIgnoring(true);
          if (action === 'rule') openRecipientRule();
        }}
      />

      <TextEditSheet
        open={textField === 'name'}
        title="Name"
        value={recipient.displayName}
        placeholder="Recipient name"
        maxLength={200}
        validate={(value) => {
          if (!value.trim()) return 'Enter a name.';
          if (value.trim().length > 200) return 'Keep the name under 200 characters.';
          return undefined;
        }}
        onDone={(value) => void saveName(value)}
        onClose={() => setTextField(null)}
      />

      <TextEditSheet
        open={textField === 'note'}
        title="Note"
        value={recipient.note ?? ''}
        placeholder="Add a note"
        multiline
        maxLength={500}
        validate={(value) => (value.length > 500 ? 'Keep the note under 500 characters.' : undefined)}
        onDone={(value) => void saveNote(value)}
        onClose={() => setTextField(null)}
      />

      {aliasOpen ? (
        <AliasSheet credentials={c} recipientUuid={recipient.uuid} onClose={() => setAliasOpen(false)} />
      ) : null}

      {ignoring ? (
        <IgnoreRecipient
          credentials={c}
          transaction={{ recipientUuid: recipient.uuid, recipientDisplayName: recipient.displayName }}
          onClose={() => setIgnoring(false)}
        />
      ) : null}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 4 },
  section: { gap: 10, marginTop: space.section - 16 },
});
