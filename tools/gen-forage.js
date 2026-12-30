// Foraging art: things to gather (event sprites: a 3 × 4 character sheet of the same 16 × 16 picture) and the
// feature icon.
//   library/characters/forage-berry-bush.png, forage-bush-empty.png, forage-mushrooms.png, forage-herbs.png
//   src/editor/features/foraging.png     Database → Features icon
// Run: node tools/gen-forage.js (after gen-library: it adds its credits to library/library.json)
const fs = require('fs');
const path = require('path');
const P = require('./pixel');
const { Image, px, rect, vline, blob, outline, blit } = P;
const CR = require('../src/shared/credits');
const ROOT = path.join(__dirname, '..');
const credits = {};
const save = (file, img, name, description) => {
  const sheet = new Image(48, 64);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) blit(sheet, img, x * 16, y * 16);
  fs.writeFileSync(path.join(ROOT, 'library', 'characters', file), sheet.toPNG());
  credits['characters/' + file] = { origin: CR.DEFAULT_ORIGIN, author: CR.DEFAULT.author, licence: CR.DEFAULT.licence, status: CR.DEFAULT.status, name, description };
};
const bush = () => {
  const b = new Image(16, 16);
  blob(b, 8, 9.5, 6.5, 5, { base: 'G', dark: 'g', light: 'L' });
  blob(b, 5, 7, 3, 2.5, { base: 'G', dark: 'g', light: 'L' }); blob(b, 11, 7, 3, 2.5, { base: 'G', dark: 'g', light: 'L' });
  return b;
};
{ const b = bush(); [[5, 8], [9, 7], [11, 11], [6, 12], [8, 10], [12, 8]].forEach(([x, y], i) => { px(b, x, y, i % 3 === 2 ? 'B' : 'R'); px(b, x, y - 1, i % 3 === 2 ? 'c' : 'q'); }); outline(b, 'K'); save('forage-berry-bush.png', b, 'Berry bush', 'Foraging: a bush with berries to pick.'); }
{ const b = bush(); outline(b, 'K'); save('forage-bush-empty.png', b, 'Berry bush (picked)', 'Foraging: the same bush after its berries were picked.'); }
{ const m = new Image(16, 16);
  [[5, 10, 3], [10, 9, 3.5], [8, 12, 2.5]].forEach(([x, y, r]) => { vline(m, x, y, 4, 'e'); vline(m, x + 1, y, 4, 'U'); blob(m, x + 0.5, y - 0.5, r, r * 0.6, { base: 'T', dark: 't', light: 'U' }); px(m, x, y - 1, 'e'); });
  outline(m, 'K'); save('forage-mushrooms.png', m, 'Mushroom patch', 'Foraging: wild mushrooms to gather. They grow back after a while.'); }
{ const h = new Image(16, 16);
  [[5, 10, 2.6, 3.4], [8.5, 8.5, 2.4, 4.2], [11.5, 10.5, 2.4, 3.2], [7, 12.5, 3, 1.8], [10.5, 12.5, 3, 1.8]].forEach(([x, y, rx, ry]) => blob(h, x, y, rx, ry, { base: 'L', dark: 'G', light: 'L' }));
  vline(h, 8, 9, 5, 'G'); vline(h, 5, 10, 3, 'G'); vline(h, 11, 10, 3, 'G');
  [[8, 4], [4, 7], [12, 7]].forEach(([x, y]) => { px(h, x, y, 'W'); px(h, x, y + 1, 'Y'); });
  outline(h, 'K'); save('forage-herbs.png', h, 'Wild herbs', 'Foraging: wild herbs to gather.'); }

// feature icon (32 × 32): a basket with berries and a mushroom
const i = new Image(32, 32);
blob(i, 16, 21, 12, 7, { base: 'U', dark: 'T', light: 'e' });
for (let x = 5; x < 28; x += 3) vline(i, x, 17, 9, 'T');
rect(i, 4, 15, 24, 3, 'T');
[[9, 12], [13, 10], [17, 12], [11, 14], [15, 14]].forEach(([x, y], k) => blob(i, x, y, 2.2, 2.2, { base: k % 2 ? 'B' : 'R', dark: k % 2 ? 'b' : 'r', light: k % 2 ? 'c' : 'q' }));
vline(i, 23, 9, 6, 'e'); vline(i, 24, 9, 6, 'U'); blob(i, 23.5, 8, 5, 3, { base: 'R', dark: 'r', light: 'q' }); px(i, 21, 7, 'W'); px(i, 25, 6, 'W'); px(i, 23, 9, 'W');
outline(i, 'K');
fs.writeFileSync(path.join(ROOT, 'src', 'editor', 'features', 'foraging.png'), i.toPNG());

const libFile = path.join(ROOT, 'library', 'library.json');
const lib = JSON.parse(fs.readFileSync(libFile, 'utf8'));
lib.characters = Object.assign(lib.characters || {}, credits);
fs.writeFileSync(libFile, JSON.stringify(lib, null, 2) + '\n');
console.log('Foraging art: ' + Object.keys(credits).length + ' sprites and the feature icon');
