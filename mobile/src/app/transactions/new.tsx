import { useMutation, useQuery } from '@tanstack/react-query';
import { haptic } from '../../lib/haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  PixelRatio,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { CategoryMark, paymentTypes } from '../../components/category-mark';
import { CategorySheet } from '../../components/category-sheet';
import { ChoiceChip } from '../../components/choice-chip';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { useExpensePlace } from '../../components/expense-place';
import { StackScreen } from '../../components/screen';
import { StickySaveBar } from '../../components/sticky-save-bar';
import { isSheetOpen } from '../../components/sheet';
import { useToast } from '../../components/toast-host';
import { PaymentFieldSheets, openIstPicker, type PaymentField } from '../../components/transactions/form-fields';
import { RecipientPicker, useRecentPayments } from '../../components/transactions/recipient-picker';
import {
  TransactionSession,
  errorMessage,
  leaveAdding,
  useInvalidateLedger,
  useTransactionOptions,
} from '../../components/transactions/shared';
import {
  DetailRow,
  Group,
  InlineError,
  ListRow,
  Panel,
  Skeleton,
  TextLink,
  type,
} from '../../components/ui';
import type { Credentials } from '../../lib/api/client';
import { createRecipient, fetchRecipientDetail } from '../../lib/api/recipients';
import { createTransaction, deleteTransaction, type TransactionInput, type TransactionType } from '../../lib/api/transactions';
import { draftFromParams, type BankDraftParams } from '../../lib/bank-message';
import { categoryPath } from '../../lib/category-visuals';
import {
  addedExpenseMessage,
  amountFontSize,
  cleanAmount,
  manualDefaults,
  missingLine,
  recentPayees,
  typedCurrency,
  usualCategory,
  type CategoryChoice,
  type Payee,
} from '../../lib/expense-defaults';
import { formatTransactionTime } from '../../lib/format';
import type { PaymentChange } from '../../lib/payment-change';
import { queryKeys } from '../../lib/query-keys';
import { parseIstDateTime } from '../../lib/transaction-dates';
import { draftInput } from '../../lib/transaction-draft';
import { colors, space } from '../../theme';

const LEDGER = '/(tabs)/transactions';

export default function NewExpenseScreen() {
  return <TransactionSession>{(credentials) => <NewExpense credentials={credentials} />}</TransactionSession>;
}

