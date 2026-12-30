// Character creator art (16-pixel squares, 3 × 4 character sheets) and the feature icons.
//   creator-body.png       the body: skin in shades of grey (the player's skin colour replaces them), bald head
//   creator-hair-*.png     hair styles, in greys (the player's hair colour replaces them)
//   creator-top-*.png      tops, in greys (the player's clothes colour replaces them)
//   creator-bottom-*.png   bottoms, in greys
//   src/editor/features/*.png  32 × 32 icons for Database → Features
// Writes into library/characters (with credits in library/library.json) and templates/sample/assets/characters.
// Run: node tools/gen-creator.js
const fs = require('fs');
const path = require('path');
const P = require('./pixel');
const { Image, px, rect, hline, vline, spr, blob, outline, blit, mirror } = P;
const CR = require('../src/shared/credits');

// Greys that the game recolours: 2 is the chosen colour itself, 1 lighter, 3 and 4 darker.
Object.assign(P.PAL, { 1: [236, 236, 236, 255], 2: [200, 200, 200, 255], 3: [160, 160, 160, 255], 4: [124, 124, 124, 255] });

const ROOT = path.join(__dirname, '..');
const OUTS = [path.join(ROOT, 'library', 'characters'), path.join(ROOT, 'templates', 'sample', 'assets', 'characters')];
const credits = {};
const save = (file, img, name, description) => {
  OUTS.forEach(d => { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, file), img.toPNG()); });
  credits['characters/' + file] = { origin: CR.DEFAULT_ORIGIN, author: CR.DEFAULT.author, licence: CR.DEFAULT.licence, status: CR.DEFAULT.status, name, description };
};

/* The same body shapes as the library's characters (tools/gen-library-sprites.js). */
const BODY = {
  down: ['................', '.....OOOOOO.....', '....OHHHHHHO....', '...OHHHHHHHHO...', '...OHHHHHHHhO...', '...OHSSSSSShO...', '...OSSESSESSO...', '...OSSSSSSSSO...', '....OOSSSSOO....', '...OCCCCCCCcO...', '..OSCCCCCCCcSO..', '..OSCCCCCCCcSO..', '...OOLLLLLLOO...'],
  up: ['................', '.....OOOOOO.....', '....OHHHHHHO....', '...OHHHHHHHHO...', '...OHHHHHHHhO...', '...OHHHHHHHhO...', '...OHHHHHHHhO...', '...OhHHHHHHhO...', '....OOSSSSOO....', '...OCCCCCCCcO...', '..OSCCCCCCCcSO..', '..OSCCCCCCCcSO..', '...OOLLLLLLOO...'],
  left: ['................', '.....OOOOO......', '....OHHHHHO.....', '...OHHHHHHHO....', '...OHHHHHHhO....', '...OSSHHHHhO....', '..OSESSHHHhO....', '...OSSSSHhO.....', '....OOSSOO......', '....OCCCCcO.....', '....OCCSCcO.....', '....OCCSCcO.....', '....OLLLLLO.....']
};
const LEGS = {
  front: [['....OLLO.OLLO...', '....OFFO.OFFO...', '.....OO...OO....'], ['....OLLO.OFFO...', '....OFFO..OO....', '.....OO.........'], ['....OFFO.OLLO...', '.....OO..OFFO...', '..........OO....']],
  side: [['.....OLLLO......', '.....OFFFO......', '......OOO.......'], ['....OLO.OLO.....', '...OFFO..OFO....', '...OOO....O.....'], ['....OLLLLO......', '...OFO.OFO......', '...OO...OO......']]
};
const rowsFor = (v, f) => BODY[v].concat(LEGS[v === 'up' || v === 'down' ? 'front' : 'side'][f]);
const keepOnly = (rows, keep, from, to) => rows.map((r, j) => (j < (from || 0) || j > (to == null ? 99 : to)) ? '.'.repeat(r.length) : r.split('').map(ch => keep.includes(ch) ? ch : '.').join(''));

// A sheet: 3 frames (step, stand, step) × 4 rows (down, left, right, up), each drawn by draw(img, view, frame).
function sheet(draw) {
  const s = new Image(48, 64);
  ['down', 'left', 'right', 'up'].forEach((view, row) => {
    const order = [1, 0, 2];
    for (let col = 0; col < 3; col++) {
      const img = new Image(16, 16), v = view === 'right' ? 'left' : view;
      draw(img, v, order[col]);
      blit(s, view === 'right' ? mirror(img) : img, col * 16, row * 16);
    }
  });
  return s;
}

