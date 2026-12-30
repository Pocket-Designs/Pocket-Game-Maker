// Mining art: rocks to mine (event sprites: a 3 × 4 character sheet of the same 16 × 16 picture), the pickaxe icon
// and the feature icon.
//   library/characters/rock-stone.png, rock-iron.png, rock-crystal.png   rocks for the Mining rock quick event
//   library/pictures/tool-pickaxe.png                                     the pickaxe's icon
//   src/editor/features/mining.png                                        Database → Features icon
// Run: node tools/gen-mine.js (after gen-library: it adds its credits to library/library.json)
const fs = require('fs');
const path = require('path');
const P = require('./pixel');
const { Image, px, rect, blob, outline, blit } = P;
const CR = require('../src/shared/credits');
const ROOT = path.join(__dirname, '..');
const credits = { characters: {}, pictures: {} };
const cred = (name, description) => ({ origin: CR.DEFAULT_ORIGIN, author: CR.DEFAULT.author, licence: CR.DEFAULT.licence, status: CR.DEFAULT.status, name, description });

const rock = (spots) => {
  const r = new Image(16, 16);
  blob(r, 8, 9.5, 6.5, 5, { base: 's', dark: 'm', light: 'S' });
  blob(r, 6, 7.5, 3, 2.5, { base: 's', dark: 'm', light: 'S' });
  spots(r);
  outline(r, 'K');
  return r;
};
const ROCKS = {
  'rock-stone': ['Stone rock', r => { px(r, 10, 11, 'm'); px(r, 11, 10, 'm'); px(r, 5, 12, 'm'); }],
  'rock-iron': ['Iron rock', r => { [[5, 10], [9, 8], [11, 12], [7, 13], [12, 9]].forEach(([x, y]) => { px(r, x, y, 'O'); px(r, x + 1, y, 'x'); }); }],
  'rock-crystal': ['Crystal rock', r => { [[6, 6, 4], [9, 5, 6], [12, 8, 3]].forEach(([x, y, h]) => { rect(r, x, y, 2, h, 'c'); px(r, x, y, 'W'); rect(r, x + 1, y + 1, 1, h - 1, 'B'); }); }]
};
Object.entries(ROCKS).forEach(([file, [name, spots]]) => {
  const one = rock(spots), sheet = new Image(48, 64);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) blit(sheet, one, x * 16, y * 16);
  fs.writeFileSync(path.join(ROOT, 'library', 'characters', file + '.png'), sheet.toPNG());
  credits.characters['characters/' + file + '.png'] = cred(name, 'Mining: a rock the player breaks with a pickaxe (Mining rock quick event).');
});

// pickaxe icon (16 × 16)
const pick = new Image(16, 16);
for (let k = 0; k < 11; k++) { px(pick, 3 + k, 13 - k, 'T'); px(pick, 4 + k, 13 - k, 't'); }
for (let k = 0; k < 7; k++) { const x = 7 + k, y = 2 + Math.round(((k - 3) / 3) ** 2 * 2); px(pick, x, y, 'S'); px(pick, x, y + 1, 's'); }
px(pick, 6, 4, 's'); px(pick, 14, 4, 's');
outline(pick, 'K');
fs.writeFileSync(path.join(ROOT, 'library', 'pictures', 'tool-pickaxe.png'), pick.toPNG());
credits.pictures['pictures/tool-pickaxe.png'] = cred('Pickaxe icon', 'Mining tool icon: the pickaxe breaks rocks.');

// feature icon (32 × 32): a pickaxe over a rock with ore
const i = new Image(32, 32);
blob(i, 16, 22, 12, 8, { base: 's', dark: 'm', light: 'S' });
[[9, 22], [17, 25], [22, 20], [13, 27]].forEach(([x, y]) => { rect(i, x, y, 2, 2, 'O'); px(i, x + 1, y + 1, 'x'); });
rect(i, 20, 23, 3, 4, 'c'); px(i, 20, 23, 'W');
for (let k = 0; k < 20; k++) { px(i, 5 + k, 26 - k, 'T'); px(i, 6 + k, 26 - k, 't'); }
for (let k = 0; k < 13; k++) { const x = 13 + k, y = 3 + Math.round(((k - 6) / 6) ** 2 * 4); px(i, x, y, 'S'); px(i, x, y + 1, 'S'); px(i, x, y + 2, 's'); }
outline(i, 'K');
fs.writeFileSync(path.join(ROOT, 'src', 'editor', 'features', 'mining.png'), i.toPNG());

const libFile = path.join(ROOT, 'library', 'library.json');
const lib = JSON.parse(fs.readFileSync(libFile, 'utf8'));
for (const k of Object.keys(credits)) lib[k] = Object.assign(lib[k] || {}, credits[k]);
fs.writeFileSync(libFile, JSON.stringify(lib, null, 2) + '\n');
console.log('Mining art: 3 rocks, the pickaxe icon and the feature icon');
