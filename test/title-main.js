// Electron test for the Title & Credits window (top bar button and Scenes menu).
// Run: xvfb-run -a npx electron --no-sandbox test/title-main.js <outDir>
const { app, BrowserWindow, Menu } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('title-main.js') ? 'title-out' : process.argv[process.argv.length - 1]);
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
const title = w => js(w, `[...document.querySelectorAll('.modal h2')].map(h => h.textContent).join(' | ')`);
app.whenReady().then(async () => {
  await sleep(1500);
  const w = BrowserWindow.getAllWindows()[0]; w.setSize(1440, 900);
  await js(w, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);
  // top bar button
  check('top bar has a Title & Credits button', await btn(w, 'Title & Credits', '#topbar button'));
  await sleep(800);
  check('the window opens', /Title screen & credits/.test(await title(w)), await title(w));
  const secs = await js(w, `[...document.querySelectorAll('.modal .title-credits fieldset legend, .modal .title-credits .section-title, .modal .title-credits h3, .modal .title-credits legend')].map(e => e.textContent).join(' | ')`);
  check('it shows the title, credits and licence settings', /Title screen/.test(secs) && /Credits screen/.test(secs) && /Licence screen/.test(secs) && /Credits at the end/.test(secs), secs);
  await shot(w, 'T1-title-credits');
  // editing a setting changes the project
  await js(w, `(() => { const i = [...document.querySelectorAll('.modal .field')].find(f => /Subtitle/.test(f.textContent)).querySelector('input'); i.value = 'A test subtitle'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); })(); 0`); await sleep(200);
  check('editing the subtitle saves into the project', await js(w, 'App.proj.system.titleScreen.subtitle') === 'A test subtitle');
  // "Press any key" redraws the window with its Words field
  await js(w, `(() => { const f = [...document.querySelectorAll('.modal .field')].find(f => /Press any key/.test(f.textContent)); const c = f.querySelector('input[type=checkbox]'); c.click(); })(); 0`); await sleep(300);
  check('ticking “Press any key” shows its Words box', await js(w, `[...document.querySelectorAll('.modal .field')].some(f => /^Words/.test(f.textContent.trim()))`) === !!(await js(w, 'App.proj.system.titleScreen.pressStart')));
  // jump to the ending scenes
  await btn(w, 'Edit the ending & credits roll…'); await sleep(900);
  check('“Edit the ending & credits roll” opens the scenes window', /Scene/i.test(await title(w)) && !/Title screen & credits/.test(await title(w)), await title(w));
  await shot(w, 'T2-ending-scenes');
  await js(w, `document.querySelectorAll('.modal-foot button.primary').forEach(b => b.click()); 0`); await sleep(500);
  await js(w, `while (UI.anyModal()) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); 0`).catch(() => {}); await sleep(300);
  // menu bar item
  const scenes = Menu.getApplicationMenu().items.find(i => i.label === 'Scenes');
  const item = scenes && scenes.submenu.items.find(i => /Title Screen/.test(i.label));
  check('Scenes menu has “Title Screen & Credits…”', !!item && item.accelerator === 'CmdOrCtrl+Shift+T', item && item.label + ' ' + item.accelerator);
  item.click(); await sleep(900);
  check('the menu item opens the window', /Title screen & credits/.test(await title(w)), await title(w));
  await btn(w, 'Open the credits list…'); await sleep(900);
  check('“Open the credits list” opens Database → Credits', await js(w, 'DB.tab') === 'credits' && /Database/.test(await title(w)));
  await btn(w, 'Done', '.modal-foot button'); await sleep(400);
  // Database → Menus & screens still has the same sections
  await js(w, `DB.open('menus'); 0`); await sleep(900);
  const dbSecs = await js(w, `document.querySelector('.modal .db-form').textContent`);
  check('Database → Menus & screens still has the title settings', /Title screen/.test(dbSecs) && /Licence screen/.test(dbSecs) && /In-game menu/.test(dbSecs));
  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
