import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { ApiError, type Credentials } from '../../lib/api/client';
import { addRecipientAlias, type AliasInput, type AliasTransferImpact } from '../../lib/api/recipients';
import { formatCurrency } from '../../lib/format';
import { paymentCountLabel } from '../../lib/insights-copy';
import { colors } from '../../theme';
import { ChoiceChip } from '../choice-chip';
import { ConfirmDialog } from '../confirm-dialog';
import { FormField, FormInput } from '../form-controls';
import { openRule } from '../rules/open-rule';
import { Sheet } from '../sheet';
import { useToast } from '../toast-host';
import { errorMessage } from '../transactions/shared';
import { Button, Panel, type } from '../ui';
import { useInvalidateRecipientsAndRules } from './shared';

const aliasTypes = [
  ['UPI_ID', 'UPI ID'],
  ['CARD_MERCHANT', 'Card merchant'],
  ['TEXT', 'Text'],
] as const;

export function AliasSheet({
  credentials: c,
  recipientUuid,
  onClose,
}: {
  credentials: Credentials;
  recipientUuid: string;
  onClose: () => void;
}) {
  const [value, setValue] = useState('');
  const [aliasType, setType] = useState<AliasInput['aliasType']>('UPI_ID');
  const [impact, setImpact] = useState<AliasTransferImpact | null>(null);
  const [ruleConflict, setRuleConflict] = useState<string | null>(null);
  const toast = useToast();
  const invalidate = useInvalidateRecipientsAndRules(c.apiUrl);

  const save = useMutation({
    mutationFn: (transfer: boolean) => addRecipientAlias(c, recipientUuid, { value: value.trim(), aliasType, transfer }),
    onSuccess: async (result) => {
      await invalidate();
      toast({
        message:
          result.status === 'already_linked'
            ? 'Alias already linked.'
            : result.status === 'moved'
              ? `Alias moved with ${paymentCountLabel(result.movedTransactionCount).toLowerCase()}${result.deletedSourceRecipient ? ', source recipient merged' : ''}.`
              : 'Alias added.',
      });
      onClose();
    },
    onError: (error) => {
      void invalidate();
      setImpact(null);
      if (error instanceof ApiError && error.status === 409) {
        if (error.code === 'RULE_RECIPIENT_CONFLICT') {
          const details = error.details as { existingRule?: { uuid?: string } } | undefined;
          setRuleConflict(details?.existingRule?.uuid ?? null);
        } else {
          const details = error.details as AliasTransferImpact | undefined;
          if (details?.sourceRecipient && typeof details.transactionCount === 'number') setImpact(details);
        }
      }
    },
  });

  const placeholder =
    aliasType === 'UPI_ID'
      ? 'name@bank'
      : aliasType === 'CARD_MERCHANT'
        ? 'Merchant name on card SMS'
        : 'Text in the SMS';

  return (
    <>
      <Sheet
        open
        title="Add alias"
        size="fit"
        onClose={() => {
          if (!save.isPending) onClose();
        }}
        footer={
          <Button
            label={save.isPending ? 'Adding…' : 'Add alias'}
            disabled={!value.trim() || save.isPending}
            onPress={() => save.mutate(false)}
          />
        }
      >
        <FormField label="Type">
          <View style={styles.chips}>
            {aliasTypes.map(([kind, label]) => (
              <ChoiceChip
                key={kind}
                label={label}
                selected={aliasType === kind}
                disabled={save.isPending}
                onPress={() => {
                  if (save.isPending) return;
                  setType(kind);
                  save.reset();
                  setRuleConflict(null);
                }}
              />
            ))}
          </View>
        </FormField>
        <FormField label="Alias">
          <FormInput
            inSheet
            accessibilityLabel="Alias"
            placeholder={placeholder}
            value={value}
            autoCapitalize="none"
            maxLength={200}
            editable={!save.isPending}
            onChangeText={(text) => {
              setValue(text);
              save.reset();
              setRuleConflict(null);
            }}
          />
        </FormField>
        {save.isError ? (
          <Text accessibilityRole="alert" style={type.error}>
            {errorMessage(save.error)}
          </Text>
        ) : null}
        {ruleConflict ? (
          <View style={styles.conflict}>
            <Text style={type.body}>
              Both recipients have active rules. Resolve the rule conflict before merging, then try again.
            </Text>
            <Button
              label="Open existing rule"
              variant="secondary"
              onPress={() => {
                onClose();
                openRule(ruleConflict);
              }}
            />
          </View>
        ) : null}
      </Sheet>
      <ConfirmDialog
        open={Boolean(impact)}
        title="Move alias or merge recipients?"
        message={
          impact
            ? `${impact.alias.value} belongs to ${impact.sourceRecipient.displayName}. Move it to ${impact.targetRecipient.displayName} with ${paymentCountLabel(impact.transactionCount).toLowerCase()} (${formatCurrency(impact.totalAmount)})? If no aliases or payments remain, the source recipient will be merged.`
            : ''
        }
        confirmLabel="Move alias"
        busy={save.isPending}
        onClose={() => setImpact(null)}
        onConfirm={() => save.mutate(true)}
      />
      <Modal visible={save.isPending && !impact} transparent statusBarTranslucent onRequestClose={() => undefined}>
        <View style={styles.overlay}>
          <Panel tone="paper" style={styles.modalCard}>
            <Text style={type.body}>Adding alias…</Text>
          </Panel>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  conflict: { gap: 10 },
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: `${colors.foreground}73`,
  },
  modalCard: { padding: 20 },
});
