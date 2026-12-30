// Crafting art: a workbench event sprite (a 3 × 4 character sheet of the same 16 × 16 picture) and the feature icon.
//   library/characters/workbench.png      the crafting station (use it with the Crafting station quick event)
//   src/editor/features/crafting.png      Database → Features icon
// Run: node tools/gen-craft.js (after gen-library: it adds its credits to library/library.json)
const fs = require('fs');
const path = require('path');
const P = require('./pixel');
const { Image, px, rect, hline, vline, blob, outline, blit } = P;
const CR = require('../src/shared/credits');
const ROOT = path.join(__dirname, '..');

// the workbench: a wooden table with a saw, a hammer and planks
const bench = new Image(16, 16);
rect(bench, 1, 6, 14, 3, 'U'); hline(bench, 1, 6, 14, 'e'); hline(bench, 1, 8, 14, 'T');
rect(bench, 2, 9, 2, 6, 't'); rect(bench, 12, 9, 2, 6, 't'); hline(bench, 4, 12, 8, 'T');
rect(bench, 3, 3, 5, 3, 'S'); hline(bench, 3, 5, 5, 's'); for (let x = 3; x < 8; x += 2) px(bench, x, 6, 's'); rect(bench, 8, 4, 2, 1, 'T'); // saw
vline(bench, 12, 2, 4, 'T'); rect(bench, 10, 1, 5, 2, 'n'); // hammer
outline(bench, 'K');
const sheet = new Image(48, 64);
for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) blit(sheet, bench, c * 16, r * 16);
fs.writeFileSync(path.join(ROOT, 'library', 'characters', 'workbench.png'), sheet.toPNG());

// feature icon: a hammer and a saw crossed over a plank
const i = new Image(32, 32);
rect(i, 3, 22, 26, 6, 'U'); hline(i, 3, 22, 26, 'e'); hline(i, 3, 27, 26, 'T'); for (let x = 7; x < 29; x += 6) vline(i, x, 23, 4, 'u');
for (let k = 0; k < 16; k++) { px(i, 6 + k, 20 - k, 'T'); px(i, 7 + k, 20 - k, 't'); }
rect(i, 18, 2, 9, 5, 'n'); rect(i, 18, 2, 9, 1, 's');
for (let k = 0; k < 14; k++) { px(i, 24 - k, 20 - k, 'S'); px(i, 25 - k, 20 - k, 'S'); px(i, 26 - k, 20 - k, 's'); if (k % 2) px(i, 27 - k, 20 - k, 's'); }
rect(i, 23, 17, 5, 4, 'r'); outline(i, 'K');
fs.writeFileSync(path.join(ROOT, 'src', 'editor', 'features', 'crafting.png'), i.toPNG());

const libFile = path.join(ROOT, 'library', 'library.json');
const lib = JSON.parse(fs.readFileSync(libFile, 'utf8'));
lib.characters = Object.assign(lib.characters || {}, { 'characters/workbench.png': { origin: CR.DEFAULT_ORIGIN, author: CR.DEFAULT.author, licence: CR.DEFAULT.licence, status: CR.DEFAULT.status, name: 'Workbench', description: 'A crafting station event: players make things here (Crafting station quick event).' } });
fs.writeFileSync(libFile, JSON.stringify(lib, null, 2) + '\n');
console.log('Crafting art: workbench sprite and feature icon');
