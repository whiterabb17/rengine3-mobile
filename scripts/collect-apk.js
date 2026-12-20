// Copies the Gradle APK into .build/ with a versioned name and writes its SHA-256.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const variant = process.argv[2] === 'release' ? 'release' : 'debug';
const { version } = require('../package.json');
const source = path.join(
  __dirname,
  '..',
  'android',
  'app',
  'build',
  'outputs',
  'apk',
  variant,
  `app-${variant}.apk`,
);
const name = `rengine3-mobile-v${version}${variant === 'debug' ? '-debug' : ''}.apk`;
const dir = path.join(__dirname, '..', '.build');
const target = path.join(dir, name);

fs.mkdirSync(dir, { recursive: true });
fs.copyFileSync(source, target);
const digest = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
fs.writeFileSync(`${target}.sha256`, `${digest}  ${name}\n`);
console.log(`${name}\nsha256 ${digest}`);
