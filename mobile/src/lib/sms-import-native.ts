import { bankSms } from './capabilities';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PermissionsAndroid, Platform } from 'react-native';
import { onboarding, canImportStoredSms } from './onboarding';
import { requireNativeModule } from 'expo';
import { readStoredCredentials } from './credential-store';
import { hasForegroundLocation, locate, requestForegroundLocation } from './current-location';
import { createSmsImporter, type IncomingSms } from './sms-import';
import { createPaymentLocation } from './payment-location';

const QUEUE_KEY = 'trackcrow.smsImports.v1';
const LOCATION_KEY = 'trackcrow.paymentLocation.v1';

export async function clearLegacyCapture() {
  await AsyncStorage.multiRemove([QUEUE_KEY, LOCATION_KEY, 'trackcrow.smsPermissionDecision']);
}
const native = bankSms && requireNativeModule<{
  sessionFingerprint(apiUrl: string, token: string): string;
}>('TrackCrowSms');
const { ACCESS_BACKGROUND_LOCATION } = PermissionsAndroid.PERMISSIONS;

async function readLocationEnabled() {
  return (await AsyncStorage.getItem(LOCATION_KEY)) === 'on';
}

export const smsImporter = createSmsImporter({
  readCredentials: async () => {
    if (!native) return null;
    const credentials = await readStoredCredentials();
    if (!credentials) return null;
    return { ...credentials, owner: native.sessionFingerprint(credentials.apiUrl, credentials.token) };
  },
  canImport: async (credentials) => {
    const setup = await onboarding.read(credentials.apiUrl);
    const granted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS);
    return canImportStoredSms(setup, granted ? 'granted' : 'denied');
  },
  readState: () => AsyncStorage.getItem(QUEUE_KEY),
  writeState: (state) => AsyncStorage.setItem(QUEUE_KEY, state),
  removeState: () => AsyncStorage.removeItem(QUEUE_KEY),
  now: Date.now,
  locationEnabled: readLocationEnabled,
  locate,
  post: async (credentials, payload) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`${credentials.apiUrl}/api/imports/sms`, {
        method: 'POST', credentials: 'omit', signal: controller.signal,
        headers: { Authorization: `Bearer ${credentials.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return response.status;
    } finally {
      clearTimeout(timeout);
    }
  },
});

export const paymentLocation = createPaymentLocation({
  readEnabled: readLocationEnabled,
  writeEnabled: (enabled) => AsyncStorage.setItem(LOCATION_KEY, enabled ? 'on' : 'off'),
  checkAccess: async () => {
    const foreground = await hasForegroundLocation();
    // Before Android 10, foreground location also covers background use.
    const background = foreground && (Number(Platform.Version) < 29 || (await PermissionsAndroid.check(ACCESS_BACKGROUND_LOCATION)));
    return { foreground, background };
  },
  requestForeground: async () => (await requestForegroundLocation()) === 'granted',
  requestBackground: async () => {
    if (Number(Platform.Version) < 29) return 'granted';
    // Android 11+ opens the app's location permission screen instead of a dialog.
    return PermissionsAndroid.request(ACCESS_BACKGROUND_LOCATION);
  },
  clearQueuedLocations: () => smsImporter.clearLocations(),
});

export async function handleIncomingSms(input: IncomingSms): Promise<void> {
  try {
    await smsImporter.handleIncoming(input);
  } catch {
    // Never log task data, credentials, SMS text, or HTTP exception contents.
  }
}
