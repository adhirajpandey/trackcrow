import { Check, Info, type LucideIcon } from 'lucide-react-native';
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import {
  PixelRatio, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { colors, fonts, minTarget, radii, shadows } from '../theme';

/** The whole type scale. Sentence case throughout; money always uses tabular figures. */
export const type = StyleSheet.create({
  hero: {
    fontFamily: fonts.extrabold,
    fontSize: 52,
    lineHeight: 60,
    letterSpacing: -1.4,
    color: colors.foreground,
    fontVariant: ['tabular-nums'],
  },
  amount: {
    fontFamily: fonts.extrabold,
    fontSize: 44,
    lineHeight: 52,
    letterSpacing: -1.1,
    color: colors.foreground,
    fontVariant: ['tabular-nums'],
  },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4, color: colors.foreground },
  name: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, color: colors.foreground },
  heading: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.foreground },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, color: colors.foreground },
  strong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  muted: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.mutedForeground },
  label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.mutedForeground },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, color: colors.mutedForeground },
  link: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.primaryInk },
  number: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, color: colors.foreground, fontVariant: ['tabular-nums'] },
  error: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.destructiveInk },
});

/** Touch feedback for rows and flat controls. */
export const ripple = { color: colors.well };

export type Tone = 'paper' | 'mint' | 'lilac' | 'blush' | 'review' | 'muted';

const toneBackground: Record<Tone, string> = {
  paper: colors.card,
  mint: colors.paperMint,
  lilac: colors.paperLilac,
  blush: colors.paperBlush,
  review: colors.uncategorized,
  muted: colors.muted,
};

/** A flat surface. `raised` adds the ink outline and shadow; use it once per screen at most. */
export function Panel({
  tone = 'paper',
  raised = false,
  style,
  children,
}: {
  tone?: Tone;
  raised?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <View
      // Android hides the content when a mounted view loses its shadow, so the two looks are two views.
      key={raised ? 'raised' : 'flat'}
      style={[styles.panel, { backgroundColor: toneBackground[tone] }, raised && styles.raised, style]}
    >
      {children}
    </View>
  );
}

function flatten(children: ReactNode): ReactNode[] {
  return Children.toArray(children).flatMap((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
      ? flatten(child.props.children)
      : [child],
  );
}

/** Related rows on one surface with hairlines between them. `inset` aligns the hairline with the text. */
export function Group({
  children,
  inset = 16,
  style,
}: {
  children: ReactNode;
  inset?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.panel, styles.group, style]}>
      {flatten(children).map((child, index) => (
        <View key={isValidElement(child) && child.key != null ? child.key : index}>
          {index > 0 ? <View style={[styles.hairline, { marginLeft: inset }]} /> : null}
          {child}
        </View>
      ))}
    </View>
  );
}

/** Left inset that lines a Group's hairlines up with ListRow text beside a leading mark. */
export const MARK_INSET = 68;

export function ListRow({
  leading,
  title,
  subtitle,
  value,
  valueNote,
  trailing,
  titleColor,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  disabled = false,
  testID,
}: {
  leading?: ReactNode;
  title: string;
  subtitle?: ReactNode;
  value?: string;
  valueNote?: string;
  trailing?: ReactNode;
  titleColor?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      accessible={Boolean(onPress) || !trailing}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={onPress ? { disabled } : undefined}
      android_ripple={onPress ? ripple : undefined}
      disabled={disabled || !onPress}
      onPress={onPress}
      testID={testID}
      style={[styles.listRow, disabled && styles.disabled]}
    >
      {leading}
      <View style={styles.listText}>
        <Text style={[type.strong, titleColor ? { color: titleColor } : null]}>
          {title}
        </Text>
        {typeof subtitle === 'string' ? (
          <Text style={type.muted} numberOfLines={PixelRatio.getFontScale() >= 1.5 ? undefined : 2}>
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
      {value !== undefined ? (
        <View style={styles.listValue}>
          <Text style={type.number}>{value}</Text>
          {valueNote ? <Text style={type.muted}>{valueNote}</Text> : null}
        </View>
      ) : null}
      {trailing}
    </Pressable>
  );
}

/** A label with its value on the right. An editable empty value reads "Add". */
export function DetailRow({
  label,
  value,
  onPress,
  accessibilityLabel,
  placeholder = 'Add',
  icon: Icon,
  disabled = false,
  numeric = false,
}: {
  label: string;
  value?: string | null;
  onPress?: () => void;
  accessibilityLabel?: string;
  placeholder?: string;
  icon?: LucideIcon;
  disabled?: boolean;
  numeric?: boolean;
}) {
  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel ?? `${label}, ${value || (onPress ? (placeholder === 'Add' ? 'not set' : placeholder) : 'none')}`}
      accessibilityState={onPress ? { disabled } : undefined}
      android_ripple={onPress ? ripple : undefined}
      disabled={disabled || !onPress}
      onPress={onPress}
      style={[styles.detailRow, disabled && styles.disabled]}
    >
      <Text style={[type.body, styles.detailLabel]}>{label}</Text>
      <Text
        style={[value ? styles.detailValue : [type.link, styles.detailAdd], numeric && styles.tabular]}
        numberOfLines={3}
      >
        {value || (onPress ? placeholder : 'None')}
      </Text>
      {Icon && value ? <Icon size={18} color={colors.primaryInk} /> : null}
    </Pressable>
  );
}

