import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSmsPermission, type SmsPermission } from './sms-permission';
import {
  canImportSms,
  canImportStoredSms,
  createOnboarding,
  privacyPolicyUrl,
  sanitizeSetupHistory,
  setupProgress,
  setupStep,
  shouldSkipOnboarding,
  stepBack,
  supportsBankSms,
} from './onboarding';
test('completion and manual mode are isolated per normalized server URL', async () => {
  const data = new Map<string, string>();
  const setup = createOnboarding(async () => ({
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      data.set(k, v);
    },
    removeItem: async (k) => {
      data.delete(k);
    },
  }));
  await setup.save('https://example.com/', { complete: true, mode: 'manual' });
  assert.deepEqual(await setup.read('https://example.com'), { complete: true, mode: 'manual' });
  assert.equal(await setup.read('https://other.example.com'), null);
  await setup.clear('https://example.com');
  assert.equal(shouldSkipOnboarding(await setup.read('https://example.com'), true, true, true), false);
  assert.equal(setup.canCancel('https://other.example.com'), false);
  assert.equal(setup.canCancel('https://example.com/'), true);
  await setup.cancel('https://example.com');
  assert.deepEqual(await setup.read('https://example.com'), { complete: true, mode: 'manual' });
  assert.equal(setup.canCancel('https://example.com'), false);
});
test('upgrade skips only signed-in users with existing SMS setup; fresh and incomplete setup opens', () => {
  assert.equal(shouldSkipOnboarding(null, true, true, false), true);
  assert.equal(shouldSkipOnboarding(null, true, false, true), true);
  assert.equal(shouldSkipOnboarding(null, true, false, false), false);
  assert.equal(shouldSkipOnboarding(null, false, true, true), false);
  assert.equal(shouldSkipOnboarding({ complete: false, mode: 'sms' }, true, true, true), false);
  assert.equal(shouldSkipOnboarding({ complete: true, mode: 'manual' }, false, false, false), true);
});

test('manual and incomplete mode cannot import despite an existing Android grant', () => {
  assert.equal(canImportSms('manual', 'granted'), false);
  assert.equal(canImportSms(null, 'granted'), false);
  assert.equal(canImportSms('sms', 'denied'), false);
  assert.equal(canImportSms('sms', 'never_ask_again'), false);
  assert.equal(canImportSms('sms', 'granted'), true);
});

test('onboarding checks permission without prompting and explicitly retries a blocked request', async () => {
  let decision: string | null = null;
  let prompts = 0;
  let granted = false;
  const permission = createSmsPermission({
    check: async () => granted,
    readDecision: async () => decision,
    writeDecision: async (value) => {
      decision = value;
    },
    request: async (): Promise<SmsPermission> => {
      prompts++;
      return granted ? 'granted' : 'never_ask_again';
    },
  });
  await permission.check();
  assert.equal(prompts, 0);
  await permission.request(false, true);
  assert.equal(await permission.check(), 'never_ask_again');
  await permission.request(false, true);
  assert.equal(prompts, 2);
  granted = true;
  assert.equal(await permission.check(), 'granted');
});

test('only absent setup can use the granted-permission upgrade exception', async () => {
  let raw: string | null = null;
  const setup = createOnboarding(async () => ({
    getItem: async () => raw,
    setItem: async (_key, value) => {
      raw = value;
    },
    removeItem: async () => {
      raw = null;
    },
  }));
  assert.equal(await setup.read('https://example.com'), null);
  assert.equal(canImportStoredSms(null, 'granted'), true);
  assert.equal(canImportStoredSms(null, 'denied'), false);
  for (const invalid of ['', '{broken', 'null', '{}', '{"complete":true,"mode":"invalid"}']) {
    raw = invalid;
    const state = await setup.read('https://example.com');
    assert.deepEqual(state, { complete: false, mode: 'manual' });
    assert.equal(shouldSkipOnboarding(state, true, true, true), false);
    assert.equal(canImportStoredSms(state, 'granted'), false);
  }
  assert.equal(canImportStoredSms({ complete: true, mode: 'sms' }, 'granted'), true);
  assert.equal(canImportStoredSms({ complete: true, mode: 'sms' }, 'denied'), false);
  assert.equal(canImportStoredSms({ complete: false, mode: 'manual' }, 'granted'), false);
});

test('setup skips welcome after sign-in and only offers naming for unnamed accounts', () => {
  assert.equal(setupStep([], false), 'welcome');
  assert.equal(setupStep([], true), 'sms');
  assert.equal(setupStep(['accounts'], true, []), 'done');
  assert.equal(setupStep(['accounts'], true, [{ name: 'Savings' }]), 'done');
  assert.equal(setupStep(['accounts'], true, [{ name: 'Savings' }, { name: '  ' }]), 'accounts');
});

