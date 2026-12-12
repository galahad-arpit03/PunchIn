// Signs release builds with the keystore named in ~/.gradle/gradle.properties
// (PUNCHIN_STORE_FILE, PUNCHIN_STORE_PASSWORD, PUNCHIN_KEY_ALIAS, PUNCHIN_KEY_PASSWORD).
// The keystore and its passwords stay outside this repository. Without them, release
// builds fall back to the debug key so the project still builds anywhere.
const { withAppBuildGradle } = require('expo/config-plugins');

const signing = `
        release {
            if (project.hasProperty('PUNCHIN_STORE_FILE')) {
                storeFile file(PUNCHIN_STORE_FILE)
                storePassword PUNCHIN_STORE_PASSWORD
                keyAlias PUNCHIN_KEY_ALIAS
                keyPassword PUNCHIN_KEY_PASSWORD
            }
        }`;

module.exports = (config) =>
  withAppBuildGradle(config, (c) => {
    let s = c.modResults.contents;
    if (!s.includes('PUNCHIN_STORE_FILE')) {
      s = s.replace(/signingConfigs \{\n(\s+debug \{[^}]*\})/, (m) => m + signing);
      s = s.replace(
        /(release \{\n(?:\s*\/\/.*\n)*\s*)signingConfig signingConfigs\.debug/,
        "$1signingConfig project.hasProperty('PUNCHIN_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
      );
      if (!s.includes("signingConfigs.release :")) throw new Error('with-release-signing: build.gradle layout changed');
    }
    c.modResults.contents = s;
    return c;
  });
