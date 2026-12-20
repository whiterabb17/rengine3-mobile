// Runs the Gradle build for a variant on any OS, then collects the APK into .build/.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const variant = process.argv[2] === 'release' ? 'release' : 'debug';
const android = path.join(__dirname, '..', 'android');

if (!fs.existsSync(android)) {
  console.error('No android/ project. Run `npx expo prebuild -p android` first.');
  process.exit(1);
}

if (
  variant === 'release' &&
  !process.env.RENGINE_KEYSTORE_PATH &&
  process.env.RENGINE_ALLOW_DEBUG_SIGNING !== '1'
) {
  console.error(
    'Release builds must be signed with your own key.\n' +
      'Set RENGINE_KEYSTORE_PATH, RENGINE_KEYSTORE_PASSWORD and RENGINE_KEY_ALIAS (optionally RENGINE_KEY_PASSWORD),\n' +
      'or set RENGINE_ALLOW_DEBUG_SIGNING=1 for a local test build that must not be distributed.',
  );
  process.exit(1);
}

const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const task = variant === 'release' ? 'assembleRelease' : 'assembleDebug';
const result = spawnSync(gradlew, [task], { cwd: android, stdio: 'inherit', shell: true });
if (result.status !== 0) process.exit(result.status ?? 1);

require('./collect-apk.js');
