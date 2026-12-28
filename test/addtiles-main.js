// Electron test for adding new tiles to an existing tileset (palette ＋ button, Database → Tilesets → + Add tiles…).
// Run: xvfb-run -a npx electron --no-sandbox test/addtiles-main.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('addtiles-main.js') ? 'addtiles-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-proj-'));
fs.cpSync(path.join(__dirname, '..', 'templates', 'sample'), proj, { recursive: true });
const errors = [];
app.on('browser-window-created', (e, win) => win.webContents.on('console-message', (ev, level, msg, line, src) => { if (ev && ev.message !== undefined) { level = { error: 3, warning: 2 }[ev.level] || 0; msg = ev.message; line = ev.lineNumber; src = ev.sourceId; } if (level >= 2) errors.push(path.basename(src || '') + ':' + line + ' ' + msg); }));
require('../main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const js = (w, c) => w.webContents.executeJavaScript(c, true);
const shot = async (w, n) => fs.writeFileSync(path.join(OUT, n + '.png'), (await w.webContents.capturePage()).toPNG());
const fails = [];
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (got !== undefined ? '  → ' + JSON.stringify(got) : '')); if (!ok) fails.push(name); };
const pngSize = f => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
app.whenReady().then(async () => {
  await sleep(1500);
  const w = BrowserWindow.getAllWindows()[0]; w.setSize(1440, 900);
  await js(w, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);
  const img = await js(w, 'App.tileset().image');
  const file = path.join(proj, 'assets', img);
  const before = pngSize(file);
  const mapBefore = await js(w, 'JSON.stringify(App.map().layers)');
  // palette ＋ button
  check('the Tileset panel has a ＋ Add tiles button', await js(w, `!!document.querySelector('#palette-panel [data-act=addTiles]')`));
  await js(w, `document.querySelector('#palette-panel [data-act=addTiles]').click(); 0`); await sleep(1500);
  check('the tileset opens in the pixel editor with a new row of tiles', await js(w, `PixelEditor.S && PixelEditor.S.kind === 'tilesets' && PixelEditor.S.h`) === before[1] + 16, await js(w, 'PixelEditor.S && PixelEditor.S.h'));
  check('every layer grew', await js(w, `PixelEditor.S.layers.every(L => L.canvas.height === PixelEditor.S.h)`));
  await shot(w, 'A1-new-row');
  // undo / redo the new row
  await js(w, `PixelEditor.undo(); 0`); await sleep(100);
  check('undo takes the row away again', await js(w, 'PixelEditor.S.h') === before[1]);
  await js(w, `PixelEditor.redoStep(); 0`); await sleep(100);
  check('redo puts it back', await js(w, 'PixelEditor.S.h') === before[1] + 16);
  // draw a tile in the new row
  await js(w, `(() => { const g = PixelEditor.S.layers[PixelEditor.S.active].canvas.getContext('2d'); g.fillStyle = '#ff00ff'; g.fillRect(0, ${before[1]}, 16, 16); PixelEditor.changed(); })(); 0`);
  // import tiles from a picture: a 48×16 strip = 3 tiles
  await js(w, `(async () => { const c = document.createElement('canvas'); c.width = 48; c.height = 16; const g = c.getContext('2d'); g.fillStyle = '#00ffff'; g.fillRect(0, 0, 48, 16); const i = new Image(); i.src = c.toDataURL(); await i.decode(); window._rows = PixelEditor.addTileRows(0, i); })(); 0`); await sleep(300);
  check('importing a 3-tile strip adds one more row', await js(w, 'window._rows') === 1 && await js(w, 'PixelEditor.S.h') === before[1] + 32);
  check('the imported tiles are at the start of the new row', await js(w, `Array.from(PixelEditor.S.layers[PixelEditor.S.active].canvas.getContext('2d').getImageData(40, ${before[1] + 16 + 8}, 1, 1).data).join(',')`) === '0,255,255,255');
  check('the pixel editor has + Row of tiles and Import tiles… buttons', await js(w, `['+ Row of tiles', 'Import tiles…'].every(t => [...document.querySelectorAll('.pe-opts button')].some(b => b.textContent === t))`));
  await shot(w, 'A2-imported');
  // save
  await js(w, `PixelEditor.save(false); 0`); await sleep(1200);
  check('the tileset picture on disk is taller', pngSize(file)[1] === before[1] + 32 && pngSize(file)[0] === before[0], pngSize(file));
  await js(w, `PixelEditor.S.modal && PixelEditor.S.modal.close('close'); 0`).catch(() => {}); await sleep(600);
  await js(w, `document.querySelectorAll('.modal-foot button').forEach(b => { if (b.textContent.trim() === 'Close') b.click(); }); 0`); await sleep(800);
  check('tiles already on the map keep their place', await js(w, 'JSON.stringify(App.map().layers)') === mapBefore);
  check('the palette shows the new rows', await js(w, 'MapEditor.rows') === (before[1] + 32) / 16, await js(w, 'MapEditor.rows'));
  // a new tile has no layer yet, so picking it asks
  const t = (before[1] / 16) * (before[0] / 16);
  await js(w, `MapEditor.brush = { x: 0, y: ${before[1] / 16}, w: 1, h: 1 }; MapEditor.renderPalette(); MapEditor.autoLayer(); 0`); await sleep(500);
  check('picking a new tile asks which layer it goes on', await js(w, `[...document.querySelectorAll('.modal h2')].some(h => /Which layer/.test(h.textContent))`));
  await shot(w, 'A3-new-tile-layer');
  await js(w, `[...document.querySelectorAll('.modal-foot button')].find(b => b.textContent === 'Ground').click(); 0`); await sleep(300);
  check('the answer is saved for the new tile', await js(w, `App.tileset().flags[${t}].layer`) === 'ground');
  // Database → Tilesets → + Add tiles…
  await js(w, `DB.open('tilesets'); 0`); await sleep(1000);
  check('Database → Tilesets has + Add tiles…', await js(w, `[...document.querySelectorAll('.modal button')].some(b => b.textContent === '+ Add tiles…')`));
  await js(w, `[...document.querySelectorAll('.modal button')].find(b => b.textContent === '+ Add tiles…').click(); 0`); await sleep(1500);
  check('…which opens the pixel editor with another new row', await js(w, 'PixelEditor.S && PixelEditor.S.h') === before[1] + 48);
  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
