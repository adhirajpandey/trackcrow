import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import {
  EllipsisVertical,
  Eye,
  EyeOff,
  ListChecks,
  MapPin,
  Pencil,
  ReceiptText,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { CategoryMark, paymentTypes } from '../../components/category-mark';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { EmptyState } from '../../components/empty-state';
import { openRule } from '../../components/rules/open-rule';
import { StackScreen } from '../../components/screen';
import { SelectSheet, type SelectOption } from '../../components/select-sheet';
import { useToast } from '../../components/toast-host';
import { IgnoreRecipient, useFiling } from '../../components/transactions/actions';
import { AmountDateSheet, PaymentFieldSheets, type PaymentField } from '../../components/transactions/form-fields';
import { RulePrompt, type RulePromptSelection } from '../../components/transactions/rule-prompt';
import {
  TransactionSession,
  errorMessage,
  useInvalidateLedger,
  useTransactionOptions,
} from '../../components/transactions/shared';
import {
  Button,
  DetailRow,
  Group,
  HeaderIconButton,
  InlineError,
  ListRow,
  Panel,
  SectionHeader,
  Skeleton,
  TextLink,
  type,
} from '../../components/ui';
import { ApiError, type Credentials } from '../../lib/api/client';
import { NamePayee } from '../../components/recipients/name-payee';
import { fetchRecipientDetail, type RecipientDetail } from '../../lib/api/recipients';
import {
  deleteTransaction,
  fetchCategorySuggestion,
  fetchTransaction,
  updateTransaction,
  type CategorySuggestion,
  type TransactionDetail,
} from '../../lib/api/transactions';
import { categoryPath } from '../../lib/category-visuals';
import { typedCurrency } from '../../lib/expense-defaults';
import { formatCurrency, formatTransactionTime } from '../../lib/format';
import { mapsLinks, openMap, placeLabel } from '../../lib/maps-links';
import {
  changeMessage,
  filedLine,
  paymentInput,
  realChange,
  recordedLine,
  reverseChange,
  type PaymentChange,
} from '../../lib/payment-change';
import { queryKeys } from '../../lib/query-keys';
import { colors } from '../../theme';

const LEDGER = '/(tabs)/transactions';

export default function PaymentScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  return (
    <TransactionSession>
      {(credentials) => <PaymentLoader key={id} credentials={credentials} id={id ?? ''} />}
    </TransactionSession>
  );
}

function PaymentLoader({ credentials: c, id }: { credentials: Credentials; id: string }) {
  // A deleted payment must not refetch into "not found" while the screen slides away.
  const [deleting, setDeleting] = useState(false);
  const query = useQuery({
    queryKey: queryKeys.transaction(c.apiUrl, id),
    enabled: !deleting,
    queryFn: ({ signal }) => fetchTransaction(c, id, signal),
  });
  const gone = query.error instanceof ApiError && query.error.status === 404;
  if (query.data && !gone)
    return (
      <Payment
        credentials={c}
        transaction={query.data}
        refreshError={query.isError ? errorMessage(query.error) : null}
        onRefresh={() => query.refetch()}
        onDeleting={setDeleting}
      />
    );
  return (
    <StackScreen fallback={LEDGER}>
      {gone ? (
        <EmptyState
          icon={ReceiptText}
          title="This payment isn’t here"
          message="It may have been deleted."
          action={{ label: 'See transactions', onPress: () => router.dismissTo(LEDGER) }}
        />
      ) : query.isError ? (
        <InlineError message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <Skeleton height={112} />
          <Skeleton height={72} />
          <Skeleton height={254} />
        </>
      )}
    </StackScreen>
  );
}

