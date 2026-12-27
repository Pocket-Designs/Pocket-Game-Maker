// Electron test for the editor's Autosave (status bar, File → Autosave Settings…) and the game saving options link.
// Run: xvfb-run -a npx electron --no-sandbox test/autosave-main.js <outDir>
const { app, BrowserWindow, Menu } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('autosave-main.js') ? 'autosave-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-proj-'));
fs.cpSync(path.join(__dirname, '..', 'templates', 'sample'), proj, { recursive: true });
const errors = [];
app.on('browser-window-created', (e, win) => win.webContents.on('console-message', (ev, level, msg, line, src) => { if (ev && ev.message !== undefined) { level = { error: 3, warning: 2 }[ev.level] || 0; msg = ev.message; line = ev.lineNumber; src = ev.sourceId; } if (level >= 2) errors.push(path.basename(src || '') + ':' + line + ' ' + msg); }));
require('../main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const js = (w, c) => w.webContents.executeJavaScript(c, true);
const shot = async (w, n) => fs.writeFileSync(path.join(OUT, n + '.png'), (await w.webContents.capturePage()).toPNG());
const btn = (w, text) => js(w, `(() => { const b = [...document.querySelectorAll('button')].reverse().find(b => b.textContent.trim() === ${JSON.stringify(text)}); if (b) b.click(); return !!b; })()`);
const fails = [];
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (got !== undefined ? '  → ' + JSON.stringify(got) : '')); if (!ok) fails.push(name); };
const mapFile = () => { const d = path.join(proj, 'data', 'maps'); const f = fs.readdirSync(d).sort()[0]; return JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')); };
app.whenReady().then(async () => {
  await sleep(1500);
  const w = BrowserWindow.getAllWindows()[0]; w.setSize(1440, 900);
  check('autosave is on by default, every 15 seconds', await js(w, 'AutoSave.DEFAULTS.on && AutoSave.DEFAULTS.seconds') === 15);
  await js(w, `AutoSave.s.seconds = 5; AutoSave.s.leaving = false; AutoSave.store(); 0`);
  await js(w, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);
  check('status bar shows the autosave setting', /Autosave: every 5 seconds/.test(await js(w, `document.getElementById('st-autosave').textContent`)));
  // paint, then wait for the autosave
  const id = await js(w, 'App.map().id');
  await js(w, `App.selectMap(App.proj.mapInfos[0].id); App.setLayer(0); MapEditor.brush = { x: 2, y: 0, w: 1, h: 1 }; MapEditor.pushUndo(); MapEditor.paintAt(5, 5); 0`);
  check('the change shows as unsaved', await js(w, 'App.dirty') === true);
  const w0 = await js(w, 'App.map().width');
  check('not saved straight away', mapFile().layers[0][5 * w0 + 5] !== 2);
  await sleep(6500);
  check('autosaved a few seconds after the change', await js(w, 'App.dirty') === false && mapFile().layers[0][5 * w0 + 5] === 2);
  check('status bar shows when it last saved', /last saved/.test(await js(w, `document.getElementById('st-autosave').textContent`)));
  await shot(w, 'A1-status-bar');
  // waits while a half-finished window is open
  await js(w, `App.markDirty(); App._suppressDirty = true; 0`); await sleep(6500);
  check('does not save while a window is part-way through a change', await js(w, 'App.dirty') === true);
  await js(w, `App._suppressDirty = false; 0`); await sleep(6500);
  check('saves once that window is closed', await js(w, 'App.dirty') === false);
  // settings window from the status bar
  await js(w, `document.getElementById('st-autosave').click(); 0`); await sleep(500);
  check('clicking the status bar opens the Autosave window', /Autosave/.test(await js(w, `document.querySelector('.modal h2').textContent`)));
  await shot(w, 'A2-autosave-settings');
  await js(w, `(() => { const c = [...document.querySelectorAll('.modal .field')].find(f => /Autosave the project/.test(f.textContent)).querySelector('input'); c.click(); })(); 0`);
  await btn(w, 'Save settings'); await sleep(300);
  check('turning it off is remembered', await js(w, `JSON.parse(localStorage.getItem('pgm.autosave')).on`) === false && /off/.test(await js(w, `document.getElementById('st-autosave').textContent`)));
  await js(w, `MapEditor.pushUndo(); MapEditor.paintAt(6, 6); 0`); await sleep(6500);
  check('with autosave off, changes wait for Save', await js(w, 'App.dirty') === true);
  await js(w, `App.save(); 0`); await sleep(500);
  check('Save still works and clears the unsaved mark', await js(w, 'App.dirty') === false);
  // File menu item + the game saving options link
  const file = Menu.getApplicationMenu().items.find(i => i.label === 'File');
  const item = file.submenu.items.find(i => /Autosave Settings/.test(i.label));
  check('File menu has Autosave Settings…', !!item);
  item.click(); await sleep(500);
  await btn(w, 'Game saving options…'); await sleep(1500);
  check('“Game saving options…” opens Database → Menus & screens', await js(w, 'DB.tab') === 'menus');
  const txt = await js(w, `(() => { const lg = [...document.querySelectorAll('.modal .db-form legend')].find(l => l.textContent === 'Saving'); return lg ? lg.parentNode.textContent : ''; })()`);
  check('the Saving section lists all three ways', /With an action/.test(txt) && /At a specific event/.test(txt) && /Automatically/.test(txt) && /Autosave in the game/.test(txt));
  await shot(w, 'A3-game-saving');
  await btn(w, 'Done'); await sleep(300);
  // save before playtest
  await js(w, `AutoSave.s.on = true; AutoSave.s.seconds = 600; AutoSave.store(); MapEditor.pushUndo(); MapEditor.paintAt(7, 7); 0`);
  await js(w, `AutoSave.beforePlaytest(); 0`); await sleep(800);
  check('saves before a playtest', await js(w, 'App.dirty') === false);
  await js(w, `localStorage.removeItem('pgm.autosave'); 0`); // leave this computer's settings as they were
  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
