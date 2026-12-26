import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../lib/query-keys';

export function useInvalidateRecipientsAndRules(url: string) {
  const client = useQueryClient();
  return async () => {
    await Promise.all(
      [
        queryKeys.recipients(url),
        ['recipient', url],
        queryKeys.rules(url),
        queryKeys.transactions(url),
        ['transaction', url],
        queryKeys.summary(url).slice(0, 2),
        ['category-spending', url],
        ['period-spending', url],
      ].map((queryKey) => client.invalidateQueries({ queryKey })),
    );
  };
}
