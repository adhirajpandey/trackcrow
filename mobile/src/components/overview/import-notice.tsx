import { router } from 'expo-router';
import { View } from 'react-native';
import { bankSms } from '../../lib/capabilities';
import { importStatus } from '../../lib/import-status';
import { onboarding, useSetupMode } from '../../lib/onboarding';
import { useSmsIngestion } from '../../lib/sms-ingestion';
import { InlineError } from '../ui';

/** Says when bank SMS stopped coming in. Without it, missing payments look like a quiet month. */
export function ImportNotice({ apiUrl }: { apiUrl: string }) {
  const sms = useSmsIngestion();
  const setup = useSetupMode(apiUrl);
  const status = importStatus(sms, true, setup.mode === 'sms');
  if (!bankSms || status.label !== 'Needs attention') return null;
  const signIn = status.action === 'signin';
  function fix() {
    if (signIn) router.push('/settings');
    // The same reset as Run setup again in More.
    else void onboarding.clear(apiUrl).then(() => router.push('/onboarding'));
  }
  return (
    <View style={{ marginBottom: 16 }}>
      <InlineError
        message={`Bank SMS imports have stopped. ${status.message}`}
        actionLabel={signIn ? 'Sign in' : 'Open setup'}
        onRetry={fix}
      />
    </View>
  );
}
