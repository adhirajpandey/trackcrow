/**
 * Saves payments one after another. A payment takes its place in line as soon as it is asked for, so a later
 * change to it can never be overtaken by an earlier one that was still waiting for other payments.
 */
export function createWriteQueue() {
  const last = new Map<string, Promise<unknown>>();

  function write<T>(uuid: string, job: () => Promise<T>, after?: Promise<unknown>): Promise<T> {
    const next = Promise.allSettled([last.get(uuid), after]).then(job);
    last.set(uuid, next);
    return next;
  }

  /** Lines up a change to each payment at once, then makes them one at a time. A failure doesn't stop the rest. */
  function writeEach<R extends { uuid: string }, T>(rows: R[], job: (row: R) => Promise<T>): Promise<T>[] {
    let turn: Promise<T> | undefined;
    return rows.map((row) => (turn = write(row.uuid, () => job(row), turn)));
  }

  return {
    write,
    writeEach,
    /** Resolves once everything asked for so far has been saved or has failed. */
    settled: () => Promise.allSettled([...last.values()]),
    used: () => last.size > 0,
  };
}
