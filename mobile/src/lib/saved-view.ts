import { createWriteQueue } from './write-queue';

const WRITE_INTERVAL = 5_000;

export type SavedStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

/** The last good copy of one screen, kept on the phone for the next cold or offline start. Sign-out clears it. */
export function createSavedView<T>(storage: SavedStorage, key: string, decode: (raw: string) => T | null) {
  const queue = createWriteQueue();
  let generation = 0;
  let snapshot: T | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastWrite = 0;

  function session() {
    const owner = generation;
    function persist() {
      timer = undefined;
      if (owner !== generation || !snapshot) return;
      lastWrite = Date.now();
      const data = JSON.stringify(snapshot);
      return queue.write(key, () => storage.setItem(key, data)).catch(() => undefined);
    }
    return {
      generation: owner,
      get snapshot() {
        return owner === generation ? snapshot : null;
      },
      save(next: T) {
        if (owner !== generation) return;
        snapshot = next;
        if (timer) return;
        const wait = lastWrite + WRITE_INTERVAL - Date.now();
        if (wait <= 0) return persist();
        timer = setTimeout(persist, wait);
      },
    };
  }

  return {
    session,
    async load() {
      const owner = generation;
      await queue.write(key, async () => {
        const raw = await storage.getItem(key);
        if (owner !== generation || raw === null) return;
        snapshot = decode(raw);
        if (!snapshot) await storage.removeItem(key);
      }).catch(() => undefined);
    },
    clear() {
      // Invalidate mounted screens immediately. Delete after even a native write already in progress.
      generation++;
      snapshot = null;
      clearTimeout(timer);
      timer = undefined;
      lastWrite = 0;
      return queue.write(key, () => storage.removeItem(key));
    },
  };
}