function NewExpense({ credentials: c }: { credentials: Credentials }) {
  const params = useLocalSearchParams<BankDraftParams & { returnTo?: string }>();
  const { returnTo } = params;
  const [start] = useState(() => draftFromParams(params));
  const [amount, setAmount] = useState(start.amount);
  const [time, setTime] = useState(start.time);
  const [payee, setPayee] = useState<Payee | null>(null);
  // A name found in a bank message waits in the search box until the person picks or adds it.
  const [suggested, setSuggested] = useState(start.suggestedPayee);
  // Undefined until the person picks; until then these follow the payee and the last manual payment.
  const [chosenCategory, setChosenCategory] = useState<CategoryChoice | null>();
  const [chosenType, setChosenType] = useState<TransactionType>();
  const [chosenAccount, setChosenAccount] = useState<string | null>();
  const [texts, setTexts] = useState({ remarks: '', reference: start.reference, locationRaw: '' });
  const [more, setMore] = useState(Boolean(start.reference));
  const here = useExpensePlace(time, params.focus !== 'payee');
  const [field, setField] = useState<PaymentField | null>(null);
  const [picker, setPicker] = useState<'payee' | 'category' | null>(params.focus === 'payee' ? 'payee' : null);
  const [discarding, setDiscarding] = useState(false);
  const toast = useToast();
  const invalidate = useInvalidateLedger(c);
  const { categories, accounts } = useTransactionOptions(c);
  const recent = useRecentPayments(c);
  const payeeDetail = useQuery({
    queryKey: queryKeys.recipient(c.apiUrl, payee?.uuid ?? ''),
    enabled: Boolean(payee?.uuid),
    queryFn: ({ signal }) => fetchRecipientDetail(c, payee!.uuid, signal),
  });

  const defaults = manualDefaults(recent.data ?? []);
  const paidWith = chosenType ?? defaults.type;
  const accountUuid = chosenAccount === undefined ? defaults.accountUuid : chosenAccount;
  const accountName =
    accounts.data?.find((item) => item.uuid === accountUuid)?.name ??
    recent.data?.find((item) => item.accountUuid === accountUuid)?.accountName;
  const usual = payee && payeeDetail.data ? usualCategory(payeeDetail.data.linkedTransactions) : null;
  const category = chosenCategory === undefined ? usual : chosenCategory;
  const input = draftInput({
    amount,
    time,
    type: paidWith,
    accountUuid,
    categoryUuid: category?.categoryUuid ?? null,
    subcategoryUuid: category?.subcategoryUuid ?? null,
    ...texts,
    locationRaw: texts.locationRaw || here.place,
  });

  // Someone new is added together with the expense, so a discarded form leaves nobody behind. The ref
  // keeps a retry after a failed save from adding them twice.
  const added = useRef<Payee | null>(null);
  async function recipientFor(who: Payee) {
    if (who.uuid) return who.uuid;
    if (added.current?.displayName !== who.displayName)
      added.current = { ...(await createRecipient(c, who.displayName)), displayName: who.displayName };
    return added.current.uuid;
  }
  const save = useMutation({
    mutationFn: async ({
      body,
      who,
    }: {
      body: Omit<TransactionInput, 'recipientUuid'>;
      who: Payee;
      categoryLabel?: string | null;
    }) => createTransaction(c, { ...body, recipientUuid: await recipientFor(who) }),
    onError: () => haptic('failed'),
    onSuccess: ({ uuid }, { body, who, categoryLabel }) => {
      haptic('saved');
      toast({
        message: addedExpenseMessage(body.amount, { category: categoryLabel, payee: who.displayName }),
        undo: async () => {
          await deleteTransaction(c, uuid);
          await invalidate();
        },
      });
      void invalidate();
      leaveAdding(returnTo);
    },
  });
  // Stays true after saving, so a second tap while the screen closes can't add the expense twice.
  const locked = save.isPending || save.isSuccess;
  const dirty = Boolean(amount || payee || texts.remarks || texts.reference || texts.locationRaw);

  const close = useCallback(() => {
    if (locked) return;
    if (dirty) {
      Keyboard.dismiss();
      setDiscarding(true);
    } else leaveAdding(returnTo);
  }, [dirty, locked, returnTo]);
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (isSheetOpen()) return false;
        close();
        return true;
      });
      return () => subscription.remove();
    }, [close]),
  );

  function openField(next: PaymentField) {
    Keyboard.dismiss();
    setField(next);
  }
  function openPicker(next: 'payee' | 'category') {
    Keyboard.dismiss();
    setPicker(next);
  }
  function pickDate() {
    Keyboard.dismiss();
    openIstPicker('date', time, (day) => {
      setTime(day);
      openIstPicker('time', day, setTime);
    });
  }
  function choosePayee(next: Payee) {
    // Uncovers the category and the rest of the form.
    Keyboard.dismiss();
    setPayee(next);
  }
  function changeDetail(change: PaymentChange) {
    if (change.type) setChosenType(change.type);
    if (change.accountUuid !== undefined) setChosenAccount(change.accountUuid);
    for (const key of ['remarks', 'reference', 'locationRaw'] as const) {
      const value = change[key];
      if (value !== undefined) setTexts((current) => ({ ...current, [key]: value ?? '' }));
    }
  }
  function chooseCategory(categoryUuid: string, subcategoryUuid: string | null) {
    const picked = categories.data?.find((item) => item.uuid === categoryUuid);
    if (!picked) return;
    const sub = picked.subcategories.find((item) => item.uuid === subcategoryUuid);
    setChosenCategory({ categoryUuid, subcategoryUuid, category: picked.name, subcategory: sub?.name ?? null });
  }
  function submit() {
    if (!input || !payee || locked) return;
    Keyboard.dismiss();
    save.mutate({ body: input, who: payee, categoryLabel: path });
  }

  const recents = recentPayees(recent.data ?? [], 6);
  const payees = payee && !recents.some((item) => item.uuid === payee.uuid) ? [payee, ...recents] : recents;
  const missing = missingLine(amount, Boolean(payee));
  const path = categoryPath(category?.category, category?.subcategory);
  const usualLine = chosenCategory === undefined && usual ? 'What you usually pick here' : undefined;

  // A pinned hint and a wrapped amount can consume the viewport above the keyboard.
  const { fontScale, height } = useWindowDimensions();
  const inlineSave = fontScale >= 1.5 || height < 480;
  const saveBar = (
    <View style={styles.footer}>
      {save.isError ? (
        <Text accessibilityRole="alert" style={[type.error, styles.footerLine]}>
          {errorMessage(save.error)}
        </Text>
      ) : missing ? (
        <Text accessibilityLiveRegion="polite" style={[type.muted, styles.footerLine]}>
          {missing}
        </Text>
      ) : null}
      <StickySaveBar
        label={input ? `Save ${typedCurrency(input.amount)}` : 'Save'}
        saving={save.isPending}
        disabled={!input || !payee || locked}
        onSave={submit}
      />
    </View>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <StackScreen
        close
        title="Add expense"
        fallback={LEDGER}
        onBack={close}
        footer={inlineSave ? undefined : saveBar}
        actions={inlineSave ? (
          <View style={styles.headerSave}>
            <TextLink label="Save" disabled={!input || !payee || locked} onPress={submit} />
          </View>
        ) : undefined}
      >
        <AmountInput value={amount} editable={!locked} autoFocus={params.focus !== 'payee'} onChange={setAmount} />
        {!dirty && time === start.time && !chosenCategory && !chosenType && chosenAccount === undefined ? (
          <View style={styles.centered}>
            <TextLink label="Paste a bank message" onPress={() => {
              Keyboard.dismiss();
              router.replace({ pathname: '/transactions/message', params: { returnTo } });
            }} />
          </View>
        ) : null}
        <View style={styles.centered}>
          <ChoiceChip
            menu
            role="button"
            selected={false}
            label={formatTransactionTime(parseIstDateTime(time) ?? new Date().toISOString())}
            accessibilityLabel={`Date and time, ${formatTransactionTime(parseIstDateTime(time) ?? new Date().toISOString())}`}
            disabled={locked}
            onPress={pickDate}
          />
          <ChoiceChip
            menu
            role="button"
            selected={false}
            label={paymentTypes[paidWith].label}
            accessibilityLabel={`Paid with ${paymentTypes[paidWith].label}`}
            disabled={locked}
            onPress={() => openField('type')}
          />
        </View>

        <View style={styles.section}>
          <Text style={type.label}>Paid to</Text>
          {recent.isPending ? <Skeleton height={40} /> : null}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={styles.bleed}
            contentContainerStyle={styles.names}
          >
            <ChoiceChip
              role="button"
              icon={Search}
              label={payees.length ? 'Someone else' : 'Add a name'}
              selected={false}
              disabled={locked}
              onPress={() => openPicker('payee')}
            />
            {payees.map((item) => (
              <View key={item.uuid} style={styles.chip}>
                <ChoiceChip
                  label={item.displayName}
                  selected={item.uuid === payee?.uuid}
                  disabled={locked}
                  onPress={() => choosePayee(item)}
                />
              </View>
            ))}
          </ScrollView>
        </View>

        <View style={styles.section}>
          <Text style={type.label}>Category</Text>
          {payee && payeeDetail.isLoading && chosenCategory === undefined ? (
            <Skeleton height={62} />
          ) : (
            <Panel>
              <ListRow
                leading={path ? <CategoryMark category={category?.category} /> : undefined}
                title={path ?? 'Add a category'}
                titleColor={path ? undefined : colors.primaryInk}
                subtitle={path ? usualLine : undefined}
                accessibilityLabel={path ? [`Category, ${path}`, usualLine, 'Change'].filter(Boolean).join('. ') : 'Add a category'}
                trailing={path ? <Text style={type.link}>Change</Text> : undefined}
                disabled={locked || !categories.data}
                onPress={() => openPicker('category')}
              />
            </Panel>
          )}
          {categories.isError ? (
            <InlineError
              message={errorMessage(categories.error)}
              onRetry={() => {
                void categories.refetch();
                if (accounts.isError) void accounts.refetch();
              }}
            />
          ) : null}
        </View>

        <Group>
          <DetailRow
            label="Account"
            value={accountName}
            disabled={locked || !accounts.data}
            onPress={() => openField('accountUuid')}
          />
          <DetailRow label="Note" value={texts.remarks} disabled={locked} onPress={() => openField('remarks')} />
          {more ? (
            <DetailRow
              label="Reference"
              value={texts.reference}
              disabled={locked}
              onPress={() => openField('reference')}
            />
          ) : null}
          {more || here.place ? (
            <DetailRow
              label="Place"
              value={texts.locationRaw || (here.place ? 'Where you are now' : '')}
              disabled={locked}
              onPress={() => openField('locationRaw')}
            />
          ) : null}
        </Group>
        {(more || here.place) && !texts.locationRaw && !locked ? here.actions : null}
        {accounts.isError && !categories.isError ? (
          <InlineError message={errorMessage(accounts.error)} onRetry={() => void accounts.refetch()} />
        ) : null}
        {more ? null : (
          <View style={styles.link}>
            <TextLink
              label="Reference and place"
              accessibilityLabel="Add a reference or place"
              onPress={() => setMore(true)}
            />
          </View>
        )}
        {inlineSave ? saveBar : null}
      </StackScreen>

      <PaymentFieldSheets
        field={field}
        values={{ type: paidWith, accountUuid, ...texts }}
        accounts={accounts.data}
        onChange={changeDetail}
        onClose={() => setField(null)}
      />
      <CategorySheet
        open={picker === 'category'}
        categories={categories.data ?? []}
        selected={category?.categoryUuid}
        selectedSubcategory={category?.subcategoryUuid}
        onSelect={chooseCategory}
        onClear={() => setChosenCategory(null)}
        onClose={() => setPicker(null)}
      />
      {picker === 'payee' ? (
        <RecipientPicker
          credentials={c}
          title="Who did you pay?"
          createLater
          autoFocus={!suggested}
          initialSearch={suggested}
          onSelect={choosePayee}
          onClose={() => {
            setPicker(null);
            setSuggested('');
          }}
        />
      ) : null}
      <ConfirmDialog
        open={discarding}
        title="Discard this expense?"
        message="It hasn’t been saved."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onClose={() => setDiscarding(false)}
        onConfirm={() => {
          setDiscarding(false);
          leaveAdding(returnTo);
        }}
      />
    </KeyboardAvoidingView>
  );
}

