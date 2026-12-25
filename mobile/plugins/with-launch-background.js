// Paints the window the app opens into with the app's own background, so a cold start does not flash
// white before the first screen. Android 12 and later also use it behind the launch icon.
const { withAndroidColors, withAndroidColorsNight, withAndroidStyles, AndroidConfig } = require('expo/config-plugins');

const NAME = 'splashscreen_background';
const { assignColorValue } = AndroidConfig.Colors;

module.exports = function withLaunchBackground(config, { light, dark }) {
  config = withAndroidColors(config, (result) => {
    result.modResults = assignColorValue(result.modResults, { name: NAME, value: light });
    return result;
  });
  config = withAndroidColorsNight(config, (result) => {
    result.modResults = assignColorValue(result.modResults, { name: NAME, value: dark });
    return result;
  });
  return withAndroidStyles(config, (result) => {
    const splash = result.modResults.resources.style.find((style) => style.$.name === 'Theme.App.SplashScreen');
    if (!splash) throw new Error('with-launch-background: Theme.App.SplashScreen is missing');
    splash.item = [
      ...(splash.item || []).filter((item) => item.$.name !== 'android:windowBackground'),
      { $: { name: 'android:windowBackground' }, _: `@color/${NAME}` },
    ];
    return result;
  });
};
