import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { Button, type } from './ui';
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  cancelLabel = 'Cancel',
  busy = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  /** Name the safe choice when "Cancel" could mean either one, as in a discard prompt. */
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={open}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (!busy) onClose();
          }}
          accessibilityLabel="Dismiss confirmation"
          accessibilityRole="button"
        />
        <View accessibilityViewIsModal style={styles.dialog}>
          <Text accessibilityRole="header" style={type.name}>
            {title}
          </Text>
          <Text style={[type.body, styles.message]}>{message}</Text>
          <View style={styles.actions}>
            <Button
              label={busy ? 'Please wait' : confirmLabel}
              variant={destructive ? 'destructive' : 'primary'}
              onPress={onConfirm}
              disabled={busy}
            />
            <Button label={cancelLabel} variant="quiet" onPress={onClose} disabled={busy} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: `${colors.foreground}73`,
    padding: 24,
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    padding: 24,
    paddingBottom: 14,
    gap: 8,
    borderRadius: 24,
    backgroundColor: colors.background,
  },
  message: { color: colors.secondaryForeground },
  actions: { marginTop: 14, gap: 4 },
});