function Payment({
  credentials: c,
  transaction,
  refreshError,
  onRefresh,
  onDeleting,
}: {
  credentials: Credentials;
  transaction: TransactionDetail;
  refreshError: string | null;
  onRefresh: () => Promise<unknown>;
  onDeleting: (deleting: boolean) => void;
}) {
  const [field, setField] = useState<PaymentField | null>(null);
  const [sheet, setSheet] = useState<'amount' | 'menu' | 'place' | null>(null);
  const [dialog, setDialog] = useState<'delete' | 'ignore' | 'suggestion' | null>(null);
  const [rulePrompt, setRulePrompt] = useState<RulePromptSelection | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const client = useQueryClient();
  const toast = useToast();
  const invalidate = useInvalidateLedger(c);
  const { categories, accounts } = useTransactionOptions(c);
  const filing = useFiling(c, categories.data ?? []);
  const transactionKey = queryKeys.transaction(c.apiUrl, transaction.uuid);
  const recipient = useQuery({
    queryKey: queryKeys.recipient(c.apiUrl, transaction.recipientUuid),
    queryFn: ({ signal }) => fetchRecipientDetail(c, transaction.recipientUuid, signal),
  });
  const suggestion = useQuery({
    queryKey: [...transactionKey, 'suggestion'],
    enabled: !transaction.categoryUuid,
    queryFn: ({ signal }) => fetchCategorySuggestion(c, transaction.uuid, signal),
  });

  function withChange(row: TransactionDetail, change: PaymentChange): TransactionDetail {
    const account = accounts.data?.find((item) => item.uuid === change.accountUuid);
    return { ...row, ...change, ...('accountUuid' in change ? { accountName: account?.name ?? null } : {}) };
  }
  /** Builds on the payment as the server has it now, so an older copy here can't overwrite anything. */
  async function saveChange(change: PaymentChange) {
    const current = await fetchTransaction(c, transaction.uuid);
    const real = realChange(current, change);
    if (!real) return null;
    await updateTransaction(c, transaction.uuid, paymentInput(current, real));
    client.setQueryData(transactionKey, withChange(current, real));
    void invalidate();
    return { change: real, undo: reverseChange(current, real) };
  }
  const save = useMutation({
    scope: { id: `payment:${transaction.uuid}` },
    mutationFn: saveChange,
    onSuccess: (result) => {
      if (result)
        toast({
          message: changeMessage(result.change),
          undo: async () => {
            await saveChange(result.undo);
          },
        });
    },
    onError: (error) => toast({ message: errorMessage(error) }),
  });
  const remove = useMutation({
    mutationFn: () => deleteTransaction(c, transaction.uuid),
    onMutate: () => onDeleting(true),
    onError: () => onDeleting(false),
    onSuccess: () => {
      setDialog(null);
      toast({ message: 'Payment deleted.' });
      if (router.canGoBack()) router.back();
      else router.replace(LEDGER);
      void invalidate();
    },
  });

  const txn = save.isPending && save.variables ? withChange(transaction, save.variables) : transaction;
  const name = txn.recipientDisplayName;
  const path = categoryPath(txn.category, txn.subcategory);
  const busy = filing.busy || remove.isPending || remove.isSuccess;
  const suggested = suggestion.data?.suggestedCategoryUuid ? suggestion.data : null;
  const suggestedPath = categoryPath(suggested?.suggestedCategory, suggested?.suggestedSubCategory);
  const filingRule = txn.classificationRule && !txn.classificationRule.isDeleted ? txn.classificationRule.uuid : null;
  const ruleUuid = filingRule ?? recipient.data?.existingRuleUuid ?? null;

  function change(next: PaymentChange) {
    if (realChange(txn, next)) save.mutate(next);
  }
  async function fileSuggestion(choice: CategorySuggestion) {
    try {
      await filing.file(transaction, {
        categoryUuid: choice.suggestedCategoryUuid,
        subcategoryUuid: choice.suggestedSubcategoryUuid,
        classificationIntent: 'SUGGESTION',
      });
    } catch (error) {
      // Filing already reported any other failure.
      if (error instanceof ApiError && error.code === 'TRANSACTION_SUGGESTION_CONFLICT') {
        const { data } = await suggestion.refetch();
        toast({
          message: data?.suggestedCategoryUuid
            ? 'The suggestion changed. Check the new one.'
            : 'That suggestion no longer applies. Choose a category.',
        });
      }
    }
  }
  async function findSuggestion() {
    const { data, isError, error } = await suggestion.refetch();
    if (isError) toast({ message: errorMessage(error) });
    else if (!data?.suggestedCategoryUuid) toast({ message: 'No suggestion yet. Choose a category.' });
    else if (
      data.suggestedCategoryUuid === transaction.categoryUuid &&
      data.suggestedSubcategoryUuid === transaction.subcategoryUuid
    )
      toast({ message: 'The suggestion is the category it already has.' });
    else setDialog('suggestion');
  }
  function openMaps() {
    void openMap(txn.locationRaw, (url) => Linking.openURL(url)).then((opened) => {
      if (!opened) toast({ message: 'Couldn’t open Maps.' });
    });
  }
  function openRecipient() {
    router.push({ pathname: '/recipients/[id]', params: { id: txn.recipientUuid } });
  }
  function runAction(action: string) {
    if (action === 'amount') setSheet('amount');
    if (action === 'suggest') void findSuggestion();
    if (action === 'see-rule' && ruleUuid) openRule(ruleUuid);
    if (action === 'always' && txn.categoryUuid && txn.category)
      setRulePrompt({
        transaction: txn,
        categoryUuid: txn.categoryUuid,
        category: txn.category,
        subcategoryUuid: txn.subcategoryUuid,
        path: path ?? undefined,
      });
    if (action === 'ignore') setDialog('ignore');
    if (action === 'delete') {
      remove.reset();
      setDialog('delete');
    }
  }
  async function refresh() {
    setRefreshing(true);
    await Promise.all([
      onRefresh(),
      recipient.refetch(),
      categories.refetch(),
      accounts.refetch(),
      ...(transaction.categoryUuid ? [] : [suggestion.refetch()]),
    ]);
    setRefreshing(false);
  }

  const actions: SelectOption[] = [
    { value: 'amount', label: 'Change amount or date', icon: Pencil },
    ...(ruleUuid ? [{ value: 'see-rule', label: 'See rule', icon: Eye }] : []),
    ...(path && !filingRule
      ? [
          {
            value: 'always',
            label: 'Always file here',
            description: `New bank messages for ${name} go under ${path}`,
            icon: ListChecks,
          },
        ]
      : []),
    ...(path ? [{ value: 'suggest', label: 'Suggest another category', icon: Sparkles }] : []),
    {
      value: 'ignore',
      label: 'Ignore future bank messages',
      description: 'Payments you already have won’t change',
      icon: EyeOff,
    },
    { value: 'delete', label: 'Delete payment', icon: Trash2, destructive: true },
  ];

  return (
    <StackScreen
      fallback={LEDGER}
      actions={
        <HeaderIconButton
          icon={EllipsisVertical}
          label="More actions"
          disabled={busy}
          onPress={() => setSheet('menu')}
        />
      }
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      {refreshError ? <InlineError message={refreshError} onRetry={() => void onRefresh()} /> : null}
      <View style={styles.hero}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${typedCurrency(txn.amount)}, change amount or date`}
          disabled={busy}
          onPress={() => setSheet('amount')}
          style={({ pressed }) => [styles.amount, pressed && styles.pressed]}
        >
          <Text style={[type.amount, styles.shrinks]} numberOfLines={1} adjustsFontSizeToFit>
            {typedCurrency(txn.amount)}
          </Text>
          <Pencil size={20} color={colors.mutedForeground} />
        </Pressable>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Paid to ${name}. Open recipient`}
          onPress={openRecipient}
          style={({ pressed }) => [styles.name, pressed && styles.pressed]}
        >
          <Text style={type.name}>{name}</Text>
        </Pressable>
        <NamePayee credentials={c} recipientUuid={txn.recipientUuid} name={name} disabled={busy} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${formatTransactionTime(txn.timestamp)}, change date or amount`}
          disabled={busy}
          onPress={() => setSheet('amount')}
          style={({ pressed }) => [styles.date, pressed && styles.pressed]}
        >
          <Text style={type.muted}>{formatTransactionTime(txn.timestamp)}</Text>
        </Pressable>
      </View>

      {/* Only one thing carries the ink: the suggestion button when there is one, otherwise the panel. */}
      <Panel raised={!path && !suggestedPath} tone={path ? 'paper' : 'review'}>
        <ListRow
          leading={<CategoryMark category={txn.category} />}
          title={path ?? 'Needs a category'}
          subtitle={path ? filedLine(txn.classificationSource) : undefined}
          accessibilityLabel={
            path
              ? [`Category, ${path}`, filedLine(txn.classificationSource), 'change'].filter(Boolean).join(', ')
              : 'Needs a category, choose one'
          }
          trailing={<Text style={type.link}>{path ? 'Change' : 'Choose'}</Text>}
          disabled={busy}
          onPress={() => filing.choose(transaction)}
        />
        {!path && suggested && suggestedPath ? (
          <View style={styles.suggestion}>
            <Button
              label={`File under ${suggestedPath}`}
              disabled={busy}
              onPress={() => void fileSuggestion(suggested)}
            />
          </View>
        ) : null}
      </Panel>
      {categories.isError ? (
        <InlineError message={errorMessage(categories.error)} onRetry={() => void categories.refetch()} />
      ) : null}

      <Group>
        <DetailRow label="Paid with" value={paymentTypes[txn.type]?.label ?? txn.type} onPress={() => setField('type')} />
        <DetailRow
          label="Account"
          value={txn.accountName}
          disabled={!accounts.data}
          onPress={() => setField('accountUuid')}
        />
        <DetailRow label="Note" value={txn.remarks} onPress={() => setField('remarks')} />
        <DetailRow
          label="Place"
          value={placeLabel(txn.locationRaw)}
          icon={MapPin}
          onPress={() => (mapsLinks(txn.locationRaw).length ? setSheet('place') : setField('locationRaw'))}
        />
        <DetailRow label="Reference" value={txn.reference} onPress={() => setField('reference')} />
      </Group>
      {accounts.isError ? (
        <InlineError message={errorMessage(accounts.error)} onRetry={() => void accounts.refetch()} />
      ) : null}

      <View style={styles.recorded}>
        <Text style={[type.muted, styles.shrink]}>{recordedLine(txn)}</Text>
        {filingRule ? <TextLink label="See rule" onPress={() => openRule(filingRule)} /> : null}
      </View>

      {recipient.data && !recipient.isError ? (
        <RecipientSummary name={name} detail={recipient.data} onOpen={openRecipient} />
      ) : null}

      <PaymentFieldSheets
        field={field}
        values={txn}
        accounts={accounts.data}
        onChange={change}
        onClose={() => setField(null)}
      />
      <AmountDateSheet
        open={sheet === 'amount'}
        transaction={transaction}
        onSave={change}
        onClose={() => setSheet(null)}
      />
      <SelectSheet
        open={sheet === 'place'}
        title="Place"
        options={[
          { value: 'maps', label: 'Open map', description: placeLabel(txn.locationRaw) ?? undefined, icon: MapPin },
          { value: 'edit', label: 'Change place', icon: Pencil },
        ]}
        onClose={() => setSheet(null)}
        onSelect={(value) => (value === 'maps' ? openMaps() : setField('locationRaw'))}
      />
      <SelectSheet
        open={sheet === 'menu'}
        title="This payment"
        options={actions}
        onClose={() => setSheet(null)}
        onSelect={runAction}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        title="Delete this payment?"
        message={
          remove.isError
            ? `${errorMessage(remove.error)} The payment wasn’t deleted.`
            : `${typedCurrency(txn.amount)} to ${name} will be deleted. This can’t be undone.`
        }
        destructive
        busy={remove.isPending}
        confirmLabel="Delete payment"
        onClose={() => setDialog(null)}
        onConfirm={() => remove.mutate()}
      />
      <ConfirmDialog
        open={dialog === 'suggestion' && Boolean(suggested)}
        title="Use this suggestion?"
        message={`This payment moves from ${path} to ${suggestedPath}.`}
        confirmLabel="Use suggestion"
        onClose={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null);
          if (suggested) void fileSuggestion(suggested);
        }}
      />
      {dialog === 'ignore' ? (
        <IgnoreRecipient credentials={c} transaction={txn} onClose={() => setDialog(null)} />
      ) : null}
      {rulePrompt ? <RulePrompt credentials={c} selection={rulePrompt} onClose={() => setRulePrompt(null)} /> : null}
      {filing.sheets}
    </StackScreen>
  );
}

function RecipientSummary({ name, detail, onOpen }: { name: string; detail: RecipientDetail; onOpen: () => void }) {
  if (detail.transactionCount < 2) return null;
  return (
    <View style={styles.section}>
      <SectionHeader
        title={name}
        right={<TextLink label="See all" accessibilityLabel={`See all payments to ${name}`} onPress={onOpen} />}
      />
      <Group>
        <DetailRow label="Payments" value={String(detail.transactionCount)} numeric />
        <DetailRow label="Total paid" value={formatCurrency(detail.stats.totalAmount)} numeric />
        <DetailRow label="Usually" value={formatCurrency(detail.stats.averagePayment)} numeric />
      </Group>
    </View>
  );
}

const styles = StyleSheet.create({
  // The date's touch target reaches below its text; the margin takes that room back.
  hero: { marginBottom: -14 },
  amount: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'flex-start' },
  shrinks: { flexShrink: 1 },
  name: { minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start' },
  date: { minHeight: 44, alignSelf: 'flex-start', paddingRight: 24 },
  pressed: { opacity: 0.6 },
  suggestion: { paddingHorizontal: 16, paddingBottom: 18 },
  recorded: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  shrink: { flexShrink: 1, color: colors.mutedForeground },
  section: { marginTop: 8, gap: 8 },
});
