import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { ChevronDown, ChevronRight, X, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, fonts, minTarget, radii } from '../theme';
import { ripple, type } from './ui';

export function FormField({
  label,
  required = false,
  optional = false,
  error,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  optional?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Text style={type.label}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
        {optional ? ' (optional)' : null}
      </Text>
      {children}
      {error ? (
        <Text accessibilityRole="alert" style={type.error}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={type.muted}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function FormInput({
  prefix,
  inSheet = false,
  multiline,
  style,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & {
  prefix?: string;
  /** Inside a bottom sheet, use its input so the sheet moves with the keyboard. */
  inSheet?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const Input = inSheet ? BottomSheetTextInput : TextInput;
  return (
    <View
      // Fading a view that can collapse moves its input to another parent. On Android that crashes a
      // release build when the screen closes in the same moment, such as after signing in.
      collapsable={false}
      style={[
        styles.box,
        multiline && styles.multiline,
        focused && styles.focused,
        props.editable === false && styles.disabled,
      ]}
    >
      {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
      <Input
        placeholderTextColor={colors.mutedForeground}
        multiline={multiline}
        {...props}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[styles.text, multiline && styles.multilineText, style]}
      />
    </View>
  );
}

/** A field that opens a picker. */
export function SelectRow({
  label,
  value,
  placeholder,
  icon: Icon,
  chevron = 'right',
  disabled = false,
  onPress,
  onClear,
}: {
  label: string;
  value?: string;
  placeholder: string;
  icon?: LucideIcon;
  chevron?: 'right' | 'down' | 'none';
  disabled?: boolean;
  onPress: () => void;
  onClear?: () => void;
}) {
  const Chevron = chevron === 'down' ? ChevronDown : ChevronRight;
  return (
    <View collapsable={false} style={[styles.box, styles.selectBox, disabled && styles.disabled]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value ?? 'not set'}`}
        accessibilityState={{ disabled }}
        android_ripple={ripple}
        disabled={disabled}
        onPress={onPress}
        style={styles.press}
      >
        {Icon ? <Icon size={20} color={colors.mutedForeground} /> : null}
        <Text style={value ? styles.value : styles.placeholder} numberOfLines={1}>
          {value ?? placeholder}
        </Text>
        {chevron !== 'none' && !(onClear && value) ? <Chevron size={20} color={colors.mutedForeground} /> : null}
      </Pressable>
      {onClear && value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Clear ${label.toLocaleLowerCase()}`}
          disabled={disabled}
          onPress={onClear}
          style={styles.clear}
        >
          <X size={20} color={colors.mutedForeground} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  required: { color: colors.destructiveInk },
  box: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.field,
    borderRadius: radii.md,
    backgroundColor: colors.card,
  },
  focused: { borderWidth: 2, paddingHorizontal: 13, borderColor: colors.border },
  selectBox: { paddingHorizontal: 0, overflow: 'hidden' },
  multiline: { minHeight: 96, alignItems: 'flex-start' },
  prefix: { fontFamily: fonts.semibold, fontSize: 18, color: colors.foreground },
  text: { flex: 1, paddingVertical: 11, fontFamily: fonts.regular, fontSize: 16, color: colors.foreground },
  multilineText: { textAlignVertical: 'top' },
  press: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  clear: { minWidth: minTarget, minHeight: minTarget, alignItems: 'center', justifyContent: 'center' },
  value: { flex: 1, fontFamily: fonts.medium, fontSize: 16, color: colors.foreground },
  placeholder: { flex: 1, fontFamily: fonts.regular, fontSize: 16, color: colors.mutedForeground },
  disabled: { opacity: 0.5 },
});
