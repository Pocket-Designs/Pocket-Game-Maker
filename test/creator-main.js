// Electron test for Database → Features and the Character creator.
// Editor: the Features tab (icons, on/off switches), turning the creator on copies its pictures into a project that
// lacks them, the set-up page (colour and picture lists, preview). Playtest: the creator screen (keys and clicks),
// the player drawn with the chosen look, the Open a screen command, and the creator opening when a new game starts.
// Run: xvfb-run -a npx electron --no-sandbox test/creator-main.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('creator-main.js') ? 'creator-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-cc-'));
fs.cpSync(path.join(__dirname, '..', 'templates', 'sample'), proj, { recursive: true });
// an older project: no creator pictures yet
fs.readdirSync(path.join(proj, 'assets', 'characters')).filter(f => f.startsWith('creator-')).forEach(f => fs.unlinkSync(path.join(proj, 'assets', 'characters', f)));
const errors = [];
app.on('browser-window-created', (e, win) => win.webContents.on('console-message', (ev, level, msg) => {
  if (ev && ev.message !== undefined) { level = { error: 3, warning: 2 }[ev.level] || 0; msg = ev.message; }
  if (level >= 3 && !/Autofill/.test(msg)) errors.push(msg);
}));
require('../main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const js = (w, c) => w.webContents.executeJavaScript(c, true);
const shot = async (w, n) => fs.writeFileSync(path.join(OUT, n + '.png'), (await w.webContents.capturePage()).toPNG());
async function key(w, k, times = 1, gap = 160) { for (let i = 0; i < times; i++) { w.webContents.sendInputEvent({ type: 'keyDown', keyCode: k }); await sleep(40); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: k }); await sleep(gap); } }
const fails = [];
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (got !== undefined ? '  → ' + JSON.stringify(got) : '')); if (!ok) fails.push(name); };
const hexOf = a => '#' + a.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');

