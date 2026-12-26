import { useMutation, useQuery } from '@tanstack/react-query';
import { getStringAsync } from 'expo-clipboard';
import { uuid } from 'expo-modules-core';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';

import { CategoryChooser } from '../../components/category-chooser';
import { FormInput } from '../../components/form-controls';
import { StackScreen } from '../../components/screen';
import { useFiling } from '../../components/transactions/actions';
import { leaveAdding, TransactionSession, useInvalidateLedger } from '../../components/transactions/shared';
import { NamePayee } from '../../components/recipients/name-payee';
import { Button, InlineError, Panel, Skeleton, TextLink, type } from '../../components/ui';
import { importBankMessage } from '../../lib/api/bank-message';
import { fetchCategories } from '../../lib/api/categories';
import { ApiError, isNetworkError, isTimeoutError, type Credentials } from '../../lib/api/client';
import {
  deleteTransaction,
  fetchCategorySuggestion,
  fetchTransaction,
  type CategoryInput,
} from '../../lib/api/transactions';
import { bankDraft, MESSAGE_LIMIT, prepareBankImport, type BankImport, type BankMessage } from '../../lib/bank-message';
import { categoryPath } from '../../lib/category-visuals';
import { typedCurrency } from '../../lib/expense-defaults';
import { formatTransactionTime } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { queryKeys } from '../../lib/query-keys';
import { useSmsIngestion } from '../../lib/sms-ingestion';
import { startSetup } from '../../components/onboarding/start-setup';
import { clearShare, peekShare } from '../+native-intent';

type Stage =
  | { kind: 'empty' }
  | { kind: 'reading'; attempt: BankImport }
  | { kind: 'failed'; attempt: BankImport; offline: boolean }
  | { kind: 'duplicate'; attempt: BankImport; id: string | null; unreadable: boolean }
  | { kind: 'added'; id: string }
  | { kind: 'unreadable'; hints: BankMessage }
  | { kind: 'ignored' | 'money_in' | 'code' | 'not_a_payment' | 'removed' };

const notices = {
  ignored: 'A rule skipped this payment.',
  money_in: 'This looks like money coming in. TrackCrow only counts what you spend.',
  code: 'This looks like a security code. It stayed on your phone.',
  not_a_payment: 'We couldn’t find a payment in this message.',
  removed: 'Payment removed.',
};

function read(text: string): Stage {
  const attempt = prepareBankImport(text, uuid.v5);
  return typeof attempt === 'string' ? { kind: attempt } : { kind: 'reading', attempt };
}

function open(id: string) {
  router.push({ pathname: '/transactions/[id]', params: { id } });
}

export default function MessageScreen() {
  const { share, returnTo } = useLocalSearchParams<{ share?: string; returnTo?: string }>();
  return (
    <TransactionSession>
      {(credentials) => <Message key={share} share={share} returnTo={returnTo} credentials={credentials} />}
    </TransactionSession>
  );
}

