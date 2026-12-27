// Electron test for the Help window: ? Help button, Help → User Guide & Tips… (F1), Tips and the User Guide.
// Run: xvfb-run -a npx electron --no-sandbox test/help-main.js <outDir>
const { app, BrowserWindow, Menu } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('help-main.js') ? 'help-out' : process.argv[process.argv.length - 1]);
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
app.whenReady().then(async () => {
  await sleep(1500);
  const w = BrowserWindow.getAllWindows()[0]; w.setSize(1440, 900);
  // works before a project is open too
  check('top bar has a ? Help button', await btn(w, '? Help', '#topbar button'));
  await sleep(600);
  check('Help opens on the Tips tab', await js(w, `document.querySelectorAll('.modal .help-card').length`) >= 4);
  await shot(w, 'H1-tips');
  await btn(w, '📖 User Guide'); await sleep(1200);
  const info = await js(w, `({ toc: document.querySelectorAll('.guide-toc div').length, h2: document.querySelectorAll('.guide-content h2').length, imgs: document.querySelectorAll('.guide-content img').length, tables: document.querySelectorAll('.guide-content table').length })`);
  check('the User Guide is shown with contents, pictures and tables', info.toc > 40 && info.h2 >= 8 && info.imgs >= 25 && info.tables >= 10, info);
  await sleep(800);
  const loaded = await js(w, `[...document.querySelectorAll('.guide-content img')].slice(0, 6).every(i => i.complete && i.naturalWidth > 0)`);
  check('the guide\'s pictures load', loaded, await js(w, `[...document.querySelectorAll('.guide-content img')].slice(0, 3).map(i => i.src + ' ' + i.complete + ' ' + i.naturalWidth)`));
  // contents jump
  await js(w, `[...document.querySelectorAll('.guide-toc div')].find(d => /Database/.test(d.textContent)).click(); 0`); await sleep(300);
  check('clicking the contents scrolls the guide', await js(w, `document.querySelector('.guide-content').scrollTop`) > 500);
  // search
  await js(w, `(() => { const s = document.querySelector('.guide-search'); s.value = 'autosave'; s.dispatchEvent(new Event('input')); })(); 0`); await sleep(300);
  const found = await js(w, `document.querySelectorAll('mark.guide-hit').length`);
  check('search finds words in the guide', found >= 3, found);
  check('search says how many it found', /found/.test(await js(w, `document.querySelector('.guide-results').textContent`)));
  await shot(w, 'H2-guide-search');
  await js(w, `(() => { const s = document.querySelector('.guide-search'); s.value = ''; s.dispatchEvent(new Event('input')); document.querySelector('.guide-content').scrollTop = 0; })(); 0`); await sleep(300);
  await shot(w, 'H3-guide');
  await btn(w, 'Close', '.modal-foot button'); await sleep(300);
  // menu item with F1
  const help = Menu.getApplicationMenu().items.find(i => i.label === 'Help');
  const item = help.submenu.items.find(i => /User Guide/.test(i.label));
  check('Help menu has User Guide & Tips… on F1', !!item && item.accelerator === 'F1');
  await js(w, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);
  item.click(); await sleep(800);
  check('the menu item opens the Help window', await js(w, `!!document.querySelector('.modal .help-win')`));
  await btn(w, 'Close', '.modal-foot button'); await sleep(300);
  // inspector tips link
  check('the inspector Tips has a button to the rest', await btn(w, 'All tips & the User Guide…'));
  await sleep(500);
  check('…which opens the Tips', await js(w, `document.querySelectorAll('.modal .help-card').length`) >= 4);
  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
