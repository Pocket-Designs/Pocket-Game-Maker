// Electron test for tile layers: picking a tile switches to its layer, mixed brushes split across layers,
// new tilesets get guessed layers to confirm, and unset tiles ask for a layer before painting.
// Run: xvfb-run -a npx electron --no-sandbox test/tilelayers-main.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('tilelayers-main.js') ? 'tilelayers-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
const SAMPLE = path.join(__dirname, '..', 'templates', 'sample');
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-proj-'));
fs.cpSync(SAMPLE, proj, { recursive: true });
// an "older" project whose tilesets were saved before tile layers existed
const old = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-old-'));
fs.cpSync(SAMPLE, old, { recursive: true });
const tsFile = path.join(old, 'data', 'tilesets.json');
const tsj = JSON.parse(fs.readFileSync(tsFile, 'utf8')); tsj.forEach(t => t.flags.forEach(f => delete f.layer)); fs.writeFileSync(tsFile, JSON.stringify(tsj));
const errors = [];
app.on('browser-window-created', (e, win) => win.webContents.on('console-message', (ev, level, msg, line, src) => { if (ev && ev.message !== undefined) { level = { error: 3, warning: 2 }[ev.level] || 0; msg = ev.message; line = ev.lineNumber; src = ev.sourceId; } if (level >= 2) errors.push(path.basename(src || '') + ':' + line + ' ' + msg); }));
require('../main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const js = (w, c) => w.webContents.executeJavaScript(c, true);
const shot = async (w, n) => fs.writeFileSync(path.join(OUT, n + '.png'), (await w.webContents.capturePage()).toPNG());
const clickBtn = (w, text) => js(w, `(() => { const b = [...document.querySelectorAll('.modal-foot button')].reverse().find(b => b.textContent.trim() === ${JSON.stringify(text)}); if (b) b.click(); return !!b; })()`);
const fails = [];
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (got !== undefined ? '  → ' + JSON.stringify(got) : '')); if (!ok) fails.push(name); };
app.whenReady().then(async () => {
  await sleep(1500);
  const w = BrowserWindow.getAllWindows()[0]; w.setSize(1440, 900);

  // 1. older project: library tilesets get their layers from the asset library
  await js(w, `App.openProject(${JSON.stringify(old)}); 0`); await sleep(1500);
  const filled = await js(w, `App.proj.tilesets.map(t => t.flags.filter(f => f.layer).length + '/' + t.flags.length).join(' ')`);
  check('older project gets tile layers from the library', !/^0\//.test(filled) && filled.split(' ').every(s => s.split('/')[0] === s.split('/')[1]), filled);
  check('opening does not mark the project unsaved', !(await js(w, 'App.dirty')));

  // 2. the sample project
  await js(w, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);
  const ts = await js(w, `(() => { const t = App.tileset(); return [0, 4, 6, 14, 20, 28].map(i => i + ':' + t.flags[i].layer).join(' '); })()`);
  check('sample tileset has layers', ts === '0:ground 4:detail 6:detail 14:above 20:above 28:detail', ts);
  const pick = async (x, y, bw, bh) => { await js(w, `MapEditor.brush = { x: ${x}, y: ${y}, w: ${bw || 1}, h: ${bh || 1} }; MapEditor.renderPalette(); MapEditor.autoLayer().then(r => { window._r = r; }); 0`); await sleep(250); return js(w, 'App.layer'); };
  await js(w, 'App.setLayer(0); 0');
  check('tree → Obstacles layer', await pick(4, 0) === 1);
  await shot(w, 'T1-tree-picked');
  check('tree top → overhead layer', await pick(6, 1) === 2);
  check('grass → Ground layer', await pick(0, 0) === 0);
  // palette click itself (mouse down + up on the palette)
  await js(w, `(() => { const p = MapEditor.pal, r = p.getBoundingClientRect(), S = MapEditor.ts * MapEditor.palZ; const o = { clientX: r.left + 4 * S + 3, clientY: r.top + 3, button: 0, bubbles: true }; p.dispatchEvent(new MouseEvent('mousedown', o)); window.dispatchEvent(new MouseEvent('mouseup', o)); })(); 0`); await sleep(300);
  check('clicking a tree in the palette switches to Obstacles', await js(w, 'App.layer') === 1);
  // right-click pick on the map
  await js(w, `(() => { const m = App.map(); let k = m.layers[0].findIndex((t, i) => t === 0 && m.layers.every((l, L) => L === 0 || l[i] < 0)); App.setLayer(2, true); MapEditor.pickTile(k % m.width, Math.floor(k / m.width)); })(); 0`); await sleep(250);
  check('right-click picking grass switches to Ground', await js(w, 'App.layer') === 0);
  // big tree 2×2: top half above, trunk on Obstacles, ground untouched
  await pick(4, 2, 2, 2);
  const split = await js(w, `(() => { const m = App.map(), i = (x, y) => y * m.width + x; MapEditor.pushUndo(); MapEditor.paintAt(1, 1);
    return [m.layers[0][i(1,1)], m.layers[1][i(1,1)], m.layers[2][i(1,1)], m.layers[2][i(2,1)], m.layers[1][i(1,2)], m.layers[1][i(2,2)], m.layers[0][i(1,2)]].join(','); })()`);
  check('2×2 tree splits across layers, ground kept', /^0,-1,20,21,28,29,0$/.test(split) || /^\d+,-?\d+,20,21,28,29,\d+$/.test(split), split);
  check('the big tree brush selected the overhead layer', await js(w, 'App.layer') === 2);
  await js(w, 'MapEditor.undo(); 0');
  // Auto layer off: picking keeps the current layer
  await js(w, `document.getElementById('chk-autolayer').click(); App.setLayer(0, true); 0`);
  check('Auto layer off keeps the chosen layer', await pick(4, 0) === 0);
  await js(w, `document.getElementById('chk-autolayer').click(); 0`); await sleep(200);
  check('Auto layer is back on', await js(w, 'App.autoLayer') === true);

  // 3. importing a custom tileset: guessed layers to confirm
  fs.copyFileSync(path.join(proj, 'assets', 'tilesets', 'outdoor.png'), path.join(proj, 'assets', 'tilesets', 'my-forest.png'));
  await js(w, `Importer.offerTilesets(['tilesets/my-forest.png']); 0`); await sleep(500);
  await clickBtn(w, 'Add to Database'); await sleep(900);
  await shot(w, 'T2-new-tileset-layers');
  check('the layer dialog opens for the new tileset', await js(w, `!!document.querySelector('.modal h2') && /Which layer does each tile go on/.test(document.querySelector('.modal h2').textContent)`));
  await clickBtn(w, 'Use these layers'); await sleep(400);
  const guessed = await js(w, `(() => { const t = App.proj.tilesets.find(t => t.image === 'tilesets/my-forest.png'); return [0, 2, 4, 5, 7, 13, 14].map(i => i + ':' + t.flags[i].layer).join(' ') + ' unset=' + t.flags.filter((f, i) => !f.layer).length; })()`);
  check('guesses: solid tiles ground, see-through tiles objects', guessed.startsWith('0:ground 2:ground 4:detail 5:detail 7:detail 13:detail 14:detail') && guessed.endsWith('unset=0'), guessed);

  // 4. a tileset with no layers: picking a tile asks first, and painting is blocked until answered
  fs.copyFileSync(path.join(proj, 'assets', 'tilesets', 'outdoor.png'), path.join(proj, 'assets', 'tilesets', 'later.png'));
  await js(w, `Importer.offerTilesets(['tilesets/later.png']); 0`); await sleep(500);
  await clickBtn(w, 'Add to Database'); await sleep(900);
  await clickBtn(w, 'Decide later'); await sleep(400);
  check('"Decide later" leaves the layers unset', await js(w, `App.proj.tilesets.find(t => t.image === 'tilesets/later.png').flags.every(f => !f.layer)`));
  await js(w, `App.map().tilesetId = App.proj.tilesets.find(t => t.image === 'tilesets/later.png').id; MapEditor.loadTileset().then(() => { MapEditor.rebuildCache(); MapEditor.renderPalette(); MapEditor.render(); }); App.setLayer(0, true); 0`); await sleep(600);
  await shot(w, 'T3-unset-palette');
  await js(w, `MapEditor.brush = { x: 4, y: 0, w: 1, h: 1 }; MapEditor.renderPalette(); MapEditor.autoLayer(); 0`); await sleep(400);
  await shot(w, 'T4-ask-layer');
  check('picking an unset tile asks which layer', await js(w, `[...document.querySelectorAll('.modal h2')].some(h => /Which layer does this go on/.test(h.textContent))`));
  check('suggested layer is Objects', await js(w, `[...document.querySelectorAll('.modal-foot button.primary')].map(b => b.textContent).join()`) === 'Objects (on the ground)');
  await clickBtn(w, 'Cancel'); await sleep(300);
  // painting with the unset tile asks again instead of painting
  const before = await js(w, 'App.map().layers[0][0]');
  await js(w, `(() => { const c = MapEditor.canvas, r = c.getBoundingClientRect(), S = MapEditor.ts * App.zoom; c.dispatchEvent(new MouseEvent('mousedown', { clientX: r.left + S / 2, clientY: r.top + S / 2, button: 0, bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); })(); 0`); await sleep(400);
  check('painting an unset tile is blocked and asks', await js(w, `document.querySelectorAll('.modal').length === 1`) && await js(w, 'App.map().layers[0][0]') === before);
  await clickBtn(w, 'Objects (on the ground)'); await sleep(400);
  check('answer is saved and layer switched', await js(w, `App.tileset().flags[4].layer + ' L' + App.layer`) === 'detail L1');

  // 5. Database → Tilesets → Layer mode
  await js(w, `DB.tileMode = 'layer'; DB.open('tilesets'); 0`); await sleep(1200);
  await shot(w, 'T5-database-layer-mode');
  check('Database has a Layer mode', await js(w, `[...document.querySelectorAll('.seg button')].some(b => /^Layer/.test(b.textContent))`));

  check('no console errors', errors.length === 0, errors.slice(0, 5));
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify({ fails, errors }, null, 2));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
