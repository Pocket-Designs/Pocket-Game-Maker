// Farming art: crop pictures (four growth stages and a withered plant, 16 × 16), tool icons and the feature icon.
//   library/decorations/crop-<name>-1..4.png  seeds, growth, growth 2, fully grown
//   library/decorations/crop-dead.png         a plant that died
//   library/pictures/tool-hoe.png, tool-watering-can.png, tool-scythe.png   item icons (shown while holding a tool)
//   src/editor/features/farming.png           Database → Features icon
// Run: node tools/gen-farm.js (after gen-library: it adds its credits to library/library.json)
const fs = require('fs');
const path = require('path');
const P = require('./pixel');
const { Image, px, rect, hline, vline, blob, outline } = P;
const CR = require('../src/shared/credits');

const ROOT = path.join(__dirname, '..');
const credits = { decorations: {}, pictures: {} };
const save = (kind, file, img, name, description) => {
  const d = path.join(ROOT, 'library', kind); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, file), img.toPNG());
  credits[kind][kind + '/' + file] = { origin: CR.DEFAULT_ORIGIN, author: CR.DEFAULT.author, licence: CR.DEFAULT.licence, status: CR.DEFAULT.status, name, description };
};

/* ---------- crops ---------- */
const seeds = img => { [[5, 11], [8, 12], [11, 10], [7, 9]].forEach(([x, y]) => { px(img, x, y, 'u'); px(img, x + 1, y, 'T'); }); };
const sprout = (img, leaf, dark) => { vline(img, 8, 9, 4, dark); px(img, 7, 9, leaf); px(img, 6, 8, leaf); px(img, 9, 9, leaf); px(img, 10, 8, leaf); px(img, 8, 8, leaf); outline(img, 'K'); };
const leafy = (img, leaf, dark, tall) => {
  const top = tall ? 3 : 6;
  vline(img, 8, top + 2, 13 - top - 2, dark);
  blob(img, 5.5, top + 4, 2.6, 2.2, { base: leaf, dark, light: 'L' });
  blob(img, 10.5, top + 3, 2.6, 2.2, { base: leaf, dark, light: 'L' });
  blob(img, 8, top + 1.5, 2, 2, { base: leaf, dark, light: 'L' });
  outline(img, 'K');
};
const CROPS = {
  turnip: { name: 'Turnip', leaf: 'G', dark: 'g', ripe: img => { leafy(img, 'G', 'g'); blob(img, 8, 12, 3.2, 2.6, { base: 'W', dark: 'S', light: 'W' }); rect(img, 7, 10, 3, 1, 'P'); outline(img, 'K'); } },
  tomato: { name: 'Tomato', leaf: 'G', dark: 'g', tall: true, ripe: img => { leafy(img, 'G', 'g', true); [[5, 8], [11, 7], [8, 11]].forEach(([x, y]) => { blob(img, x, y, 1.7, 1.7, { base: 'R', dark: 'r', light: 'q' }); }); outline(img, 'K'); } },
  pumpkin: { name: 'Pumpkin', leaf: 'g', dark: 'd', ripe: img => { leafy(img, 'g', 'd'); blob(img, 8, 11, 5, 3.3, { base: 'o', dark: 'x', light: 'y' }); vline(img, 8, 8, 6, 'x'); vline(img, 5, 9, 4, 'x'); vline(img, 11, 9, 4, 'x'); rect(img, 8, 6, 1, 2, 'g'); outline(img, 'K'); } },
  carrot: { name: 'Carrot', leaf: 'L', dark: 'G', ripe: img => { leafy(img, 'L', 'G'); rect(img, 6, 11, 5, 2, 'o'); hline(img, 6, 12, 5, 'x'); px(img, 8, 13, 'o'); outline(img, 'K'); } }
};
Object.entries(CROPS).forEach(([id, c]) => {
  const stages = [img => seeds(img), img => sprout(img, c.leaf, c.dark), img => leafy(img, c.leaf, c.dark, c.tall), c.ripe];
  const names = ['seeds', 'growth', 'growth 2', 'fully grown'];
  stages.forEach((draw, i) => { const img = new Image(16, 16); draw(img); save('decorations', 'crop-' + id + '-' + (i + 1) + '.png', img, c.name + ' (' + names[i] + ')', 'Farming: a ' + c.name.toLowerCase() + ' plant, ' + names[i] + '.'); });
});
{ const img = new Image(16, 16); vline(img, 8, 8, 5, 't'); px(img, 7, 8, 'T'); px(img, 6, 9, 'T'); px(img, 9, 7, 'u'); px(img, 10, 8, 'u'); px(img, 9, 10, 't'); px(img, 10, 11, 'T'); outline(img, 'K'); save('decorations', 'crop-dead.png', img, 'Withered plant', 'Farming: a plant that died (not watered, or out of season).'); }

