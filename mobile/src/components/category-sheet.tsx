import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import type { Category } from '../lib/api/categories';
import { colors } from '../theme';
import { NameForm } from './categories/name-sheet';
import { CategoryChooser, useNewCategory, type CategoryPair } from './category-chooser';
import { Sheet } from './sheet';
import { Button } from './ui';

/** Category and subcategory in one step: a tap closes the sheet, then applies the pair. */
export function CategorySheet({
  open,
  title = 'Category',
  categories,
  selected,
  selectedSubcategory,
  onSelect,
  onClear,
  onClose,
}: {
  open: boolean;
  title?: string;
  categories: Category[];
  selected?: string | null;
  selectedSubcategory?: string | null;
  onSelect: (categoryUuid: string, subcategoryUuid: string | null) => void;
  /** Offers "Remove category" while one is set. */
  onClear?: () => void;
  onClose: () => void;
}) {
  const [closing, setClosing] = useState(false);
  const chosen = useRef<CategoryPair | 'clear' | null>(null);
  /** What to start the new name with, while one is being typed. */
  const [naming, setNaming] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setClosing(false);
      setNaming(null);
    }
  }
  function finish(value: CategoryPair | 'clear') {
    chosen.current = value;
    setClosing(true);
  }
  const create = useNewCategory(categories, finish);
  return (
    <Sheet
      open={open && !closing}
      title={naming === null ? title : 'New category'}
      onBack={naming === null ? undefined : () => setNaming(null)}
      onClose={() => {
        const value = chosen.current;
        chosen.current = null;
        onClose();
        if (value === 'clear') onClear?.();
        else if (value) onSelect(value.categoryUuid, value.subcategoryUuid);
      }}
    >
      {naming === null ? (
        <BottomSheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <CategoryChooser
            inSheet
            onNew={setNaming}
            categories={categories}
            selected={{ categoryUuid: selected, subcategoryUuid: selectedSubcategory }}
            disabled={closing}
            onSelect={finish}
          />
          {selected && onClear ? (
            <Button
              label="Remove category"
              variant="quiet"
              textStyle={{ color: colors.destructiveInk }}
              disabled={closing}
              onPress={() => finish('clear')}
            />
          ) : null}
        </BottomSheetScrollView>
      ) : (
        <NameForm initialName={naming} maxLength={100} onSave={create} />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({ content: { gap: 16, paddingTop: 4, paddingBottom: 24 } });
