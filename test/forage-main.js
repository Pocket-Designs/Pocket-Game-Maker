// Electron test for Foraging: Database → Features (turning it on, the starter set), Database → Foraging, the Foraging
// spot quick event, and in a playtest: picking a berry bush (its picked picture, nothing left, growing back),
// a mushroom patch disappearing, and seasons (with Farming on).
// Run: xvfb-run -a npx electron --no-sandbox test/forage-main.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('forage-main.js') ? 'forage-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-forage-'));
fs.cpSync(path.join(__dirname, '..', 'templates', 'sample'), proj, { recursive: true });
const errors = [];
app.on('browser-window-created', (e, win) => win.webContents.on('console-message', (ev, level, msg) => {
  if (ev && ev.message !== undefined) { level = { error: 3, warning: 2 }[ev.level] || 0; msg = ev.message; }
  if (level >= 3 && !/Autofill/.test(msg)) errors.push(msg);
}));
require('../main.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const js = (w, c) => w.webContents.executeJavaScript(c, true);
const shot = async (w, n) => fs.writeFileSync(path.join(OUT, n + '.png'), (await w.webContents.capturePage()).toPNG());
async function key(w, k, times = 1, gap = 300) { for (let i = 0; i < times; i++) { w.webContents.sendInputEvent({ type: 'keyDown', keyCode: k }); await sleep(40); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: k }); await sleep(gap); } }
const fails = [];
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (got !== undefined ? '  → ' + JSON.stringify(got) : '')); if (!ok) fails.push(name); };
const uiText = w => js(w, `document.getElementById('ui').textContent`);
const place = (ed, x, y, spot) => js(ed, `(async () => { QuickEvent.open('forage', ${x}, ${y}); await new Promise(r => setTimeout(r, 900));
  const s = [...document.querySelectorAll('.modal select')].find(s => [...s.options].some(o => o.value === '${spot}')); s.value = '${spot}'; s.dispatchEvent(new Event('change'));
  await new Promise(r => setTimeout(r, 300)); [...document.querySelectorAll('.modal-foot button')].find(b => b.textContent === 'Create').click(); return 1; })()`);

