import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getConfig } from 'expo/config';

const permissions = ['RECEIVE_SMS', 'WAKE_LOCK', 'ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION',
  'ACCESS_BACKGROUND_LOCATION'].map((name) => 'android.permission.' + name);
const onScreenLocation = permissions.slice(2, 4);

for (const variant of ['production', 'development', 'play']) {
  test(`resolved Expo permissions and SMS capability for ${variant}`, (t) => {
    const previous = process.env.APP_VARIANT;
    t.after(() => {
      if (previous === undefined) delete process.env.APP_VARIANT;
      else process.env.APP_VARIANT = previous;
    });
    process.env.APP_VARIANT = variant;
    const { exp } = getConfig(process.cwd());
    const sms = variant !== 'play';
    assert.equal(exp.android?.package, variant === 'development' ? 'app.trackcrow.mobile.dev' : 'app.trackcrow.mobile');
    assert.deepEqual(exp.android?.permissions, sms ? permissions : onScreenLocation);
    assert.deepEqual(exp.android?.blockedPermissions, ['android.permission.READ_SMS', 'android.permission.RECORD_AUDIO',
      ...(sms ? [] : [permissions[0], permissions[1], permissions[4], 'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.USE_BIOMETRIC', 'android.permission.USE_FINGERPRINT'])]);
    assert.equal(exp.extra?.bankSms, sms);
    assert.equal(exp.plugins?.includes('./plugins/with-sms-ingestion'), sms);
  });
}
