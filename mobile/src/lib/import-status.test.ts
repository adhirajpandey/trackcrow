import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importStatus } from './import-status';

const status = { ready: true, enabled: false, authError: null, pending: 0, lastImportAt: null, lastCreated: null };
test('manual mode, missing permission and rejected sessions have distinct recovery actions', () => {
  assert.equal(importStatus(status, true, false).label, 'Off');
  assert.equal(importStatus(status, true, true).label, 'Needs attention');
  assert.equal(importStatus(status, true, true).action, 'setup');
  assert.equal(importStatus(status, false, false).action, 'signin');
  for (const authError of [401, 403] as const) {
    const result = importStatus({ ...status, enabled: true, authError }, true, true);
    assert.equal(result.label, 'Needs attention');
    assert.equal(result.action, 'signin');
  }
});
test('active import distinguishes waiting, pending and last success', () => {
  const active = { ...status, enabled: true };
  assert.match(importStatus(active, true, true).message, /Waiting for a message from your bank/);
  assert.match(importStatus({ ...active, lastImportAt: 123 }, true, true).message, /Last tracked/);
  assert.match(importStatus({ ...active, pending: 2, lastImportAt: 123 }, true, true).message, /2 bank messages waiting/);
});
