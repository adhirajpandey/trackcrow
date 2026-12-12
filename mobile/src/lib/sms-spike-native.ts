import { requireNativeModule } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { runSmsSpike, SPIKE_CREDENTIAL_KEY, type SpikeInput, type SpikeMetadata } from './sms-spike-task';

export const smsSpike = requireNativeModule<{
  configure(endpoint: string, testSender: string): Promise<void>;
  getConfig(): Promise<{ endpoint: string; testSender: string }>;
  getEvents(): Promise<string>;
  record(event: string, metadata: SpikeMetadata & { httpStatus?: number }): Promise<void>;
}>('TrackCrowSmsSpike');

export async function smsSpikeTask(input: SpikeInput): Promise<void> {
  await runSmsSpike(input, {
    readCredential: () => SecureStore.getItemAsync(SPIKE_CREDENTIAL_KEY),
    getEndpoint: async () => (await smsSpike.getConfig()).endpoint,
    record: (event, metadata) => smsSpike.record(event, metadata),
    post: async (endpoint, metadata) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await fetch(endpoint, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(metadata), signal: controller.signal,
        });
        return response.status;
      } finally {
        clearTimeout(timer);
      }
    },
  });
}
