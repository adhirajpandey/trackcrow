export const SPIKE_CREDENTIAL_KEY = 'trackcrow-sms-spike-credential';
export const SPIKE_CREDENTIAL_VALUE = 'diagnostic-only';
// Public synthetic fixture: tests exact segment order without recording a received body.
export const SPIKE_MULTIPART_TEXT = [1, 2, 3]
  .map((part) => `TrackCrow SMS spike part ${part}: ${String.fromCharCode(64 + part).repeat(120)}`)
  .join('\n');

export type SpikeInput = { eventId: string; sender: string; body: string; receivedAt: number; parts: number };
export type SpikeMetadata = Omit<SpikeInput, 'body'> & { characters: number; multipartMatches: boolean; credentialReadable: boolean };
export type SpikeDeps = {
  readCredential: () => Promise<string | null>;
  getEndpoint: () => Promise<string>;
  record: (event: string, metadata: SpikeMetadata & { httpStatus?: number }) => Promise<void>;
  post: (endpoint: string, metadata: SpikeMetadata) => Promise<number>;
};

// The SMS body remains in memory. Dependencies receive an explicit metadata object only.
export async function runSmsSpike(input: SpikeInput, deps: SpikeDeps): Promise<void> {
  const metadata: SpikeMetadata = {
    eventId: input.eventId,
    sender: input.sender,
    receivedAt: input.receivedAt,
    parts: input.parts,
    characters: input.body.length,
    multipartMatches: input.sender === 'test' && input.body === SPIKE_MULTIPART_TEXT,
    credentialReadable: false,
  };
  await deps.record('headless-started', metadata);
  try {
    metadata.credentialReadable = (await deps.readCredential()) === SPIKE_CREDENTIAL_VALUE;
    await deps.record('credential-read', metadata);
    const endpoint = await deps.getEndpoint();
    if (!endpoint) {
      await deps.record('upload-not-configured', metadata);
      return;
    }
    const httpStatus = await deps.post(endpoint, metadata);
    await deps.record(httpStatus >= 200 && httpStatus < 300 ? 'upload-ok' : 'upload-rejected', { ...metadata, httpStatus });
  } catch {
    // Exception strings can include request data. Persist only the fixed event name.
    await deps.record('headless-failed', metadata);
  }
}
