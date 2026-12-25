// The order and progress of Review, kept free of React so the rules are easy to test.
export type DeckRow = { uuid: string; recipientUuid: string };
export type DeckStep = { kind: 'filed' | 'skipped'; uuids: string[] };
export type DeckState<S extends DeckStep = DeckStep> = {
  /** Everything done so far, oldest first. Undo removes the last step. */
  steps: S[];
  /** The card on screen. It stays put while more pages load behind it. */
  currentId: string | null;
  /** How many payments were handled before this batch began. */
  batchStart: number;
  batchSize: number;
};

const BATCH = 20;
/** Finish a slightly longer queue in one go instead of leaving a handful behind. */
const BATCH_SLACK = 5;

export const emptyDeck: DeckState<never> = { steps: [], currentId: null, batchStart: 0, batchSize: 0 };

/** Keeps the newest-first order of recipients, with each recipient's payments together. */
export function orderDeck<T extends DeckRow>(rows: T[]): T[] {
  const groups = new Map<string, Map<string, T>>();
  for (const row of rows) {
    const group = groups.get(row.recipientUuid) ?? new Map<string, T>();
    if (!group.has(row.uuid)) group.set(row.uuid, row);
    groups.set(row.recipientUuid, group);
  }
  return [...groups.values()].flatMap((group) => [...group.values()]);
}

const uuidsOf = (state: DeckState, kind: DeckStep['kind']) =>
  state.steps.filter((step) => step.kind === kind).flatMap((step) => step.uuids);
export const filedCount = (state: DeckState) => uuidsOf(state, 'filed').length;
export const skippedCount = (state: DeckState) => uuidsOf(state, 'skipped').length;
const handledCount = (state: DeckState) => filedCount(state) + skippedCount(state);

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
  const next = { ...state, steps: [...state.steps, step] };
  const pending = pendingRows(next, order);
  // The rest of the same recipient first, so a run of similar payments stays together.
  const from = order.findIndex((row) => row.uuid === step.uuids[0]);
  const following = pending.find((row) => order.indexOf(row) > from) ?? pending[0];
  return { ...next, currentId: following?.uuid ?? null };
}

/** Removes a step, by default the last one, and brings its first card back. */
export function dropStep<S extends DeckStep>(state: DeckState<S>, step = state.steps.at(-1)): DeckState<S> {
  if (!step || !state.steps.includes(step)) return state;
  const steps = state.steps.filter((item) => item !== step);
  const handled = handledCount({ ...state, steps });
  return { ...state, steps, currentId: step.uuids[0], batchStart: Math.min(state.batchStart, handled) };
}

/** Returns cards whose save failed, without disturbing the rest of their step. */
export function returnCards<S extends DeckStep>(state: DeckState<S>, uuids: string[]): DeckState<S> {
  const failed = new Set(uuids);
  const steps = state.steps
    .map((step) =>
      step.uuids.some((uuid) => failed.has(uuid))
        ? { ...step, uuids: step.uuids.filter((uuid) => !failed.has(uuid)) }
        : step,
    )
    .filter((step) => step.uuids.length);
  return { ...state, steps, currentId: state.currentId ?? uuids[0] ?? null };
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
