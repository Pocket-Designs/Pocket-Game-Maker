// Electron test for the project pixel size (8, 16, 32, 48 or 64 pixels per map square).
// New projects at each size: the built-in art is resized, the tileset's tile size matches, the toolbar badge,
// status bar and Database → System show the size, the pixel editor's presets follow it, and a playtest draws the
// same number of squares (a bigger canvas for bigger pixel sizes). Older projects (no pixel size) stay at 16.
// Run: xvfb-run -a npx electron --no-sandbox test/pixelsize-main.js <outDir>
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('pixelsize-main.js') ? 'pixelsize-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-px-'));
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [parent] }); // "choose a parent folder"
const errors = [];
app.on('browser-window-created', (e, win) => win.webContents.on('console-message', (ev, level, msg) => {
  if (ev && ev.message !== undefined) { level = { error: 3, warning: 2 }[ev.level] || 0; msg = ev.message; }
  if (level >= 3 && !/Autofill/.test(msg)) errors.push(msg);
}));
require('../main.js');
const PX = require('../lib/pixelscale');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const js = (w, c) => w.webContents.executeJavaScript(c, true);
const shot = async (w, n) => fs.writeFileSync(path.join(OUT, n + '.png'), (await w.webContents.capturePage()).toPNG());
const fails = [];
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (got !== undefined ? '  → ' + JSON.stringify(got) : '')); if (!ok) fails.push(name); };
const pngSize = f => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const playWin = ed => BrowserWindow.getAllWindows().find(w => w !== ed);

