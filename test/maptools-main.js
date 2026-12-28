// Electron test: drag and drop maps in the Maps list, the map Eyedropper tool and the map Select tool (move, delete, undo).
// Run: xvfb-run -a npx electron --no-sandbox test/maptools-main.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('maptools-main.js') ? 'maptools-out' : process.argv[process.argv.length - 1]);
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
app.whenReady().then(async () => {
  await sleep(1500);
  const w = BrowserWindow.getAllWindows()[0]; w.setSize(1440, 900);
  await js(w, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);
  // ---- maps: drag and drop ----
  const names = () => js(w, `App.proj.mapInfos.map(i => i.name).join('|')`);
  const before = await names();
  const dnd = (from, to, after) => js(w, `(() => { const items = document.querySelectorAll('#map-list .list-item'), a = items[${from}], b = items[${to}], dt = new DataTransfer(), r = b.getBoundingClientRect();
    a.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true }));
    const y = ${after ? 'r.bottom - 2' : 'r.top + 2'};
    b.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, clientY: y, bubbles: true, cancelable: true }));
    const mark = b.className;
    b.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, clientY: y, bubbles: true, cancelable: true }));
    a.dispatchEvent(new DragEvent('dragend', { dataTransfer: dt, bubbles: true }));
    return mark; })()`);
  check('map items can be dragged', await js(w, `[...document.querySelectorAll('#map-list .list-item')].every(e => e.draggable)`));
  const mark = await dnd(0, 2, true);
  check('dragging over a map shows where it will go', /drop-after/.test(mark), mark);
  const b = before.split('|');
  check('dropping moves the map', await names() === [b[1], b[2], b[0], ...b.slice(3)].join('|'), await names());
  await dnd(3, 0, false);
  check('dragging the 4th map to the top works', (await names()).split('|')[0] === b[3], await names());
  check('the project is marked unsaved', await js(w, 'App.dirty'));
  const shown = await js(w, `[...document.querySelectorAll('#map-list .list-item')].map(e => e.firstChild.textContent.replace('★ ', '')).join('|')`);
  check('the list shows the new order', shown === await names(), shown);
  // ---- eyedropper ----
  await js(w, `App.selectMap(App.proj.mapInfos.find(i => i.name === 'Starter Town').id); 0`); await sleep(800);
  check('the toolbar has Eyedropper and Select with icons', await js(w, `['pick', 'select'].every(t => { const b = document.querySelector('[data-tool=' + t + ']'); return b && b.querySelector('svg'); })`));
  const S = await js(w, 'MapEditor.ts * App.zoom');
  const at = async (x, y) => js(w, `(() => { const r = MapEditor.canvas.getBoundingClientRect(); return { x: Math.round(r.left + (${x} + .5) * ${S}), y: Math.round(r.top + (${y} + .5) * ${S}) }; })()`);
  const mouse = async (type, p) => { w.webContents.sendInputEvent({ type, x: p.x, y: p.y, button: 'left', clickCount: 1 }); await sleep(60); };
  const click = async p => { await mouse('mouseMove', p); await mouse('mouseDown', p); await mouse('mouseUp', p); await sleep(100); };
  // find a square with a tree on the Obstacles layer
  const tree = await js(w, `(() => { const m = App.map(); for (let i = 0; i < m.width * m.height; i++) if (m.layers[1][i] >= 0 && m.layers[2][i] < 0) return { x: i % m.width, y: Math.floor(i / m.width), t: m.layers[1][i] }; })()`);
  await js(w, `App.setLayer(0); App.setTool('pick'); 0`);
  check('I key / button selects the Eyedropper', await js(w, `App.tool`) === 'pick' && await js(w, `document.querySelector('[data-tool=pick]').classList.contains('active')`));
  await click(await at(tree.x, tree.y));
  check('the eyedropper picks the tile you see on top', await js(w, 'MapEditor.brush.y * MapEditor.cols + MapEditor.brush.x') === tree.t, tree);
  check('…goes back to the pencil', await js(w, 'App.tool') === 'pencil');
  check('…and switches to that tile’s layer', await js(w, 'App.layer') === 1);
  // ---- select and move ----
  await js(w, `App.setTool('select'); 0`);
  const sx = tree.x, sy = tree.y;
  const area = await js(w, `(() => { const m = App.map(), g = []; for (let y = ${sy}; y < ${sy} + 2; y++) for (let x = ${sx}; x < ${sx} + 2; x++) g.push(m.layers.map(L => L[y * m.width + x]).join('/')); return g; })()`);
  await mouse('mouseMove', await at(sx, sy)); await mouse('mouseDown', await at(sx, sy)); await mouse('mouseMove', await at(sx + 1, sy + 1)); await mouse('mouseUp', await at(sx + 1, sy + 1)); await sleep(150);
  check('dragging makes a 2×2 selection', JSON.stringify(await js(w, 'MapEditor.sel')) === JSON.stringify({ x: sx, y: sy, w: 2, h: 2 }), await js(w, 'MapEditor.sel'));
  await shot(w, 'T1-selection');
  // move it 2 squares down (find a spot inside the map)
  const m0 = await js(w, '({ w: App.map().width, h: App.map().height })');
  const dy = sy + 4 < m0.h ? 2 : -2;
  await mouse('mouseMove', await at(sx, sy)); await mouse('mouseDown', await at(sx, sy)); await mouse('mouseMove', await at(sx, sy + dy)); await sleep(100);
  await shot(w, 'T2-moving');
  await mouse('mouseUp', await at(sx, sy + dy)); await sleep(150);
  const moved = await js(w, `(() => { const m = App.map(), g = []; for (let y = ${sy + dy}; y < ${sy + dy} + 2; y++) for (let x = ${sx}; x < ${sx} + 2; x++) g.push(m.layers.map(L => L[y * m.width + x]).join('/')); return g; })()`);
  check('dragging the selection moves the tiles on every layer', JSON.stringify(moved) === JSON.stringify(area), { area, moved });
  const leftBehind = await js(w, `(() => { const m = App.map(), g = []; for (let y = ${sy}; y < ${sy} + 2; y++) for (let x = ${sx}; x < ${sx} + 2; x++) { if (y >= ${sy + dy} && y < ${sy + dy + 2}) continue; g.push(m.layers.map(L => L[y * m.width + x]).join('/')); } return g; })()`);
  check('where they were is left empty', leftBehind.every(s => s.split('/').every(v => v === '-1')), leftBehind);
  check('the selection follows the tiles', JSON.stringify(await js(w, 'MapEditor.sel')) === JSON.stringify({ x: sx, y: sy + dy, w: 2, h: 2 }));
  await shot(w, 'T3-moved');
  check('the toolbar label says how to move the selection', /Drag inside the box/.test(await js(w, `document.getElementById('tb-layer').textContent`)));
  await mouse('mouseMove', await at(sx, sy + dy)); await sleep(80);
  check('the cursor is a move cross over the selection', await js(w, 'MapEditor.canvas.style.cursor') === 'move');
  // arrow keys nudge the selection
  w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Right' }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Right' }); await sleep(150);
  check('the right arrow key nudges the selection one square', JSON.stringify(await js(w, 'MapEditor.sel')) === JSON.stringify({ x: sx + 1, y: sy + dy, w: 2, h: 2 }));
  await js(w, `MapEditor.undo(); 0`); await sleep(100);
  // undo puts it back
  await js(w, `MapEditor.undo(); 0`); await sleep(150);
  const back = await js(w, `(() => { const m = App.map(), g = []; for (let y = ${sy}; y < ${sy} + 2; y++) for (let x = ${sx}; x < ${sx} + 2; x++) g.push(m.layers.map(L => L[y * m.width + x]).join('/')); return g; })()`);
  check('Undo puts the tiles back', JSON.stringify(back) === JSON.stringify(area));
  // locked layers stay where they are
  await js(w, `App.map().layerInfo[0].locked = true; MapEditor.sel = { x: ${sx}, y: ${sy}, w: 2, h: 2 }; MapEditor.moveSelection(0, ${dy}); 0`);
  const g0 = await js(w, `App.map().layers[0][${sy + dy} * App.map().width + ${sx}]`), g0b = await js(w, `App.map().layers[0][${sy} * App.map().width + ${sx}]`);
  check('a locked layer is not moved', g0b === +area[0].split('/')[0] && g0 !== -1);
  await js(w, `MapEditor.undo(); App.map().layerInfo[0].locked = false; 0`);
  // Delete clears, Esc lets go
  await js(w, `MapEditor.sel = { x: ${sx}, y: ${sy}, w: 2, h: 2 }; MapEditor.render(); 0`);
  w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Delete' }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Delete' }); await sleep(200);
  check('Delete clears the selected squares', await js(w, `App.map().layers.every(L => L[${sy} * App.map().width + ${sx}] === -1)`));
  w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' }); await sleep(200);
  check('Esc lets go of the selection', await js(w, 'MapEditor.sel') === null);
  await js(w, `MapEditor.undo(); 0`);
  // keyboard shortcuts
  w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'S' }); w.webContents.sendInputEvent({ type: 'char', keyCode: 's' }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'S' }); await sleep(150);
  check('S picks the Select tool', await js(w, 'App.tool') === 'select');
  w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'I' }); w.webContents.sendInputEvent({ type: 'char', keyCode: 'i' }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'I' }); await sleep(150);
  check('I picks the Eyedropper', await js(w, 'App.tool') === 'pick');
  // pixel editor icons
  await js(w, `PixelEditor.editTileset(); 0`); await sleep(1200);
  check('the pixel editor’s eyedropper and select tools use the same icons', await js(w, `['picker', 'select'].every(t => !!document.querySelector('.pe-tool[data-tool=' + t + '] svg'))`));
  await shot(w, 'T4-pixel-tools');
  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
