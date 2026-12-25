import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { queryKeys } from '../../lib/query-keys';
import { StackScreen } from '../screen';

// Interim wrapper while screens move to StackScreen.
export function LedgerPage({ title, heading, headingAction, children, footer }: {
  title: string; heading?: string; headingAction?: ReactNode; children: ReactNode; footer?: ReactNode;
}) {
  return <StackScreen title={heading ?? title} actions={headingAction} footer={footer} scroll={false} fallback="/(tabs)/more">{children}</StackScreen>;
}
export function useInvalidateRecipientsAndRules(url: string) {
  const client = useQueryClient();
  return async () => {
    await Promise.all([
      queryKeys.recipients(url), ['recipient', url], queryKeys.rules(url),
      queryKeys.transactions(url), ['transaction', url],
      queryKeys.summary(url).slice(0, 2), ['category-spending', url], ['period-spending', url],
    ].map(queryKey => client.invalidateQueries({ queryKey })));
  };
}