function Message({ credentials: c, share, returnTo }: { credentials: Credentials; share?: string; returnTo?: string }) {
  const [stage, setStage] = useState<Stage>(() => {
    const text = share ? peekShare(share) : undefined;
    return text === undefined ? { kind: 'empty' } : read(text);
  });
  const invalidate = useInvalidateLedger(c);
  const added = useEffectEvent(() => {
    haptic('saved');
    void invalidate();
  });

  useEffect(() => {
    if (share) clearShare(share);
  }, [share]);

  // Raw text lives only in this screen, never in the query or mutation cache or the SMS queue.
  useEffect(() => {
    if (stage.kind !== 'reading') return;
    const { attempt } = stage;
    const controller = new AbortController();
    const { signal } = controller;
    async function send() {
      try {
        const result = await importBankMessage(c, attempt, signal);
        if (signal.aborted) return;
        switch (result.status) {
          case 'CREATED':
            setStage({ kind: 'added', id: result.uuid });
            added();
            break;
          case 'DUPLICATE':
            setStage({ kind: 'duplicate', attempt, id: result.uuid, unreadable: result.previousStatus === 'UNPARSEABLE' });
            break;
          case 'IGNORED':
            setStage({ kind: 'ignored' });
            break;
          case 'UNREADABLE':
            setStage({ kind: 'unreadable', hints: attempt.hints });
            break;
          default:
            setStage({ kind: 'failed', attempt, offline: false });
        }
      } catch (error) {
        if (!signal.aborted) setStage({ kind: 'failed', attempt, offline: isNetworkError(error) || isTimeoutError(error) });
      }
    }
    void send();
    return () => controller.abort();
  }, [c, stage]);

  const done = () => leaveAdding(returnTo);
  function manual(hints?: BankMessage) {
    router.replace({ pathname: '/transactions/new', params: { ...(hints && bankDraft(hints)), returnTo } });
  }

  const another = () => setStage({ kind: 'empty' });
  function content() {
    switch (stage.kind) {
      case 'empty':
        return <Entry onSubmit={(text) => setStage(read(text))} />;
      case 'reading':
        return (
          <>
            <Text accessibilityLiveRegion="polite" style={type.heading}>Reading the payment…</Text>
            <Text numberOfLines={4} style={type.muted}>{stage.attempt.message}</Text>
            <Skeleton height={100} />
          </>
        );
      case 'failed':
        return (
          <>
            <Text accessibilityRole="alert" style={type.body}>
              {stage.offline ? 'Can’t reach TrackCrow. Check your internet connection.' : 'Couldn’t add this payment.'}
            </Text>
            <Text numberOfLines={4} style={type.muted}>{stage.attempt.message}</Text>
            <Button label="Try again" onPress={() => setStage({ kind: 'reading', attempt: stage.attempt })} />
          </>
        );
      case 'added':
        return <Added credentials={c} id={stage.id} onRemoved={() => setStage({ kind: 'removed' })} done={done} another={another} />;
      case 'duplicate':
        return (
          <>
            <Text accessibilityLiveRegion="polite" style={type.name}>
              {stage.id ? 'You already have this payment' : 'You’ve used this message before'}
            </Text>
            <Existing credentials={c} id={stage.id} hints={stage.attempt.hints} />
            {stage.id ? <Button label="Open payment" onPress={() => open(stage.id!)} /> : null}
            {stage.unreadable ? <Button label="Add it by hand" onPress={() => manual(stage.attempt.hints)} /> : null}
            {stage.id ? <Text style={type.muted}>Is this a different payment?</Text> : null}
            <Button
              label="Add as a new payment"
              variant={stage.id || stage.unreadable ? 'secondary' : 'primary'}
              onPress={() => setStage({
                kind: 'reading',
                attempt: { ...stage.attempt, repeat: true, idempotencyKey: uuid.v4() },
              })}
            />
          </>
        );
      case 'unreadable':
        return (
          <>
            <Text accessibilityLiveRegion="polite" style={type.heading}>We couldn’t read all of this message</Text>
            <Text style={type.muted}>Add the payment by hand. We’ve filled in what we found.</Text>
            <Button label="Add it by hand" onPress={() => manual(stage.hints)} />
          </>
        );
      default:
        return (
          <>
            <Text accessibilityLiveRegion="polite" style={type.heading}>{notices[stage.kind]}</Text>
            <Button label="Paste another" onPress={another} />
            {stage.kind === 'not_a_payment' || stage.kind === 'money_in' ? (
              <Button label="Add an expense by hand" variant="secondary" onPress={() => manual()} />
            ) : null}
          </>
        );
    }
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <StackScreen title="Bank message" onBack={done}>
        {content()}
        {stage.kind === 'duplicate' || stage.kind === 'unreadable' || stage.kind === 'failed' ? (
          <Button label="Paste another" variant="secondary" onPress={another} />
        ) : null}
      </StackScreen>
    </KeyboardAvoidingView>
  );
}

function Entry({ onSubmit }: { onSubmit: (text: string) => void }) {
  const [text, setText] = useState('');
  const [pasting, setPasting] = useState(false);
  const [error, setError] = useState(false);
  async function paste() {
    Keyboard.dismiss();
    setPasting(true);
    try {
      const value = await getStringAsync();
      if (value.trim()) onSubmit(value);
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setPasting(false);
    }
  }
  return (
    <>
      <Text style={type.body}>Copy the message in your messages app, then tap below. TrackCrow reads it and adds the payment.</Text>
      <FormInput
        accessibilityLabel="Bank message"
        placeholder="Paste or type the message"
        multiline
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        maxLength={MESSAGE_LIMIT + 1}
        style={styles.input}
        value={text}
        editable={!pasting}
        onChangeText={(value) => { setText(value); setError(false); }}
      />
      <Text style={type.muted}>Your message goes to your TrackCrow account to be read. The text isn’t kept.</Text>
      {error ? <Text accessibilityRole="alert" style={type.error}>Copy a message first, then try again.</Text> : null}
      {text.trim() ? (
        <Button label="Add expense" onPress={() => { Keyboard.dismiss(); onSubmit(text); }} />
      ) : (
        <Button label="Paste and add" disabled={pasting} onPress={paste} />
      )}
    </>
  );
}

/** Two payments to one shop can cost the same, so the time says which one this is. */
function Existing({ credentials: c, id, hints }: { credentials: Credentials; id: string | null; hints: BankMessage }) {
  const payment = useQuery({
    queryKey: queryKeys.transaction(c.apiUrl, id ?? ''),
    queryFn: ({ signal }) => fetchTransaction(c, id!, signal),
    enabled: Boolean(id),
  }).data;
  const amount = payment?.amount ?? hints.amount;
  const payee = payment?.recipientDisplayName ?? hints.payee;
  if (!amount) return null;
  return (
    <View>
      <Text style={type.body}>{typedCurrency(amount)}{payee ? ` to ${payee}` : ''}</Text>
      {payment ? <Text style={type.muted}>{formatTransactionTime(payment.timestamp)}</Text> : null}
    </View>
  );
}

