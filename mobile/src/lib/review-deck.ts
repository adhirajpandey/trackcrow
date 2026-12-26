// The order and progress of Review, kept free of React so the rules are easy to test.
import { ApiError } from './api/client';
import { samePair, type FiledPair } from './filing-history';

export async function saveChoice<T>(suggested: boolean, write: (asSuggestion: boolean) => Promise<T>) {
  try {
    return await write(suggested);
  } catch (error) {
    // The suggestion changed after it was shown. Retry the explicit choice once.
    if (suggested && error instanceof ApiError && error.status === 409) return write(false);
    throw error;
  }
}

export async function ruleAfterSave(
  saved: Promise<string[]>,
  signal: AbortSignal,
  makeRule: () => Promise<string | null>,
) {
  const failed = await saved;
  return !failed.length && !signal.aborted ? makeRule() : null;
}

export type DeckPair = Omit<FiledPair, 'count'>;
export type DeckRow = { uuid: string; recipientUuid: string };
export type DeckStep = { kind: 'filed' | 'skipped'; uuids: string[]; saving?: boolean; attempt?: AbortController };
type ChoiceStep = DeckStep & { recipientUuid: string; pair?: DeckPair };

/**
 * Replay surviving choices in tap order, regardless of response order. A save still on its way counts,
 * so the next card's suggestion never changes under a finger. A failed one is gone once it settles.
 */
export function sessionChoice(steps: ChoiceStep[], recipientUuid: string) {
  let choice: { pair: DeckPair; count: number } | undefined;
  for (const { kind, pair, recipientUuid: payee, uuids } of steps) {
    if (kind !== 'filed' || !pair || payee !== recipientUuid) continue;
    const previous: number = choice && samePair(choice.pair, pair) ? choice.count : 0;
    choice = { pair, count: previous + uuids.length };
  }
  return choice;
}

export function stepOutcome(step: DeckStep & { pair?: DeckPair; automated?: boolean }) {
  const count = step.uuids.length > 1 ? `${step.uuids.length} ` : '';
  if (step.kind === 'skipped') return `${count}skipped for now`;
  return `${count}filed under ${step.pair?.path}${step.automated ? ', now and always' : ''}`;
}
export type DeckState<S extends DeckStep = DeckStep> = {
  /** Everything done so far, oldest first. Undo removes the last step. */
  steps: S[];
  failed: string[];
  /** The card on screen. It stays put while more pages load behind it. */
  currentId: string | null;
  /** How many payments were handled before this batch began. */
  batchStart: number;
  batchSize: number;
};

const BATCH = 20;
/** Finish a slightly longer queue in one go instead of leaving a handful behind. */
const BATCH_SLACK = 5;

export const emptyDeck: DeckState<never> = { steps: [], failed: [], currentId: null, batchStart: 0, batchSize: 0 };

/** A long queue opens with its largest payments, because they change the month the most. */
export const LARGEST = 5;
export const startsWithLargest = (total: number) => total > LARGEST * 2;

/** Keeps the newest-first order of recipients, with each recipient's payments together. */
export function orderDeck<T extends DeckRow>(rows: T[], largest: T[] = []): T[] {
  // Keep the amount snapshot separate. An older payment may not be in any loaded page yet.
  const first = new Map(largest.map((row) => [row.uuid, row]));
  const groups = new Map<string, Map<string, T>>();
  for (const row of rows) {
    const group = groups.get(row.recipientUuid) ?? new Map<string, T>();
    if (!group.has(row.uuid)) group.set(row.uuid, row);
    groups.set(row.recipientUuid, group);
  }
  const rest = [...groups.values()].flatMap((group) => [...group.values()]).filter((row) => !first.has(row.uuid));
  return [...first.values(), ...rest];
}

const uuidsOf = (state: DeckState, kind: DeckStep['kind']) =>
  state.steps.filter((step) => step.kind === kind).flatMap((step) => step.uuids);
export const filedCount = (state: DeckState) => uuidsOf(state, 'filed').length;
export const skippedCount = (state: DeckState) => uuidsOf(state, 'skipped').length;
const handledCount = (state: DeckState) => state.steps.reduce((count, step) => count + step.uuids.length, 0);

