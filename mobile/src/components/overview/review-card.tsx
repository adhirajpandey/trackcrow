import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, shadows } from '../../theme';
import { type } from '../ui';

/** The one thing Overview asks for. It is absent when nothing waits. */
export function ReviewCard({ count, detail }: { count: number; detail: string | null }) {
  const title = `${count} ${count === 1 ? 'payment' : 'payments'} to file`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${title}. ${detail}` : title}
      onPress={() => router.push('/review')}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : styles.shadow]}
    >
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {detail ? (
          <Text style={styles.detail} numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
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
  title: { ...type.heading, color: colors.onBright, fontVariant: ['tabular-nums'] },
  detail: { ...type.muted, color: colors.onBright, fontVariant: ['tabular-nums'] },
});
