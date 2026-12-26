import { requireOptionalNativeModule } from 'expo';
import { Linking } from 'react-native';
import { colors } from '../theme';
import { setTwelveHour } from './clock';

const native = requireOptionalNativeModule<{
  is24HourClock?(): boolean;
  installedFromFile?(): boolean;
  alwaysLocationLabel?(): string | null;
  showGuide?(config: string): Promise<boolean>;
  hideGuide?(): Promise<void>;
  openAppInfo?(): Promise<boolean>;
}>('TrackCrowSms');

/** Times read like the phone's own clock. */
export const followPhoneClock = () => setTwelveHour(native?.is24HourClock?.() === false);

/** Android holds back SMS access for these installs until the person allows it. */
export const installedFromFile = () => native?.installedFromFile?.() ?? false;

/** Android's own words for background location, in the phone's language. */
export const alwaysLocationLabel = () => native?.alwaysLocationLabel?.() || 'Allow all the time';

export type FloatingStep = { text: string; label: string; menu?: boolean };

/**
 * Keeps a small window with these steps over Android's settings. It resolves once the window is up, so
 * settings opens underneath, or right away when the phone can't show one: the page has the same steps.
 */
export async function showFloatingGuide(steps: FloatingStep[], permission: string, done: string) {
  try {
    await native?.showGuide?.(JSON.stringify({
      // Lifting the restriction doesn't grant SMS yet, so nothing brings the person back by itself.
      title: steps.some((step) => step.menu) ? 'Tap these, then go back' : 'Tap these in order',
      steps,
      permission,
      done,
      back: 'Tap here to go back',
      colors: {
        paper: colors.background, card: colors.card, ink: colors.foreground, muted: colors.mutedForeground,
        line: colors.line, ring: colors.active, dot: colors.accent, done: colors.primary, onDone: colors.primaryForeground,
      },
    }));
  } catch {
    // The steps on the page are enough.
  }
}

/** This app's page in Android's settings. */
export async function openAppInfo() {
  if (!(await native?.openAppInfo?.().catch(() => false))) await Linking.openSettings();
}

export const hideFloatingGuide = () => native?.hideGuide?.().catch(() => undefined);
