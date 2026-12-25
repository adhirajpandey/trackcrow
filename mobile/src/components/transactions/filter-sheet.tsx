import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Category } from '../../lib/api/categories';
import type { ClassificationSource, TransactionFilters } from '../../lib/api/transactions';
import { ChoiceChip } from '../choice-chip';
import { Sheet } from '../sheet';
import { Button, type } from '../ui';

const sources = [
  ['MANUAL', 'By you'],
  ['SUGGESTION', 'From a suggestion'],
  ['RULE', 'By a rule'],
] as const;

export function FilterSheet({
  filters,
  categories,
  onApply,
  onClose,
}: {
  filters: TransactionFilters;
  categories: Category[];
  onApply: (draft: TransactionFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(filters);
  // The sheet closes with its own animation first; the filters apply once it is gone.
  const [open, setOpen] = useState(true);
  const applied = useRef<TransactionFilters | null>(null);
  const chosen = draft.category ?? [];
  const chosenSources = draft.classificationSource ?? [];
  const toggle = <T extends string>(list: T[], value: T) =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
  function apply(next: TransactionFilters) {
    applied.current = next;
    setOpen(false);
  }
  return (
    <Sheet
      size="fit"
      open={open}
      title="Filter payments"
      onClose={() => (applied.current ? onApply(applied.current) : onClose())}
      footer={
        <>
          <Button label="Show payments" onPress={() => apply(draft)} />
          {chosen.length || chosenSources.length || draft.subcategory?.length ? (
            <Button
              label="Clear filters"
              variant="quiet"
              onPress={() => apply({ ...draft, category: undefined, subcategory: undefined, classificationSource: undefined })}
            />
          ) : null}
        </>
      }
    >
      <View style={styles.section}>
        <Text style={type.label}>Category</Text>
        <View style={styles.chips}>
          <ChoiceChip
            role="checkbox"
            tone="review"
            label="To file"
            selected={chosen.includes('Uncategorized')}
            onPress={() => setDraft({ ...draft, category: toggle(chosen, 'Uncategorized') })}
          />
          {categories.map(({ uuid, name }) => (
            <ChoiceChip
              key={uuid}
              role="checkbox"
              label={name}
              selected={chosen.includes(name)}
              // A subcategory only narrows the category it came with.
              onPress={() => setDraft({ ...draft, category: toggle(chosen, name), subcategory: undefined })}
            />
          ))}
        </View>
      </View>
      {draft.subcategory?.length ? (
        <View style={styles.section}>
          <Text style={type.label}>Subcategory</Text>
          <View style={styles.chips}>
            {draft.subcategory.map((name) => (
              <ChoiceChip
                key={name}
                role="checkbox"
                label={name}
                clears
                selected
                onPress={() => setDraft({ ...draft, subcategory: draft.subcategory?.filter((item) => item !== name) })}
              />
            ))}
          </View>
        </View>
      ) : null}
      <View style={styles.section}>
        <Text style={type.label}>How it was filed</Text>
        <View style={styles.chips}>
          {sources.map(([source, label]) => (
            <ChoiceChip
              key={source}
              role="checkbox"
              label={label}
              selected={chosenSources.includes(source)}
              onPress={() =>
                setDraft({ ...draft, classificationSource: toggle<ClassificationSource>(chosenSources, source) })
              }
            />
          ))}
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
