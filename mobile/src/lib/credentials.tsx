import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  exchangeGoogleIdToken,
  fetchGoogleClientId,
  fetchRecentTransactions,
  normalizeApiUrl,
  revokeSession,
  type Credentials,
} from './api';
import { getGoogleIdToken, googleSignOut } from './google-sign-in';
import { createLastFigures, type FigureSession } from './last-figures';
import { createLastPayments, type PaymentSession } from './last-payments';
import * as session from './session';
import {
  assertCredentialsWritable,
  clearCredentials,
  readStoredCredentials,
  storeCredentials,
} from './credential-store';
import { smsImporter } from './sms-import-native';

type CredentialsState =
  | { status: 'loading' }
  /** `unreadable`: a sign-in is saved, but the phone could not open it this time. */
  | { status: 'missing'; unreadable?: boolean }
  | { status: 'ready'; credentials: Credentials; figures: FigureSession; payments: PaymentSession };

type CredentialsContextValue = {
  state: CredentialsState;
  /** Throws with a user-facing message. Leaves the current state unchanged on failure or cancel. */
  signInWithGoogle: (apiUrl: string) => Promise<session.GoogleSignInResult>;
  /** Validates against the transactions API before storing. Throws with a user-facing message. */
  connectWithToken: (apiUrl: string, token: string) => Promise<void>;
  /** Always clears local credentials, and reports whether the server token was revoked. */
  disconnect: () => Promise<session.ServerRevocation>;
};

const CredentialsContext = createContext<CredentialsContextValue | null>(null);

const version = Constants.expoConfig?.version ?? 'unknown';
const figures = createLastFigures(AsyncStorage, version);
const payments = createLastPayments(AsyncStorage, version);
const clearSaved = () => Promise.all([figures.clear(), payments.clear()]);
const ready = (credentials: Credentials): CredentialsState =>
  ({ status: 'ready', credentials, figures: figures.session(), payments: payments.session() });

async function storeNewSession(credentials: Credentials) {
  // Keep the current sign-in and its waiting SMS when the phone cannot save a new one.
  await assertCredentialsWritable();
  await clearSaved();
  await smsImporter.clear();
  await clearCredentials();
  await storeCredentials(credentials);
}

export function CredentialsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CredentialsState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    Promise.all([readStoredCredentials(), figures.load(), payments.load()])
      .then(([credentials]) => {
        if (!active) return;
        setState(credentials ? ready(credentials) : { status: 'missing' });
      })
      .catch(() => {
        if (active) setState({ status: 'missing', unreadable: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const signInWithGoogle = useCallback(async (apiUrl: string) => {
    const result = await session.signInWithGoogle(apiUrl, {
      fetchGoogleClientId,
      getGoogleIdToken,
      exchangeGoogleIdToken,
      storeCredentials: storeNewSession,
    });
    if (result.status === 'signed-in') setState(ready(result.credentials));
    return result;
  }, []);

  const connectWithToken = useCallback(async (apiUrl: string, token: string) => {
    const credentials: Credentials = { apiUrl: normalizeApiUrl(apiUrl), token: token.trim(), method: 'token' };
    await fetchRecentTransactions(credentials, 1);
    await storeNewSession(credentials);
    setState(ready(credentials));
  }, []);

  const current = state.status === 'ready' ? state.credentials : null;
  const disconnect = useCallback(async () => {
    // Rejected sessions take this same path. Invalidate saved screens before waiting for the server.
    const cleared = clearSaved().catch(() => undefined);
    try {
      return await session.signOut(current, { revokeSession, googleSignOut, clearCredentials, clearSmsQueue: smsImporter.clear });
    } finally {
      await cleared;
      setState({ status: 'missing' });
    }
  }, [current]);

  const value = useMemo(
    () => ({ state, signInWithGoogle, connectWithToken, disconnect }),
    [state, signInWithGoogle, connectWithToken, disconnect],
  );
  return <CredentialsContext.Provider value={value}>{children}</CredentialsContext.Provider>;
}

export function useCredentials() {
  const value = useContext(CredentialsContext);
  if (!value) throw new Error('useCredentials must be used inside CredentialsProvider');
  return value;
}
