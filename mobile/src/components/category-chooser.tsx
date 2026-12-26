import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react-native';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { createCategory, type Category } from '../lib/api/categories';
import { useCredentials } from '../lib/credentials';
import { queryKeys } from '../lib/query-keys';
import { colors, fonts, minTarget, radii } from '../theme';
import { NameSheet } from './categories/name-sheet';
import { CategoryMark } from './category-mark';
import { SearchField } from './search-field';
import { type } from './ui';

export type CategoryPair = { categoryUuid: string; subcategoryUuid: string | null };

/** Chips are a little shorter than a full target; the slop in the gaps makes up for it. */
const CHOICE = 44;

/** Past this many choices, a search field helps more than scanning. */
const SEARCH_FROM = 30;

const catchAll = (name: string) => /^others?$/i.test(name.trim());

/** Makes a category, then picks it once the list holds it, because screens look the category up there. */
export function useNewCategory(categories: Category[], onSelect: (pair: CategoryPair) => void, waiting = false) {
  const { state } = useCredentials();
  const cache = useQueryClient();
  const made = useRef<string | null>(null);
  const choose = useEffectEvent((categoryUuid: string) => onSelect({ categoryUuid, subcategoryUuid: null }));
  useEffect(() => {
    const uuid = made.current;
    if (waiting || !uuid || !categories.some((category) => category.uuid === uuid)) return;
    made.current = null;
    choose(uuid);
  }, [waiting, categories]);
  return async (name: string) => {
    if (state.status !== 'ready') return;
    made.current = (await createCategory(state.credentials, name)).uuid;
    await cache.invalidateQueries({ queryKey: queryKeys.categories(state.credentials.apiUrl) });
  };
}

/** Every category with its subcategories beside it, so any pair is one tap. A new one is chosen once it's named. */
export function CategoryChooser({
  categories,
  selected,
  onSelect,
  disabled = false,
  inSheet = false,
  onNew,
}: {
  categories: Category[];
  selected?: { categoryUuid?: string | null; subcategoryUuid?: string | null };
  onSelect: (pair: CategoryPair) => void;
  disabled?: boolean;
  inSheet?: boolean;
  /** A sheet asks for the new name itself. Elsewhere it opens in a sheet of its own. */
  onNew?: (suggestion: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [naming, setNaming] = useState(false);
  const create = useNewCategory(categories, onSelect, naming);
  const choices = categories.reduce((count, category) => count + 1 + category.subcategories.length, 0);
  const needle = search.trim().toLocaleLowerCase();
  const rows = useMemo(
    () =>
      categories.flatMap((category) => {
        if (!needle || category.name.toLocaleLowerCase().includes(needle)) return [category];
        const subcategories = category.subcategories.filter((sub) => sub.name.toLocaleLowerCase().includes(needle));
        return subcategories.length ? [{ ...category, subcategories }] : [];
      }),
    [categories, needle],
  );
  const suggestion = rows.length ? '' : search.trim();
  return (
    <View style={styles.list}>
      {choices > SEARCH_FROM ? (
        <SearchField
          inSheet={inSheet}
          label="Search categories"
          placeholder="Search categories"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
        />
      ) : null}
      {rows.map((category) => (
        <View key={category.uuid} style={styles.row}>
          <CategoryMark category={category.name} size={CHOICE} />
          <View style={styles.chips}>
            <Choice
              label={category.name}
              accessibilityLabel={category.subcategories.length ? `${category.name}, no subcategory` : category.name}
              strong
              disabled={disabled}
              selected={selected?.categoryUuid === category.uuid && !selected.subcategoryUuid}
              onPress={() => onSelect({ categoryUuid: category.uuid, subcategoryUuid: null })}
            />
            {[...category.subcategories]
              // A catch-all reads best after the specific choices.
              .sort((a, b) => Number(catchAll(a.name)) - Number(catchAll(b.name)))
              .map((sub) => (
              <Choice
                key={sub.uuid}
                label={sub.name}
                accessibilityLabel={`${category.name}, ${sub.name}`}
                disabled={disabled}
                selected={selected?.subcategoryUuid === sub.uuid}
                onPress={() => onSelect({ categoryUuid: category.uuid, subcategoryUuid: sub.uuid })}
              />
            ))}
          </View>
        </View>
      ))}
      {suggestion ? <Text style={type.muted}>No category matches “{suggestion}”.</Text> : null}
      <View style={styles.row}>
        <View style={styles.mark}><Plus size={20} color={colors.primaryInk} /></View>
        <View style={styles.chips}>
          <Choice
            label={suggestion ? `Add “${suggestion}”` : 'New category'}
            accessibilityLabel={suggestion ? `Add the category ${suggestion}` : 'New category'}
            strong
            disabled={disabled}
            selected={false}
            onPress={() => (onNew ? onNew(suggestion) : setNaming(true))}
          />
        </View>
      </View>
      {naming ? (
        <NameSheet
          title="New category"
          initialName={suggestion}
          maxLength={100}
          onSave={create}
          onClose={() => setNaming(false)}
        />
      ) : null}
    </View>
  );
}

function Choice({
  label,
  accessibilityLabel,
  strong = false,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  strong?: boolean;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      hitSlop={(minTarget - CHOICE) / 2}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, (selected || pressed) && styles.selected]}
    >
      {({ pressed }) => (
        <Text style={[styles.text, (strong || selected) && styles.strong, (selected || pressed) && styles.onSelected]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: 14 },
  row: { flexDirection: 'row', gap: 12 },
  mark: { width: CHOICE, height: CHOICE, alignItems: 'center', justifyContent: 'center' },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    minHeight: CHOICE,
    minWidth: CHOICE,
    maxWidth: '100%',
    paddingVertical: 4,
    justifyContent: 'center',
    paddingHorizontal: 13,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  text: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.foreground },
  strong: { fontFamily: fonts.bold },
  onSelected: { color: colors.primaryForeground },
});
