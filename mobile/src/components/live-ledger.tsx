import { focusManager, useQueryClient } from '@tanstack/react-query';
import { router, usePathname } from 'expo-router';
import { useEffect, useEffectEvent, useRef } from 'react';
import { AppState } from 'react-native';
import { fetchTransaction } from '../lib/api/transactions';
import { useCredentials } from '../lib/credentials';
import { typedCurrency } from '../lib/expense-defaults';
import { queryKeys } from '../lib/query-keys';
import { useSmsIngestion } from '../lib/sms-ingestion';
import { useToast } from './toast-host';

/** Keeps open screens current: when the app comes back, and as soon as a bank SMS becomes a payment. */
export function LiveLedger() {
  const client = useQueryClient();
  const toast = useToast();
  const pathname = usePathname();
  const { state } = useCredentials();
  const { lastImportAt, lastCreated } = useSmsIngestion();
  const seen = useRef(lastImportAt);
  const arrived = useRef<string[]>([]);

  useEffect(() => {
    // React Query refetches what has gone stale once it hears the app is in use again.
    const subscription = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (lastImportAt === seen.current) return;
    seen.current = lastImportAt;
    void client.invalidateQueries();
  }, [client, lastImportAt]);

  // A payment that appears by itself, while someone is looking, says so.
  const announce = useEffectEvent(async () => {
    const ids = arrived.current.splice(0);
    if (state.status !== 'ready' || pathname.startsWith('/onboarding')) return;
    if (ids.length > 1) return toast({ message: `${ids.length} payments added from your bank messages` });
    const { credentials: c } = state;
    const [id] = ids;
    try {
      const txn = await client.fetchQuery({
        queryKey: queryKeys.transaction(c.apiUrl, id),
        queryFn: ({ signal }) => fetchTransaction(c, id, signal),
      });
      toast({
        message: `${typedCurrency(txn.amount)} to ${txn.recipientDisplayName} added`,
        action: { label: 'Open', onPress: () => router.push({ pathname: '/transactions/[id]', params: { id } }) },
      });
    } catch {
      // The list still shows it.
    }
  });
  useEffect(() => {
    if (!lastCreated || AppState.currentState !== 'active') return;
    arrived.current.push(lastCreated);
    // Messages that waited for internet arrive together.
    const timer = setTimeout(() => void announce(), 700);
    return () => clearTimeout(timer);
  }, [lastCreated]);

  return null;
}
