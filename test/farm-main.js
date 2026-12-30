// Electron test for Farming: Database → Features (turning it on, the starter set), Database → Plants, Items,
// the map checkbox, and in a playtest: holding tools from the bag, digging, planting, watering, the days passing,
// growth pictures, harvesting, plants dying, seasons, and the Next day event command.
// Run: xvfb-run -a npx electron --no-sandbox test/farm-main.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('farm-main.js') ? 'farm-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-farm-'));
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
async function key(w, k, times = 1, gap = 200) { for (let i = 0; i < times; i++) { w.webContents.sendInputEvent({ type: 'keyDown', keyCode: k }); await sleep(40); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: k }); await sleep(gap); } }
const fails = [];
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (got !== undefined ? '  → ' + JSON.stringify(got) : '')); if (!ok) fails.push(name); };

app.whenReady().then(async () => {
  await sleep(1500);
  const ed = BrowserWindow.getAllWindows()[0]; ed.setSize(1440, 900);
  await js(ed, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);

  /* ---------- editor ---------- */
  await js(ed, `DB.open('plants'); 0`); await sleep(700);
  check('Plants says to turn Farming on first', /Turn Farming on/.test(await js(ed, `document.querySelector('.db-form').textContent`)));
  await js(ed, `DB.tab = 'features'; DB.draw(); 0`); await sleep(600);
  check('Features has a Farming card with its icon', await js(ed, `(() => { const c = document.querySelector('.ft-card[data-feature=farming]'); return !!c && c.querySelector('.ft-icon').naturalWidth > 0; })()`));
  await js(ed, `document.querySelector('.ft-card[data-feature=farming] .ft-switch input').click(); 0`); await sleep(900);
  check('the switch turns Farming on', await js(ed, 'App.proj.system.farming.enabled') === true);
  await js(ed, `[...document.querySelectorAll('.ft-card button')].find(b => /starter farming set/.test(b.textContent)).click(); 0`); await sleep(3000);
  const got = await js(ed, `(() => { const P = App.proj; return { plants: P.system.farming.plants.map(p => p.id), tools: P.items.filter(i => i.kind === 'farmtool').map(i => i.farmTool), seeds: P.items.filter(i => i.kind === 'seed').length, crops: P.items.filter(i => i.kind === 'material').length }; })()`);
  check('the starter set adds 4 plants, 3 tools, 4 seeds and 4 crops', got.plants.join() === 'turnip,carrot,tomato,pumpkin' && got.tools.join() === 'hoe,water,scythe' && got.seeds === 4 && got.crops === 4, got);
  const pics = fs.readdirSync(path.join(proj, 'assets', 'decorations')).filter(f => f.startsWith('crop-')).length;
  check('and copies the 17 crop pictures and 3 tool icons', pics === 17 && ['tool-hoe.png', 'tool-watering-can.png', 'tool-scythe.png'].every(f => fs.existsSync(path.join(proj, 'assets', 'pictures', f))), pics);
  await js(ed, `[...document.querySelectorAll('.ft-card button')].find(b => b.textContent.trim() === 'Add the starter farming set').click(); 0`); await sleep(1500);
  check('adding it twice doesn\'t make copies', await js(ed, `App.proj.items.filter(i => i.kind === 'seed').length`) === 4);
  await shot(ed, 'F1-features-farming');
  const perr = await js(ed, `(() => { try { DB.tab = 'plants'; DB.sel.plants = 'tomato'; DB.draw(); return 'ok'; } catch (e) { return String(e.stack); } })()`); await sleep(1200);
  check('Plants opens', perr === 'ok', perr);
  const pform = await js(ed, `document.querySelector('.db-form').textContent`);
  check('Plants shows a plant with its seeds, harvest, seasons and pictures', /Days to grow fully/.test(pform) && /Tomato Seeds/.test(pform) && /Seasons/.test(pform) && /Fully grown/.test(pform), pform.slice(0, 120));
  check('the stage pictures load', await js(ed, `document.querySelectorAll('.plant-stage img').length`) === 5);
  await shot(ed, 'F2-plants-tab');
  await js(ed, `DB.tab = 'items'; DB.sel.items = App.proj.items.find(i => i.kind === 'seed').id; DB.draw(); 0`); await sleep(700);
  check('Items: seeds have a Grows into choice', /Grows into/.test(await js(ed, `document.querySelector('.db-form').textContent`)));
  await js(ed, `[...document.querySelectorAll('.modal-foot button')].find(b => b.textContent === 'Done').click(); 0`); await sleep(500);
  await js(ed, `App.selectMap('map001'); 0`); await sleep(600);
  check('map properties have “Players can farm on this map”', /Players can farm on this map/.test(await js(ed, `document.getElementById('inspector').textContent`)));
  await js(ed, `App.proj.maps.map001.farmable = true; App.proj.system.farming.dayMinutes = 0; App.markDirty(); App.save(); 0`); await sleep(1000);

  /* ---------- playtest ---------- */
  await js(ed, `App.playtest({ mapId: 'map001', x: 5, y: 5, dir: 'down' }); 0`); await sleep(500);
  await js(ed, `(() => { const b = [...document.querySelectorAll('.modal-foot button')].find(b => /anyway/.test(b.textContent)); if (b) b.click(); })(); 0`);
  await sleep(2500);
  const play = BrowserWindow.getAllWindows().find(w => w !== ed);
  // find a row of open ground and stand above it, facing down
  const spot = await js(play, `(() => { for (let y = 2; y < G.map.height - 3; y++) for (let x = 2; x < G.map.width - 6; x++) {
      const ok = (a, b) => G.flagsAt(a, b).pass && !G.evs.some(e => e.x === a && e.y === b);
      let good = true; for (let i = 0; i < 5; i++) if (!ok(x + i, y) || !ok(x + i, y + 1)) good = false;
      if (good) return [x, y]; } return null; })()`);
  check('found open ground', !!spot, spot);
  const stand = (x, y) => js(play, `(() => { const p = G.player; p.x = p.px = ${x}; p.y = p.py = ${y}; p.dir = 'down'; if (G.follower) { G.follower.x = G.follower.px = ${x}; G.follower.y = G.follower.py = ${y} - 1; } })(); 0`);
  await stand(spot[0], spot[1]);
  const T = [spot[0], spot[1] + 1];
  check('the corner shows the day and season', /Spring, day 1/.test(await js(play, `(document.getElementById('farm-hud') || {}).textContent || ''`)));
  await js(play, `['hoe', 'watering_can', 'scythe'].forEach(id => { G.state.bag[id] = 1; }); G.state.bag.turnip_seeds = 3; G.state.bag.tomato_seeds = 1; 0`);
  // choose the hoe in the bag (the bag closes, the player holds it)
  const bagRes = await js(play, `(async () => { const ids = G.db.items ? 0 : 0; return 'ok'; })()`);
  await js(play, `Farm.hold(G, 'hoe'); 0`); await sleep(300);
  check('holding the hoe shows in the corner', /Hoe/.test(await js(play, `document.getElementById('farm-hud').textContent`)));
  await key(play, 'Z', 1, 400);
  check('the hoe digs the square in front', await js(play, `!!Farm.plot(G, ${T[0]}, ${T[1]})`));
  await js(play, `Farm.hold(G, 'turnip_seeds'); 0`); await key(play, 'Z', 1, 400);
  check('seeds are planted (one used)', await js(play, `Farm.plot(G, ${T[0]}, ${T[1]}).p === 'turnip' && G.state.bag.turnip_seeds === 2`));
  await js(play, `Farm.hold(G, 'tomato_seeds'); 0`); await js(play, `G.player.x += 1; G.player.px += 1; 0`);
  await js(play, `Farm.hold(G, 'hoe'); 0`); await key(play, 'Z', 1, 300); await js(play, `Farm.hold(G, 'tomato_seeds'); 0`); await key(play, 'Z', 1, 700);
  check('summer seeds won\'t grow in spring', await js(play, `!Farm.plot(G, ${T[0] + 1}, ${T[1]}).p && /doesn't grow in Spring/.test(document.querySelector('#ui').textContent)`));
  await key(play, 'Z', 1, 400);
  await stand(spot[0], spot[1]);
  await js(play, `Farm.hold(G, 'watering_can'); 0`); await key(play, 'Z', 1, 400);
  check('the watering can waters it', await js(play, `Farm.plot(G, ${T[0]}, ${T[1]}).w === Farm.st(G).day`));
  await shot(play, 'F3-planted-watered');
  // three nights, watering each morning
  for (let d = 0; d < 3; d++) { await js(play, `Farm.nextDay(G); 0`); await sleep(200); if (d < 2) { await key(play, 'Z', 1, 300); } }
  check('the days pass', /Spring, day 4/.test(await js(play, 'Farm.label(G)')), await js(play, 'Farm.label(G)'));
  check('a watered turnip is fully grown after 3 days', await js(play, `MF.Farming.ready(Farm.plot(G, ${T[0]}, ${T[1]}), Farm.plant(G, 'turnip'))`));
  check('it is drawn on the map', await js(play, `Farm.sprites(G, G.camX, G.camY).length`) === 1);
  await shot(play, 'F4-fully-grown');
  await js(play, `Farm.hold(G, 'hoe'); Farm.hold(G, 'hoe'); 0`); // put it away
  await key(play, 'Z', 1, 600);
  check('the action button harvests it', await js(play, `G.state.bag.turnip`) === 1 && await js(play, `!Farm.plot(G, ${T[0]}, ${T[1]}).p`));
  await shot(play, 'F5-harvested');
  await key(play, 'Z', 1, 400);
  // a plant left without water dies
  await js(play, `Farm.hold(G, 'turnip_seeds'); 0`); await key(play, 'Z', 1, 400);
  await js(play, `Farm.nextDay(G); Farm.nextDay(G); 0`);
  check('without water for 2 days it dies', await js(play, `Farm.plot(G, ${T[0]}, ${T[1]}).dead === true`));
  await shot(play, 'F6-dead-plant');
  await js(play, `Farm.hold(G, 'scythe'); 0`); await key(play, 'Z', 1, 400);
  check('the scythe clears a dead plant', await js(play, `!Farm.plot(G, ${T[0]}, ${T[1]})`));
  // the Next day event command
  const before = await js(play, 'Farm.st(G).day');
  await js(play, `G.runCommands ? 0 : 0`);
  const ran = await js(play, `(async () => { const ev = { data: { id: 999, name: 'Bed', pages: [{ trigger: 'action', commands: [{ cmd: 'farmDay', fade: false }] }] } }; if (G.runCommandList) { await G.runCommandList([{ cmd: 'farmDay', fade: false }]); return 'list'; } if (G.exec) { await G.exec({ cmd: 'farmDay', fade: false }, ev); return 'exec'; } return 'none'; })()`).catch(e => 'err ' + e);
  check('the Next day command moves on a day', (await js(play, 'Farm.st(G).day')) === before + 1, ran);
  play.close(); await sleep(600);

  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
