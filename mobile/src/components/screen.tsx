import { router, type Href } from 'expo-router';
import { ChevronLeft, X } from 'lucide-react-native';
import type { ReactElement, ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View, type RefreshControlProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, space } from '../theme';
import { HeaderIconButton, type } from './ui';

// Insets come from the hook, not SafeAreaView: that one measures after the first frame, so a page would
// slide in under the status bar and then jump.

/** Bottom room so the last row clears a floating button. */
const FAB_ROOM = 104;

/** A tab: one large title that names the screen, then its content. Tabs own the bottom inset. */
export function TabScreen({
  title,
  actions,
  children,
  scroll = true,
  fab,
  refreshControl,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  /** Lists bring their own scrolling. */
  scroll?: boolean;
  fab?: ReactNode;
  refreshControl?: ReactElement<RefreshControlProps>;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.tabHeader}>
        <Text accessibilityRole="header" style={[type.title, styles.shrink]} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.actions}>{actions}</View>
      </View>
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.tabContent, fab ? { paddingBottom: FAB_ROOM } : null]}
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={styles.flex}>{children}</View>
      )}
      {fab}
    </View>
  );
}

/** A pushed screen: back (or close), an optional short title, actions, content, and a pinned footer. */
export function StackScreen({
  title,
  actions,
  children,
  footer,
  scroll = true,
  close = false,
  fallback = '/(tabs)',
  onBack,
  hideBack = false,
  refreshControl,
}: {
  title?: string;
  actions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  /** An X instead of a back arrow, for a task that can be abandoned. */
  close?: boolean;
  /** Where Back goes when the screen was opened without history, such as from a link. */
  fallback?: Href;
  onBack?: () => void;
  hideBack?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
}) {
  const insets = useSafeAreaInsets();
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace(fallback)));
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.stackHeader}>
        {hideBack ? (
          <View style={styles.backRoom} />
        ) : (
          <HeaderIconButton icon={close ? X : ChevronLeft} label={close ? 'Close' : 'Back'} onPress={back} />
        )}
        <Text accessibilityRole="header" style={[type.heading, styles.stackTitle]} numberOfLines={1}>
          {title ?? ''}
        </Text>
        <View style={styles.actions}>{actions}</View>
      </View>
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.stackContent, footer ? null : { paddingBottom: 32 + insets.bottom }]}
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, footer ? null : { paddingBottom: insets.bottom }]}>{children}</View>
      )}
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  tabHeader: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingLeft: space.screen,
    paddingRight: 8,
    paddingTop: 8,
  },
  actions: { flexDirection: 'row', alignItems: 'center' },
  tabContent: { paddingHorizontal: space.screen, paddingBottom: 32 },
  stackHeader: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8 },
  backRoom: { width: 12 },
  stackTitle: { flex: 1 },
  stackContent: { paddingHorizontal: space.screen, paddingTop: 4, paddingBottom: 32, gap: 16 },
});
