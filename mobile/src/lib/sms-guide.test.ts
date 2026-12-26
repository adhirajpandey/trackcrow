import assert from 'node:assert/strict';
import { test } from 'node:test';
import { smsGuide } from './sms-guide';

test('explains the block that applies to this phone', () => {
  assert.equal(smsGuide({ permission: 'denied', instant: false, fromFile: false }), 'ask');
  assert.equal(smsGuide({ permission: 'denied', instant: true, fromFile: false }), 'restricted');
  assert.equal(smsGuide({ permission: 'never_ask_again', instant: true, fromFile: false }), 'settings');
  assert.equal(smsGuide({ permission: 'never_ask_again', instant: true, fromFile: true }), 'restricted');
  assert.equal(smsGuide({ permission: 'denied', instant: false, fromFile: true }), 'restricted');
});
