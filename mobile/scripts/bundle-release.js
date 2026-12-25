const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');

// Avoid bundling Play JavaScript into a production native project.
if (process.env.APP_VARIANT !== 'play') throw new Error('Set APP_VARIANT=play in the Play build checkout.');
const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
if (/SmsReceiver|SmsHeadlessTaskService/.test(manifest)) {
  throw new Error('SMS components found. Check the native build plan for this checkout.');
}
const windows = process.platform === 'win32';
execFileSync(windows ? 'gradlew.bat' : './gradlew', [
  ':app:bundleRelease', '-PreactNativeArchitectures=arm64-v8a,armeabi-v7a',
], { cwd: 'android', stdio: 'inherit', shell: windows });