app.whenReady().then(async () => {
  await sleep(1500);
  const ed = BrowserWindow.getAllWindows()[0]; ed.setSize(1440, 900);
  await js(ed, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);

  /* ---------- editor ---------- */
  await js(ed, `DB.open('foraging'); 0`); await sleep(700);
  check('Foraging tab says to turn Foraging on first', /Turn Foraging on/.test(await js(ed, `document.querySelector('.db-form').textContent`)));
  await js(ed, `DB.tab = 'features'; DB.draw(); 0`); await sleep(600);
  check('Features has a Foraging card with its icon', await js(ed, `(() => { const c = document.querySelector('.ft-card[data-feature=foraging]'); return !!c && c.querySelector('.ft-icon').naturalWidth > 0; })()`));
  await js(ed, `document.querySelector('.ft-card[data-feature=foraging] .ft-switch input').click(); 0`); await sleep(900);
  check('the switch turns Foraging on', await js(ed, 'App.proj.system.foraging.enabled') === true);
  await js(ed, `[...document.querySelectorAll('.ft-card button')].find(b => /starter foraging set/.test(b.textContent)).click(); 0`); await sleep(2500);
  const got = await js(ed, `(() => { const P = App.proj, F = P.system.foraging; return { spots: F.spots.map(s => s.id), items: P.items.filter(i => i.kind === 'material').map(i => i.name), evo: F.spots[1].drops.map(d => (P.items.find(i => i.id === d.item) || {}).kind) }; })()`);
  check('the starter set adds 5 items and 3 spots', got.spots.join() === 'berry_bush,mushroom_patch,wild_herbs' && got.items.length === 5, got);
  check('the Mushroom Patch can give an evolution item', got.evo.includes('evolution'), got.evo);
  check('the spot sprites are copied in', ['forage-berry-bush.png', 'forage-bush-empty.png', 'forage-mushrooms.png', 'forage-herbs.png'].every(f => fs.existsSync(path.join(proj, 'assets', 'characters', f))));
  await js(ed, `[...document.querySelectorAll('.ft-card button')].find(b => /starter foraging set/.test(b.textContent)).click(); 0`); await sleep(1200);
  check('adding it twice doesn\'t make copies', await js(ed, 'App.proj.system.foraging.spots.length') === 3);
  await shot(ed, 'G1-features-foraging');
  await js(ed, `DB.tab = 'foraging'; DB.sel.foraging = 'berry_bush'; DB.draw(); 0`); await sleep(900);
  const form = await js(ed, `document.querySelector('.db-form').textContent`);
  check('Foraging shows picked picture, growing back, seasons and what it gives', /When picked/.test(form) && /Grows back after/.test(form) && /Seasons/.test(form) && /What it gives/.test(form), form.slice(0, 80));
  await shot(ed, 'G2-foraging-tab');
  await js(ed, `[...document.querySelectorAll('.modal-foot button')].find(b => b.textContent === 'Done').click(); 0`); await sleep(500);
  await js(ed, `App.selectMap('map001'); App.setMode('events'); 0`); await sleep(500);
  check('Quick events include Foraging spot', /Foraging spot/.test(await js(ed, `QuickEvent.menuItems(3, 3).map(m => m.label).join(' | ')`)));
  await place(ed, 4, 12, 'berry_bush'); await sleep(900);
  await place(ed, 13, 12, 'mushroom_patch'); await sleep(900);
  const evs = await js(ed, `App.proj.maps.map001.events.filter(e => e.quick && e.quick.type === 'forage').map(e => e.pages[0].commands[0].spot + ':' + e.pages[0].sprite)`);
  check('the quick events make spots with their sprites', evs.join() === 'berry_bush:characters/forage-berry-bush.png,mushroom_patch:characters/forage-mushrooms.png', evs);
  await js(ed, `App.save(); 0`); await sleep(1000);

  /* ---------- playtest ---------- */
  await js(ed, `App.playtest({ mapId: 'map001', x: 4, y: 13, dir: 'up' }); 0`); await sleep(500);
  await js(ed, `(() => { const b = [...document.querySelectorAll('.modal-foot button')].find(b => /anyway/.test(b.textContent)); if (b) b.click(); })(); 0`);
  await sleep(2500);
  const play = BrowserWindow.getAllWindows().find(w => w !== ed);
  const ids = await js(play, `(() => { const o = {}; G.db.raw.items.forEach(i => { o[i.name] = i.id; }); return o; })()`);
  await shot(play, 'G3-bush-full');
  await key(play, 'Z', 1, 800);
  check('picking the bush gives 2–3 Red Berries', (await js(play, `G.state.bag[${JSON.stringify(ids['Red Berry'])}] || 0`)) >= 2 && /found/.test(await uiText(play)));
  await shot(play, 'G4-picked');
  await key(play, 'Z', 1, 500);
  const bushEv = `G.evs.find(e => e.data.quick && e.data.quick.spot === 'berry_bush')`;
  check('the picked bush stays, showing its picked picture', await js(play, `(() => { const e = ${bushEv}; return e.page >= 0 && G.charList(0, 0).find(c => c.c === e).sprite === 'characters/forage-bush-empty.png'; })()`));
  await key(play, 'Z', 1, 700);
  check('picking it again: nothing left', /nothing left to pick/.test(await uiText(play)));
  await key(play, 'Z', 1, 500);
  await js(play, `G.state.playTime += 15 * 60 + 1; Forage.tick(G); 0`); await sleep(300);
  check('it grows back after its time', await js(play, `(() => { const e = ${bushEv}; return G.charList(0, 0).find(c => c.c === e).sprite === 'characters/forage-berry-bush.png'; })()`));
  // the mushroom patch disappears once picked
  await js(play, `(() => { const p = G.player; p.x = p.px = 13; p.y = p.py = 13; p.dir = 'up'; })(); 0`); await sleep(200);
  await key(play, 'Z', 1, 800);
  check('the mushrooms are picked', (await js(play, `G.state.bag[${JSON.stringify(ids['Brown Mushroom'])}] || 0`)) >= 1);
  await key(play, 'Z', 1, 500);
  check('and the patch disappears until it grows back', await js(play, `G.evs.find(e => e.data.quick && e.data.quick.spot === 'mushroom_patch').page < 0`));
  // seasons: with Farming on, the berry bush (spring and summer) gives nothing in winter
  await js(play, `G.cfg.farming.enabled = true; G.cfg.farming.seasonDays = 1; Farm.st(G).day = 4; G.state.playTime += 999 * 60; G.state.foraged = {}; G.refreshPages(); const p = G.player; p.x = p.px = 4; p.y = p.py = 13; p.dir = 'up'; 0`); await sleep(300);
  check('out of season the bush shows as picked', await js(play, `(() => { const e = ${bushEv}; return G.charList(0, 0).find(c => c.c === e).sprite === 'characters/forage-bush-empty.png'; })()`));
  await key(play, 'Z', 1, 700);
  check('and says nothing grows there in Winter', /Nothing grows here in Winter/.test(await uiText(play)));
  await shot(play, 'G5-winter');
  play.close(); await sleep(600);

  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