export function Chip({ label, tone = 'paper' }: { label: string; tone?: 'paper' | 'mint' | 'uncategorized' | 'lilac' }) {
  const backgroundColor =
    tone === 'mint'
      ? colors.paperMint
      : tone === 'uncategorized'
        ? colors.uncategorized
        : tone === 'lilac'
          ? colors.paperLilac
          : colors.muted;
  return (
    <View style={[styles.chip, { backgroundColor }]}>
      <Text style={[styles.chipText, tone === 'uncategorized' && { color: colors.reviewInk }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'destructive' | 'quiet';

const buttonColors: Record<ButtonVariant, { background: string; text: string }> = {
  primary: { background: colors.primary, text: colors.primaryForeground },
  secondary: { background: colors.well, text: colors.foreground },
  destructive: { background: colors.destructiveInk, text: colors.card },
  quiet: { background: 'transparent', text: colors.primaryInk },
};

/** `primary` carries the ink outline and shadow, so a screen should show one at a time. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon: Icon,
  trailingIcon: TrailingIcon,
  disabled = false,
  selected,
  compact = false,
  accessibilityLabel,
  style,
  textStyle,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  selected?: boolean;
  icon?: LucideIcon;
  trailingIcon?: LucideIcon;
  disabled?: boolean;
  compact?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  const inked = variant === 'primary';
  // A waiting primary button turns plain, so its label stays readable and nothing invites a press.
  const palette = inked && disabled ? { background: colors.well, text: colors.mutedForeground } : buttonColors[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.compactButton,
        { backgroundColor: palette.background },
        inked && styles.buttonInk,
        inked && (pressed || disabled ? styles.buttonSunk : styles.buttonShadow),
        pressed && (inked ? styles.buttonPressed : styles.dimmed),
        disabled && (inked ? styles.buttonWaiting : styles.disabled),
        style,
      ]}
    >
      {Icon ? <Icon size={compact ? 18 : 20} color={palette.text} strokeWidth={2.25} /> : null}
      <Text
        style={[styles.buttonText, compact && styles.compactText, { color: palette.text }, textStyle]}
      >
        {label}
      </Text>
      {TrailingIcon ? <TrailingIcon size={compact ? 18 : 20} color={palette.text} strokeWidth={2.25} /> : null}
    </Pressable>
  );
}

/** A switch that stays visible on a card in both themes, on and off, with a full-size touch target. */
export function Toggle({ value, disabled = false, onValueChange, accessibilityLabel, accessibilityHint }: {
  value: boolean;
  disabled?: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
}) {
  // A CSS transition keeps the state in plain styles. An animated style is lost when its tab is hidden and shown again.
  const slide: { transitionProperty: ('backgroundColor' | 'borderColor' | 'transform')[]; transitionDuration: number } = {
    transitionProperty: ['backgroundColor', 'borderColor', 'transform'],
    transitionDuration: useReducedMotion() ? 0 : 160,
  };
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[styles.toggle, disabled && styles.disabled]}
    >
      <Animated.View style={[styles.track, value && styles.trackOn, slide]}>
        <Animated.View style={[styles.knob, value && styles.knobOn, slide]} />
      </Animated.View>
    </Pressable>
  );
}

/** A borderless icon with a full-size touch target, for screen headers. */
export function HeaderIconButton({
  icon: Icon,
  label,
  onPress,
  disabled = false,
  active = false,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Adds a dot, so the state does not depend on color. */
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      android_ripple={{ color: colors.well, borderless: true, radius: 22 }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.headerIcon, disabled && styles.disabled]}
    >
      <Icon size={24} color={colors.foreground} />
      {active ? <View style={styles.headerDot} /> : null}
    </Pressable>
  );
}

export function Checkbox({ checked }: { checked: boolean }) {
  return (
    <View style={[styles.mark, styles.checkbox, checked && styles.markChecked]}>
      {checked ? <Check size={15} color={colors.primaryForeground} strokeWidth={3} /> : null}
    </View>
  );
}

export function Radio({ checked }: { checked: boolean }) {
  return (
    <View style={[styles.mark, styles.radio, checked && styles.markChecked]}>
      {checked ? <View style={styles.radioDot} /> : null}
    </View>
  );
}

/** Reassurance and fine print. */
export function InfoNote({ children }: { children: ReactNode }) {
  return (
    <View style={styles.info}>
      <Info size={18} color={colors.mutedForeground} style={styles.infoIcon} />
      <Text style={[type.muted, styles.infoText]}>{children}</Text>
    </View>
  );
}

export function SectionHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <Text accessibilityRole="header" style={[type.heading, styles.shrink]}>
        {title}
      </Text>
      {right}
    </View>
  );
}

