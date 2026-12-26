import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type Credentials } from '../../lib/api/client';
import { fetchRecipientDetail } from '../../lib/api/recipients';
import { createRule, deleteRule } from '../../lib/api/rules';
import {
  categorizeTransaction,
  fetchCategorySuggestion,
  fetchTransaction,
  updateTransaction,
  type Transaction,
} from '../../lib/api/transactions';
import { amountOutliers } from '../../lib/amount-outliers';
import { categoryPath } from '../../lib/category-visuals';
import { filingHistory, historyLine, samePair, settledPair } from '../../lib/filing-history';
import { queryKeys } from '../../lib/query-keys';
import {
  batchProgress,
  dropStep,
  emptyDeck,
  filedCount,
  orderDeck,
  pendingRows,
  ruleAfterSave,
  saveChoice,
  sessionChoice,
  settleStep,
  stepOutcome,
  type DeckPair,
  revisitSkipped,
  skippedCount,
  startNextBatch,
  syncDeck,
  takeStep,
  type DeckState,
  type DeckStep,
} from '../../lib/review-deck';
import { draftInput, transactionDraft } from '../../lib/transaction-draft';
import { createWriteQueue } from '../../lib/write-queue';
import { useToast } from '../toast-host';
import { applyCategoryResult } from '../transactions/actions';
import { errorMessage, useInvalidateLedger } from '../transactions/shared';
import { useDeckRows } from './use-deck-rows';

export type { DeckPair };
type Step = DeckStep & {
  name: string;
  pair?: DeckPair;
  automated?: boolean;
  recipientUuid: string;
  rule?: Promise<string | null>;
};

/** Taps this soon after a new card appears were meant for the one before it. */
const SETTLE_MS = 350;