test('Back after skipping account naming returns to the last actual step', () => {
  for (const previous of ['unsupported', 'permission', 'location'] as const) {
    assert.equal(setupStep([previous, 'accounts'], true, []), 'done');
    assert.equal(setupStep([previous], true, []), previous);
  }
  assert.equal(setupStep(['accounts'], true, undefined), 'accounts');
  assert.equal(setupStep(['location'], false), 'welcome');
});

test('incomplete setup saves its step history so reopening returns to the same step', async () => {
  const data = new Map<string, string>();
  const setup = createOnboarding(async () => ({
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      data.set(k, v);
    },
    removeItem: async (k) => {
      data.delete(k);
    },
  }));
  await setup.save('https://example.com', { complete: false, mode: 'sms', history: ['location'] });
  assert.deepEqual(await setup.read('https://example.com'), {
    complete: false,
    mode: 'sms',
    history: ['location'],
  });
  // Completing setup clears the in-progress history.
  await setup.save('https://example.com', { complete: true, mode: 'sms', history: ['location', 'done'] });
  assert.deepEqual(await setup.read('https://example.com'), { complete: true, mode: 'sms' });
});

test('sanitizeSetupHistory drops invalid steps, duplicates, and SMS steps when unsupported', () => {
  assert.deepEqual(sanitizeSetupHistory(['welcome', 'location', 'location', 'bogus', 'accounts']), [
    'location',
    'accounts',
  ]);
  assert.deepEqual(sanitizeSetupHistory(['location', 'accounts', 'done'], false), ['done']);
  assert.deepEqual(sanitizeSetupHistory('not-an-array'), []);
});

test('stepBack skips steps that auto-resolve to the current step', () => {
  assert.deepEqual(stepBack(['location', 'accounts', 'done'], [{ name: 'Savings' }]), ['location']);
  assert.deepEqual(stepBack(['location', 'accounts', 'done'], [{ name: '' }]), ['location', 'accounts']);
  assert.deepEqual(stepBack(['accounts'], []), []);
  assert.deepEqual(stepBack(['unsupported'], []), []);
  assert.deepEqual(stepBack([]), []);
});

test('manual-only builds skip SMS steps and report two-step progress', () => {
  assert.equal(supportsBankSms(undefined), true);
  assert.equal(supportsBankSms({ bankSms: true }), true);
  assert.equal(supportsBankSms({ bankSms: false }), false);
  assert.equal(privacyPolicyUrl('https://example.com/'), 'https://example.com/privacy');
  assert.equal(setupStep([], false, undefined, false), 'welcome');
  assert.equal(setupStep([], true, undefined, false), 'done');
  assert.deepEqual(setupProgress('welcome', { smsSupported: false, mode: 'manual', history: [] }), {
    current: 1,
    total: 2,
    percent: 50,
    label: 'Step 1 of 2',
  });
  assert.deepEqual(setupProgress('done', { smsSupported: false, mode: 'manual', history: [] }), {
    current: 2,
    total: 2,
    percent: 100,
    label: 'Step 2 of 2',
  });
});

test('setupProgress advances monotonically on manual and SMS paths', () => {
  const manualSteps = [
    setupProgress('welcome', { smsSupported: true, mode: 'manual', history: [] }),
    setupProgress('sms', { smsSupported: true, mode: 'manual', history: [] }),
    setupProgress('done', { smsSupported: true, mode: 'manual', history: ['accounts'] }),
  ];
  assert.deepEqual(
    manualSteps.map((item) => item.label),
    ['Step 1 of 3', 'Step 2 of 3', 'Step 3 of 3'],
  );

  const smsSteps = [
    setupProgress('welcome', { smsSupported: true, mode: 'manual', history: [] }),
    setupProgress('sms', { smsSupported: true, mode: 'manual', history: [] }),
    setupProgress('location', { smsSupported: true, mode: 'sms', history: ['location'] }),
    setupProgress('accounts', { smsSupported: true, mode: 'sms', history: ['location', 'accounts'] }),
    setupProgress('done', { smsSupported: true, mode: 'sms', history: ['location', 'accounts', 'done'] }),
  ];
  assert.deepEqual(
    smsSteps.map((item) => item.label),
    ['Step 1 of 3', 'Step 2 of 3', 'Step 3 of 4', 'Step 4 of 5', 'Step 5 of 5'],
  );
  for (let i = 1; i < smsSteps.length; i++) {
    assert.ok(smsSteps[i].percent > smsSteps[i - 1].percent);
  }
});
