import { requireOptionalNativeModule } from 'expo';
import { PermissionsAndroid } from 'react-native';

// A last known fix up to ten minutes old, else one quick fix capped at three seconds.
const MAX_AGE_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 3000;
const native = requireOptionalNativeModule<{
  lastLocation?(maxAgeMs: number, timeoutMs: number): Promise<string | null>;
}>('TrackCrowSms');
const { ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION } = PermissionsAndroid.PERMISSIONS;

export async function locate(): Promise<string | null> {
  if (!native?.lastLocation) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      native.lastLocation(MAX_AGE_MS, TIMEOUT_MS),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), TIMEOUT_MS + 1000); }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function hasForegroundLocation() {
  const [fine, coarse] = await Promise.all([
    PermissionsAndroid.check(ACCESS_FINE_LOCATION),
    PermissionsAndroid.check(ACCESS_COARSE_LOCATION),
  ]);
  return fine || coarse;
}

/** Asks for precise; Android 12+ lets the user pick approximate, which still counts. */
export async function requestForegroundLocation(): Promise<'granted' | 'denied' | 'blocked'> {
  const answers = Object.values(await PermissionsAndroid.requestMultiple([ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION]));
  if (answers.includes(PermissionsAndroid.RESULTS.GRANTED)) return 'granted';
  return answers.includes(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) ? 'blocked' : 'denied';
}
