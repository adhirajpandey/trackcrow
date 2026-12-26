import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { subscribeUnauthorized } from '../lib/api/client';
import { useCredentials } from '../lib/credentials';
import { Skeleton } from './ui';
export function SessionBoundary({ children }: { children: ReactNode }) {
  const { state, disconnect } = useCredentials();
  const current = useRef({ state, disconnect });
  useEffect(() => {
    current.current = { state, disconnect };
  }, [state, disconnect]);
  const queryClient = useQueryClient();
  const [rejected, setRejected] = useState(false);
  const rejecting = useRef(false);
  useEffect(
    () =>
      subscribeUnauthorized((credentials) => {
        const session = current.current;
        if (
          rejecting.current ||
          session.state.status !== 'ready' ||
          session.state.credentials.token !== credentials.token ||
          session.state.credentials.apiUrl !== credentials.apiUrl
        )
          return;
        rejecting.current = true;
        setRejected(true);
        void queryClient.cancelQueries();
        // Reuse sign-out so credentials and pending SMS are cleared together.
        void session
          .disconnect()
          .catch(() => undefined)
          .finally(() => {
            queryClient.clear();
            rejecting.current = false;
            router.replace({ pathname: '/settings', params: { expired: '1' } });
            setRejected(false);
          });
      }),
    [queryClient],
  );
  return (
    <View style={{ flex: 1 }}>
      {rejected ? (
        <SafeAreaView style={{ flex: 1, padding: 20 }}>
          <Skeleton height={100} />
        </SafeAreaView>
      ) : null}
      <View collapsable={false} style={{ flex: 1, display: rejected ? 'none' : 'flex' }}>{children}</View>
    </View>
  );
}
