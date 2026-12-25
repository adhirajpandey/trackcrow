import { router, useFocusEffect } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, space } from '../theme';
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
    // The solid shadow is a view of its own: Android can clip a box shadow on a view floating over a list.
    <View style={styles.place} pointerEvents="box-none">
      <View style={styles.shadow} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add expense"
        onPress={() => router.push('/transactions/new')}
        style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
      >
        <Plus size={28} color={colors.primaryForeground} strokeWidth={2.5} />
      </Pressable>
    </View>
  );
}

const SIZE = 60;
const DEPTH = { x: 2, y: 3 };

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    right: space.screen - DEPTH.x,
    bottom: 18 - DEPTH.y,
    width: SIZE + DEPTH.x,
    height: SIZE + DEPTH.y,
  },
  shadow: {
    position: 'absolute',
    left: DEPTH.x,
    top: DEPTH.y,
    width: SIZE,
    height: SIZE,
    borderRadius: 18,
    backgroundColor: colors.shadow,
  },
  fab: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.primary,
  },
  pressed: { transform: [{ translateX: DEPTH.x }, { translateY: DEPTH.y }] },
});
