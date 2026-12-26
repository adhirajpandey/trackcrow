import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const variant = process.env.APP_VARIANT || 'production';
  if (variant !== 'production' && variant !== 'development') {
    throw new Error(`Unknown APP_VARIANT "${variant}".`);
  }
  const base = config as ExpoConfig;
  if (variant === 'production') return {
    ...base,
    android: {
      ...base.android,
      // Added by libraries for features this app doesn't use. People see this list before they install.
      blockedPermissions: [
        ...(base.android?.blockedPermissions ?? []),
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.USE_BIOMETRIC',
        'android.permission.USE_FINGERPRINT',
      ],
    },
  };
  return {
    ...base,
    name: 'TrackCrow Dev',
    scheme: 'trackcrow-dev',
    android: { ...base.android, package: 'app.trackcrow.mobile.dev' },
  };
};
