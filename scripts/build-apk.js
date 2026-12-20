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

const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const task = variant === 'release' ? 'assembleRelease' : 'assembleDebug';
const result = spawnSync(gradlew, [task], { cwd: android, stdio: 'inherit', shell: true });
if (result.status !== 0) process.exit(result.status ?? 1);

require('./collect-apk.js');
