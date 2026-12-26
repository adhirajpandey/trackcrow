import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ApiError, type Credentials } from '../../lib/api/client';
import type { RecipientDetail } from '../../lib/api/recipients';
import { categorizeTransaction, fetchTransaction, fetchTransactions } from '../../lib/api/transactions';
import { canApplyRecipientCategory } from '../../lib/recipient-category';
import { colors, fonts, minTarget, radii } from '../../theme';
import { useToast } from '../toast-host';
import { errorMessage } from '../transactions/shared';
import { Panel, type } from '../ui';
import { useInvalidateRecipientsAndRules } from './shared';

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
  const apply = useMutation({
    mutationFn: async () => {
      if (!category) return;
      const ids = new Set<string>();
      setProgress('Finding payments to file…');
      // Snapshot every page before PATCH changes the filtered result set.
      for (let page = 1; ; page++) {
        const result = await fetchTransactions(c, {
          recipientUuid: recipient.uuid,
          category: ['Uncategorized'],
          page,
          size: 100,
        });
        result.transactions.forEach((row) => ids.add(row.uuid));
        if (!result.hasNext) break;
      }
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
        toast({ message: `Filed ${filed} ${filed === 1 ? 'payment' : 'payments'} under ${category.name}.` });
      } catch (error) {
        toast({ message: `${filed} filed, some are left. Try again to finish.` });
        throw error;
      }
    },
    onSettled: () => invalidate(),
  });

  if (!category || (!recipient.stats.uncategorizedCount && !apply.isError)) return null;
  const count = recipient.stats.uncategorizedCount;
  const actionLabel = apply.isPending ? 'Filing…' : count === 1 ? 'File 1 payment' : `File all ${count}`;

  return (
    <Panel tone="review" raised style={styles.panel}>
      <View style={styles.copy}>
        <Text style={type.strong}>
          {count} {count === 1 ? 'payment' : 'payments'} to file. Usually {category.name}.
        </Text>
      </View>
      {/* Flat mint button keeps the review panel as the single inked element on screen. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${actionLabel} under ${category.name}`}
        accessibilityState={{ disabled: apply.isPending || !count }}
        disabled={apply.isPending || !count}
        onPress={() => apply.mutate()}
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