/* ---------- body ---------- */
save('creator-body.png', sheet((img, v, f) => {
  // bald head and bare skin in greys; a plain dark vest and shorts underneath; shoes
  const map = { O: 'K', E: 'K', H: '2', h: '3', S: '2', C: 'n', c: 'k', L: '2', F: 'k' };
  const rows = rowsFor(v, f).map((r, j) => j === 12 ? r.replace(/L/g, 'k') : r); // waistband
  spr(img, 0, 0, rows, map);
  if (v !== 'up') { px(img, v === 'left' ? 5 : 4, 7, '3'); if (v !== 'left') px(img, 11, 7, '3'); } // cheek shade
}), 'Creator: body', 'Character creator body. Skin is drawn in greys so the player\'s skin colour can replace it.');

/* ---------- hair ---------- */
const HAIR_TOP = (img, v) => spr(img, 0, 0, keepOnly(BODY[v], ['H', 'h'], 0, 7), { H: '2', h: '3' });
const hairs = {
  short: { name: 'Short', draw: (img, v) => HAIR_TOP(img, v) },
  long: { name: 'Long', draw: (img, v) => {
    HAIR_TOP(img, v);
    const cols = v === 'left' ? [[9, 10]] : [[3, 12]];
    for (let y = 6; y <= 11; y++) for (const [a, b] of cols) { px(img, a, y, '2'); px(img, b, y, '3'); if (v !== 'left') px(img, a - 1, y, 'K'); px(img, b + 1, y, 'K'); }
    if (v === 'up') for (let y = 8; y <= 11; y++) { hline(img, 4, y, 8, y % 2 ? '2' : '1'); px(img, 3, y, '3'); px(img, 12, y, '3'); }
    hline(img, v === 'left' ? 9 : 2, 12, v === 'left' ? 3 : 12, '.');
  } },
  spiky: { name: 'Spiky', draw: (img, v) => {
    HAIR_TOP(img, v);
    const tips = v === 'left' ? [4, 6, 8] : [4, 6, 9, 11];
    tips.forEach(x => { px(img, x, 0, 'K'); px(img, x, 1, '1'); px(img, x + 1, 1, 'K'); });
    if (v === 'down') { px(img, 5, 5, '2'); px(img, 10, 5, '3'); }
  } },
  bun: { name: 'Bun', draw: (img, v) => {
    HAIR_TOP(img, v);
    const bx = v === 'left' ? 9 : 7;
    if (v === 'down') { rect(img, 6, 0, 4, 1, 'K'); }
    else { rect(img, bx - 1, v === 'up' ? 0 : 1, 3, 3, '2'); px(img, bx, v === 'up' ? 0 : 1, '1'); outline(img, 'K'); }
  } },
  bob: { name: 'Bob', draw: (img, v) => {
    HAIR_TOP(img, v);
    const cols = v === 'left' ? [9, 10] : [3, 4, 11, 12];
    for (let y = 6; y <= 8; y++) cols.forEach((x, i) => px(img, x, y, i % 2 ? '3' : '2'));
    if (v === 'up') for (let y = 6; y <= 8; y++) hline(img, 4, y, 8, '2');
  } }
};
Object.entries(hairs).forEach(([id, h]) => save('creator-hair-' + id + '.png', sheet((img, v) => h.draw(img, v)), 'Creator hair: ' + h.name, 'Character creator hair style, in greys so the player\'s hair colour can replace it.'));

/* ---------- tops ---------- */
const tops = {
  tshirt: { name: 'T-shirt', draw: (img, v, f) => spr(img, 0, 0, keepOnly(rowsFor(v, f), ['C', 'c']), { C: '2', c: '3' }) },
  longsleeve: { name: 'Long sleeves', draw: (img, v, f) => { spr(img, 0, 0, keepOnly(rowsFor(v, f), ['C', 'c']), { C: '2', c: '3' }); spr(img, 0, 0, keepOnly(rowsFor(v, f), ['S'], 9, 11), { S: '3' }); } },
  jacket: { name: 'Jacket', draw: (img, v, f) => {
    spr(img, 0, 0, keepOnly(rowsFor(v, f), ['C', 'c']), { C: '2', c: '3' });
    spr(img, 0, 0, keepOnly(rowsFor(v, f), ['S'], 9, 11), { S: '3' });
    if (v === 'down') { vline(img, 7, 9, 3, 'W'); vline(img, 8, 9, 3, 'S'); px(img, 6, 9, '1'); px(img, 9, 9, '1'); }
    if (v === 'up') vline(img, 8, 9, 3, '4');
  } },
  hoodie: { name: 'Hoodie', draw: (img, v, f) => {
    spr(img, 0, 0, keepOnly(rowsFor(v, f), ['C', 'c']), { C: '2', c: '3' });
    spr(img, 0, 0, keepOnly(rowsFor(v, f), ['S'], 9, 11), { S: '3' });
    if (v === 'down') { hline(img, 5, 9, 6, '1'); px(img, 6, 10, 'S'); px(img, 9, 10, 'S'); hline(img, 6, 11, 4, '4'); }
    else if (v === 'up') { hline(img, 4, 8, 8, '3'); hline(img, 5, 9, 6, '2'); }
    else { hline(img, 6, 8, 3, '3'); }
  } }
};
Object.entries(tops).forEach(([id, t]) => save('creator-top-' + id + '.png', sheet((img, v, f) => t.draw(img, v, f)), 'Creator top: ' + t.name, 'Character creator top, in greys so the player\'s clothes colour can replace it.'));