export function TextLink({
  label,
  onPress,
  color = colors.primaryInk,
  disabled = false,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={12}
      style={({ pressed }) => [styles.textLink, pressed && styles.dimmed, disabled && styles.disabled]}
    >
      <Text style={[type.link, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function Skeleton({ height, style }: { height: number; style?: StyleProp<ViewStyle> }) {
  return <View accessibilityElementsHidden style={[styles.skeleton, { height }, style]} />;
}

export function InlineError({
  message,
  onRetry,
  actionLabel = 'Try again',
  disabled = false,
  style,
}: {
  message: string;
  onRetry: () => void;
  actionLabel?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Panel tone="blush" style={[styles.inlineError, style]}>
      <Text accessibilityRole="alert" style={[type.error, styles.inlineErrorText]}>
        {message}
      </Text>
      <TextLink label={actionLabel} color={colors.destructiveInk} disabled={disabled} onPress={onRetry} />
    </Panel>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  panel: { borderRadius: radii.lg, overflow: 'hidden' },
  raised: { borderWidth: 2, borderColor: colors.border, boxShadow: shadows.panel },
  group: { backgroundColor: colors.card },
  hairline: { height: 1, backgroundColor: colors.line },
  listRow: {
    flexWrap: 'wrap',
    // Centers a row that is shorter than its minimum height; wrapping would pin it to the top.
    alignContent: 'center',
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  listText: { flexGrow: 1, flexBasis: '45%' },
  listValue: { maxWidth: '100%', alignItems: 'flex-end' },
  detailRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  detailLabel: { maxWidth: '45%', color: colors.mutedForeground },
  detailValue: {
    flex: 1,
    textAlign: 'right',
    fontFamily: fonts.medium,
    fontSize: 16,
    lineHeight: 22,
    color: colors.foreground,
  },
  detailAdd: { flex: 1, textAlign: 'right' },
  chip: { borderRadius: radii.sm, paddingHorizontal: 8, paddingVertical: 3, flexShrink: 1, alignSelf: 'flex-start' },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.foreground },
  button: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  buttonInk: { borderWidth: 2, borderColor: colors.border },
  buttonShadow: { boxShadow: shadows.control },
  buttonSunk: { boxShadow: shadows.pressed },
  buttonWaiting: { borderColor: colors.line },
  buttonPressed: { transform: [{ translateX: 2 }, { translateY: 3 }] },
  buttonText: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, textAlign: 'center' },
  compactButton: { minHeight: minTarget, paddingHorizontal: 14, borderRadius: radii.md },
  compactText: { fontSize: 15, lineHeight: 20 },
  dimmed: { opacity: 0.6 },
  disabled: { opacity: 0.45 },
  info: { flexDirection: 'row', gap: 10 },
  infoIcon: { marginTop: 1 },
  infoText: { flex: 1 },
  toggle: { height: minTarget, justifyContent: 'center' },
  track: { width: 48, height: 28, borderRadius: 14, borderWidth: 2, padding: 2, backgroundColor: colors.well, borderColor: colors.field },
  trackOn: { backgroundColor: colors.active, borderColor: colors.active },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.field, transform: [{ translateX: 0 }, { scale: 0.75 }] },
  knobOn: { backgroundColor: colors.thumb, transform: [{ translateX: 20 }, { scale: 1 }] },
  headerIcon: { width: minTarget, height: minTarget, alignItems: 'center', justifyContent: 'center' },
  headerDot: {
    position: 'absolute',
    top: 11,
    right: 10,
    width: 9,
    height: 9,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.background,
    backgroundColor: colors.destructive,
  },
  mark: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.field,
    backgroundColor: colors.card,
  },
  markChecked: { borderColor: colors.primaryInk, backgroundColor: colors.primary },
  checkbox: { borderRadius: 6 },
  radio: { borderRadius: radii.pill },
  radioDot: { width: 8, height: 8, borderRadius: radii.pill, backgroundColor: colors.primaryForeground },
  sectionHeader: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  textLink: { minHeight: 32, justifyContent: 'center' },
  skeleton: { borderRadius: radii.lg, backgroundColor: colors.well, opacity: 0.7 },
  inlineError: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 12,
    rowGap: 4,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  inlineErrorText: { flexGrow: 1, flexShrink: 1, minWidth: 180 },
});
