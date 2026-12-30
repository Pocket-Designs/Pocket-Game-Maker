// Electron test for Mining: Database → Features (turning it on, the starter set), Database → Rocks, Items (Used for,
// pickaxe strength), the Mining rock quick event, and in a playtest: no pickaxe, too hard, several swings, drops,
// the rock disappearing and coming back, crafting-only resources not sold in shops.
// Run: xvfb-run -a npx electron --no-sandbox test/mine-main.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('mine-main.js') ? 'mine-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-mine-'));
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

app.whenReady().then(async () => {
  await sleep(1500);
  const ed = BrowserWindow.getAllWindows()[0]; ed.setSize(1440, 900);
  await js(ed, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);

  /* ---------- editor ---------- */
  await js(ed, `DB.open('rocks'); 0`); await sleep(700);
  check('Rocks says to turn Mining on first', /Turn Mining on/.test(await js(ed, `document.querySelector('.db-form').textContent`)));
  await js(ed, `DB.tab = 'features'; DB.draw(); 0`); await sleep(600);
  check('Features has a Mining card with its icon', await js(ed, `(() => { const c = document.querySelector('.ft-card[data-feature=mining]'); return !!c && c.querySelector('.ft-icon').naturalWidth > 0; })()`));
  await js(ed, `document.querySelector('.ft-card[data-feature=mining] .ft-switch input').click(); 0`); await sleep(900);
  check('the switch turns Mining on', await js(ed, 'App.proj.system.mining.enabled') === true);
  await js(ed, `[...document.querySelectorAll('.ft-card button')].find(b => /starter mining set/.test(b.textContent)).click(); 0`); await sleep(2500);
  const got = await js(ed, `(() => { const P = App.proj, M = P.system.mining; return { rocks: M.rocks.map(r => r.id), pick: P.items.filter(i => i.farmTool === 'pickaxe').length, res: P.items.filter(i => i.kind === 'material').map(i => i.name + ':' + i.use), evo: M.rocks[2].drops.map(d => (P.items.find(i => i.id === d.item) || {}).kind) }; })()`);
  check('the starter set adds a pickaxe, 4 resources and 3 rocks', got.pick === 1 && got.rocks.join() === 'stone_rock,iron_rock,crystal_rock' && got.res.join() === 'Stone:craft,Copper Ore:both,Iron Ore:both,Crystal:sell', got);
  check('the Crystal Rock sometimes gives an evolution item', got.evo.includes('evolution'), got.evo);
  check('the rock sprites and the pickaxe icon are copied in', ['rock-stone.png', 'rock-iron.png', 'rock-crystal.png'].every(f => fs.existsSync(path.join(proj, 'assets', 'characters', f))) && fs.existsSync(path.join(proj, 'assets', 'pictures', 'tool-pickaxe.png')));
  await js(ed, `[...document.querySelectorAll('.ft-card button')].find(b => /starter mining set/.test(b.textContent)).click(); 0`); await sleep(1200);
  check('adding it twice doesn\'t make copies', await js(ed, 'App.proj.system.mining.rocks.length') === 3 && await js(ed, `App.proj.items.filter(i => i.farmTool === 'pickaxe').length`) === 1);
  await shot(ed, 'M1-features-mining');
  await js(ed, `DB.tab = 'rocks'; DB.sel.rocks = 'iron_rock'; DB.draw(); 0`); await sleep(900);
  const form = await js(ed, `document.querySelector('.db-form').textContent`);
  check('Rocks shows hardness, swings, coming back and what it gives', /Hardness/.test(form) && /Swings to break it/.test(form) && /Comes back after/.test(form) && /What it gives/.test(form), form.slice(0, 80));
  await shot(ed, 'M2-rocks-tab');
  await js(ed, `DB.tab = 'items'; DB.sel.items = App.proj.items.find(i => i.name === 'Crystal').id; DB.draw(); 0`); await sleep(700);
  check('Items: a material has Used for', /Used for/.test(await js(ed, `document.querySelector('.db-form').textContent`)));
  await shot(ed, 'M3-item-used-for');
  await js(ed, `DB.sel.items = App.proj.items.find(i => i.farmTool === 'pickaxe').id; DB.draw(); 0`); await sleep(600);
  check('Items: the pickaxe has a strength', /Strength/.test(await js(ed, `document.querySelector('.db-form').textContent`)));
  await js(ed, `[...document.querySelectorAll('.modal-foot button')].find(b => b.textContent === 'Done').click(); 0`); await sleep(500);
  // Mining rock quick events: a stone rock and a hard rock (hardness 2)
  await js(ed, `App.selectMap('map001'); App.setMode('events'); App.proj.system.mining.rocks.push({ id: 'hard_rock', name: 'Hard Rock', sprite: 'characters/rock-iron.png', hardness: 2, hits: 1, respawn: 0, drops: [] }); 0`); await sleep(500);
  check('Quick events include Mining rock', /Mining rock/.test(await js(ed, `QuickEvent.menuItems(3, 3).map(m => m.label).join(' | ')`)));
  await js(ed, `QuickEvent.open('rock', 4, 12); 0`); await sleep(1200);
  await js(ed, `(() => { const s = [...document.querySelectorAll('.modal select')].find(s => [...s.options].some(o => o.value === 'iron_rock')); s.value = 'iron_rock'; s.dispatchEvent(new Event('change')); })(); 0`); await sleep(500);
  await shot(ed, 'M4-rock-quick-event');
  await js(ed, `[...document.querySelectorAll('.modal-foot button')].find(b => b.textContent === 'Create').click(); 0`); await sleep(800);
  await js(ed, `QuickEvent.open('rock', 13, 12); 0`); await sleep(1000);
  await js(ed, `(() => { const s = [...document.querySelectorAll('.modal select')].find(s => [...s.options].some(o => o.value === 'hard_rock')); s.value = 'hard_rock'; s.dispatchEvent(new Event('change')); })(); 0`); await sleep(400);
  await js(ed, `[...document.querySelectorAll('.modal-foot button')].find(b => b.textContent === 'Create').click(); 0`); await sleep(800);
  const evs = await js(ed, `App.proj.maps.map001.events.filter(e => e.quick && e.quick.type === 'rock').map(e => e.pages[0].commands[0].rock + ':' + e.pages[0].sprite)`);
  check('the quick events make rocks with their sprites', evs.join() === 'iron_rock:characters/rock-iron.png,hard_rock:characters/rock-iron.png', evs);
  await js(ed, `App.save(); 0`); await sleep(1000);

  /* ---------- playtest ---------- */
  await js(ed, `App.playtest({ mapId: 'map001', x: 4, y: 13, dir: 'up' }); 0`); await sleep(500);
  await js(ed, `(() => { const b = [...document.querySelectorAll('.modal-foot button')].find(b => /anyway/.test(b.textContent)); if (b) b.click(); })(); 0`);
  await sleep(2500);
  const play = BrowserWindow.getAllWindows().find(w => w !== ed);
  const ids = await js(play, `(() => { const o = {}; G.db.raw.items.forEach(i => { o[i.name] = i.id; }); return o; })()`);
  await key(play, 'Z', 1, 700);
  check('no pickaxe: a message says a pickaxe could break it', /A pickaxe could break it/.test(await uiText(play)));
  await key(play, 'Z', 1, 500);
  await js(play, `G.state.bag[${JSON.stringify(ids.Pickaxe)}] = 1; 0`);
  await key(play, 'Z', 1, 600);
  check('the iron rock needs 2 swings: the first cracks it', /Crack! \(1 \/ 2\)/.test(await uiText(play)) && await js(play, `!G.state.mined || !Object.keys(G.state.mined).length`));
  await sleep(1200);
  await key(play, 'Z', 1, 800);
  const bag = await js(play, `({ iron: G.state.bag[${JSON.stringify(ids['Iron Ore'])}] || 0, stone: G.state.bag[${JSON.stringify(ids.Stone)}] || 0 })`);
  check('the second swing breaks it and gives Iron Ore and Stone', bag.iron >= 1 && bag.stone >= 1 && /got/.test(await uiText(play)), bag);
  await shot(play, 'M5-mined');
  await key(play, 'Z', 1, 500);
  check('the broken rock disappears', await js(play, `G.evs.filter(e => e.data.quick && e.data.quick.type === 'rock' && e.x === 4).every(e => e.page < 0)`));
  // time passes: it comes back after 20 minutes of play
  await js(play, `G.state.playTime += 20 * 60 + 1; Mine.tick(G); 0`); await sleep(300);
  check('it comes back after its time', await js(play, `G.evs.filter(e => e.data.quick && e.data.quick.type === 'rock' && e.x === 4).every(e => e.page >= 0)`));
  // the hard rock
  await js(play, `(() => { const p = G.player; p.x = p.px = 13; p.y = p.py = 13; p.dir = 'up'; })(); 0`); await sleep(200);
  await key(play, 'Z', 1, 700);
  check('a hard rock is too hard for the basic pickaxe', /too hard for your pickaxe/.test(await uiText(play)), await js(play, `JSON.stringify({ ev: G.evs.filter(e => e.x === 6).map(e => [e.x, e.y, e.page]), p: [G.player.x, G.player.y, G.player.dir, G.busy, G.player.moving], t: document.getElementById('ui').textContent.slice(-80) })`));
  await key(play, 'Z', 1, 500);
  // shops won't buy crafting-only Stone, but buy Iron Ore
  await js(play, `G.exec({ cmd: 'shop', goods: [], sell: true, sellRate: 50 }, { data: { id: 0, name: 'Shop' } }); 0`); await sleep(900);
  await key(play, 'Down', 1); await key(play, 'Z', 1, 800);
  const sellList = await js(play, `[...document.querySelectorAll('.win.menu .opt')].map(o => o.querySelector('span').textContent)`);
  check('the shop buys Iron Ore but not crafting-only Stone', sellList.some(t => /^Iron Ore/.test(t)) && !sellList.some(t => /^Stone/.test(t)), sellList);
  await shot(play, 'M6-shop-sell');
  play.close(); await sleep(600);

  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
