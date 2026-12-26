import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { Check, type LucideIcon } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { SearchField } from './search-field';
import { Sheet } from './sheet';
import { Group, ListRow, type } from './ui';

export type SelectOption = {
  value: string;
  label: string;
  description?: string;
  icon?: LucideIcon;
  destructive?: boolean;
};
export type SelectSheetProps = {
  open: boolean;
  title: string;
  options: SelectOption[];
  selected?: string | null;
  onSelect: (value: string) => void;
  onClose: () => void;
  /** Off by default: short lists don't need it, and longer ones turn it on themselves. */
  searchable?: boolean;
};

/** Lists longer than this get a search field and a fixed-height sheet. */
const SEARCH_FROM = 9;

/** One choice from a list, or a menu of actions. Choosing closes the sheet, then applies. */
export function SelectSheet({ open, title, options, selected, onSelect, onClose, searchable }: SelectSheetProps) {
  const [search, setSearch] = useState('');
  const [closing, setClosing] = useState(false);
  const chosen = useRef<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setClosing(false);
      setSearch('');
    }
  }
  const long = searchable ?? options.length >= SEARCH_FROM;
  const needle = search.trim().toLocaleLowerCase();
  const visible = options.filter((option) =>
    `${option.label} ${option.description ?? ''}`.toLocaleLowerCase().includes(needle),
  );
  const list = visible.length ? (
    <Group inset={options.some((option) => option.icon) ? 52 : 16}>
      {visible.map((option) => (
        <ListRow
          key={option.value}
          leading={
            option.icon ? (
              <option.icon size={22} color={option.destructive ? colors.destructiveInk : colors.foreground} />
            ) : undefined
          }
          title={option.label}
          titleColor={option.destructive ? colors.destructiveInk : undefined}
          subtitle={option.description}
          accessibilityLabel={`${option.label}${option.description ? `. ${option.description}` : ''}${selected === option.value ? ', selected' : ''}`}
          trailing={selected === option.value ? <Check size={20} color={colors.primaryInk} strokeWidth={2.5} /> : null}
          onPress={() => {
            chosen.current = option.value;
            setClosing(true);
          }}
        />
      ))}
    </Group>
  ) : (
    <Text style={type.muted}>Nothing matches “{search.trim()}”.</Text>
  );
  return (
    <Sheet
      open={open && !closing}
      title={title}
      size={long ? 'tall' : 'fit'}
      onClose={() => {
        const value = chosen.current;
        chosen.current = null;
        onClose();
        if (value !== null) onSelect(value);
      }}
    >
      {long ? (
        <>
          <SearchField
            inSheet
            label={`Search ${title.toLocaleLowerCase()}`}
            placeholder="Search"
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
          />
          <BottomSheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.list}>
            {list}
          </BottomSheetScrollView>
        </>
      ) : (
        <View>{list}</View>
      )}
    </Sheet>
  );
}
const styles = StyleSheet.create({ list: { paddingBottom: 16 } });
