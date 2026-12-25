import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { Button, type } from './ui';

/** Says what is missing and offers the way forward. Sits directly on the canvas. */
export function EmptyState({
  title,
  message,
  icon: Icon,
  action,
}: {
  title: string;
  message: string;
  icon?: LucideIcon;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.empty}>
      {Icon ? (
        <View style={styles.icon}>
          <Icon size={28} color={colors.secondaryForeground} strokeWidth={1.75} />
        </View>
      ) : null}
      <Text style={[type.heading, styles.center]}>{title}</Text>
      <Text style={[type.muted, styles.center, styles.message]}>{message}</Text>
      {action ? <Button {...action} variant="secondary" compact style={styles.action} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: 4, paddingHorizontal: 24, paddingVertical: 28 },
  icon: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    borderRadius: 18,
    backgroundColor: colors.well,
  },
  center: { textAlign: 'center' },
  message: { maxWidth: 300, fontSize: 15, lineHeight: 21 },
  action: { marginTop: 14 },
});
