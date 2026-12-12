import assert from 'node:assert/strict';
import test from 'node:test';
import { runSmsSpike, SPIKE_CREDENTIAL_VALUE, SPIKE_MULTIPART_TEXT, type SpikeDeps, type SpikeInput } from './sms-spike-task';

const input: SpikeInput = {
  eventId: 'test-event', sender: 'HDFCBK', body: 'PRIVATE SMS BODY', receivedAt: 1234, parts: 2,
};

function fixture(overrides: Partial<SpikeDeps> = {}) {
  const records: { event: string; metadata: unknown }[] = [];
  const uploads: unknown[] = [];
  const deps: SpikeDeps = {
    readCredential: async () => SPIKE_CREDENTIAL_VALUE,
    getEndpoint: async () => 'http://test.invalid/events',
    record: async (event, metadata) => { records.push({ event, metadata: { ...metadata } }); },
    post: async (_, metadata) => { uploads.push(metadata); return 204; },
    ...overrides,
  };
  return { deps, records, uploads };
}

test('uploads metadata only and verifies credential access from the headless task', async () => {
  const { deps, records, uploads } = fixture();
  await runSmsSpike(input, deps);
  assert.deepEqual(uploads, [{ eventId: 'test-event', sender: 'HDFCBK', receivedAt: 1234, parts: 2, characters: 16, multipartMatches: false, credentialReadable: true }]);
  assert.deepEqual(records.map((record) => record.event), ['headless-started', 'credential-read', 'upload-ok']);
  assert.equal(JSON.stringify({ records, uploads }).includes(input.body), false);
  assert.equal(JSON.stringify({ records, uploads }).includes(SPIKE_CREDENTIAL_VALUE), false);
});

test('does not upload without a configured collector', async () => {
  const { deps, records, uploads } = fixture({ getEndpoint: async () => '' });
  await runSmsSpike(input, deps);
  assert.equal(uploads.length, 0);
  assert.equal(records.at(-1)?.event, 'upload-not-configured');
});

test('verifies complete multipart content and order using a public synthetic fixture', async () => {
  for (const body of [SPIKE_MULTIPART_TEXT, SPIKE_MULTIPART_TEXT.split('\n').reverse().join('\n'), SPIKE_MULTIPART_TEXT.slice(1)]) {
    const { deps, uploads } = fixture();
    await runSmsSpike({ ...input, sender: 'test', body, parts: 3 }, deps);
    assert.equal((uploads[0] as { multipartMatches: boolean }).multipartMatches, body === SPIKE_MULTIPART_TEXT);
    assert.equal(JSON.stringify(uploads).includes(body), false);
  }
});

test('records an unavailable credential without leaking stored data', async () => {
  const { deps, records } = fixture({ readCredential: async () => null });
  await runSmsSpike(input, deps);
  assert.equal((records.at(-1)?.metadata as { credentialReadable: boolean }).credentialReadable, false);
});

test('records HTTP failures separately from a successful upload', async () => {
  const { deps, records } = fixture({ post: async () => 503 });
  await runSmsSpike(input, deps);
  assert.equal(records.at(-1)?.event, 'upload-rejected');
  assert.equal((records.at(-1)?.metadata as { httpStatus: number }).httpStatus, 503);
});

test('never records exception text containing private request data', async () => {
  for (const failing of ['readCredential', 'post'] as const) {
    const { deps, records } = fixture({ [failing]: async () => { throw new Error(input.body); } });
    await runSmsSpike(input, deps);
    assert.equal(records.at(-1)?.event, 'headless-failed');
    assert.equal(JSON.stringify(records).includes(input.body), false);
  }
});