app.whenReady().then(async () => {
  await sleep(1500);
  const ed = BrowserWindow.getAllWindows()[0]; ed.setSize(1440, 900);
  await js(ed, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);

  /* ---------- Database → Features ---------- */
  await js(ed, `DB.open('features'); 0`); await sleep(900);
  const cards = await js(ed, `[...document.querySelectorAll('.ft-card')].map(c => c.querySelector('.ft-name').textContent + ':' + (c.querySelector('.ft-icon').naturalWidth > 0) + ':' + c.querySelector('.ft-switch input').checked)`);
  check('Features lists every feature, each with an icon', cards.length === 9 && cards[0].startsWith('Character creator:true:false') && cards.every(c => c.includes(':true:')), cards);
  check('Menus & screens is in the tabs and Features comes after it', await js(ed, `DB.TABS.map(t => t[0]).join(',').includes('menus,features')`));
  await shot(ed, 'C1-features');
  await js(ed, `document.querySelector('.ft-card[data-feature=creator] .ft-switch input').click(); 0`); await sleep(2500);
  check('the switch turns the creator on', await js(ed, 'App.proj.system.creator.enabled') === true);
  const copied = fs.readdirSync(path.join(proj, 'assets', 'characters')).filter(f => f.startsWith('creator-'));
  check('turning it on copies the 13 creator pictures into the project', copied.length === 13, copied.length);
  check('the card now shows a summary and the set-up button', /8 skin colours/.test(await js(ed, `document.querySelector('.ft-card[data-feature=creator]').textContent`)));
  await shot(ed, 'C2-creator-on');

  /* ---------- set-up page ---------- */
  await js(ed, `[...document.querySelectorAll('.ft-card button')].find(b => /Set up the character creator/.test(b.textContent)).click(); 0`); await sleep(1200);
  const secs = await js(ed, `[...document.querySelectorAll('.features legend, .features .section-title, .features h3')].map(e => e.textContent).join(' | ')`);
  check('the set-up page has every list', ['Skin colours', 'Hair styles', 'Hair colours', 'Tops', 'Bottoms', 'Clothes colours'].every(s => secs.includes(s)), secs);
  const pv = await js(ed, `(() => { const c = document.querySelector('.cc-ed-preview'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return [c.width, n]; })()`);
  check('the preview shows the player facing four ways', pv[0] > 60 && pv[1] > 200, pv);
  // untick the first skin colour, add a colour
  await js(ed, `document.querySelector('.cc-colours .cc-colour input[type=checkbox]').click(); 0`); await sleep(300);
  check('unticking a skin colour stops offering it', await js(ed, `MF.Creator.offered(App.proj.system.creator.skins).length`) === 7);
  await js(ed, `[...document.querySelectorAll('.features button')].find(b => b.textContent === '+ Add a colour').click(); 0`); await sleep(400);
  check('+ Add a colour adds one', await js(ed, `App.proj.system.creator.skins.length`) === 9);
  await js(ed, `(() => { const c = App.proj.system.creator.skins; c[8].color = '#3355ff'; c[8].name = 'Blue alien'; })(); 0`);
  await js(ed, `document.querySelector('.cc-ed-side button').click(); 0`); await sleep(700);
  await shot(ed, 'C3-creator-setup');
  await js(ed, `document.querySelector('.cc-pieces').scrollIntoView(); 0`); await sleep(300);
  await shot(ed, 'C4-creator-hair');
  await js(ed, `[...document.querySelectorAll('.features button')].find(b => /All features/.test(b.textContent)).click(); 0`); await sleep(500);
  check('← All features goes back to the list', await js(ed, `document.querySelectorAll('.ft-card').length`) === 9);
  await js(ed, `[...document.querySelectorAll('.modal-foot button')].find(b => b.textContent === 'Done').click(); 0`); await sleep(400);
  await js(ed, `App.save(); 0`); await sleep(800);

  /* ---------- playtest ---------- */
  await js(ed, `App.playtest({ mapId: 'map001', x: 6, y: 8, dir: 'down' }); 0`); await sleep(500);
  await js(ed, `(() => { const b = [...document.querySelectorAll('.modal-foot button')].find(b => /anyway/.test(b.textContent)); if (b) b.click(); })(); 0`);
  await sleep(2500);
  const play = BrowserWindow.getAllWindows().find(w => w !== ed);
  check('a new game starts with a look (the first offered choices)', await js(play, `!!G.state.look && G.state.look.skin === App_first_skin()`.replace('App_first_skin()', JSON.stringify('#eec1a0'))), await js(play, 'G.state.look'));
  await js(play, `Menus.open(G, 'creator'); 0`); await sleep(1200);
  check('Open a screen → creator shows the creator', await js(play, `!!document.querySelector('.creator')`));
  const rows = await js(play, `[...document.querySelectorAll('.cc-row')].map(r => (r.querySelector('.wd-slot') || r).textContent)`);
  check('it has a name row, skin, hair, colours, top, bottoms and Done', rows[0] === 'Name' && ['Skin', 'Hair', 'Hair colour', 'Top', 'Top colour', 'Bottoms', 'Bottoms colour', 'Done'].every(s => rows.includes(s)), rows);
  check('it offers the 8 ticked skin colours (7 basic + the new one)', await js(play, `document.querySelectorAll('.cc-row')[1].querySelectorAll('.cc-sw').length`) === 8);
  await shot(play, 'C5-creator-screen');
  // the Name row: Enter opens the name screen; type, Backspace, Enter
  await key(play, 'Return', 1, 600);
  check('Enter on Name opens the name screen', await js(play, `!!document.querySelector('.name-entry')`));
  for (const k of ['M', 'i', 'r', 'a', 'x']) await key(play, k, 1, 120);
  await shot(play, 'C5b-name-screen');
  await key(play, 'Backspace', 1, 200);
  check('typing replaces the starting name (Backspace deletes)', /^[Mm]ira_/.test(await js(play, `document.querySelector('.ne-field').textContent`)), await js(play, `document.querySelector('.ne-field').textContent`));
  await key(play, 'Return', 1, 600);
  check('Enter sets the player name', /^[Mm]ira$/.test(await js(play, 'G.state.playerName')), await js(play, 'G.state.playerName'));
  check('the name screen closes and the creator shows the name', await js(play, `!document.querySelector('.name-entry') && /ira/.test(document.querySelector('.cc-row').textContent)`));
  // clicking letters on the name screen
  await js(play, `document.querySelector('.cc-row').click(); 0`); await sleep(500);
  await js(play, `(() => { const k = t => [...document.querySelectorAll('.ne-key')].find(e => e.textContent === t).click(); k('⌫'); k('H'); k('OK'); })(); 0`); await sleep(500);
  check('clicking letters and OK works too', /^[Mm]irH$/.test(await js(play, 'G.state.playerName')), await js(play, 'G.state.playerName'));
  await key(play, 'Down', 1);
  // keys: skin → left once (wraps to the new blue colour), down to hair → right (Long), down to hair colour → right
  await key(play, 'Left', 1); await key(play, 'Down', 1); await key(play, 'Right', 1); await key(play, 'Down', 1); await key(play, 'Right', 2);
  await key(play, 'Down', 2); await key(play, 'Right', 1); // top colour
  const look = await js(play, 'G.state.look');
  check('← on Skin picks the last colour', look.skin === '#3355ff', look.skin);
  check('→ on Hair picks the next style', /hair-long/.test(look.hair), look.hair);
  check('→ on Hair colour changes it', look.hairColour === '#7a4b2e', look.hairColour);
  check('→ on Top colour changes it', look.topColour === '#3b7dd8', look.topColour);
  // click a swatch
  await js(play, `document.querySelectorAll('.cc-row')[7].querySelectorAll('.cc-sw')[2].click(); 0`); await sleep(300);
  check('clicking a swatch picks that colour', await js(play, 'G.state.look.bottomColour') === '#4aa05a');
  await sleep(500);
  await shot(play, 'C6-creator-changed');
  await key(play, 'Escape', 1, 600);
  check('Esc closes the creator', await js(play, `!document.querySelector('.creator')`));
  await sleep(600);
  // the player on the map is drawn from the look: the face pixel is the chosen skin colour
  const face = await js(play, `(() => { const s = Home.playerSheet(G); if (!s) return null; const fw = s.width / 3; const d = s.getContext('2d').getImageData(fw + Math.round(fw * 5 / 16), Math.round(fw * 7 / 16), 1, 1).data; return [...d]; })()`);
  check('the player is drawn with the chosen skin colour', face && hexOf(face) === '#3355ff', face && hexOf(face));
  await shot(play, 'C7-on-the-map');
  // a new game opens the creator (after the new-game scenes)
  await js(play, `G.startNewGame(); 0`);
  let opened = false;
  for (let i = 0; i < 40 && !opened; i++) { await sleep(400); opened = await js(play, `!!document.querySelector('.creator')`); if (!opened && i % 3 === 2) await key(play, 'X', 1, 100); }
  check('the creator opens when a new game starts', opened);
  await key(play, 'Escape', 1, 400);
  // with "Open when a new game starts" off it doesn't
  await js(play, `G.cfg.creator.atStart = false; G.startNewGame(); 0`);
  let again = false;
  for (let i = 0; i < 25; i++) { await sleep(400); if (await js(play, `!!document.querySelector('.creator')`)) { again = true; break; } if (i % 3 === 2) await key(play, 'X', 1, 100); }
  check('with that option off, a new game skips it', !again);
  play.close(); await sleep(600);

  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