/* ---------- tool icons (16 × 16) ---------- */
const hoe = img => { for (let k = 0; k < 11; k++) { px(img, 3 + k, 13 - k, 'T'); px(img, 4 + k, 13 - k, 't'); } rect(img, 11, 2, 4, 2, 's'); rect(img, 13, 4, 2, 3, 'S'); outline(img, 'K'); };
const can = img => { blob(img, 7, 10, 4.5, 3.5, { base: 'B', dark: 'b', light: 'c' }); for (let k = 0; k < 4; k++) px(img, 11 + k, 9 - k, 'b'); rect(img, 13, 4, 3, 2, 'b'); hline(img, 4, 5, 6, 'n'); vline(img, 4, 5, 3, 'n'); vline(img, 9, 5, 3, 'n'); outline(img, 'K'); };
const scythe = img => { for (let k = 0; k < 12; k++) { px(img, 4 + Math.round(k * 0.3), 14 - k, 'T'); px(img, 5 + Math.round(k * 0.3), 14 - k, 't'); } for (let x = 6; x < 15; x++) { const y = 2 + Math.round(((x - 10) / 4) ** 2 * 2); px(img, x, y, 'S'); px(img, x, y + 1, 's'); } outline(img, 'K'); };
[['tool-hoe.png', 'Hoe', hoe, 'tills the ground'], ['tool-watering-can.png', 'Watering can', can, 'waters plants'], ['tool-scythe.png', 'Scythe', scythe, 'harvests and clears plants']].forEach(([f, name, draw, what]) => {
  const img = new Image(16, 16); draw(img); save('pictures', f, img, name + ' icon', 'Farming tool icon: the ' + name.toLowerCase() + ' ' + what + '.');
});

/* ---------- feature icon (32 × 32) ---------- */
{
  const i = new Image(32, 32);
  rect(i, 2, 22, 28, 8, 't'); for (let x = 3; x < 30; x += 4) hline(i, x, 24, 2, 'h'); for (let x = 5; x < 30; x += 4) hline(i, x, 27, 2, 'h');
  vline(i, 10, 12, 10, 'g'); blob(i, 7, 15, 3.5, 2.5, { base: 'G', dark: 'g', light: 'L' }); blob(i, 13, 13, 3.5, 2.5, { base: 'G', dark: 'g', light: 'L' }); blob(i, 10, 9, 2.5, 2.5, { base: 'G', dark: 'g', light: 'L' });
  vline(i, 22, 14, 8, 'g'); blob(i, 22, 12, 3, 2.5, { base: 'L', dark: 'G', light: 'L' }); blob(i, 22, 19, 3, 2.5, { base: 'o', dark: 'x', light: 'y' });
  outline(i, 'K');
  fs.mkdirSync(path.join(ROOT, 'src', 'editor', 'features'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'src', 'editor', 'features', 'farming.png'), i.toPNG());
}

const libFile = path.join(ROOT, 'library', 'library.json');
const lib = JSON.parse(fs.readFileSync(libFile, 'utf8'));
for (const k of Object.keys(credits)) lib[k] = Object.assign(lib[k] || {}, credits[k]);
fs.writeFileSync(libFile, JSON.stringify(lib, null, 2) + '\n');
console.log('Farming art: ' + Object.keys(credits.decorations).length + ' crop pictures, ' + Object.keys(credits.pictures).length + ' tool icons, 1 feature icon');