/* ---------- bottoms ---------- */
const bottoms = {
  trousers: { name: 'Trousers', draw: (img, v, f) => spr(img, 0, 0, keepOnly(rowsFor(v, f), ['L']), { L: '3' }) },
  shorts: { name: 'Shorts', draw: (img, v, f) => spr(img, 0, 0, keepOnly(rowsFor(v, f), ['L'], 12, 12), { L: '3' }) },
  skirt: { name: 'Skirt', draw: (img, v) => spr(img, 0, 12, [v === 'left' ? '...OQQQQQQO.....' : '..OQQQQQQQQQQO..', v === 'left' ? '...OqqqqqqO.....' : '..OqqqqqqqqqqO..'], { O: 'K', Q: '2', q: '3' }) }
};
Object.entries(bottoms).forEach(([id, b]) => save('creator-bottom-' + id + '.png', sheet((img, v, f) => b.draw(img, v, f)), 'Creator bottoms: ' + b.name, 'Character creator bottoms, in greys so the player\'s clothes colour can replace it.'));

/* ---------- feature icons (32 × 32) ---------- */
const ICON_DIR = path.join(ROOT, 'src', 'editor', 'features');
fs.mkdirSync(ICON_DIR, { recursive: true });
const icon = (file, draw) => { const i = new Image(32, 32); draw(i); outline(i, 'K'); fs.writeFileSync(path.join(ICON_DIR, file), i.toPNG()); };
// Character creator: a face with a colour palette
icon('character-creator.png', i => {
  blob(i, 13, 14, 9, 10, { base: 'f', dark: 'U', light: 'e' });
  for (let y = 3; y < 11; y++) for (let x = 4; x < 23; x++) { const d = ((x - 13) / 9.5) ** 2 + ((y - 12) / 9.5) ** 2; if (d < 1 && y < 9 + Math.abs(x - 13) * 0.25) px(i, x, y, y < 6 ? 't' : 'h'); }
  rect(i, 9, 14, 2, 3, 'K'); rect(i, 16, 14, 2, 3, 'K'); hline(i, 11, 20, 5, 'r');
  blob(i, 24, 24, 6.5, 5.5, { base: 'e', dark: 'U', light: 'W' });
  [[21, 22, 'R'], [24, 21, 'B'], [27, 23, 'G'], [26, 26, 'Y']].forEach(([x, y, c]) => rect(i, x, y, 2, 2, c));
});
// Decorating: a little sofa
icon('decorating.png', i => { rect(i, 4, 12, 24, 10, 'P'); rect(i, 4, 8, 24, 6, 'p'); rect(i, 2, 14, 4, 10, 'p'); rect(i, 26, 14, 4, 10, 'p'); hline(i, 7, 16, 18, 'q'); rect(i, 5, 24, 2, 4, 'h'); rect(i, 25, 24, 2, 4, 'h'); });
// Wardrobe: a shirt on a hanger
icon('wardrobe.png', i => { vline(i, 16, 2, 3, 's'); hline(i, 8, 6, 16, 's'); rect(i, 9, 9, 14, 18, 'B'); rect(i, 3, 9, 6, 7, 'B'); rect(i, 23, 9, 6, 7, 'B'); rect(i, 13, 9, 6, 3, 'b'); vline(i, 16, 12, 15, 'b'); });

// Credits in library.json
const libFile = path.join(ROOT, 'library', 'library.json');
const lib = JSON.parse(fs.readFileSync(libFile, 'utf8'));
lib.characters = Object.assign(lib.characters || {}, credits);
fs.writeFileSync(libFile, JSON.stringify(lib, null, 2) + '\n');
console.log('Character creator art: ' + Object.keys(credits).length + ' sheets, 3 feature icons');
