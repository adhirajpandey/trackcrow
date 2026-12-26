import { reloadAppAsync } from 'expo';
import { useSegments } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { Appearance, AppState } from 'react-native';
import { dark } from '../theme';
import { isSheetOpen } from './sheet';

/**
 * Colors are read once at launch, so the app starts again when the phone switches between light and dark.
 * Only from a tab with nothing open, so a half-filled form or a setup step is never lost. Otherwise it waits
 * for the next time the app comes to the front there.
 */
export function FollowTheme() {
  const onTab = useSegments()[0] === '(tabs)';
  const follow = useEffectEvent(() => {
    const scheme = Appearance.getColorScheme();
    if ((scheme !== 'dark' && scheme !== 'light') || (scheme === 'dark') === dark) return;
    if (onTab && !isSheetOpen()) void reloadAppAsync('Theme changed').catch(() => undefined);
  });
  useEffect(() => {
    const theme = Appearance.addChangeListener(() => follow());
    const state = AppState.addEventListener('change', (next) => {
      if (next === 'active') follow();
    });
    return () => {
      theme.remove();
      state.remove();
    };
  }, []);
  return null;
}