function AmountInput({
  value,
  editable,
  autoFocus,
  onChange,
}: {
  value: string;
  editable: boolean;
  autoFocus: boolean;
  onChange: (value: string) => void;
}) {
  const input = useRef<TextInput>(null);
  const { width, fontScale } = useWindowDimensions();
  const fontSize = amountFontSize(value.length, width - space.screen * 2 - CARET_ROOM, fontScale);
  const text = [type.hero, styles.amountText, { fontSize, lineHeight: Math.ceil(fontSize * 1.2) }];
  return (
    <Pressable accessible={false} onPress={() => input.current?.focus()} style={styles.amount}>
      <Text style={text} importantForAccessibility="no">
        ₹
      </Text>
      <View style={styles.digits}>
        {/* Android inputs don't resize with their text, so a hidden copy sets the width. */}
        <Text
          style={[text, styles.sizer]}
          numberOfLines={1}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {value || '0'}
        </Text>
        <TextInput
          ref={input}
          autoFocus={autoFocus}
          accessibilityLabel="Amount in rupees"
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={colors.field}
          cursorColor={colors.primary}
          selectionColor={colors.primary}
          underlineColorAndroid="transparent"
          accessibilityState={{ disabled: !editable }}
          editable={editable}
          value={value}
          onChangeText={(next) => onChange(cleanAmount(next))}
          style={[text, StyleSheet.absoluteFill, styles.input]}
        />
      </View>
    </Pressable>
  );
}

const CARET_ROOM = 8;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  amount: { minHeight: 96, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  amountText: { includeFontPadding: false },
  digits: { flexShrink: 1 },
  sizer: { opacity: 0, paddingRight: CARET_ROOM },
  input: { padding: 0 },
  centered: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  section: { marginTop: 8, gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  headerSave: { paddingRight: 14 },
  chip: { maxWidth: 220 * Math.max(1, PixelRatio.getFontScale()) },
  // One row keeps every name whole and the category in view. It runs to the screen's edge to show there is more.
  bleed: { marginHorizontal: -space.screen },
  names: { alignItems: 'flex-start', gap: 8, paddingHorizontal: space.screen, paddingBottom: 2 },
  link: { alignItems: 'flex-start' },
  footer: { borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.background },
  footerLine: { textAlign: 'center', paddingHorizontal: space.screen, paddingTop: 10 },
});
