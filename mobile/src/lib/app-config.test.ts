import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getConfig } from 'expo/config';

const names = (list: string[]) => list.map((name) => 'android.permission.' + name);

for (const variant of ['production', 'development']) {
  test(`resolved Expo permissions for ${variant}`, (t) => {
    const previous = process.env.APP_VARIANT;
    t.after(() => {
      if (previous === undefined) delete process.env.APP_VARIANT;
      else process.env.APP_VARIANT = previous;
    });
    process.env.APP_VARIANT = variant;
    const { exp } = getConfig(process.cwd());
    const production = variant === 'production';
    assert.equal(exp.android?.package, production ? 'app.trackcrow.mobile' : 'app.trackcrow.mobile.dev');
    assert.deepEqual(exp.android?.permissions, names(['RECEIVE_SMS', 'WAKE_LOCK', 'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION', 'ACCESS_BACKGROUND_LOCATION']));
    assert.deepEqual(exp.android?.blockedPermissions, names(['READ_SMS', 'RECORD_AUDIO', ...(production
      ? ['SYSTEM_ALERT_WINDOW', 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'USE_BIOMETRIC', 'USE_FINGERPRINT']
      : [])]));
    assert.ok(exp.plugins?.includes('./plugins/with-sms-ingestion'));
  });
}
