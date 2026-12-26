import {
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetHandle,
  BottomSheetModal,
  type BottomSheetHandleProps,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
  type BottomSheetFooterProps,
} from '@gorhom/bottom-sheet';
import { useCallback, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { BackHandler, Keyboard, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, X } from 'lucide-react-native';
import { colors, space } from '../theme';
import { HeaderIconButton, type } from './ui';

// Which sheets are open. Android ignores accessibilityViewIsModal, so the page behind has to be hidden from
// TalkBack by hand.
const openSheets = new Set<object>();
const listeners = new Set<() => void>();
/** A screen's own Back handler should step aside for an open sheet: either can be registered last. */
export const isSheetOpen = () => openSheets.size > 0;
function setSheetOpen(sheet: object, open: boolean) {
  if (open) openSheets.add(sheet);
  else openSheets.delete(sheet);
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Wraps the pages under every sheet, so TalkBack stays inside an open one. */
export function BehindSheets({ children }: { children: ReactNode }) {
  const covered = useSyncExternalStore(subscribe, () => openSheets.size > 0);
  return (
    <View
      style={styles.behind}
      collapsable={false}
      importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
    >
      {children}
    </View>
  );
}

// Close is in the header. The drag handle has no TalkBack adjustment actions.
function Handle(props: BottomSheetHandleProps) {
  return (
    <BottomSheetHandle
      {...props}
      accessible={false}
      accessibilityRole={null}
      accessibilityLabel={null}
      accessibilityHint={null}
      indicatorStyle={styles.handle}
    />
  );
}

export type SheetProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Actions pinned to the bottom edge while the content scrolls. */
  footer?: ReactNode;
  onBack?: () => void;
  /**
   * `fit` is as tall as its content and scrolls by itself, so pass plain views.
   * `tall` has a fixed height; bring a BottomSheetScrollView or list for the content.
   */
  size?: 'fit' | 'tall';
};

export function Sheet({ open, title, onClose, children, footer, onBack, size = 'tall' }: SheetProps) {
  const modal = useRef<BottomSheetModal>(null);
  const presented = useRef(false);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const fit = size === 'fit';
  useEffect(() => {
    if (open) {
      presented.current = true;
      // Otherwise the page's keyboard returns after the sheet and covers the message with Undo.
      Keyboard.dismiss();
      modal.current?.present();
    } else if (presented.current) {
      presented.current = false;
      modal.current?.dismiss();
    }
  }, [open]);
  useEffect(() => {
    if (!open) return;
    setSheetOpen(modal, true);
    return () => setSheetOpen(modal, false);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (onBack) onBack();
      else modal.current?.dismiss();
      return true;
    });
    return () => subscription.remove();
  }, [open, onBack]);
  const backdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        accessible={false}
        accessibilityLabel={null}
        accessibilityRole={null}
        accessibilityHint={null}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.45}
        pressBehavior="close"
      />
    ),
    [],
  );
  const bottom = Math.max(insets.bottom, 16);
  const renderFooter = useCallback(
    (props: BottomSheetFooterProps) => (
      <BottomSheetFooter {...props}>
        <View style={[styles.footer, { paddingBottom: bottom }]}>{footer}</View>
      </BottomSheetFooter>
    ),
    [footer, bottom],
  );
  const header = (
    <View style={[styles.header, onBack && styles.withBack]}>
      {onBack ? <HeaderIconButton icon={ChevronLeft} label="Back" onPress={onBack} /> : null}
      <Text accessibilityRole="header" style={[type.heading, styles.title]} numberOfLines={2}>
        {title}
      </Text>
      <HeaderIconButton icon={X} label="Close" onPress={() => modal.current?.dismiss()} />
    </View>
  );
  return (
    <BottomSheetModal
      ref={modal}
      snapPoints={fit ? undefined : ['82%']}
      enableDynamicSizing={fit}
      enablePanDownToClose
      topInset={insets.top}
      animateOnMount={!reducedMotion}
      onDismiss={() => {
        presented.current = false;
        onClose();
      }}
      backdropComponent={backdrop}
      footerComponent={footer && !fit ? renderFooter : undefined}
      backgroundStyle={styles.paper}
      accessible={false}
      accessibilityLabel={null}
      accessibilityRole={null}
      handleComponent={Handle}
      animationConfigs={{ duration: reducedMotion ? 0 : 220 }}
      enableBlurKeyboardOnGesture
      // The app draws edge to edge, so the keyboard covers the window instead of shrinking it. The library has to
      // lift the sheet itself, which it only does for `interactive` and `adjustPan`.
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustPan"
    >
      {fit ? (
        <BottomSheetScrollView
          accessibilityViewIsModal
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.fit, { paddingBottom: bottom + 4 }]}
        >
          {header}
          {children}
          {footer ? <View style={styles.inlineFooter}>{footer}</View> : null}
        </BottomSheetScrollView>
      ) : (
        <View style={[styles.content, { paddingBottom: footer ? 0 : bottom }]} accessibilityViewIsModal>
          {header}
          {children}
        </View>
      )}
    </BottomSheetModal>
  );
}
const styles = StyleSheet.create({
  behind: { flex: 1 },
  paper: { backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  handle: { width: 36, backgroundColor: colors.field },
  content: { flex: 1, paddingHorizontal: space.screen, gap: 12 },
  fit: { paddingHorizontal: space.screen, gap: 12 },
  header: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: -10 },
  withBack: { marginLeft: -12 },
  title: { flex: 1 },
  footer: { paddingHorizontal: space.screen, paddingTop: 12, gap: 10, backgroundColor: colors.background },
  inlineFooter: { gap: 10, marginTop: 4 },
});