app.whenReady().then(async () => {
  /* ---------- the resizing itself ---------- */
  const px = (r, g, b, a) => [r, g, b, a];
  const src = Buffer.from([].concat(px(255, 0, 0, 255), px(0, 0, 255, 255), px(0, 0, 0, 255), px(0, 0, 0, 0)));
  const up = PX.scaleBuffer(src, 2, 2, 2);
  check('×2 makes every pixel a 2 × 2 block', up.w === 4 && up.h === 4 && up.buf[0] === 255 && up.buf[4] === 255 && up.buf[16 * 0 + 8] === 0 && up.buf[8 + 2] === 255);
  const down = PX.scaleBuffer(Buffer.from([].concat(px(200, 200, 200, 255), px(0, 0, 0, 255), px(0, 0, 0, 255), px(200, 200, 200, 255))), 2, 2, 0.5);
  check('½ picks the main colour (ties go to the darker one)', down.w === 1 && down.buf[0] === 0 && down.buf[3] === 255);
  const clear = PX.scaleBuffer(Buffer.from([].concat(px(9, 9, 9, 255), px(0, 0, 0, 0), px(0, 0, 0, 0), px(0, 0, 0, 0))), 2, 2, 0.5);
  check('½ stays see-through when most of the block is', clear.buf[3] === 0);
  const up3 = PX.scaleBuffer(src, 2, 2, 3);
  check('×3 (for 48 × 48) makes every pixel a 3 × 3 block', up3.w === 6 && up3.h === 6 && up3.buf[(2 * 6 + 2) * 4] === 255 && up3.buf[(2 * 6 + 3) * 4 + 2] === 255);
  let threw = false; try { PX.scaleBuffer(src, 2, 2, 1.5); } catch (e) { threw = true; }
  check('only whole-number sizes (×2, ×3, ½ …) are allowed, not ×1.5', threw);

  await sleep(1500);
  const w = BrowserWindow.getAllWindows()[0]; w.setSize(1440, 900);

  /* ---------- the New Project window ---------- */
  await js(w, `App.newProjectDialog(); 0`); await sleep(700);
  const choices = await js(w, `[...document.querySelectorAll('.modal .px-choice')].map(b => b.querySelector('b').textContent + (b.classList.contains('sel') ? '*' : ''))`);
  check('New project offers 8, 16, 32, 48 and 64, with 32 picked', JSON.stringify(choices) === JSON.stringify(['8 × 8', '16 × 16', '32 × 32*', '48 × 48', '64 × 64']), choices);
  await shot(w, 'P1-new-project');
  await js(w, `[...document.querySelectorAll('.modal button')].filter(b => b.textContent.trim() === 'Cancel').forEach(b => b.click()); 0`); await sleep(400);
  await js(w, `while (UI.anyModal()) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); 0`).catch(() => {}); await sleep(300);
  check('Cancel closes the New project window', !(await js(w, 'UI.anyModal()')));

  const sizes = {};
  for (const n of [32, 8, 48, 64, 16]) {
    await js(w, `(async () => { const d = await window.api.newProject({ name: 'Px${n}', template: 'sample', includeLibrary: ${n === 32}, pixelSize: ${n} }); await App.loaded(d); })(); 0`);
    await sleep(n === 32 ? 4000 : 2500);
    const dir = path.join(parent, 'Px' + n), k = n / 16;
    const sys = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'system.json'), 'utf8'));
    const ts = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'tilesets.json'), 'utf8'));
    const hero = pngSize(path.join(dir, 'assets', 'characters', 'hero.png'));
    const bed = pngSize(path.join(dir, 'assets', 'decorations', 'bed.png'));
    const orig = pngSize(path.join(__dirname, '..', 'templates', 'sample', 'assets', 'characters', 'hero.png'));
    const origBed = pngSize(path.join(__dirname, '..', 'templates', 'sample', 'assets', 'decorations', 'bed.png'));
    const tsImg = pngSize(path.join(dir, 'assets', ts[0].image));
    const origTs = pngSize(path.join(__dirname, '..', 'templates', 'sample', 'assets', ts[0].image));
    const mon = pngSize(path.join(dir, 'assets', 'monsters', 'blazebear_front.png'));
    const origMon = pngSize(path.join(__dirname, '..', 'templates', 'sample', 'assets', 'monsters', 'blazebear_front.png'));
    sizes[n] = { pixelSize: sys.pixelSize, tileSizes: [...new Set(ts.map(t => t.tileSize))], hero, tsImg };
    check(n + ': system.pixelSize is set', sys.pixelSize === n, sys.pixelSize);
    check(n + ': every tileset uses ' + n + '-pixel tiles', ts.every(t => t.tileSize === n), ts.map(t => t.id + ':' + t.tileSize));
    check(n + ': tileset picture resized ×' + k, tsImg[0] === origTs[0] * k && tsImg[1] === origTs[1] * k, tsImg);
    check(n + ': hero sheet resized ×' + k, hero[0] === orig[0] * k && hero[1] === orig[1] * k, hero);
    check(n + ': furniture resized ×' + k, bed[0] === origBed[0] * k, bed);
    check(n + ': monster pictures keep their size', mon[0] === origMon[0], mon);
    const badge = await js(w, `document.getElementById('px-badge').textContent`);
    check(n + ': toolbar badge shows ' + n + '×' + n + ' px', badge === n + '×' + n + ' px', badge);
    check(n + ': status bar shows the pixel size', (await js(w, `document.getElementById('st-px').textContent`)) === 'Pixel size ' + n + '×' + n);
    check(n + ': the map zoom starts so a square looks the same size', Math.abs((await js(w, 'App.zoom')) - Math.max(0.5, Math.min(4, 32 / n))) < 0.01, await js(w, 'App.zoom'));
    check(n + ': map editor uses ' + n + '-pixel squares', (await js(w, 'MapEditor.ts')) === n);
    const pre = await js(w, `(() => { const p = PixelEditor.PRESETS; const t = p.find(x => x.id === 'tileset16'), c = p.find(x => x.id === 'char16'), d = p.find(x => x.id === 'decor2x1'); return [t.w, t.grid[0], c.w, c.h, d.w, d.h]; })()`);
    check(n + ': pixel editor presets follow the pixel size', JSON.stringify(pre) === JSON.stringify([8 * n, n, 3 * n, 4 * n, 2 * n, n]), pre);
    if (n === 32) {
      if (fs.existsSync(path.join(dir, 'assets', 'tilesets', 'interior.png'))) {
        const lib = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'tilesets.json'), 'utf8'));
        check('32: library tilesets added with the project are resized too', lib.every(t => t.tileSize === 32 && pngSize(path.join(dir, 'assets', t.image))[0] % 32 === 0), lib.map(t => t.id + ':' + t.tileSize));
      }
      await shot(w, 'P2-editor-32');
      await js(w, `DB.open('system'); 0`); await sleep(900);
      const info = await js(w, `(document.querySelector('.modal .px-info') || {}).textContent || ''`);
      check('Database → System shows the pixel size', /32×32 px/.test(info) && /chosen when the project was made/.test(info), info);
      await shot(w, 'P3-database-system');
      await js(w, `document.querySelectorAll('.modal-foot button').forEach(b => { if (/Done|Close/.test(b.textContent)) b.click(); }); 0`); await sleep(300);
      await js(w, `while (UI.anyModal()) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); 0`).catch(() => {}); await sleep(300);
    }
    // playtest: the canvas has k times the screen's pixels but is shown at the screen's size
    await js(w, `App.save && App.save(); 0`); await sleep(600);
    await js(w, `App.playtest(); 0`); await sleep(400);
    await js(w, `(() => { const b = [...document.querySelectorAll('.modal-foot button')].find(b => /anyway/.test(b.textContent)); if (b) b.click(); })(); 0`);
    await sleep(3500);
    const pw = playWin(w);
    if (pw) {
      await js(pw, `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); 0`).catch(() => {});
      await sleep(1500);
      const r = await js(pw, `(() => { const c = document.getElementById('screen'), s = document.getElementById('stage'); return { cw: c.width, ch: c.height, css: c.offsetWidth, stage: s.offsetWidth, px: G.px, sw: G.screen.width, T: G.tileSize }; })()`).catch(e => ({ err: String(e) }));
      check(n + ': playtest canvas is ' + k + '× the screen, shown at screen size', r.cw === r.sw * k && r.css === r.sw && r.px === k, r);
      if (n === 32 || n === 8) await shot(pw, 'P4-playtest-' + n);
      pw.close(); await sleep(800);
    } else check(n + ': playtest window opened', false);
  }

  /* ---------- older projects ---------- */
  const old = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-old-'));
  fs.cpSync(path.join(__dirname, '..', 'templates', 'sample'), old, { recursive: true });
  await js(w, `App.openProject(${JSON.stringify(old)}); 0`); await sleep(1800);
  check('an older project (no pixel size) shows 16×16', (await js(w, `document.getElementById('px-badge').textContent`)) === '16×16 px');
  check('an older project keeps 200% zoom and its 32-pixel presets', (await js(w, 'App.zoom')) === 2 && (await js(w, `PixelEditor.PRESETS.some(p => p.id === 'tileset32')`)));
  check('an older project has no pixelSize written', (await js(w, 'App.proj.system.pixelSize')) === undefined);

  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
