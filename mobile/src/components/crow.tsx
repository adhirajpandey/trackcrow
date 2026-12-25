import { Image, StyleSheet, View } from 'react-native';

import { colors, dark, radii } from '../theme';

/** The crow is drawn in ink, so the dark theme gives it a light patch to stand on. */
export function Crow({ width = 112 }: { width?: number }) {
  return (
    <View style={dark && styles.patch}>
      <Image
        source={require('../../assets/crow.png')}
        accessibilityIgnoresInvertColors
        style={{ width, height: (width * 283) / 480 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  patch: {
    alignSelf: 'flex-start',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderRadius: radii.lg,
    backgroundColor: colors.foreground,
  },
});
