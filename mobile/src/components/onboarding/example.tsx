import { ArrowDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { colors, radii } from '../../theme';
import { CategoryMark } from '../category-mark';
import { Panel, type } from '../ui';

/** Shows what the app does before it asks for anything. Plays once; a tap plays it again. */
export function PaymentExample() {
  const [run, setRun] = useState(0);
  const still = useReducedMotion();
  return (
    <Pressable
      accessibilityRole="image"
      accessibilityLabel="Example. A bank message about 180 rupees sent to Chai Point becomes a payment to Chai Point, filed under Food, Snacks."
      onPress={still ? undefined : () => setRun((value) => value + 1)}
    >
      <View key={run} importantForAccessibility="no-hide-descendants" style={styles.example}>
        <Animated.View entering={still ? undefined : FadeIn.duration(200)} style={styles.message}>
          <Text style={type.caption}>Message from your bank</Text>
          <Text style={type.body}>Rs.180.00 sent from your account to CHAI POINT. UPI Ref 482113907765.</Text>
        </Animated.View>
        <Animated.View entering={still ? undefined : FadeIn.delay(500).duration(200)} style={styles.arrow}>
          <ArrowDown size={20} color={colors.mutedForeground} />
        </Animated.View>
        <Animated.View entering={still ? undefined : FadeInDown.delay(700).duration(280)}>
          <Panel raised style={styles.payment}>
            <Animated.View entering={still ? undefined : ZoomIn.delay(1100).duration(220)}>
              <CategoryMark category="Food" />
            </Animated.View>
            <View style={styles.payee}>
              <Text style={type.strong}>Chai Point</Text>
              <Text style={type.muted}>Food, Snacks</Text>
            </View>
            <Text style={type.number}>₹180</Text>
          </Panel>
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  example: { gap: 8, paddingBottom: 4 },
  message: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    gap: 2,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.lg,
    borderBottomLeftRadius: 4,
    backgroundColor: colors.well,
  },
  arrow: { alignItems: 'center' },
  payment: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  payee: { flex: 1 },
});
