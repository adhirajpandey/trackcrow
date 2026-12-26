import { StyleSheet, Text, View } from 'react-native';
import { Crow } from '../crow';
import { Button, type } from '../ui';

/** The end of a batch, or of the whole pile. */
export function DeckFinish({
  filed,
  skipped,
  left,
  batch,
  onContinue,
  onRevisit,
  onDone,
  onOverview,
}: {
  filed: number;
  skipped: number;
  left: number;
  /** A batch is done and more cards are waiting. */
  batch: boolean;
  onContinue: () => void;
  onRevisit: () => void;
  onDone: () => void;
  onOverview?: () => void;
}) {
  const empty = !batch && !left && !filed && !skipped;
  const title = batch ? `${filed} filed` : left ? 'That’s everything for now' : filed ? 'All filed' : 'Nothing to file';
  const message = batch
    ? `${left} ${left === 1 ? 'payment is' : 'payments are'} left. They’ll wait here for you.`
    : skipped
      ? `${filed ? `${filed} filed and ` : ''}${skipped} skipped. Skipped payments are still to file.`
      : empty
        ? 'Payments without a category will show up here.'
        : 'Every payment has a category. New ones will show up on Overview.';
  return (
    <View style={styles.finish}>
      <View style={styles.crow}>
        <Crow />
      </View>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[type.title, styles.center]}>
        {title}
      </Text>
      <Text style={[type.body, styles.center, styles.message]}>{message}</Text>
      <View style={styles.actions}>
        {batch ? <Button label="Keep going" onPress={onContinue} /> : null}
        {!batch && skipped ? <Button label="Go through skipped" variant="secondary" onPress={onRevisit} /> : null}
        <Button
          label={batch ? 'Done for now' : empty && onOverview ? 'Open Overview' : 'Done'}
          variant={batch ? 'quiet' : 'primary'}
          onPress={empty && onOverview ? onOverview : onDone}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  finish: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 6, paddingHorizontal: 28, paddingBottom: 40 },
  crow: { marginBottom: 14 },
  center: { textAlign: 'center' },
  message: { maxWidth: 320 },
  actions: { alignSelf: 'stretch', gap: 8, marginTop: 24 },
});
