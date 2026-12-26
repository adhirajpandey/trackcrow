import { useMutation, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError, type Credentials } from '../../lib/api/client';
import type { RecipientDetail } from '../../lib/api/recipients';
import { categorizeTransaction, fetchTransaction, fetchTransactions } from '../../lib/api/transactions';
import { unusualAmong } from '../../lib/amount-outliers';
import { queryKeys } from '../../lib/query-keys';
import { encodeFilters } from '../../lib/transaction-filters';
import { canApplyRecipientCategory } from '../../lib/recipient-category';
import { colors, fonts, minTarget, radii } from '../../theme';
import { useToast } from '../toast-host';
import { errorMessage } from '../transactions/shared';
import { Panel, type } from '../ui';
import { useInvalidateRecipientsAndRules } from './shared';

const stays = (count: number) =>
  count === 1 ? '1 larger payment stays for you to check.' : `${count} larger payments stay for you to check.`;

export function ApplyRecipientCategory({
  credentials: c,
  recipient,
}: {
  credentials: Credentials;
  recipient: RecipientDetail;
}) {
  const [progress, setProgress] = useState('');
  const toast = useToast();
  const invalidate = useInvalidateRecipientsAndRules(c.apiUrl);
  const category = recipient.dominantCategory;
  const waiting = { recipientUuid: recipient.uuid, category: ['Uncategorized'] };
  const pending = useQuery({
    queryKey: queryKeys.transactions(c.apiUrl, { ...waiting, size: 100 }),
    queryFn: ({ signal }) => fetchTransactions(c, { ...waiting, size: 100 }, signal),
    enabled: Boolean(category && recipient.stats.uncategorizedCount),
  });
  // One tap can't be taken back here, so payments well above their usual wait for a look, as in Review.
  const larger = pending.data?.hasNext ? 0 : unusualAmong(pending.data?.transactions ?? [], recipient.linkedTransactions).size;
  const apply = useMutation({
    mutationFn: async () => {
      if (!category) return;
      const rows = new Map<string, { uuid: string; amount: number }>();
      setProgress('Finding payments to file…');
      // Snapshot every page before PATCH changes the filtered result set.
      for (let page = 1; ; page++) {
        const result = await fetchTransactions(c, { ...waiting, page, size: 100 });
        result.transactions.forEach((row) => rows.set(row.uuid, row));
        if (!result.hasNext) break;
      }
      const unusual = unusualAmong([...rows.values()], recipient.linkedTransactions);
      const ids = new Set([...rows.keys()].filter((id) => !unusual.has(id)));
      let filed = 0;
      let checked = 0;
      try {
        for (const id of ids) {
          try {
            const row = await fetchTransaction(c, id);
            if (canApplyRecipientCategory(row, recipient.uuid)) {
              await categorizeTransaction(c, id, { categoryUuid: category.uuid, subcategoryUuid: null });
              filed++;
            }
          } catch (error) {
            if (!(error instanceof ApiError && error.status === 404)) throw error;
          }
          checked++;
          setProgress(`${filed} filed, ${ids.size - checked} left`);
        }
        toast({
          message: `Filed ${filed} ${filed === 1 ? 'payment' : 'payments'} under ${category.name}.${
            unusual.size ? ` ${stays(unusual.size)}` : ''}`,
        });
      } catch (error) {
        toast({ message: `${filed} filed, some are left. Try again to finish.` });
        throw error;
      }
    },
    onSettled: () => invalidate(),
  });

  if (!category || (!recipient.stats.uncategorizedCount && !apply.isError)) return null;
  const count = recipient.stats.uncategorizedCount;
  const now = Math.max(0, count - larger);
  const onlyLarger = Boolean(larger) && !now;
  const actionLabel = apply.isPending ? 'Filing…'
    : onlyLarger ? (count === 1 ? 'Check it' : 'Check them')
    : count === 1 ? 'File 1 payment' : larger ? `File ${now}` : `File all ${count}`;

  return (
    <Panel tone="review" raised style={styles.panel}>
      <View style={styles.copy}>
        <Text style={type.strong}>
          {count} {count === 1 ? 'payment' : 'payments'} to file. Usually {category.name}.
        </Text>
        {larger && now ? <Text style={type.muted}>{stays(larger)}</Text> : null}
        {onlyLarger ? <Text style={type.muted}>{count === 1 ? 'It’s larger than usual for them.' : 'They’re larger than usual for them.'}</Text> : null}
      </View>
      {/* Flat mint button keeps the review panel as the single inked element on screen. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={onlyLarger ? `${actionLabel} in Transactions` : `${actionLabel} under ${category.name}`}
        accessibilityState={{ disabled: apply.isPending || !count }}
        disabled={apply.isPending || !count}
        onPress={() => onlyLarger
          ? router.push({ pathname: '/payments', params: encodeFilters(waiting) })
          : apply.mutate()}
        style={({ pressed }) => [
          styles.action,
          pressed && styles.pressed,
          (apply.isPending || !count) && styles.disabled,
        ]}
      >
        <Text style={styles.actionText}>{actionLabel}</Text>
      </Pressable>
      {apply.isError ? (
        <Text accessibilityRole="alert" style={type.error}>
          {errorMessage(apply.error)}
        </Text>
      ) : null}
      <Modal visible={apply.isPending} transparent statusBarTranslucent onRequestClose={() => undefined}>
        <View style={styles.overlay}>
          <Panel tone="paper" style={styles.modalCard}>
            <Text style={type.heading}>Filing under {category.name}</Text>
            <Text accessibilityLiveRegion="polite" style={type.body}>
              {progress}
            </Text>
          </Panel>
        </View>
      </Modal>
    </Panel>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 16, gap: 12 },
  copy: { gap: 2 },
  action: {
    minHeight: minTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    paddingHorizontal: 16,
    backgroundColor: colors.primary,
  },
  actionText: {
    fontFamily: fonts.bold,
    fontSize: 16,
    lineHeight: 20,
    color: colors.primaryForeground,
  },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.45 },
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.scrim,
  },
  modalCard: { padding: 20, gap: 8 },
});
