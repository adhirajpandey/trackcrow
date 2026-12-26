// Opens the app from its launch icon straight into the first screen, on the app's own background.
// Without this a cold start shows AppCompat's white window between the two.
const {
  withAndroidColors,
  withAndroidColorsNight,
  withAndroidStyles,
  withMainActivity,
  AndroidConfig,
  CodeGenerator,
} = require('expo/config-plugins');

const NAME = 'splashscreen_background';
const { assignColorValue } = AndroidConfig.Colors;

// Android keeps the launch icon up until the first frame, so hold that frame until React has put text
// on the screen: its first views are empty. The limit covers a screen that never arrives. The
// development client is left alone because it opens its own launcher first.
const HOLD_SPLASH = `    if (!BuildConfig.DEBUG) {
      val content = findViewById<android.view.View>(android.R.id.content)
      val giveUpAt = android.os.SystemClock.uptimeMillis() + 5000
      content.viewTreeObserver.addOnPreDrawListener(object : android.view.ViewTreeObserver.OnPreDrawListener {
        private fun hasText(view: android.view.View): Boolean = view is android.widget.TextView ||
          (view is android.view.ViewGroup && (0 until view.childCount).any { hasText(view.getChildAt(it)) })

        override fun onPreDraw(): Boolean {
          if (!hasText(content) && android.os.SystemClock.uptimeMillis() < giveUpAt) return false
          content.viewTreeObserver.removeOnPreDrawListener(this)
          return true
        }
      })
    }`;

module.exports = function withLaunchBackground(config, { light, dark }) {
  config = withAndroidColors(config, (result) => {
    result.modResults = assignColorValue(result.modResults, { name: NAME, value: light });
    return result;
  });
  config = withAndroidColorsNight(config, (result) => {
    result.modResults = assignColorValue(result.modResults, { name: NAME, value: dark });
    return result;
  });
  config = withAndroidStyles(config, (result) => {
    // The launch theme paints the window behind the icon, and MainActivity then switches to AppTheme.
    for (const theme of ['Theme.App.SplashScreen', 'AppTheme']) {
      const style = result.modResults.resources.style.find((item) => item.$.name === theme);
      if (!style) throw new Error(`with-launch-background: ${theme} is missing`);
      // Android fills the app's card in the recent-apps view with colorBackground.
      const attributes = ['android:windowBackground', 'android:colorBackground'];
      style.item = [
        ...(style.item || []).filter((item) => !attributes.includes(item.$.name)),
        ...attributes.map((name) => ({ $: { name }, _: `@color/${NAME}` })),
      ];
    }
    return result;
  });
  return withMainActivity(config, (result) => {
    result.modResults.contents = CodeGenerator.mergeContents({
      src: result.modResults.contents,
      newSrc: HOLD_SPLASH,
      tag: 'with-launch-background',
      anchor: /super\.onCreate\(null\)/,
      offset: 1,
      comment: '    //',
    }).contents;
    return result;
  });
};
