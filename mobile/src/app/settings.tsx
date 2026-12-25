import { bankSms } from '../lib/capabilities';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { FormField, FormInput } from '../components/form-controls';
import { StackScreen } from '../components/screen';
import { TokenSignIn } from '../components/token-sign-in';
import { errorMessage } from '../components/transactions/shared';
import { Button, InfoNote, type } from '../components/ui';
import { DEFAULT_API_URL } from '../lib/api/client';
import { useCredentials } from '../lib/credentials';
import { useSmsIngestion } from '../lib/sms-ingestion';

export default function SettingsScreen() {
  const { state, signInWithGoogle } = useCredentials();
  const cache = useQueryClient();
  const sms = useSmsIngestion();
  const saved = state.status === 'ready' ? state.credentials : null;
  const params = useLocalSearchParams<{ advanced?: string; setup?: string; expired?: string }>();
  const [advanced, setAdvanced] = useState(params.advanced === '1');
  const [apiUrl, setApiUrl] = useState(saved?.apiUrl ?? DEFAULT_API_URL);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function connected() {
    cache.clear();
    if (params.setup === '1' && router.canGoBack()) router.back();
    else router.dismissTo('/');
  }
  async function googleSignIn() {
    setError(null);
    setBusy(true);
    try {
      const result = await signInWithGoogle(apiUrl);
      if (result.status === 'signed-in') connected();
      else setBusy(false);
    } catch (caught) {
      setError(errorMessage(caught, { serverUrlHint: advanced }));
      setBusy(false);
    }
  }

  return (
    <StackScreen title={advanced ? 'Connection' : 'Sign in'} fallback="/(tabs)/more">
      {state.status === 'missing' && state.unreadable ? (
        <Text accessibilityRole="alert" style={type.body}>
          Your phone could not open your saved sign-in. Your payments are safe. Close TrackCrow and open it
          again, or sign in here.
        </Text>
      ) : sms.authError || params.expired === '1' ? (
        <Text accessibilityRole="alert" style={type.body}>
          {bankSms ? 'Sign in again to reconnect your account and resume imports.' : 'Sign in again to reconnect your account.'}
        </Text>
      ) : (
        <Text style={type.body}>Use the same Google account you use for TrackCrow on the web.</Text>
      )}
      {saved && sms.pending > 0 ? (
        <InfoNote>Connecting again clears unsent bank SMS on this phone.</InfoNote>
      ) : null}
      {advanced ? (
        <FormField label="Server URL">
          <FormInput
            accessibilityLabel="Server URL"
            testID="server-url-input"
            value={apiUrl}
            onChangeText={setApiUrl}
            placeholder={DEFAULT_API_URL}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            editable={!busy}
          />
        </FormField>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={type.error}>
          {error}
        </Text>
      ) : null}
      <Button
        label="Sign in with Google"
        onPress={() => void googleSignIn()}
        disabled={busy || !apiUrl.trim()}
      />
      {advanced ? (
        <TokenSignIn apiUrl={apiUrl} busy={busy} setBusy={setBusy} onConnected={connected} />
      ) : (
        <Button
          label="Server and access token"
          variant="quiet"
          disabled={busy}
          onPress={() => setAdvanced(true)}
        />
      )}
    </StackScreen>
  );
}