function Added({ credentials: c, id, onRemoved, done, another }: {
  credentials: Credentials;
  id: string;
  onRemoved: () => void;
  done: () => void;
  another: () => void;
}) {
  const sms = useSmsIngestion();
  const invalidate = useInvalidateLedger(c);
  const key = queryKeys.transaction(c.apiUrl, id);
  const undo = useMutation({
    mutationFn: () => deleteTransaction(c, id),
    onSuccess: () => {
      onRemoved();
      void invalidate();
    },
  });
  const payment = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => fetchTransaction(c, id, signal),
    enabled: !undo.isPending,
  });
  const txn = payment.data;
  const categories = useQuery({
    queryKey: queryKeys.categories(c.apiUrl),
    queryFn: ({ signal }) => fetchCategories(c, signal),
  });
  const suggestion = useQuery({
    queryKey: [...key, 'suggestion'],
    queryFn: ({ signal }) => fetchCategorySuggestion(c, id, signal),
    enabled: Boolean(txn && !txn.categoryUuid),
  });
  const filing = useFiling(c, categories.data ?? []);
  // A failure says so in the toast, and the choices stay where they are.
  const file = (input: CategoryInput) => void (txn && filing.file(txn, input).catch(() => undefined));
  const busy = undo.isPending || filing.busy;
  const usual = suggestion.data;
  const path = categoryPath(usual?.suggestedCategory, usual?.suggestedSubCategory);
  const current = categoryPath(txn?.category, txn?.subcategory);
  if ((payment.error instanceof ApiError && payment.error.status === 404) ||
      (undo.error instanceof ApiError && undo.error.status === 404)) {
    return (
      <>
        <Text style={type.heading}>{notices.removed}</Text>
        <Button label="Done" onPress={done} />
        <Button label="Paste another" variant="secondary" onPress={another} />
      </>
    );
  }

  return (
    <>
      <Panel style={styles.facts}>
        <View style={styles.row}>
          <Text accessibilityLiveRegion="polite" style={type.heading}>Payment added</Text>
          {/* Once it's filed, "Undo" would read as taking back the category. */}
          <TextLink
            label={current ? 'Remove' : 'Undo'}
            accessibilityLabel={current ? 'Remove this payment' : 'Undo adding this payment'}
            disabled={busy}
            onPress={() => undo.mutate()}
          />
        </View>
        {txn ? (
          <>
            <Text style={type.amount} numberOfLines={1} adjustsFontSizeToFit>{typedCurrency(txn.amount)}</Text>
            <Text style={type.name}>{txn.recipientDisplayName}</Text>
            <NamePayee credentials={c} recipientUuid={txn.recipientUuid} name={txn.recipientDisplayName} disabled={busy} />
            <Text style={type.body}>{formatTransactionTime(txn.timestamp)}</Text>
          </>
        ) : payment.isPending ? <Skeleton height={120} /> : null}
        <View style={styles.row}>
          <TextLink label="Edit details" disabled={busy} onPress={() => open(id)} />
          <TextLink label="Paste another" disabled={busy} onPress={another} />
        </View>
      </Panel>
      {payment.isError ? <InlineError message="Couldn’t load this payment." onRetry={() => void payment.refetch()} /> : null}
      {undo.isError ? <InlineError message="Couldn’t remove this payment." disabled={busy} onRetry={() => undo.mutate()} /> : null}
      <Button label="Done" onPress={done} disabled={busy} />
      {txn ? (
        <>
          <Text accessibilityLiveRegion="polite" style={type.heading}>{current ? `Filed under ${current}` : 'File it under'}</Text>
          {!current && path && usual?.suggestedCategoryUuid ? (
            <Button
              variant="secondary"
              label={`Usually ${path}`}
              accessibilityLabel={`File under ${path}, suggested`}
              disabled={busy}
              onPress={() => file({
                categoryUuid: usual.suggestedCategoryUuid,
                subcategoryUuid: usual.suggestedSubcategoryUuid,
                classificationIntent: 'SUGGESTION',
              })}
            />
          ) : null}
          {categories.isPending ? <Skeleton height={150} /> : categories.isError ? (
            <InlineError message="Couldn’t load categories." onRetry={() => void categories.refetch()} />
          ) : (
            <CategoryChooser categories={categories.data} selected={txn} disabled={busy} onSelect={file} />
          )}
        </>
      ) : null}
      {txn && sms.ready && !sms.enabled ? (
        <View style={styles.automatic}>
          <Text style={type.muted}>TrackCrow can pick up this bank’s messages by itself.</Text>
          <TextLink label="Automatically track payments" onPress={() => void startSetup(c.apiUrl).catch(() => undefined)} />
        </View>
      ) : null}
      {filing.sheets}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  input: { minHeight: 116, maxHeight: 210 },
  automatic: { alignItems: 'flex-start', gap: 4, marginTop: 12 },
  facts: { paddingHorizontal: 16, paddingVertical: 8, gap: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, columnGap: 16, rowGap: 16 },
});
