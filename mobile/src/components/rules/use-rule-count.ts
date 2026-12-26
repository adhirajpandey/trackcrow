import { useQuery } from '@tanstack/react-query';
import type { Credentials } from '../../lib/api/client';
import { fetchRules, type RuleFilters } from '../../lib/api/rules';
import { queryKeys } from '../../lib/query-keys';

/** How many rules are in one state, without loading them. Waits until there is an account to ask for. */
export function useRuleCount(c: Credentials | null, status: RuleFilters['status']) {
  return useQuery({
    queryKey: [...queryKeys.rules(c?.apiUrl ?? '', { status, size: 1 }), 'count'],
    queryFn: ({ signal }) => fetchRules(c!, { status, size: 1 }, signal),
    enabled: Boolean(c),
    select: (page) => page.total,
  });
}
