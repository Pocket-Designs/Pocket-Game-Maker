// Cooking art: a cooking pot event sprite (a 3 × 4 character sheet; the steam moves between the frames) and the
// feature icon.
//   library/characters/cooking-pot.png     the cooking station (use it with the Cooking station quick event)
//   src/editor/features/cooking.png        Database → Features icon
// Run: node tools/gen-cook.js (after gen-library: it adds its credits to library/library.json)
const fs = require('fs');
const path = require('path');
const P = require('./pixel');
const { Image, px, rect, hline, blob, outline, blit } = P;
const CR = require('../src/shared/credits');
const ROOT = path.join(__dirname, '..');

const pot = steam => {
  const p = new Image(16, 16);
  // fire and logs
  rect(p, 3, 14, 10, 1, 't'); rect(p, 4, 13, 8, 1, 'T');
  [[5, 12], [7, 11], [9, 12], [10, 11]].forEach(([x, y]) => { px(p, x, y, 'o'); px(p, x, y - 1, 'y'); });
  // pot
  blob(p, 8, 9, 5.5, 3.2, { base: 'n', dark: 'k', light: 'm' });
  rect(p, 2, 6, 12, 2, 'm'); hline(p, 2, 6, 12, 's'); rect(p, 3, 7, 10, 1, 'O');
  px(p, 1, 7, 'k'); px(p, 14, 7, 'k');
  // steam
  [[5, 4], [8, 3], [11, 4]].forEach(([x, y], i) => { const dy = (steam + i) % 3; px(p, x, y - dy, 'S'); px(p, x + 1, y - dy - 1, 'W'); });
  outline(p, 'K');
  return p;
};
const sheet = new Image(48, 64);
for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) blit(sheet, pot(c), c * 16, r * 16);
fs.writeFileSync(path.join(ROOT, 'library', 'characters', 'cooking-pot.png'), sheet.toPNG());

// feature icon (32 × 32): a steaming bowl of soup with a spoon
const i = new Image(32, 32);
blob(i, 16, 21, 12, 7, { base: 'W', dark: 'S', light: 'W' });
rect(i, 5, 15, 22, 4, 'o'); hline(i, 5, 15, 22, 'y'); [[9, 16], [15, 17], [21, 16]].forEach(([x, y]) => { px(i, x, y, 'G'); px(i, x + 1, y, 'g'); });
for (let k = 0; k < 10; k++) { px(i, 22 + Math.round(k * 0.4), 14 - k, 'S'); px(i, 23 + Math.round(k * 0.4), 14 - k, 's'); }
[[10, 9], [15, 7], [20, 9]].forEach(([x, y]) => { for (let k = 0; k < 5; k++) px(i, x + (k % 2), y - k, 'S'); });
outline(i, 'K');
fs.writeFileSync(path.join(ROOT, 'src', 'editor', 'features', 'cooking.png'), i.toPNG());

const libFile = path.join(ROOT, 'library', 'library.json');
const lib = JSON.parse(fs.readFileSync(libFile, 'utf8'));
lib.characters = Object.assign(lib.characters || {}, { 'characters/cooking-pot.png': { origin: CR.DEFAULT_ORIGIN, author: CR.DEFAULT.author, licence: CR.DEFAULT.licence, status: CR.DEFAULT.status, name: 'Cooking pot', description: 'A cooking station event: players cook here (Cooking station quick event). The steam moves when it animates.' } });
fs.writeFileSync(libFile, JSON.stringify(lib, null, 2) + '\n');
console.log('Cooking art: cooking pot sprite and feature icon');
