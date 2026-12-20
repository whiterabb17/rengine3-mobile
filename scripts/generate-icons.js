// Renders the rengine3 mark (frontend/src/app.html favicon) into the Expo icon set.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const BLUE = '#3969d9';
const GLYPH =
  '<path d="M12.5 23.5V11.5M12.5 17.5c0-3.6 2.4-6 6-6h1.5" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>';

const mark = (rx) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="${rx}" fill="${BLUE}"/>${GLYPH}</svg>`;

// Adaptive and splash art sit inside a safe zone, so the glyph is drawn smaller.
const padded = (bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${bg}<g transform="translate(8 8) scale(0.5)">${GLYPH}</g></svg>`;

const monoGlyph =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g transform="translate(4 4) scale(0.75)">' +
  GLYPH +
  '</g></svg>';

const out = path.join(__dirname, '..', 'assets', 'images');
fs.mkdirSync(out, { recursive: true });

const jobs = [
  ['icon.png', mark(0), 1024],
  ['adaptive-icon.png', padded(''), 1024],
  ['splash-icon.png', mark(7), 512],
  ['notification-icon.png', monoGlyph, 96],
  ['favicon.png', mark(7), 48],
];

Promise.all(
  jobs.map(([name, svg, size]) =>
    sharp(Buffer.from(svg)).resize(size, size).png().toFile(path.join(out, name)),
  ),
).then(() => console.log(`Wrote ${jobs.length} icons to ${out}`));
