import { StyleSheet, Text, View } from 'react-native';
import { TextLink, type } from './ui';

/** Above figures kept from last time: nothing is broken, they are only not the newest. */
export function OfflineLine({ updated, retrying, onRetry }: { updated: string; retrying: boolean; onRetry: () => void }) {
  return (
    <View style={styles.line}>
      <Text style={[type.muted, styles.text]}>{`Can’t connect. ${updated}`}</Text>
      <TextLink label={retrying ? 'Trying again…' : 'Try again'} disabled={retrying} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 48 },
  text: { flex: 1 },
});
