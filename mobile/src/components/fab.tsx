import { router, useFocusEffect } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useCallback } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { colors, shadows, space } from '../theme';
import { useToastLift } from './toast-host';

/** The floating Add button. It lifts toasts above itself while its screen is focused. */
export function AddExpenseFab() {
  const lift = useToastLift();
  useFocusEffect(
    useCallback(() => {
      lift(76);
      return () => lift(0);
    }, [lift]),
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add expense"
      onPress={() => router.push('/transactions/new')}
      style={({ pressed }) => [styles.fab, pressed ? styles.pressed : styles.shadow]}
    >
      <Plus size={28} color={colors.primaryForeground} strokeWidth={2.5} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: space.screen,
    bottom: 18,
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.primary,
  },
  shadow: { boxShadow: shadows.control },
  pressed: { transform: [{ translateX: 2 }, { translateY: 3 }] },
});
