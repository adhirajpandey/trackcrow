import { ChevronDown, X, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, fonts, minTarget, radii } from '../theme';

/** A compact choice or filter. Selected chips turn ink, so state never depends on a tint alone. */
export function ChoiceChip({
  label,
  selected,
  onPress,
  role = 'radio',
  icon: Icon,
  menu = false,
  clears = false,
  tone,
  disabled = false,
  accessibilityLabel,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  role?: 'radio' | 'tab' | 'checkbox' | 'button';
  icon?: LucideIcon;
  /** Shows a down arrow for chips that open a sheet. */
  menu?: boolean;
  /** Shows a cross for chips whose tap removes a filter. */
  clears?: boolean;
  /** Pale yellow while unselected, for payments still to file. */
  tone?: 'review';
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const ink = selected ? colors.card : tone === 'review' ? colors.reviewInk : colors.foreground;
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={role === 'tab' || role === 'button' ? { selected, disabled } : { checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        tone === 'review' && styles.review,
        selected && styles.selected,
        pressed && !selected && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {Icon ? <Icon size={18} color={ink} /> : null}
      <Text style={[styles.text, { color: ink }]}>
        {label}
      </Text>
      {menu ? <ChevronDown size={16} color={ink} strokeWidth={2.5} /> : null}
      {clears ? <X size={16} color={ink} strokeWidth={2.5} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choice: {
    minHeight: minTarget,
    minWidth: minTarget,
    maxWidth: '100%',
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.card,
  },
  review: { backgroundColor: colors.uncategorized },
  selected: { backgroundColor: colors.foreground },
  pressed: { backgroundColor: colors.well },
  disabled: { opacity: 0.45 },
  text: { flexShrink: 1, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
});
