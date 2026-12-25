import { normalizeApiUrl, type Credentials } from './api/client';

const API_URL_KEY = 'trackcrow.apiUrl';
const TOKEN_KEY = 'trackcrow.token';
const METHOD_KEY = 'trackcrow.method';
const EMAIL_KEY = 'trackcrow.email';
const CHECK_KEY = 'trackcrow.check';
// Android's key store can refuse for a moment after an update or a restore, so ask again before giving up.
const RETRY_DELAYS_MS = [100, 400];

type SecureStorage = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};

/** An address this version no longer accepts means signing in again, not a phone that can't read. */
function savedAddress(value: string) {
  try {
    return normalizeApiUrl(value);
  } catch {
    return null;
  }
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Every failure is thrown with a message a person can read. A failed read is never reported as
 * signed out and never deletes anything: the saved sign-in may be readable again next time.
 */
export function createCredentialStore(storage: () => SecureStorage, wait: (ms: number) => Promise<void> = pause) {
  async function attempt<T>(work: (store: SecureStorage) => Promise<T>, message: string): Promise<T> {
    for (const delay of RETRY_DELAYS_MS) {
      try {
        return await work(storage());
      } catch {
        await wait(delay);
      }
    }
    try {
      return await work(storage());
    } catch {
      // The native message names keys and ciphers, so it is neither shown nor logged.
      throw new Error(message);
    }
  }
  const save = (key: string, value: string) =>
    attempt((store) => store.setItemAsync(key, value), 'Your phone could not save the sign-in. Try again.');

  return {
    read: () =>
      attempt(async (store): Promise<Credentials | null> => {
        const [address, token, method, email] = await Promise.all(
          [API_URL_KEY, TOKEN_KEY, METHOD_KEY, EMAIL_KEY].map((key) => store.getItemAsync(key)),
        );
        const apiUrl = address && savedAddress(address);
        if (!apiUrl || !token) return null;
        if ((await store.getItemAsync(TOKEN_KEY)) !== token) return null;
        if (method === 'google' && email) return { apiUrl, token, method: 'google', email };
        return { apiUrl, token, method: 'token' };
      }, 'Your phone could not read the saved sign-in.'),

    /** Throws when nothing can be saved now. Call it before removing a sign-in that still works. */
    async assertWritable() {
      await save(CHECK_KEY, '1');
    },

    async store(credentials: Credentials) {
      await save(API_URL_KEY, credentials.apiUrl);
      await save(METHOD_KEY, credentials.method);
      if (credentials.method === 'google') await save(EMAIL_KEY, credentials.email);
      else await attempt((store) => store.deleteItemAsync(EMAIL_KEY), 'Your phone could not save the sign-in. Try again.');
      // Commit the token last so background work sees only a complete new session.
      await save(TOKEN_KEY, credentials.token);
    },

    async clear() {
      // Without its token the rest is not a sign-in, so only the token has to go.
      await attempt(
        (store) => store.deleteItemAsync(TOKEN_KEY),
        'Your phone could not remove the sign-in. Open TrackCrow again and sign out once more.',
      );
      await Promise.allSettled([EMAIL_KEY, METHOD_KEY, API_URL_KEY].map(async (key) => storage().deleteItemAsync(key)));
    },
  };
}

const credentialStore = createCredentialStore(
  // Loaded on first use so tests run without it, and so a key store that fails to start is handled too.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  () => require('expo-secure-store') as typeof import('expo-secure-store'),
);
export const {
  read: readStoredCredentials,
  store: storeCredentials,
  clear: clearCredentials,
  assertWritable: assertCredentialsWritable,
} = credentialStore;
