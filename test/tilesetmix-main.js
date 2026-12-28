// Electron test for using several tilesets on one map (palette tabs, "+ Tileset", combined tilesets).
// Run: xvfb-run -a npx electron --no-sandbox test/tilesetmix-main.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('tilesetmix-main.js') ? 'tilesetmix-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-proj-'));
fs.cpSync(path.join(__dirname, '..', 'templates', 'sample'), proj, { recursive: true });
const errors = [];
app.on('browser-window-created', (e, win) => win.webContents.on('console-message', (ev, level, msg, line, src) => { if (ev && ev.message !== undefined) { level = { error: 3, warning: 2 }[ev.level] || 0; msg = ev.message; line = ev.lineNumber; src = ev.sourceId; } if (level >= 2) errors.push(path.basename(src || '') + ':' + line + ' ' + msg); }));
require('../main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const js = (w, c) => w.webContents.executeJavaScript(c, true);
const shot = async (w, n) => fs.writeFileSync(path.join(OUT, n + '.png'), (await w.webContents.capturePage()).toPNG());
const btn = (w, text, sel) => js(w, `(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel || 'button')})].reverse().find(b => b.textContent.trim() === ${JSON.stringify(text)}); if (b) b.click(); return !!b; })()`);
const fails = [];
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (got !== undefined ? '  → ' + JSON.stringify(got) : '')); if (!ok) fails.push(name); };
const pngSize = f => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
app.whenReady().then(async () => {
  await sleep(1500);
  const w = BrowserWindow.getAllWindows()[0]; w.setSize(1440, 900);
  await js(w, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);
  await js(w, `App.selectMap(Object.values(App.proj.maps).find(m => m.tilesetId === 'outdoor').id); 0`); await sleep(800);
  const mapId = await js(w, 'App.mapId');
  const before = await js(w, 'JSON.stringify(App.map().layers)');
  check('the palette has tabs with + Tileset', await js(w, `document.querySelectorAll('#palette-tabs .pal-tab').length === 1 && !!document.querySelector('#palette-tabs .pal-tab-add')`));
  // + Tileset → choose Interior
  await js(w, `document.querySelector('#palette-tabs .pal-tab-add').click(); 0`); await sleep(500);
  check('+ Tileset asks which tileset to add', /Use another tileset/.test(await js(w, `document.querySelector('.modal h2').textContent`)));
  await js(w, `(() => { const s = document.querySelector('.modal select'); s.value = 'interior'; s.dispatchEvent(new Event('change')); })(); 0`);
  await btn(w, 'Add to this map'); await sleep(1500);
  const ts = await js(w, `(() => { const t = App.tileset(); return { id: t.id, name: t.name, image: t.image, parts: t.parts, cols: t.cols, n: t.flags.length }; })()`);
  check('the map now uses a combined Outdoor + Interior tileset', ts.name === 'Outdoor + Interior' && ts.parts.length === 2 && ts.parts[1].row === 8, ts);
  check('its picture is the two stacked', JSON.stringify(pngSize(path.join(proj, 'assets', ts.image))) === '[128,192]');
  check('tiles already on the map look the same', await js(w, 'JSON.stringify(App.map().layers)') === before);
  check('the palette shows a tab per tileset', await js(w, `[...document.querySelectorAll('#palette-tabs .pal-tab-btn')].map(b => b.textContent).join('|')`) === 'Outdoor|Interior');
  check('the tile settings were copied', await js(w, `JSON.stringify(App.tileset().flags[8 * 8 + 3]) === JSON.stringify(App.proj.tilesets.find(t => t.id === 'interior').flags[3])`));
  // switch to the Interior tab and paint an interior tile
  await js(w, `[...document.querySelectorAll('#palette-tabs .pal-tab-btn')].find(b => b.textContent === 'Interior').click(); 0`); await sleep(300);
  check('the Interior tab jumps to its tiles', await js(w, 'MapEditor.brush.y') === 8 && await js(w, `document.getElementById('palette-wrap').scrollTop`) > 0 && await js(w, `document.querySelector('#palette-tabs .pal-tab.on .pal-tab-btn').textContent`) === 'Interior');
  await shot(w, 'M1-two-tilesets');
  await js(w, `App.setLayer(1, true); MapEditor.brush = { x: 3, y: 8, w: 1, h: 1 }; MapEditor.pushUndo(); MapEditor.paintAt(2, 2); 0`);
  const cell = 'App.map().layers[1][2 * App.map().width + 2]';
  check('painted an Interior tile', await js(w, cell) === 67);
  // the game uses the combined tileset like any other
  check('the map is valid for playtesting', !(await js(w, 'App.validate()')).some(p => /tileset/.test(p)));
  // adding tiles to Outdoor rebuilds the combined tileset and moves Interior's tiles down a row
  await js(w, `PixelEditor.addTiles(App.proj.tilesets.find(t => t.id === 'outdoor')); 0`); await sleep(1500);
  await js(w, `PixelEditor.save(false); 0`); await sleep(2000);
  await js(w, `PixelEditor.S.modal.close('close'); 0`).catch(() => {}); await sleep(800);
  check('after adding a row to Outdoor, the combined picture is a row taller', JSON.stringify(pngSize(path.join(proj, 'assets', ts.image))) === '[128,208]', pngSize(path.join(proj, 'assets', ts.image)));
  check('…and the Interior tile on the map was renumbered to stay the same tile', await js(w, cell) === 75, await js(w, cell));
  check('…and the Outdoor tiles did not move', await js(w, 'JSON.stringify(App.map().layers[0])') === JSON.stringify(JSON.parse(before)[0]));
  // remove Interior from the map
  await js(w, `TileMix.removeFromMap('interior'); 0`); await sleep(500);
  check('removing a tileset that is used asks first', /Stop using Interior/.test(await js(w, `document.querySelector('.modal h2').textContent`)));
  await btn(w, 'OK', '.modal-foot button') || await btn(w, 'Yes', '.modal-foot button') || await js(w, `document.querySelector('.modal-foot button.primary').click()`); await sleep(1200);
  check('the map is back on plain Outdoor', await js(w, 'App.map().tilesetId') === 'outdoor');
  check('the Interior tile was cleared', await js(w, cell) === -1);
  check('Outdoor tiles kept', await js(w, 'JSON.stringify(App.map().layers[0])') === JSON.stringify(JSON.parse(before)[0]));
  // undo brings the combined tileset back
  await js(w, `MapEditor.undo(); 0`); await sleep(800);
  check('Undo puts the second tileset back', await js(w, 'App.map().tilesetId') === ts.id && await js(w, cell) === 75);
  // a wider tileset: the columns change, and every tile is renumbered to stay the same picture
  await js(w, `(async () => { const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d'); g.fillStyle = '#c0c'; g.fillRect(0, 0, 256, 32); await window.api.pixelSave(App.proj.path, 'tilesets/wide.png', c.toDataURL('image/png').split(',')[1], null); App.proj.tilesets.push({ id: 'wide', name: 'Wide', image: 'tilesets/wide.png', tileSize: 16, flags: [], animSpeed: 300 }); await UI.refreshAssets('tilesets'); window._ok = await TileMix.addToMap('wide'); })(); 0`); await sleep(2000);
  const wide = await js(w, `(() => { const t = App.tileset(); return { name: t.name, cols: t.cols }; })()`);
  check('a wider tileset can be added (16 columns)', wide.name === 'Outdoor + Interior + Wide' && wide.cols === 16, wide);
  const b0 = JSON.parse(before)[0], now0 = await js(w, 'App.map().layers[0]');
  check('…and the Outdoor tiles were renumbered for 16 columns', now0.every((v, i) => b0[i] < 0 ? v === b0[i] : v === Math.floor(b0[i] / 8) * 16 + b0[i] % 8));
  check('…and the Interior tile too', await js(w, cell) === 9 * 16 + 3, await js(w, cell));
  await js(w, `MapEditor.render(); 0`); await sleep(300);
  await shot(w, 'M2-three-tilesets');
  // Database shows the combined tileset
  await js(w, `DB.open('tilesets'); 0`); await sleep(800);
  await js(w, `[...document.querySelectorAll('.modal .db-list li, .modal .list-item, .modal li')].find(e => /Outdoor \\+ Interior \\+ Wide/.test(e.textContent)).click(); 0`).catch(() => {}); await sleep(600);
  check('Database → Tilesets explains the combined tileset', /Made from Outdoor \+ Interior \+ Wide/.test(await js(w, `document.querySelector('.modal').textContent`)));
  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
