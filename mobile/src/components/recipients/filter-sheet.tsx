import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  defaultRecipientOptions,
  parseRecipientBounds,
  type RecipientBounds,
  type RecipientListOptions,
} from '../../lib/recipient-filters';
import { ChoiceChip } from '../choice-chip';
import { FormField, FormInput } from '../form-controls';
import { Sheet } from '../sheet';
import { Button, type } from '../ui';

const sorts = [
  ['displayName', 'Name'],
  ['transactionCount', 'Payments'],
  ['totalAmount', 'Total paid'],
] as const;

const orders = {
  displayName: [['asc', 'A to Z'], ['desc', 'Z to A']],
  transactionCount: [['desc', 'Most first'], ['asc', 'Fewest first']],
  totalAmount: [['desc', 'Highest first'], ['asc', 'Lowest first']],
} as const;

export function RecipientFilterSheet({
  value,
  onApply,
  onClose,
}: {
  value: RecipientListOptions;
  onApply: (value: RecipientListOptions) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(value);
  // Apply closes the sheet with its own animation first; filters apply once dismissed.
  const [open, setOpen] = useState(true);
  const applied = useRef<RecipientListOptions | null>(null);
  const parsed = parseRecipientBounds(draft.bounds);
  const setBound = (key: keyof RecipientBounds, text: string) =>
    setDraft({ ...draft, bounds: { ...draft.bounds, [key]: text } });

  return (
    <Sheet
      open={open}
      title="Filter recipients"
      onClose={() => (applied.current ? onApply(applied.current) : onClose())}
      footer={
        <View style={styles.footer}>
          <Button
            label="Clear all"
            variant="secondary"
            style={styles.flex}
            onPress={() => setDraft(defaultRecipientOptions)}
          />
          <Button
            label="Apply filters"
            disabled={Boolean(parsed.error)}
            style={styles.wide}
            onPress={() => {
              applied.current = draft;
              setOpen(false);
            }}
          />
        </View>
      }
    >
      <BottomSheetScrollView
        style={styles.scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <View style={styles.group}>
          <Text style={type.label}>Payment count</Text>
          <View style={styles.row}>
            <View style={styles.flex}>
              <FormField label="Minimum">
                <FormInput
                  inSheet
                  accessibilityLabel="Minimum payment count"
                  placeholder="e.g. 1"
                  keyboardType="number-pad"
                  value={draft.bounds.minTransactionCount}
                  onChangeText={(text) => setBound('minTransactionCount', text)}
                />
              </FormField>
            </View>
            <View style={styles.flex}>
              <FormField label="Maximum">
                <FormInput
                  inSheet
                  accessibilityLabel="Maximum payment count"
                  placeholder="e.g. 10"
                  keyboardType="number-pad"
                  value={draft.bounds.maxTransactionCount}
                  onChangeText={(text) => setBound('maxTransactionCount', text)}
                />
              </FormField>
            </View>
          </View>
        </View>

        <View style={styles.group}>
          <Text style={type.label}>Total paid</Text>
          <View style={styles.row}>
            <View style={styles.flex}>
              <FormField label="Minimum">
                <FormInput
                  inSheet
                  accessibilityLabel="Minimum total paid"
                  placeholder="e.g. 100"
                  prefix="₹"
                  keyboardType="decimal-pad"
                  value={draft.bounds.minTotalAmount}
                  onChangeText={(text) => setBound('minTotalAmount', text)}
                />
              </FormField>
            </View>
            <View style={styles.flex}>
              <FormField label="Maximum">
                <FormInput
                  inSheet
                  accessibilityLabel="Maximum total paid"
                  placeholder="e.g. 10000"
                  prefix="₹"
                  keyboardType="decimal-pad"
                  value={draft.bounds.maxTotalAmount}
                  onChangeText={(text) => setBound('maxTotalAmount', text)}
                />
              </FormField>
            </View>
          </View>
        </View>

        {parsed.error ? (
          <Text accessibilityRole="alert" style={type.error}>
            {parsed.error}
          </Text>
        ) : null}

        <View style={styles.group}>
          <Text style={type.label}>Sort by</Text>
          <View style={styles.chips}>
            {sorts.map(([sortBy, label]) => (
              <ChoiceChip
                key={sortBy}
                label={label}
                selected={draft.sortBy === sortBy}
                // Each field starts in its natural order: names from A, counts and totals from the top.
                onPress={() => setDraft({ ...draft, sortBy, sortOrder: orders[sortBy][0][0] })}
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <Text style={type.label}>Order</Text>
          <View style={styles.chips}>
            {orders[draft.sortBy].map(([sortOrder, label]) => (
              <ChoiceChip
                key={sortOrder}
                label={label}
                selected={draft.sortOrder === sortOrder}
                onPress={() => setDraft({ ...draft, sortOrder })}
              />
            ))}
          </View>
        </View>
      </BottomSheetScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { gap: 16, paddingBottom: 120 },
  group: { gap: 8 },
  row: { flexDirection: 'row', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  footer: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  wide: { flex: 2 },
});
