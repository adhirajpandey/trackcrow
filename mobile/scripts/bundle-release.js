const { execFileSync } = require('node:child_process');

if (process.env.APP_VARIANT) throw new Error('Unset APP_VARIANT. Google Play gets the production app.');
const windows = process.platform === 'win32';
execFileSync(windows ? 'gradlew.bat' : './gradlew', [
  ':app:bundleRelease', '-PreactNativeArchitectures=arm64-v8a,armeabi-v7a',
], { cwd: 'android', stdio: 'inherit', shell: windows });
