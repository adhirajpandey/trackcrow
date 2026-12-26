// Shrinks, optimises and obfuscates release builds with R8, and drops the resources nothing uses.
// R8 writes mapping.txt and the build writes native debug symbols, which are needed to read a crash.
// They are build outputs: keep them with the release, never in Git. See docs/android.md.
const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

const PROPERTIES = {
  'android.enableMinifyInReleaseBuilds': 'true',
  'android.enableShrinkResourcesInReleaseBuilds': 'true',
  // Lets R8 judge code and resources together. Android Gradle Plugin 9 does this by default.
  'android.r8.optimizedResourceShrinking': 'true',
};

function shrinkRelease(contents) {
  // The template's default rules file turns optimisation off.
  let result = contents.replace(
    /getDefaultProguardFile\((["'])proguard-android\.txt\1\)/,
    'getDefaultProguardFile("proguard-android-optimize.txt")',
  );
  if (!result.includes('getDefaultProguardFile("proguard-android-optimize.txt")')) {
    throw new Error('with-release-shrinking: could not find the default ProGuard file in android/app/build.gradle');
  }
  if (!result.includes('debugSymbolLevel')) {
    const release = /(\n[ \t]*)(minifyEnabled enableMinifyInReleaseBuilds)/;
    if (!release.test(result)) {
      throw new Error('with-release-shrinking: could not find minifyEnabled in android/app/build.gradle');
    }
    result = result.replace(release, "$1$2$1ndk { debugSymbolLevel 'FULL' }");
  }
  return result;
}

module.exports = function withReleaseShrinking(config) {
  config = withGradleProperties(config, (result) => {
    result.modResults = [
      ...result.modResults.filter((item) => item.type !== 'property' || !(item.key in PROPERTIES)),
      ...Object.entries(PROPERTIES).map(([key, value]) => ({ type: 'property', key, value })),
    ];
    return result;
  });
  return withAppBuildGradle(config, (result) => {
    result.modResults.contents = shrinkRelease(result.modResults.contents);
    return result;
  });
};
