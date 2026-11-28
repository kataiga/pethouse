/**
 * Native resources the fingerprint does not see on its own: expo-notifications copies these
 * into the Android project, so changing one needs a new build, not an over-the-air update.
 *
 * @type {import('expo/fingerprint').Config}
 */
module.exports = {
  extraSources: [
    './assets/notification-icon.png',
    './assets/adaptive-icon-monochrome.png',
  ].map((filePath) => ({
    type: 'file',
    filePath,
    reasons: ['nativeResource'],
  })),
};
