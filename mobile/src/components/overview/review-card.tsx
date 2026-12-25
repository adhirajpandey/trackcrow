import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Transaction } from '../../lib/api/transactions';
import { colors, radii, shadows } from '../../theme';
import { type } from '../ui';

function names(waiting: Transaction[], count: number) {
  const unique = [...new Set(waiting.map((txn) => txn.recipientDisplayName))];
  if (!unique.length) return 'Give each one a category';
  // No number here: people wouldn't add up, because one of them can have several payments.
  const others = unique.length > 2 || waiting.length < count;
  return others ? `${unique.slice(0, 2).join(', ')} and others` : unique.join(' and ');
}

/** The one thing Overview asks for. It is absent when nothing waits. */
export function ReviewCard({ count, waiting }: { count: number; waiting: Transaction[] }) {
  const title = `${count} ${count === 1 ? 'payment' : 'payments'} to file`;
  const detail = names(waiting, count);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      onPress={() => router.push('/review')}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : styles.shadow]}
    >
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.detail} numberOfLines={2}>
          {detail}
        </Text>
      </View>
      <ChevronRight size={24} color={colors.onBright} strokeWidth={2.5} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radii.lg,
    backgroundColor: colors.paperYellow,
  },
  shadow: { boxShadow: shadows.panel },
  pressed: { boxShadow: shadows.pressed, transform: [{ translateX: 2 }, { translateY: 3 }] },
  text: { flex: 1 },
  title: { ...type.heading, color: colors.onBright },
  detail: { ...type.muted, color: colors.onBright },
});
