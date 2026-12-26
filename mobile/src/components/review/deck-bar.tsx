import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../theme';
import { Button, type } from '../ui';

/** Stays at the bottom through the whole deck, so the last choice can always be taken back. */
export function DeckBar({
  name,
  outcome,
  onUndo,
  onSkip,
  skipLabel = 'Skip',
}: {
  name?: string;
  outcome?: string;
  onUndo?: () => void;
  onSkip?: () => void;
  skipLabel?: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={styles.text} accessible accessibilityLiveRegion="polite">
        {name ? (
          <>
            <Text style={type.label} numberOfLines={1}>
              {name}
            </Text>
            <Text style={type.muted} numberOfLines={1}>
              {outcome}
            </Text>
          </>
        ) : (
          <Text style={type.muted}>One tap files it</Text>
        )}
      </View>
      {onUndo ? <Button label="Undo" variant="quiet" compact onPress={onUndo} /> : null}
      {onSkip ? (
        <Button label={skipLabel} variant="quiet" compact textStyle={{ color: colors.foreground }} onPress={onSkip} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 64,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    paddingTop: 8,
    paddingLeft: 20,
    paddingRight: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.card,
  },
  text: { flexGrow: 1, flexBasis: '40%' },
});
