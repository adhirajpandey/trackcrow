import Constants from 'expo-constants';
import { useState } from 'react';
import { Text } from 'react-native';
import { updateAccount, type Account } from '../../lib/api/accounts';
import type { Credentials } from '../../lib/api/client';
import { sendDiagnosticReport } from '../../lib/api/diagnostics';
import { FormField, FormInput } from '../form-controls';
import { useToast } from '../toast-host';
import { Button, type } from '../ui';

type FormProps = {
  credentials: Credentials;
  busy: boolean;
  work: (action: () => Promise<void>) => void;
  onContinue: () => void;
};

export function BankRequest({ credentials, busy, work, onContinue }: FormProps) {
  const [bank, setBank] = useState('');
  const toast = useToast();
  async function submit() {
    await sendDiagnosticReport(credentials, {
      kind: 'bank_request',
      appVersion: Constants.expoConfig?.version ?? 'unknown',
      versionCode:
        Constants.platform?.android?.versionCode ?? Constants.expoConfig?.android?.versionCode ?? 0,
      device: {},
      note: bank.trim(),
      entries: [],
    });
    toast({ message: 'Bank request sent.' });
    setBank('');
    onContinue();
  }
  return (
    <>
      <Text style={type.title}>Request your bank</Text>
      <Text style={type.body}>
        Send us your bank’s name to ask for support. Until then, you can add expenses yourself, without SMS access.
      </Text>
      <FormField label="Bank name">
        <FormInput
          accessibilityLabel="Bank name"
          placeholder="Axis Bank"
          value={bank}
          maxLength={100}
          onChangeText={setBank}
          editable={!busy}
        />
      </FormField>
      <Button label="Send request" disabled={busy || !bank.trim()} onPress={() => work(submit)} />
      <Button label="Continue without sending" variant="secondary" disabled={busy} onPress={onContinue} />
    </>
  );
}

export function AccountNames({
  accounts,
  credentials,
  busy,
  work,
  onContinue,
}: FormProps & { accounts: Account[] }) {
  const [names, setNames] = useState<Record<string, string>>({});
  async function save() {
    for (const account of accounts) {
      const name = names[account.uuid]?.trim();
      if (name) await updateAccount(credentials, account.uuid, name);
    }
    onContinue();
  }
  return (
    <>
      <Text style={type.title}>Name your accounts</Text>
      <Text style={type.body}>Choose names you’ll recognise. You can change them later in More.</Text>
      {accounts.map(({ uuid }, index) => (
        <FormField key={uuid} label={`Account ${index + 1}`}>
          <FormInput
            accessibilityLabel={`Name for account ${index + 1}`}
            placeholder="Everyday savings"
            maxLength={100}
            value={names[uuid] ?? ''}
            onChangeText={(name) => setNames((previous) => ({ ...previous, [uuid]: name }))}
            editable={!busy}
          />
        </FormField>
      ))}
      <Button
        label="Save names"
        disabled={busy || !Object.values(names).some((name) => name.trim())}
        onPress={() => work(save)}
      />
      <Button label="Skip" variant="secondary" disabled={busy} onPress={onContinue} />
    </>
  );
}
