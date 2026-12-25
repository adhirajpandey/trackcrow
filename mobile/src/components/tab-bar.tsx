import type { TabTriggerSlotProps } from 'expo-router/ui';
import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii } from '../theme';

type TabButtonProps = TabTriggerSlotProps & { icon: LucideIcon; label: string; badge?: number };

export function TabButton({ icon: Icon, label, badge = 0, isFocused, ...props }: TabButtonProps) {
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={badge ? `${label}, ${badge} to review` : label}
      // Screen headers repeat the tab names, so UI automation selects tabs by ID.
      testID={`tab-${label.toLowerCase()}`}
      accessibilityState={{ selected: isFocused }}
      style={styles.button}
    >
      <View style={[styles.pill, isFocused && styles.focused]}>
        <Icon size={22} color={isFocused ? colors.primaryForeground : colors.mutedForeground} strokeWidth={2} />
        {badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText} maxFontSizeMultiplier={1.2}>
              {badge > 99 ? '99+' : badge}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.label, isFocused && styles.labelFocused]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </Pressable>
  );
}

export const tabBarStyles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: 8,
    paddingTop: 8,
  },
});

const styles = StyleSheet.create({
  button: { flex: 1, minHeight: 54, alignItems: 'center', gap: 3 },
  // The resting color keeps the corners round: a background added later is drawn square.
  pill: { width: 60, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, backgroundColor: colors.card },
  focused: { backgroundColor: colors.primary },
  badge: {
    position: 'absolute',
    top: -4,
    left: 34,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.card,
    backgroundColor: colors.paperYellow,
  },
  badgeText: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 15, color: colors.foreground, fontVariant: ['tabular-nums'] },
  label: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, color: colors.mutedForeground },
  labelFocused: { fontFamily: fonts.bold, color: colors.foreground },
});
