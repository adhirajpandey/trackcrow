import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react-native';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, minTarget, radii } from '../theme';
import { type } from './ui';
export type Toast = {
  message: string;
  undo?: () => void | Promise<void>;
  /** A second, optional follow-up such as "Always". */
  action?: { label: string; onPress: () => void };
  duration?: number;
};
const ToastContext = createContext<((toast: Toast) => void) | null>(null);
const LiftContext = createContext<(height: number) => void>(() => undefined);
export function ToastHost({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(Toast & { id: number }) | null>(null);
  const [lift, setLift] = useState(0);
  const nextId = useRef(0);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(0);
  const show = useCallback((next: Toast) => setToast({ ...next, id: ++nextId.current }), []);
  useEffect(() => {
    progress.value = withTiming(toast ? 1 : 0, { duration: reducedMotion ? 0 : 200 });
    if (!toast) return;
    // Android announces the live region; explicit announcement covers iOS as well.
    AccessibilityInfo.announceForAccessibility(`${toast.message}${toast.undo ? '. Undo available.' : ''}`);
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    void AccessibilityInfo.getRecommendedTimeoutMillis(toast.duration ?? 6000)
      .then((duration) => {
        if (active)
          timer = setTimeout(() => setToast((current) => (current?.id === toast.id ? null : current)), duration);
      })
      .catch(() => {
        if (active)
          timer = setTimeout(
            () => setToast((current) => (current?.id === toast.id ? null : current)),
            toast.duration ?? 6000,
          );
      });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [toast, reducedMotion, progress]);
  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: reducedMotion ? 0 : (1 - progress.value) * 12 }],
  }));
  return (
    <ToastContext.Provider value={show}>
      <LiftContext.Provider value={setLift}>
        {children}
        {toast ? (
          <Animated.View style={[styles.host, { bottom: Math.max(insets.bottom, 12) + 74 + lift }, animated]}>
            <Text accessibilityLiveRegion="polite" style={[type.body, styles.message]}>
              {toast.message}
            </Text>
            {toast.action ? (
              <ToastAction
                label={toast.action.label}
                onPress={() => {
                  const { action } = toast;
                  setToast(null);
                  action?.onPress();
                }}
              />
            ) : null}
            {toast.undo ? (
              <ToastAction
                label="Undo"
                onPress={() => {
                  const current = toast;
                  setToast(null);
                  Promise.resolve()
                    .then(() => current.undo?.())
                    .catch(() => show({ message: 'Could not undo. Try again.' }));
                }}
              />
            ) : null}
            {!toast.undo && !toast.action ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss notification"
                style={styles.action}
                onPress={() => setToast(null)}
              >
                <X size={18} color={colors.card} />
              </Pressable>
            ) : null}
          </Animated.View>
        ) : null}
      </LiftContext.Provider>
    </ToastContext.Provider>
  );
}
function ToastAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} style={styles.action} onPress={onPress}>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}
/** Raises toasts by a height, so they clear a floating button. */
export function useToastLift() {
  return useContext(LiftContext);
}
export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast must be used inside ToastHost');
  return show;
}
const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 100,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 6,
    borderRadius: radii.md,
    backgroundColor: colors.foreground,
  },
  message: { flex: 1, fontSize: 15, lineHeight: 20, paddingVertical: 10, color: colors.card },
  action: { minHeight: minTarget, minWidth: minTarget, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.primary },
});