export function useReviewDeck(c: Credentials, startDate?: string, endDate?: string) {
  const client = useQueryClient();
  const toast = useToast();
  const invalidate = useInvalidateLedger(c);
  const source = useDeckRows(c, startDate, endDate);
  const { rows, largest, total } = source;
  const order = useMemo(() => orderDeck(rows, largest), [rows, largest]);
  const [state, setState] = useState<DeckState<Step>>(emptyDeck);
  const deck = syncDeck(state, order, total);
  if (deck !== state && order.length) setState(deck);
  const pending = pendingRows(deck, order);
  const current = pending.find((row) => row.uuid === deck.currentId) ?? null;

  const [writes] = useState(createWriteQueue);

  const finish = useRef(invalidate);
  useEffect(() => {
    finish.current = invalidate;
  });
  // Lists behind Review refresh once, after the last save has landed.
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      if (writes.used()) void writes.settled().then(() => finish.current());
    };
  }, [writes]);

  const suggestionQuery = (uuid: string) => ({
    queryKey: [...queryKeys.transaction(c.apiUrl, uuid), 'suggestion'],
    queryFn: ({ signal }: { signal: AbortSignal }) => fetchCategorySuggestion(c, uuid, signal),
  });
  const recipientQuery = (uuid: string) => ({
    queryKey: ['recipient', c.apiUrl, uuid, 'automation'],
    queryFn: ({ signal }: { signal: AbortSignal }) => fetchRecipientDetail(c, uuid, signal),
  });
  const suggestion = useQuery({ ...suggestionQuery(current?.uuid ?? ''), enabled: Boolean(current) });
  const recipient = useQuery({ ...recipientQuery(current?.recipientUuid ?? ''), enabled: Boolean(current) });
  const upcoming = current ? pending[pending.indexOf(current) + 1] : undefined;
  useEffect(() => {
    if (!upcoming) return;
    void client.prefetchQuery(suggestionQuery(upcoming.uuid));
    void client.prefetchQuery(recipientQuery(upcoming.recipientUuid));
    // The query options are rebuilt on every render; only the next card matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upcoming?.uuid, upcoming?.recipientUuid, client]);

  const served: DeckPair | null = suggestion.data?.suggestedCategoryUuid
    ? {
        categoryUuid: suggestion.data.suggestedCategoryUuid,
        subcategoryUuid: suggestion.data.suggestedSubcategoryUuid,
        category: suggestion.data.suggestedCategory ?? '',
        path: categoryPath(suggestion.data.suggestedCategory, suggestion.data.suggestedSubCategory) ?? '',
      }
    : null;
  const choice = current ? sessionChoice(deck.steps, current.recipientUuid) : undefined;
  const suggested = choice?.pair ?? served;
  const suggesting = Boolean(current) && !choice && suggestion.isPending;

  const history = useMemo(
    () => (recipient.data ? filingHistory(recipient.data.linkedTransactions) : null),
    [recipient.data],
  );
  const settled = history ? settledPair(history) : null;
  const agreed = Boolean(suggested) && samePair(settled, suggested);
  const sameRecipient = current ? order.filter((row) => row.recipientUuid === current.recipientUuid) : [];
  const waitingSame = current ? pending.filter((row) => row.recipientUuid === current.recipientUuid) : [];
  // An unusually large payment is never swept along, not even from its own card.
  const unusual = amountOutliers(waitingSame);
  const alike = waitingSame.filter((row) => !unusual.has(row.uuid));
  // Judged against everything ever paid to them, so the last card still says why it was left behind.
  const paidThem = recipient.data?.linkedTransactions ?? [];
  const larger = Boolean(current) && paidThem.length > 2 && amountOutliers(paidThem).has(current!.uuid);

  const suggestedKey = suggested ? `${suggested.categoryUuid}:${suggested.subcategoryUuid}` : '';
  const settling = useRef(false);
  useEffect(() => {
    settling.current = true;
    const timer = setTimeout(() => {
      settling.current = false;
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [current?.uuid, suggesting, suggestedKey]);

  async function save(txn: Transaction, pair: DeckPair, asSuggestion: boolean) {
    return saveChoice(asSuggestion, (suggested) =>
      categorizeTransaction(c, txn.uuid, {
        categoryUuid: pair.categoryUuid,
        subcategoryUuid: pair.subcategoryUuid,
        ...(suggested ? { classificationIntent: 'SUGGESTION' as const } : {}),
      }),
    );
  }

  async function saveAll(signal: AbortSignal, cards: Transaction[], pair: DeckPair, asSuggestion: boolean) {
    const failed: Transaction[] = [];
    let reason: unknown;
    await Promise.all(
      writes
        .writeEach(cards, (card) => save(card, pair, asSuggestion))
        .map((saved, index) =>
          saved.then(
            (result) => applyCategoryResult(client, c.apiUrl, result),
            (error: unknown) => {
              failed.push(cards[index]);
              reason = error;
            },
          ),
        ),
    );
    if (!failed.length || signal.aborted) return [];
    toast({
      message: `${failed.length === 1 ? `${failed[0].recipientDisplayName} wasn’t saved` : `${failed.length} payments weren’t saved`}, so ${failed.length === 1 ? 'it’s' : 'they’re'} back in the pile. ${errorMessage(reason)}`,
    });
    return failed.map((card) => card.uuid);
  }

  function refreshRules(recipientUuid: string) {
    void client.invalidateQueries({ queryKey: ['recipient', c.apiUrl, recipientUuid] });
    void client.invalidateQueries({ queryKey: ['rules', c.apiUrl] });
  }

  async function makeRule(card: Transaction, pair: DeckPair) {
    try {
      const rule = await createRule(c, {
        name: `File ${card.recipientDisplayName} under ${pair.category}`.slice(0, 100),
        isEnabled: true,
        conditions: { recipient: { equals: card.recipientUuid } },
        action: { type: 'CATEGORIZE', categoryUuid: pair.categoryUuid, subcategoryUuid: pair.subcategoryUuid },
      });
      refreshRules(card.recipientUuid);
      return rule.uuid;
    } catch (error) {
      toast({ message: `Filed, but the rule wasn’t saved. ${errorMessage(error)}` });
      return null;
    }
  }

  function file(pair: DeckPair, { all = false, always = false } = {}) {
    if (!current || settling.current) return;
    const cards = all ? alike : [current];
    const { recipientUuid, recipientDisplayName: name } = current;
    const attempt = new AbortController();
    const saved = saveAll(attempt.signal, cards, pair, !all && samePair(pair, served));
    const rule = always
      ? ruleAfterSave(saved, attempt.signal, () => makeRule(current, pair))
      : undefined;
    const step: Step = {
      kind: 'filed',
      uuids: cards.map((card) => card.uuid),
      name,
      recipientUuid,
      pair,
      saving: true,
      attempt,
      rule,
    };
    setState((old) => takeStep(old, order, step));
    void Promise.all([saved, rule]).then(([failed, ruleId]) => {
      setState((old) => settleStep(old, step, failed, Boolean(ruleId)));
    });
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  }

  const last = deck.steps.at(-1);
  // Whoever skips one payment to someone usually wants to pass the rest of them too.
  const skipsRest =
    waitingSame.length > 1 && last?.kind === 'skipped' && last.recipientUuid === current?.recipientUuid;

  function skip() {
    if (!current || settling.current) return;
    const cards = skipsRest ? waitingSame : [current];
    const step: Step = {
      kind: 'skipped',
      uuids: cards.map((card) => card.uuid),
      name: current.recipientDisplayName,
      recipientUuid: current.recipientUuid,
    };
    setState((old) => takeStep(old, order, step));
  }

  function undo() {
    if (!last) return;
    setState((old) => dropStep(old, last));
    if (last.kind !== 'filed') return;
    const cards = order.filter((row) => last.uuids.includes(row.uuid));
    const { recipientUuid, rule } = last;
    last.attempt?.abort();
    void rule?.then(async (uuid) => {
      if (!uuid) return;
      await deleteRule(c, uuid).catch((error) => toast({ message: `The rule is still there. ${errorMessage(error)}` }));
      refreshRules(recipientUuid);
    });
    const undone = writes
      .writeEach(cards, (card) => categorizeTransaction(c, card.uuid, { categoryUuid: null, subcategoryUuid: null }))
      .map((result, index) =>
        result.then(
          (value) => applyCategoryResult(client, c.apiUrl, value),
          (error: unknown) =>
            toast({ message: `Could not undo ${cards[index].recipientDisplayName}. ${errorMessage(error)}` }),
        ),
      );
    void Promise.all(undone).then(() => {
      if (left.current) void finish.current();
    });
  }

  async function saveNote(card: Transaction, remarks: string) {
    const input = draftInput({ ...transactionDraft(card), remarks }, card);
    if (!input) return;
    source.replace(card.uuid, { ...card, remarks: input.remarks ?? null });
    try {
      await writes.write(card.uuid, () => updateTransaction(c, card.uuid, input));
    } catch (error) {
      source.replace(card.uuid, card);
      toast({ message: `The note wasn’t saved. ${errorMessage(error)}` });
    }
  }

  /** Picks up what changed on the payment's own page. */
  async function refreshCard(uuid: string) {
    try {
      const fresh = await fetchTransaction(c, uuid);
      source.replace(uuid, fresh.categoryUuid ? null : fresh);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) source.replace(uuid, null);
    }
  }

  const saving = deck.steps.some((step) => step.saving);
  const filed = filedCount(deck);
  const skipped = skippedCount(deck);
  const remaining = Math.max(0, total - filed);
  const exhausted = !pending.length;
  // Filing while later pages load can shift rows past the page being read. Look once more at the end.
  const lookedAt = useRef(-1);
  const { status, load } = source;
  useEffect(() => {
    if (saving || !exhausted || status !== 'ready' || remaining <= skipped || lookedAt.current === filed) return;
    lookedAt.current = filed;
    void load();
  }, [saving, exhausted, status, remaining, skipped, filed, load]);
  return {
    source,
    current,
    progress: batchProgress(deck),
    filed,
    skipped,
    left: remaining,
    exhausted,
    canUndo: Boolean(last),
    lastFiled: last?.kind === 'filed',
    lastName: last?.name,
    lastOutcome: last && stepOutcome(last),
    saving,
    failed: Boolean(current && deck.failed.includes(current.uuid)),
    suggested,
    suggesting,
    context: choice
      ? `You just filed ${choice.count === 1 ? 'one' : choice.count} under ${choice.pair.path}`
      : history
        ? historyLine(history)
        : recipient.isError
          ? null
          : '',
    position: sameRecipient.length > 1 && current ? sameRecipient.indexOf(current) + 1 : 0,
    groupSize: sameRecipient.length,
    larger,
    largestFirst: largest.some((row) => row.uuid === current?.uuid),
    alike: alike.length,
    setAside: waitingSame.filter((row) => !alike.includes(row)),
    skipLabel: skipsRest ? `Skip all ${waitingSame.length}` : 'Skip',
    canFileAll:
      Boolean(current && !unusual.has(current.uuid)) &&
      alike.length > 1 &&
      Boolean(suggested) &&
      (agreed || Boolean(choice)),
    canAutomate:
      Boolean(suggested && recipient.data && !recipient.data.existingRuleUuid) && (agreed || (choice?.count ?? 0) >= 2),
    file,
    skip,
    undo,
    saveNote,
    refreshCard,
    nextBatch: () => setState((old) => startNextBatch(old, total)),
    revisit: () => setState((old) => revisitSkipped(old, order)),
  };
}
export type ReviewDeck = ReturnType<typeof useReviewDeck>;