export function pendingRows<T extends DeckRow>(state: DeckState, order: T[]): T[] {
  const handled = new Set(state.steps.flatMap((step) => step.uuids));
  return order.filter((row) => !handled.has(row.uuid));
}

export function batchSizeFor(remaining: number) {
  return remaining <= BATCH + BATCH_SLACK ? remaining : BATCH;
}

/** Shows the first waiting card, and starts a batch when none is running. */
export function syncDeck<S extends DeckStep>(state: DeckState<S>, order: DeckRow[], total: number): DeckState<S> {
  const pending = pendingRows(state, order);
  const currentId = pending.some((row) => row.uuid === state.currentId)
    ? state.currentId
    : (pending[0]?.uuid ?? null);
  const batchSize = state.batchSize || batchSizeFor(Math.max(total - handledCount(state), pending.length));
  return currentId === state.currentId && batchSize === state.batchSize ? state : { ...state, currentId, batchSize };
}

export function takeStep<S extends DeckStep>(state: DeckState<S>, order: DeckRow[], step: S): DeckState<S> {
  const next = {
    ...state,
    steps: [...state.steps, step],
    failed: state.failed.filter((id) => !step.uuids.includes(id)),
  };
  const pending = pendingRows(next, order);
  // The rest of the same recipient first, so a run of similar payments stays together.
  const from = order.findIndex((row) => row.uuid === step.uuids[0]);
  const following = pending.find((row) => order.indexOf(row) > from) ?? pending[0];
  return { ...next, currentId: following?.uuid ?? null };
}

/** Removes a step, by default the last one, and brings its first card back. */
export function dropStep<S extends DeckStep>(state: DeckState<S>, step = state.steps.at(-1)): DeckState<S> {
  // A save may have settled between rendering Undo and handling the tap.
  if (step?.attempt) step = state.steps.find((item) => item.attempt === step?.attempt);
  if (!step || !state.steps.includes(step)) return state;
  const steps = state.steps.filter((item) => item !== step);
  const handled = handledCount({ ...state, steps });
  return { ...state, steps, currentId: step.uuids[0], batchStart: Math.min(state.batchStart, handled) };
}

/**
 * An undo removes this particular attempt. A late response must never settle a retry
 * of the same payment. Keep failures in card order even when responses arrive out of order.
 */
export function settleStep<S extends DeckStep>(
  state: DeckState<S>,
  attempt: S,
  failures: string[],
  automated = false,
): DeckState<S> {
  if (!state.steps.includes(attempt)) return state;
  const returned = attempt.uuids.filter((id) => failures.includes(id));
  const uuids = attempt.uuids.filter((id) => !failures.includes(id));
  const steps = state.steps
    .map((step) => (step === attempt ? { ...step, saving: false, uuids, automated } : step))
    .filter((step) => step.uuids.length);
  return {
    ...state,
    steps,
    failed: [...state.failed, ...returned],
    currentId: state.currentId ?? returned[0] ?? null,
  };
}

export function batchProgress(state: DeckState) {
  const done = Math.max(0, handledCount(state) - state.batchStart);
  return { done: Math.min(done, state.batchSize), size: state.batchSize, complete: done >= state.batchSize };
}

export function startNextBatch<S extends DeckStep>(state: DeckState<S>, total: number): DeckState<S> {
  const handled = handledCount(state);
  return { ...state, batchStart: handled, batchSize: batchSizeFor(Math.max(0, total - handled)) };
}

/** Puts skipped cards back in the pile for another look. */
export function revisitSkipped<S extends DeckStep>(state: DeckState<S>, order: DeckRow[]): DeckState<S> {
  const kept = { ...state, steps: state.steps.filter((step) => step.kind === 'filed') };
  const pending = pendingRows(kept, order);
  return {
    ...kept,
    currentId: pending[0]?.uuid ?? null,
    batchStart: handledCount(kept),
    batchSize: batchSizeFor(pending.length),
  };
}
