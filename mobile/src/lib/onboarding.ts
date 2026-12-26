import { useEffect, useState } from 'react';
import { DEFAULT_API_URL, normalizeApiUrl } from './api/client';

export type SetupStep = 'welcome' | 'sms' | 'unsupported' | 'permission' | 'location' | 'accounts' | 'done';

const SETUP_STEPS: ReadonlySet<string> = new Set<SetupStep>([
  'welcome',
  'sms',
  'unsupported',
  'permission',
  'location',
  'accounts',
  'done',
]);

export type SetupState = {
  complete: boolean;
  mode: 'manual' | 'sms';
  /** In-progress step stack saved while setup is incomplete, so reopening returns here. */
  history?: SetupStep[];
};

export function supportsBankSms(extra?: Record<string, unknown> | null): boolean {
  return extra?.bankSms !== false;
}

export function privacyPolicyUrl(apiUrl: string): string {
  return `${normalizeApiUrl(apiUrl)}/privacy`;
}

export function sanitizeSetupHistory(value: unknown, smsSupported = true): SetupStep[] {
  if (!Array.isArray(value)) return [];
  const valid = value.filter(
    (item): item is SetupStep => typeof item === 'string' && SETUP_STEPS.has(item) && item !== 'welcome',
  );
  const filtered = smsSupported ? valid : valid.filter((item) => item === 'done');
  const deduped: SetupStep[] = [];
  for (const step of filtered) {
    if (deduped.at(-1) !== step) deduped.push(step);
  }
  return deduped.slice(-8);
}

type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};
const listeners = new Set<() => void>();
export function subscribeSetup(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function createOnboarding(storage: () => Promise<Storage>) {
  const key = (url: string) => `trackcrow.onboarding.v1:${normalizeApiUrl(url)}`;
  // Only Back during this run can cancel a restart. A cold launch still resumes incomplete setup.
  let restart: { key: string; previous: SetupState } | null = null;
  return {
    async read(url: string): Promise<SetupState | null> {
      const raw = await (await storage()).getItem(key(url));
      if (raw === null) return null;
      // Only an absent record qualifies for the legacy upgrade exception.
      try {
        const value = JSON.parse(raw);
        if (!value || typeof value.complete !== 'boolean' || !['manual', 'sms'].includes(value.mode)) {
          return { complete: false, mode: 'manual' };
        }
        if (value.complete) return { complete: true, mode: value.mode };
        const history = sanitizeSetupHistory(value.history);
        return history.length ? { complete: false, mode: value.mode, history } : { complete: false, mode: value.mode };
      } catch {
        return { complete: false, mode: 'manual' };
      }
    },
    async save(url: string, value: SetupState) {
      const next: SetupState = value.complete
        ? { complete: true, mode: value.mode }
        : value.history?.length
          ? { complete: false, mode: value.mode, history: sanitizeSetupHistory(value.history) }
          : { complete: false, mode: value.mode };
      await (await storage()).setItem(key(url), JSON.stringify(next));
      if (next.complete && restart?.key === key(url)) restart = null;
      listeners.forEach((listener) => listener());
    },
    async clear(url: string) {
      // Retain an explicit incomplete state so an upgrade check cannot skip a rerun.
      const previous = await this.read(url);
      await this.save(url, { complete: false, mode: 'manual' });
      restart = previous?.complete ? { key: key(url), previous } : null;
    },
    canCancel(url: string) {
      return restart?.key === key(url);
    },
    async cancel(url: string) {
      if (restart?.key === key(url)) await this.save(url, restart.previous);
    },
  };
}
export function shouldSkipOnboarding(
  setup: SetupState | null,
  signedIn: boolean,
  permissionGranted: boolean,
  previouslyDecided: boolean,
) {
  return setup?.complete === true || (setup === null && signedIn && (permissionGranted || previouslyDecided));
}
export const onboarding = createOnboarding(async () => {
  // Defer native storage for unit tests, but keep it in Metro's main bundle.
  type NativeStorage = typeof import('@react-native-async-storage/async-storage');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const storage = require('@react-native-async-storage/async-storage') as NativeStorage;
  return storage.default;
});
export { DEFAULT_API_URL };

export function useSetupMode(apiUrl: string) {
  const [setup, setSetup] = useState<{ apiUrl: string; mode: SetupState['mode'] | null } | null>(null);
  useEffect(() => {
    let active = true;
    let latestRead = 0;
    const update = () => {
      const read = ++latestRead;
      void onboarding
        .read(apiUrl)
        .then((value) => {
          if (active && read === latestRead) setSetup({ apiUrl, mode: value?.mode ?? null });
        })
        .catch(() => {
          if (active && read === latestRead) setSetup({ apiUrl, mode: 'manual' });
        });
    };
    update();
    const remove = subscribeSetup(update);
    return () => {
      active = false;
      remove();
    };
  }, [apiUrl]);
  return { mode: setup?.apiUrl === apiUrl ? setup.mode : null, ready: setup?.apiUrl === apiUrl };
}

export function canImportSms(mode: SetupState['mode'] | null, permission: string) {
  return mode === 'sms' && permission === 'granted';
}

/** An absent record with permission is the pre-onboarding upgrade path. */
export function canImportStoredSms(setup: SetupState | null, permission: string) {
  return permission === 'granted' && (setup === null || canImportSms(setup.mode, permission));
}

export function setupStep(
  history: SetupStep[],
  signedIn: boolean,
  accounts?: { name: string }[],
  smsSupported = true,
): SetupStep {
  if (!signedIn) return 'welcome';
  if (!smsSupported) return 'done';
  const step = history.at(-1) ?? 'sms';
  if (step === 'accounts' && accounts && accounts.every(({ name }) => name.trim())) return 'done';
  return step;
}

/** Pops back to the previous visible step, skipping steps that now auto-resolve to the current one. */
export function stepBack(
  history: SetupStep[],
  accounts?: { name: string }[],
  smsSupported = true,
): SetupStep[] {
  if (!history.length) return [];
  const current = setupStep(history, true, accounts, smsSupported);
  let next = history.slice(0, -1);
  while (next.length && setupStep(next, true, accounts, smsSupported) === current) {
    next = next.slice(0, -1);
  }
  return next;
}

export type SetupProgress = {
  current: number;
  total: number;
  percent: number;
  label: string;
};

export function setupProgress(
  step: SetupStep,
  {
    smsSupported,
    mode,
    history,
  }: { smsSupported: boolean; mode: SetupState['mode']; history: SetupStep[] },
): SetupProgress {
  if (!smsSupported) {
    const current = step === 'welcome' ? 1 : 2;
    return { current, total: 2, percent: current === 1 ? 50 : 100, label: `Step ${current} of 2` };
  }
  const hasLocation = history.includes('location') || mode === 'sms';
  const shownAccounts = history.includes('accounts') && (step === 'accounts' || history.includes('done'));
  let current: number;
  let total: number;
  if (step === 'welcome') {
    current = 1;
    total = 3;
  } else if (step === 'sms' || step === 'unsupported' || step === 'permission') {
    current = 2;
    total = 3;
  } else if (step === 'location') {
    current = 3;
    total = 4;
  } else if (step === 'accounts') {
    current = hasLocation ? 4 : 3;
    total = current + 1;
  } else {
    total = 3 + (hasLocation ? 1 : 0) + (shownAccounts ? 1 : 0);
    current = total;
  }
  return {
    current,
    total,
    percent: Math.round((current / total) * 100),
    label: `Step ${current} of ${total}`,
  };
}
