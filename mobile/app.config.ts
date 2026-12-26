import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const variant = process.env.APP_VARIANT || 'production';
  if (!['production', 'development', 'play'].includes(variant)) {
    throw new Error(`Unknown APP_VARIANT "${variant}".`);
  }
  const base = config as ExpoConfig;
  const extra = { ...base.extra, bankSms: variant !== 'play' };
  // The Play build can save where an expense was paid while its form is open, never in the background.
  const permissions = base.android?.permissions ?? [];
  const onScreenLocation = ['android.permission.ACCESS_COARSE_LOCATION', 'android.permission.ACCESS_FINE_LOCATION'];
  if (variant === 'play') return {
    ...base,
    extra,
    plugins: base.plugins?.filter((plugin) => plugin !== './plugins/with-sms-ingestion'),
    android: {
      ...base.android,
      permissions: permissions.filter((name) => onScreenLocation.includes(name)),
      blockedPermissions: [
        ...(base.android?.blockedPermissions ?? []),
        ...permissions.filter((name) => !onScreenLocation.includes(name)),
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        // Added by secure storage for unlock prompts, which this app never shows.
        'android.permission.USE_BIOMETRIC',
        'android.permission.USE_FINGERPRINT',
      ],
    },
  };
  if (variant === 'production') return { ...base, extra };
  return {
    ...base,
    extra,
    name: 'TrackCrow Dev',
    scheme: 'trackcrow-dev',
    android: { ...base.android, package: 'app.trackcrow.mobile.dev' },
  };
};
