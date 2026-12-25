import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { CircleX, Search } from 'lucide-react-native';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { colors, fonts, minTarget, radii } from '../theme';

/** A search input with a leading icon and a clear button once it has text. */
export function SearchField({
  label,
  value,
  onChangeText,
  inSheet = false,
  ...props
}: Omit<TextInputProps, 'value' | 'onChangeText'> & {
  label: string;
  /** Inside a bottom sheet, use its input so the sheet moves with the keyboard. */
  inSheet?: boolean;
  value: string;
  onChangeText: (value: string) => void;
}) {
  const Input = inSheet ? BottomSheetTextInput : TextInput;
  return (
    <View style={styles.field}>
      <Search size={20} color={colors.mutedForeground} />
      <Input
        accessibilityLabel={label}
        placeholderTextColor={colors.mutedForeground}
        value={value}
        onChangeText={onChangeText}
        {...props}
        style={styles.input}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Clear ${label.toLocaleLowerCase()}`}
          onPress={() => onChangeText('')}
          style={styles.clear}
        >
          <CircleX size={20} color={colors.mutedForeground} fill={colors.mutedForeground} stroke={colors.card} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.card,
  },
  // As tall as the field and wider than the icon, so a thumb finds it. The margin takes the field's padding back.
  clear: { alignSelf: 'stretch', minWidth: minTarget, marginRight: -14, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, paddingVertical: 10, fontFamily: fonts.regular, fontSize: 16, color: colors.foreground },
});
