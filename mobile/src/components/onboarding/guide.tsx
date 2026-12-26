import { Check, ChevronLeft, EllipsisVertical } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { colors, radii } from '../../theme';
import { Radio, type } from '../ui';

/**
 * What to tap in Android's settings, one step after the other, each with a sketch of the row to look for.
 * TalkBack can't see the sketch, so `spoken` names a row the text only points at.
 */
export function GuideSteps({ steps }: { steps: { text: string; spoken?: string; sketch?: ReactNode }[] }) {
  const still = useReducedMotion();
  return (
    <View style={styles.steps}>
      {steps.map(({ text, spoken = text, sketch }, index) => (
        <Animated.View
          key={text}
          entering={still ? undefined : FadeInDown.delay(index * 600).duration(240)}
          style={styles.step}
        >
          <View style={styles.count} importantForAccessibility="no-hide-descendants">
            <Text maxFontSizeMultiplier={1.3} style={styles.countText}>{index + 1}</Text>
          </View>
          <View style={styles.what}>
            <Text style={type.body} accessibilityLabel={`Step ${index + 1}. ${spoken}`}>{text}</Text>
            {sketch ? <View importantForAccessibility="no-hide-descendants" style={styles.sketch}>{sketch}</View> : null}
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

/** The top of Android's App info screen, with its menu ringed. */
export function AppInfoSketch() {
  return (
    <View style={styles.row}>
      <ChevronLeft size={18} color={colors.mutedForeground} />
      <Text style={[type.label, styles.rowText]}>App info</Text>
      <View style={[styles.ring, styles.menu]}><EllipsisVertical size={18} color={colors.foreground} /></View>
    </View>
  );
}

export function RowSketch({ label }: { label: string }) {
  return <View style={[styles.row, styles.ring]}><Text style={[type.strong, styles.rowText]}>{label}</Text></View>;
}

/** Android's list of choices, with the one to pick ringed. */
export function ChoiceSketch({ options, pick }: { options: string[]; pick: string }) {
  return (
    <>
      {options.map((label) => (
        <View key={label} style={[styles.row, label === pick && styles.ring]}>
          <Radio checked={label === pick} />
          <Text style={[label === pick ? type.strong : type.label, styles.rowText]}>{label}</Text>
        </View>
      ))}
    </>
  );
}

/** The moment a permission is on. */
export function Granted({ title }: { title: string }) {
  const still = useReducedMotion();
  return (
    <View accessible accessibilityLiveRegion="assertive" style={styles.granted}>
      <Animated.View entering={still ? undefined : ZoomIn.duration(240)} style={styles.tick}>
        <Check size={36} strokeWidth={3} color={colors.primaryForeground} />
      </Animated.View>
      <Text style={[type.title, styles.centered]}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  steps: { gap: 20 },
  step: { flexDirection: 'row', gap: 12 },
  count: {
    minWidth: 28,
    height: 28,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.foreground,
  },
  countText: { ...type.label, color: colors.background },
  what: { flex: 1, gap: 8, paddingTop: 3 },
  sketch: {
    padding: 6,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 42, paddingHorizontal: 10, paddingVertical: 8 },
  rowText: { flex: 1 },
  ring: { borderWidth: 2, borderColor: colors.active, borderRadius: radii.sm },
  menu: { padding: 5 },
  granted: { alignItems: 'center', gap: 16, paddingVertical: 48 },
  tick: {
    width: 72,
    height: 72,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  centered: { textAlign: 'center' },
});
