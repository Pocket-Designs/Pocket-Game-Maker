// Electron test: drag and drop maps in the Maps list, the map Select tool (one layer, move, delete, events), rulers, moving and deleting events, playtest sound.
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
const shotOf = async (win, n) => fs.writeFileSync(path.join(OUT, n + '.png'), (await win.webContents.capturePage()).toPNG());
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
  check('the toolbar has Select with its icon, and no Eyedropper (that is in the pixel editor)', await js(w, `!!document.querySelector('[data-tool=select] svg') && !document.querySelector('#topbar [data-tool=pick]')`));
  const S = await js(w, 'MapEditor.ts * App.zoom');
  const at = async (x, y) => js(w, `(() => { const r = MapEditor.canvas.getBoundingClientRect(); return { x: Math.round(r.left + (${x} + .5) * ${S}), y: Math.round(r.top + (${y} + .5) * ${S}) }; })()`);
  const mouse = async (type, p) => { w.webContents.sendInputEvent({ type, x: p.x, y: p.y, button: 'left', clickCount: 1 }); await sleep(60); };
  const click = async p => { await mouse('mouseMove', p); await mouse('mouseDown', p); await mouse('mouseUp', p); await sleep(100); };
  // find a square with a tree on the Obstacles layer
  const tree = await js(w, `(() => { const m = App.map(); for (let i = 0; i < m.width * m.height; i++) if (m.layers[1][i] >= 0 && m.layers[2][i] < 0) return { x: i % m.width, y: Math.floor(i / m.width), t: m.layers[1][i] }; })()`);
  await js(w, `App.setLayer(1, true); 0`);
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
  check('the selection picked the Obstacles layer (the top layer with tiles in the box)', await js(w, 'App.layer') === 1);
  const layerOf = (arr, L) => arr.map(s => s.split('/')[L]);
  check('dragging the selection moves the Obstacles tiles', JSON.stringify(layerOf(moved, 1).filter(v => v !== '-1')) === JSON.stringify(layerOf(area, 1).filter(v => v !== '-1')), { area, moved });
  check('…and leaves the Ground layer where it was', JSON.stringify(layerOf(moved, 0)) === JSON.stringify(layerOf(area, 0)));
  const leftBehind = await js(w, `(() => { const m = App.map(), g = []; for (let y = ${sy}; y < ${sy} + 2; y++) for (let x = ${sx}; x < ${sx} + 2; x++) { if (y >= ${sy + dy} && y < ${sy + dy + 2}) continue; g.push(m.layers.map(L => L[y * m.width + x]).join('/')); } return g; })()`);
  check('where the objects were, the ground still shows', leftBehind.every(s => s.split('/')[1] === '-1' && s.split('/')[0] !== '-1'), leftBehind);
  check('the selection follows the tiles', JSON.stringify(await js(w, 'MapEditor.sel')) === JSON.stringify({ x: sx, y: sy + dy, w: 2, h: 2 }));
  await shot(w, 'T3-moved');
  check('the toolbar label says which layer moves and how', /Moving layer 2 \(Obstacles\): drag inside the box/.test(await js(w, `document.getElementById('tb-layer').textContent`)));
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
  await js(w, `MapEditor.sel = { x: ${sx}, y: ${sy}, w: 2, h: 2 }; MapEditor.moveSelection(0, ${dy}, true); 0`);
  const g0 = await js(w, `App.map().layers[0][${sy + dy} * App.map().width + ${sx}]`), g0b = await js(w, `App.map().layers[0][${sy} * App.map().width + ${sx}]`);
  check('Shift moves every layer, ground too', g0b === -1 && g0 === +area[0].split('/')[0]);
  await js(w, `MapEditor.undo(); App.map().layerInfo[0].locked = true; App.setLayer(0, true); MapEditor.sel = { x: ${sx}, y: ${sy}, w: 2, h: 2 }; MapEditor.moveSelection(0, ${dy}); 0`);
  check('a locked layer is not moved', await js(w, `App.map().layers[0][${sy} * App.map().width + ${sx}]`) === +area[0].split('/')[0]);
  await js(w, `App.map().layerInfo[0].locked = false; App.setLayer(1, true); 0`);
  // Delete clears, Esc lets go
  await js(w, `MapEditor.sel = { x: ${sx}, y: ${sy}, w: 2, h: 2 }; MapEditor.render(); 0`);
  w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Delete' }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Delete' }); await sleep(200);
  check('Delete clears the selected squares on that layer only', await js(w, `App.map().layers[1][${sy} * App.map().width + ${sx}] === -1 && App.map().layers[0][${sy} * App.map().width + ${sx}] !== -1`));
  w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' }); await sleep(200);
  check('Esc lets go of the selection', await js(w, 'MapEditor.sel') === null);
  await js(w, `MapEditor.undo(); 0`);
  // keyboard shortcuts
  w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'S' }); w.webContents.sendInputEvent({ type: 'char', keyCode: 's' }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'S' }); await sleep(150);
  check('S picks the Select tool', await js(w, 'App.tool') === 'select');
  w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'I' }); w.webContents.sendInputEvent({ type: 'char', keyCode: 'i' }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'I' }); await sleep(150);
  check('I no longer switches the map editor to an eyedropper', await js(w, 'App.tool') !== 'pick');
  // ---- rulers ----
  await js(w, `App.setTool('pencil'); MapEditor.render(); 0`); await sleep(150);
  check('rulers are on along the top and left', await js(w, `document.body.classList.contains('rulers') && document.getElementById('ruler-x').width > 100 && document.getElementById('ruler-y').height > 100`));
  const rul = await js(w, `(() => { const rx = document.getElementById('ruler-x'), cr = MapEditor.canvas.getBoundingClientRect(), pr = rx.getBoundingClientRect(); return { canvasLeft: Math.round(cr.left - pr.left), canvasTop: Math.round(cr.top - pr.top), rx: pr.height }; })()`);
  check('the map sits just below and right of the rulers', rul.canvasTop >= 18 && rul.canvasLeft >= 26, rul);
  await mouse('mouseMove', await at(7, 4)); await sleep(150);
  const lit = await js(w, `(() => { const rx = document.getElementById('ruler-x'), g = rx.getContext('2d'), cr = MapEditor.canvas.getBoundingClientRect(), pr = rx.getBoundingClientRect(), S = MapEditor.ts * App.zoom; const d = g.getImageData(Math.round(cr.left - pr.left + 7 * S + 2), 2, 1, 1).data; return [d[0], d[1], d[2]]; })()`);
  check('the column under the mouse is highlighted on the X ruler', lit[0] > 50 && lit[1] > 45, lit);
  await shot(w, 'T5-rulers');
  await js(w, `document.getElementById('chk-rulers').click(); 0`); await sleep(150);
  check('the Rulers tick box hides them', !(await js(w, `document.body.classList.contains('rulers')`)));
  await js(w, `document.getElementById('chk-rulers').click(); 0`); await sleep(150);
  // ---- events move with a selection ----
  const evp = await js(w, `(() => { const m = App.map(), ev = m.events[0]; return { id: ev.id, x: ev.x, y: ev.y }; })()`);
  await js(w, `App.setTool('select'); MapEditor.sel = { x: ${evp.x}, y: ${evp.y}, w: 1, h: 1 }; 0`);
  const free = await js(w, `(() => { const m = App.map(); for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[2,0],[0,2]]) { const x = ${evp.x} + dx, y = ${evp.y} + dy; if (x >= 0 && y >= 0 && x < m.width && y < m.height && !m.events.some(e => e.x === x && e.y === y)) return [dx, dy]; } })()`);
  await js(w, `MapEditor.moveSelection(${free[0]}, ${free[1]}); 0`);
  check('an event inside the selection moves with it', JSON.stringify(await js(w, `(() => { const ev = App.map().events.find(e => e.id === ${JSON.stringify(evp.id)}); return [ev.x, ev.y]; })()`)) === JSON.stringify([evp.x + free[0], evp.y + free[1]]));
  await js(w, `MapEditor.undo(); 0`); await sleep(100);
  check('undo puts the event back', JSON.stringify(await js(w, `(() => { const ev = App.map().events.find(e => e.id === ${JSON.stringify(evp.id)}); return [ev.x, ev.y]; })()`)) === JSON.stringify([evp.x, evp.y]));
  // ---- Events mode: drag and drop an event ----
  await js(w, `App.setMode('event'); 0`); await sleep(100);
  await mouse('mouseMove', await at(evp.x, evp.y)); await sleep(80);
  check('the pointer is a hand over an event', await js(w, 'MapEditor.canvas.style.cursor') === 'grab');
  await mouse('mouseDown', await at(evp.x, evp.y)); await mouse('mouseMove', await at(evp.x + free[0], evp.y + free[1])); await sleep(80);
  await shot(w, 'T6-drag-event');
  await mouse('mouseUp', await at(evp.x + free[0], evp.y + free[1])); await sleep(150);
  check('Events mode: drag and drop moves the event', JSON.stringify(await js(w, `(() => { const ev = App.map().events.find(e => e.id === ${JSON.stringify(evp.id)}); return [ev.x, ev.y]; })()`)) === JSON.stringify([evp.x + free[0], evp.y + free[1]]));
  check('the rulers mark the selected event', await js(w, `App.selectedEventId`) === evp.id);
  await js(w, `App.setMode('map'); 0`);
  // deleting events: Delete key, undo, and Shift+Delete in a selection
  await js(w, `App.setMode('event'); App.selectedEventId = ${JSON.stringify(evp.id)}; document.activeElement && document.activeElement.blur(); 0`);
  w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Delete' }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Delete' }); await sleep(200);
  check('Events mode: Delete deletes the selected event', !(await js(w, `App.map().events.some(e => e.id === ${JSON.stringify(evp.id)})`)));
  await js(w, `MapEditor.undo(); 0`); await sleep(150);
  check('…and Undo brings it back', await js(w, `App.map().events.some(e => e.id === ${JSON.stringify(evp.id)})`));
  await js(w, `App.setMode('map'); App.setTool('select'); const ev = App.map().events.find(e => e.id === ${JSON.stringify(evp.id)}); MapEditor.sel = { x: ev.x, y: ev.y, w: 1, h: 1 }; 0`);
  w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Delete', modifiers: ['shift'] }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Delete', modifiers: ['shift'] }); await sleep(200);
  check('Select: Shift+Delete also deletes events in the box', !(await js(w, `App.map().events.some(e => e.id === ${JSON.stringify(evp.id)})`)));
  await js(w, `MapEditor.undo(); 0`); await sleep(150);
  check('…and Undo brings them back', await js(w, `App.map().events.some(e => e.id === ${JSON.stringify(evp.id)})`));
  // pixel editor icons
  await js(w, `PixelEditor.editTileset(); 0`); await sleep(1200);
  check('the pixel editor’s eyedropper and select tools use the same icons', await js(w, `['picker', 'select'].every(t => !!document.querySelector('.pe-tool[data-tool=' + t + '] svg'))`));
  await shot(w, 'T4-pixel-tools');
  // ---- playtest sound control ----
  await js(w, `document.querySelectorAll('.modal-foot button').forEach(x => { if (/Close|Cancel/.test(x.textContent)) x.click(); }); PixelEditor.S && PixelEditor.S.modal && PixelEditor.S.modal.close('close'); 0`).catch(() => {}); await sleep(500);
  await js(w, `App.playtest(); 0`); await sleep(3000);
  const pw = BrowserWindow.getAllWindows().find(x => x !== w && /Playtest/.test(x.getTitle()));
  check('a playtest window opened', !!pw);
  if (pw) {
    check('the playtest has a 🔊 sound button', await pw.webContents.executeJavaScript(`!!document.getElementById('dbg-snd-btn')`));
    await pw.webContents.executeJavaScript(`document.getElementById('dbg-snd-btn').click(); const r = document.getElementById('dbg-snd-music'); r.value = 25; r.dispatchEvent(new Event('input')); 0`);
    check('the Music slider turns the music down', Math.abs(await pw.webContents.executeJavaScript('GameAudio.bgmLevel()') - (await pw.webContents.executeJavaScript('(GameAudio.settings.bgmVolume ?? 80) / 100')) * .25) < 1e-6);
    await shotOf(pw, 'T7-playtest-sound');
    pw.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'F8' }); pw.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'F8' }); await sleep(200);
    check('F8 mutes everything', await pw.webContents.executeJavaScript('GameAudio.bgmLevel() === 0 && GameAudio.sfxLevel() === 0') && /Music off/.test(await pw.webContents.executeJavaScript(`document.getElementById('dbg-snd-btn').textContent`)));
    check('the setting is remembered for the next playtest', await pw.webContents.executeJavaScript(`JSON.parse(localStorage.getItem('pgm.playtestSound')).music`) === 25);
    await pw.webContents.executeJavaScript(`localStorage.removeItem('pgm.playtestSound'); 0`);
    pw.close(); await sleep(300);
  }
  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
