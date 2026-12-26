import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, space } from '../theme';
import { Button } from './ui';

/** The screen's main action, pinned above the system bar. */
export function StickySaveBar({
  onSave,
  disabled = false,
  saving = false,
  label = 'Save',
  icon,
  secondary,
}: {
  onSave: () => void;
  disabled?: boolean;
  saving?: boolean;
  label?: string;
  icon?: LucideIcon;
  secondary?: { label: string; onPress: () => void; disabled?: boolean };
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
      {secondary ? (
        <Button
          label={secondary.label}
          variant="secondary"
          onPress={secondary.onPress}
          disabled={secondary.disabled}
          style={styles.secondary}
        />
      ) : null}
      <Button
        label={saving ? 'Saving…' : label}
        trailingIcon={icon}
        onPress={onSave}
        disabled={disabled || saving}
        style={styles.primary}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 12,
    paddingHorizontal: space.screen,
    backgroundColor: colors.background,
  },
  secondary: { flex: 1 },
  primary: { flex: 2 },
});
