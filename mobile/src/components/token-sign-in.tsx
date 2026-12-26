import { useState } from 'react';
import { useCredentials } from '../lib/credentials';
import { FormField, FormInput } from './form-controls';
import { errorMessage } from './transactions/shared';
import { Button } from './ui';

export function TokenSignIn({
  apiUrl,
  busy,
  setBusy,
  onConnected,
}: {
  apiUrl: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onConnected: () => void;
}) {
  const { connectWithToken } = useCredentials();
  const [token, setToken] = useState('');
  const [error, setError] = useState<string>();
  async function connect() {
    setError(undefined);
    setBusy(true);
    try {
      await connectWithToken(apiUrl, token);
      // The screen closes from here, so it is left as it is.
      onConnected();
    } catch (caught) {
      setError(errorMessage(caught, { serverUrlHint: true }));
      setBusy(false);
    }
  }
  return (
    <>
      <FormField
        label="Access token"
        error={error}
        hint="Create a token with transactions:read, transactions:write and sms:import in web Settings. This phone keeps it in secure storage."
      >
        <FormInput
          accessibilityLabel="Access token"
          testID="access-token-input"
          value={token}
          onChangeText={setToken}
          placeholder="Paste your token"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          editable={!busy}
        />
      </FormField>
      <Button
        label="Connect with token"
        variant="secondary"
        onPress={() => void connect()}
        disabled={busy || !apiUrl.trim() || !token.trim()}
      />
    </>
  );
}
