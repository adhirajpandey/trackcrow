import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Sheet } from '../sheet';
import { Button, Checkbox, InlineError, ripple, type } from '../ui';
import { useToast } from '../toast-host';
import { ApiError, getJson, type Credentials } from '../../lib/api/client';
import { fetchRecipientDetail } from '../../lib/api/recipients';
import { createRule, updateRule } from '../../lib/api/rules';
import { categorizeTransaction, fetchTransactions, type Transaction } from '../../lib/api/transactions';
import { errorMessage, useInvalidateLedger } from './shared';
import { colors, radii } from '../../theme';
export type RulePromptSelection = {
  transaction: Transaction;
  categoryUuid: string;
  category: string;
  subcategoryUuid?: string | null;
  /** "Food, Lunch" when a subcategory is part of the choice. */
  path?: string;
};
export function RulePrompt({
  credentials: c,
  selection,
  onClose,
}: {
  credentials: Credentials;
  selection: RulePromptSelection;
  onClose: () => void;
}) {
  const { transaction: txn } = selection;
  const [alsoFile, setAlsoFile] = useState(false);
  const [conflictingRule, setConflictingRule] = useState<string | null>(null);
  const [ruleSaved, setRuleSaved] = useState(false);
  const [remainingIds, setRemainingIds] = useState<string[] | null>(null);
  const [progress, setProgress] = useState('');
  const [filedTotal, setFiledTotal] = useState(0);
  const [open, setOpen] = useState(true);
  const toast = useToast();
  const invalidate = useInvalidateLedger(c);
  const context = useQuery({
    queryKey: ['recipient', c.apiUrl, txn.recipientUuid, 'automation'],
    queryFn: ({ signal }) => fetchRecipientDetail(c, txn.recipientUuid, signal),
  });
  const existing = conflictingRule ?? context.data?.existingRuleUuid;
  const count = context.data?.stats.uncategorizedCount ?? 0;
  const save = useMutation({
    mutationFn: async () => {
      // Snapshot matching IDs before changing categories; mutating during page traversal skips rows.
      let ids = alsoFile ? remainingIds : null;
      if (alsoFile && ids === null) {
        ids = [];
        let page = 1;
        while (true) {
          const result = await fetchTransactions(c, {
            recipientUuid: txn.recipientUuid,
            category: ['Uncategorized'],
            page,
            size: 100,
          });
          ids.push(...result.transactions.map((row) => row.uuid));
          if (!result.hasNext) break;
          page++;
        }
        ids = [...new Set(ids)];
        setRemainingIds(ids);
      }
      if (!ruleSaved) {
        const input = {
          name: `File ${txn.recipientDisplayName} under ${selection.category}`.slice(0, 100),
          isEnabled: true,
          conditions: { recipient: { equals: txn.recipientUuid } },
          action: {
            type: 'CATEGORIZE' as const,
            categoryUuid: selection.categoryUuid,
            subcategoryUuid: selection.subcategoryUuid ?? null,
          },
        };
        if (existing) await updateRule(c, existing, input);
        else await createRule(c, input);
        setRuleSaved(true);
      }
      const pending = [...(ids ?? [])];
      let filed = filedTotal;
      while (pending.length) {
        const id = pending[0];
        // Refresh membership so retrying does not overwrite a later classification.
        let row: Transaction | null;
        try {
          row = await getJson<Transaction>(c, `/api/transactions/${encodeURIComponent(id)}`);
        } catch (error) {
          if (error instanceof ApiError && error.status === 404) row = null;
          else throw error;
        }
        if (row && !row.categoryUuid && row.recipientUuid === txn.recipientUuid) {
          await categorizeTransaction(c, id, {
            categoryUuid: selection.categoryUuid,
            subcategoryUuid: selection.subcategoryUuid ?? null,
          });
          filed++;
          setFiledTotal(filed);
        }
        pending.shift();
        setRemainingIds([...pending]);
        setProgress(`${filed} filed, ${pending.length} to go`);
      }
      return filed;
    },
    onSuccess: (filed) => {
      toast({
        message: filed ? `Rule saved, and ${filed} ${filed === 1 ? 'payment' : 'payments'} filed.` : `Rule saved for ${txn.recipientDisplayName}.`,
      });
      setOpen(false);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'RULE_RECIPIENT_CONFLICT') {
        const details = error.details as { existingRule?: { uuid?: string } } | undefined;
        if (details?.existingRule?.uuid) setConflictingRule(details.existingRule.uuid);
      }
    },
    onSettled: () => invalidate(),
  });
  const destination = selection.path ?? selection.category;
  return (
    <>
      <Sheet
        size="fit"
        open={open}
        title={`Always file under ${destination}?`}
        onClose={() => {
          if (!save.isPending) onClose();
        }}
      >
        <Text style={type.body}>
          New bank messages for {txn.recipientDisplayName} will be filed under {destination} automatically.
          {existing ? ' This replaces the rule you have for them.' : ''}
        </Text>
        {context.isError ? (
          <InlineError message={errorMessage(context.error)} onRetry={() => void context.refetch()} />
        ) : null}
        {count > 0 ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: alsoFile, disabled: save.isPending || ruleSaved }}
            disabled={save.isPending || ruleSaved}
            android_ripple={ripple}
            onPress={() => {
              setAlsoFile(!alsoFile);
              setRemainingIds(null);
            }}
            style={styles.also}
          >
            <Checkbox checked={alsoFile} />
            <Text style={[type.body, styles.flex]}>
              Also file the {count} {count === 1 ? 'payment' : 'payments'} to {txn.recipientDisplayName} still
              without a category
            </Text>
          </Pressable>
        ) : null}
        {save.isError ? (
          <Text accessibilityRole="alert" style={type.error}>
            {ruleSaved ? 'The rule is saved, but some payments weren’t filed. ' : ''}
            {errorMessage(save.error)}
          </Text>
        ) : null}
        <Button
          label={save.isPending ? 'Saving…' : ruleSaved ? 'File the rest' : existing ? 'Replace rule' : 'Create rule'}
          disabled={save.isPending || !context.data}
          onPress={() => save.mutate()}
        />
        <Button label="Not now" variant="quiet" disabled={save.isPending} onPress={() => setOpen(false)} />
      </Sheet>
      <Modal visible={save.isPending} transparent statusBarTranslucent onRequestClose={() => undefined}>
        <View style={styles.overlay}>
          <View style={styles.dialog}>
            <Text accessibilityRole="header" style={type.heading}>
              Saving the rule
            </Text>
            <Text accessibilityLiveRegion="polite" style={type.muted}>
              {progress || 'This takes a moment.'}
            </Text>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  also: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radii.lg,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.scrim },
  dialog: { padding: 24, gap: 4, borderRadius: 24, backgroundColor: colors.background },
});
