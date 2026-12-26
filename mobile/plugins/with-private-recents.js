// Keeps amounts out of the recent-apps view. Android 13 and later then show the app's background
// there instead of its last screen. Screenshots the user takes still work, unlike with FLAG_SECURE.
const { withMainActivity, CodeGenerator } = require('expo/config-plugins');

const SOURCE = `    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      setRecentsScreenshotEnabled(false)
    }`;

module.exports = function withPrivateRecents(config) {
  return withMainActivity(config, (result) => {
    result.modResults.contents = CodeGenerator.mergeContents({
      src: result.modResults.contents,
      newSrc: SOURCE,
      tag: 'with-private-recents',
      anchor: /super\.onCreate\(null\)/,
      offset: 1,
      comment: '    //',
    }).contents;
    return result;
  });
};
