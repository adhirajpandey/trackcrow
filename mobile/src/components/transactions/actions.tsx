import { useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { haptic } from '../../lib/haptics';
import { useState } from 'react';
import { CategorySheet } from '../category-sheet';
import { ConfirmDialog } from '../confirm-dialog';
import { useToast } from '../toast-host';
import type { Category } from '../../lib/api/categories';
import type { Credentials } from '../../lib/api/client';
import { fetchRecipientDetail } from '../../lib/api/recipients';
import { createRule, updateRule } from '../../lib/api/rules';
import {
  categorizeTransaction,
  type CategoryInput,
  type CategoryResult,
  type Transaction,
  type TransactionList,
  type TransactionDetail,
} from '../../lib/api/transactions';
import { categoryPath } from '../../lib/category-visuals';
import { queryKeys } from '../../lib/query-keys';
import { saveChoice } from '../../lib/review-deck';
import { RulePrompt, type RulePromptSelection } from './rule-prompt';
import { undoClassification } from './undo-classification';
import { errorMessage, useInvalidateLedger } from './shared';

/** Shows a new category everywhere the payment is cached, before the lists refetch. */
export function applyCategoryResult(client: QueryClient, apiUrl: string, result: CategoryResult) {
  client.setQueryData(queryKeys.transaction(apiUrl, result.uuid), (old: TransactionDetail | undefined) =>
    old
      ? {
          ...old,
          ...result,
          classificationRule: result.classificationSource === 'RULE' ? old.classificationRule : null,
        }
      : old,
  );
  client.setQueriesData<Transaction[] | InfiniteData<TransactionList>>(
    { queryKey: queryKeys.transactions(apiUrl) },
    (old) => {
      const patch = (row: Transaction) => (row.uuid === result.uuid ? { ...row, ...result } : row);
      if (Array.isArray(old)) return old.map(patch);
      if (old && 'pages' in old)
        return { ...old, pages: old.pages.map((page) => ({ ...page, transactions: page.transactions.map(patch) })) };
      return old;
    },
  );
}

/**
 * Filing outside Review: the category sheet, then a toast with Undo and an optional "Always" that
 * opens the rule sheet. Nothing interrupts by itself.
 */
export function useFiling(c: Credentials, categories: Category[]) {
  const client = useQueryClient();
  const toast = useToast();
  const invalidate = useInvalidateLedger(c);
  const [target, setTarget] = useState<Transaction | null>(null);
  const [prompt, setPrompt] = useState<RulePromptSelection | null>(null);
  const mutation = useMutation({
    mutationFn: ({ txn, input: { classificationIntent, ...pair } }: { txn: Transaction; input: CategoryInput }) =>
      saveChoice(Boolean(classificationIntent), (suggested) =>
        categorizeTransaction(c, txn.uuid, { ...pair, ...(suggested ? { classificationIntent } : {}) }),
      ),
    onSuccess: (result, { txn }) => {
      applyCategoryResult(client, c.apiUrl, result);
      haptic('filed');
      const path = categoryPath(result.category, result.subcategory);
      const { categoryUuid, category, subcategoryUuid } = result;
      toast({
        message: path ? `Filed under ${path}.` : 'Category removed.',
        action:
          categoryUuid && category
            ? { label: 'Always do this', onPress: () => setPrompt({ transaction: txn, categoryUuid, category, subcategoryUuid, path: path ?? category }) }
            : undefined,
        undo: () =>
          undoClassification({
            credentials: c,
            transaction: txn,
            onRestored: () => setPrompt(null),
            onError: (error) => toast({ message: errorMessage(error) }),
            invalidate,
          }),
      });
    },
    onError: (error) => {
      haptic('failed');
      toast({ message: errorMessage(error) });
    },
    onSettled: () => invalidate(),
  });
  return {
    busy: mutation.isPending,
    /** Opens the category sheet for a payment. */
    choose: (txn: Transaction) => {
      if (!mutation.isPending) setTarget(txn);
    },
    file: (txn: Transaction, input: CategoryInput) => mutation.mutateAsync({ txn, input }),
    promptOpen: Boolean(prompt),
    sheets: (
      <>
        <CategorySheet
          open={Boolean(target)}
          title={target ? `File ${target.recipientDisplayName}` : undefined}
          categories={categories}
          selected={target?.categoryUuid}
          selectedSubcategory={target?.subcategoryUuid}
          onClose={() => setTarget(null)}
          onSelect={(categoryUuid, subcategoryUuid) => {
            if (target && !mutation.isPending)
              mutation.mutate({ txn: target, input: { categoryUuid, subcategoryUuid } });
          }}
          onClear={() => {
            if (target && !mutation.isPending)
              mutation.mutate({ txn: target, input: { categoryUuid: null, subcategoryUuid: null } });
          }}
        />
        {prompt ? (
          <RulePrompt
            key={`${prompt.transaction.uuid}:${prompt.categoryUuid}`}
            credentials={c}
            selection={prompt}
            onClose={() => setPrompt(null)}
          />
        ) : null}
      </>
    ),
  };
}

export function IgnoreRecipient({
  credentials: c,
  transaction: txn,
  onClose,
}: {
  credentials: Credentials;
  transaction: Pick<Transaction, 'recipientUuid' | 'recipientDisplayName'>;
  onClose: () => void;
}) {
  const toast = useToast();
  const invalidate = useInvalidateLedger(c);
  const [conflict, setConflict] = useState<string | null>(null);
  const context = useQuery({
    queryKey: ['recipient', c.apiUrl, txn.recipientUuid, 'automation'],
    queryFn: ({ signal }) => fetchRecipientDetail(c, txn.recipientUuid, signal),
  });
  const existing = conflict ?? context.data?.existingRuleUuid;
  const mutation = useMutation({
    mutationFn: () => {
      const input = {
        name: `Ignore ${txn.recipientDisplayName}`.slice(0, 100),
        isEnabled: true,
        conditions: { recipient: { equals: txn.recipientUuid } },
        action: { type: 'IGNORE' as const },
      };
      return existing ? updateRule(c, existing, input) : createRule(c, input);
    },
    onSuccess: () => {
      toast({ message: `New bank messages for ${txn.recipientDisplayName} will be ignored.` });
      onClose();
    },
    onError: (error) => {
      const details = (error as { details?: { existingRule?: { uuid?: string } } }).details;
      if (details?.existingRule?.uuid) setConflict(details.existingRule.uuid);
      toast({ message: errorMessage(error) });
    },
    onSettled: () => invalidate(),
  });
  const message = [
    `New bank messages for ${txn.recipientDisplayName} won’t be added. Payments you already have won’t change.`,
    existing ? 'This replaces the rule you have for them.' : '',
    context.isError ? `${errorMessage(context.error)} Try again to check for an existing rule.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <ConfirmDialog
      open
      title={`Ignore ${txn.recipientDisplayName}?`}
      message={message}
      confirmLabel={context.isPending ? 'Loading…' : context.isError ? 'Try again' : 'Ignore from now on'}
      busy={mutation.isPending || context.isPending}
      onClose={onClose}
      onConfirm={() => {
        if (context.data && !context.isError && !context.isFetching) mutation.mutate();
        else void context.refetch();
      }}
    />
  );
}
