// Electron test for the pixel editor's colour picker (saturation/brightness square, hue and opacity bars, RGB / hex / opacity boxes).
// Run: xvfb-run -a npx electron --no-sandbox test/colourpicker-main.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('colourpicker-main.js') ? 'colourpicker-out' : process.argv[process.argv.length - 1]);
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
  await js(w, `PixelEditor.newPicture('characters'); 0`); await sleep(500);
  await js(w, `(() => { const s = document.querySelector('.modal .field input[type=text]'); s.value = 'cp-test'; s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); [...document.querySelectorAll('.modal-foot button')].reverse().find(b => /Create|Start|OK/.test(b.textContent)).click(); })(); 0`);
  await sleep(1200);
  check('the colour picker is in the Colour panel', await js(w, `!!document.querySelector('.pe-cp .pe-cp-sv') && document.querySelectorAll('.pe-cp .pe-cp-bar').length === 2`));
  const color = () => js(w, `PixelEditor.S.color.join(',')`);
  // real mouse drags on the canvases
  const box = sel => js(w, `(() => { const r = document.querySelectorAll(${JSON.stringify(sel)})[0].getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; })()`);
  const boxN = (sel, n) => js(w, `(() => { const r = document.querySelectorAll(${JSON.stringify(sel)})[${n}].getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; })()`);
  const click = async (x, y) => { x = Math.round(x); y = Math.round(y); w.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 }); await sleep(40); w.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 }); await sleep(120); };
  // hue to green (1/3 of the way), then the top-right corner of the square = pure green
  const hue = await boxN('.pe-cp-bar', 0);
  await click(hue.l + hue.w / 3, hue.t + hue.h / 2);
  const sv = await box('.pe-cp-sv');
  await click(sv.l + sv.w - 1, sv.t + 1);
  let c = (await color()).split(',').map(Number);
  check('hue bar + square pick a bright green', c[1] > 230 && c[0] < 30 && c[2] < 40, c);
  // bottom-left of the square = black
  await click(sv.l + 1, sv.t + sv.h - 1);
  c = (await color()).split(',').map(Number);
  check('bottom of the square is black', c[0] < 10 && c[1] < 10 && c[2] < 10, c);
  // opacity bar half way
  const al = await boxN('.pe-cp-bar', 1);
  await click(al.l + al.w / 2, al.t + al.h / 2);
  c = (await color()).split(',').map(Number);
  check('opacity bar sets the opacity', c[3] > 110 && c[3] < 145, c);
  // hex box
  await js(w, `(() => { const i = document.querySelector('.pe-cp .pe-hex'); i.value = '#4a7f3b'; i.dispatchEvent(new Event('change')); })(); 0`); await sleep(100);
  check('hex box sets the colour (opacity kept)', (await color()).startsWith('74,127,59,'));
  check('RGB boxes follow', await js(w, `[...document.querySelectorAll('.pe-cp-num')].slice(0, 3).map(i => i.value).join(',')`) === '74,127,59');
  // R box
  await js(w, `(() => { const i = document.querySelectorAll('.pe-cp-num')[0]; i.value = '200'; i.dispatchEvent(new Event('change')); })(); 0`); await sleep(100);
  check('R box changes red', (await color()).startsWith('200,127,59'));
  check('hex follows', await js(w, `document.querySelector('.pe-cp .pe-hex').value`) === '#c87f3b');
  // A % box
  await js(w, `(() => { const i = document.querySelectorAll('.pe-cp-num')[3]; i.value = '100'; i.dispatchEvent(new Event('change')); })(); 0`); await sleep(100);
  check('A % box sets full opacity', (await color()).endsWith(',255'));
  // a palette swatch moves the picker
  await js(w, `document.querySelectorAll('.pe-sw')[8].click(); 0`); await sleep(100);
  const sw = await js(w, `[PixelEditor.S.color.join(','), document.querySelector('.pe-cp .pe-hex').value, Math.round(PixelEditor.S.hsv[0])]`);
  check('picking a palette colour updates the picker', sw[1] === '#' + sw[0].split(',').slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join(''), sw);
  // draw with the picked colour
  await js(w, `(() => { const i = document.querySelector('.pe-cp .pe-hex'); i.value = '#123456'; i.dispatchEvent(new Event('change')); })(); 0`); await sleep(100);
  const pt = await js(w, `(() => { const S = PixelEditor.S, r = S.view.getBoundingClientRect(); return { x: Math.round(r.left + S.ox + 5.5 * S.zoom), y: Math.round(r.top + S.oy + 5.5 * S.zoom) }; })()`);
  await click(pt.x, pt.y);
  check('the pencil paints with the picked colour', await js(w, `Array.from(PixelEditor.S.layers[PixelEditor.S.active].canvas.getContext('2d').getImageData(5, 5, 1, 1).data).join(',')`) === '18,52,86,255');
  // From picture button → eyedropper tool, which feeds the picker
  await js(w, `[...document.querySelectorAll('.pe-cp button')].find(b => /From picture/.test(b.textContent)).click(); 0`); await sleep(100);
  check('“From picture” switches to the eyedropper', await js(w, `PixelEditor.S.tool`) === 'picker');
  await js(w, `document.querySelectorAll('.pe-sw')[3].click(); 0`); await sleep(100);
  await js(w, `PixelEditor.setTool('picker'); 0`);
  await click(pt.x, pt.y);
  check('the eyedropper puts the picture\'s colour in the picker', await js(w, `document.querySelector('.pe-cp .pe-hex').value`) === '#123456');
  // greys keep their hue
  await js(w, `(() => { const i = document.querySelector('.pe-cp .pe-hex'); i.value = '#ff0000'; i.dispatchEvent(new Event('change')); })(); 0`); await sleep(50);
  await js(w, `(() => { const i = document.querySelector('.pe-cp .pe-hex'); i.value = '#808080'; i.dispatchEvent(new Event('change')); })(); 0`); await sleep(50);
  check('a grey keeps the hue it came from', Math.round(await js(w, 'PixelEditor.S.hsv[0]')) === 0);
  await js(w, `(() => { const i = document.querySelector('.pe-cp .pe-hex'); i.value = '#3b6ea5'; i.dispatchEvent(new Event('change')); })(); 0`); await sleep(150);
  await shot(w, 'C1-colour-picker');
  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
