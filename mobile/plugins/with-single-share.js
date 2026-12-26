const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

// SDK 57 generates a SEND_MULTIPLE filter even when multipleShareMimeTypes is empty.
module.exports = (config) =>
  withAndroidManifest(config, (result) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(result.modResults);
    activity['intent-filter'] = activity['intent-filter'].filter(
      (filter) => !(filter.$?.['expo-sharing-intent-filters'] === 'true' &&
        filter.action?.some((action) => action.$['android:name'] === 'android.intent.action.SEND_MULTIPLE')),
    );
    return result;
  });
