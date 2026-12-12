import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { AppState, Button, Linking, PermissionsAndroid, ScrollView, Text, TextInput } from 'react-native';
import { smsSpike } from './lib/sms-spike-native';
import { SPIKE_CREDENTIAL_KEY, SPIKE_CREDENTIAL_VALUE } from './lib/sms-spike-task';

export default function SmsSpikeScreen() {
  const [endpoint, setEndpoint] = useState('');
  const [testSender, setTestSender] = useState('');
  const [permission, setPermission] = useState('Checking permission');
  const [events, setEvents] = useState('[]');
  const [notice, setNotice] = useState('');

  async function refresh() {
    setPermission(await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS) ? 'Granted' : 'No SMS permission');
    setEvents(await smsSpike.getEvents());
  }

  useEffect(() => {
    void smsSpike.getConfig().then((config) => {
      setEndpoint(config.endpoint);
      setTestSender(config.testSender);
      void refresh();
    });
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void refresh(); });
    return () => subscription.remove();
  }, []);

  async function save() {
    try {
      if (endpoint && !/^https?:\/\//.test(endpoint)) throw new Error('Use an HTTP or HTTPS collector URL.');
      await smsSpike.configure(endpoint.trim(), testSender.trim());
      await SecureStore.setItemAsync(SPIKE_CREDENTIAL_KEY, SPIKE_CREDENTIAL_VALUE);
      setNotice('Saved. Diagnostic credential ready.');
    } catch {
      setNotice('Could not save. Check the collector URL.');
    }
  }

  async function grant() {
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECEIVE_SMS);
    setNotice(`Permission result: ${result}`);
    await refresh();
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 56, gap: 14 }}>
      <Text style={{ fontSize: 24, fontWeight: 'bold' }}>TrackCrow SMS spike</Text>
      <Text>Metadata only. This build creates no transactions. SMS text is never logged, saved, or uploaded.</Text>
      <Text>{permission}</Text>
      <Button title="Request SMS permission" onPress={() => void grant()} />
      <Button title="Open app settings" onPress={() => void Linking.openSettings()} />
      <Text>Metadata collector URL (optional)</Text>
      <TextInput accessibilityLabel="Metadata collector URL" value={endpoint} onChangeText={setEndpoint} autoCapitalize="none" autoCorrect={false} style={{ borderWidth: 1, padding: 10 }} />
      <Text>Exact test sender number (optional, including country code)</Text>
      <TextInput accessibilityLabel="Test sender number" value={testSender} onChangeText={setTestSender} keyboardType="phone-pad" style={{ borderWidth: 1, padding: 10 }} />
      <Button title="Save test configuration" onPress={() => void save()} />
      <Text>{notice}</Text>
      <Button title="Refresh metadata" onPress={() => void refresh()} />
      <Text selectable>{JSON.stringify(JSON.parse(events), null, 2)}</Text>
    </ScrollView>
  );
}
