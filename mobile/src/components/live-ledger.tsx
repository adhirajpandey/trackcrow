import { focusManager, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useSmsIngestion } from '../lib/sms-ingestion';

/** Keeps open screens current: when the app comes back, and as soon as a bank SMS becomes a payment. */
export function LiveLedger() {
  const client = useQueryClient();
  const { lastImportAt } = useSmsIngestion();
  const seen = useRef(lastImportAt);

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

  return null;
}
