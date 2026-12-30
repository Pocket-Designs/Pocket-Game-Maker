// Electron test for Crafting: Database → Features (turning it on, the starter set, stations), Database → Recipes,
// the Crafting station quick event, and in a playtest: the crafting screen (needs, making things, not enough),
// putting two things together (finding a recipe the player didn't know, and nothing happening), Learn a recipe.
// Run: xvfb-run -a npx electron --no-sandbox test/craft-main.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('craft-main.js') ? 'craft-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-craft-'));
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
async function key(w, k, times = 1, gap = 250) { for (let i = 0; i < times; i++) { w.webContents.sendInputEvent({ type: 'keyDown', keyCode: k }); await sleep(40); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: k }); await sleep(gap); } }
const fails = [];
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (got !== undefined ? '  → ' + JSON.stringify(got) : '')); if (!ok) fails.push(name); };
const opts = w => js(w, `[...document.querySelectorAll('.win.menu .opt')].map(o => o.textContent)`);
const pick = (w, text) => js(w, `(() => { const o = [...document.querySelectorAll('.win.menu .opt')].reverse().find(o => o.querySelector('span').textContent === ${JSON.stringify(text)}); if (o) o.click(); return !!o; })()`);
const msgText = w => js(w, `(document.querySelector('.msg') || document.querySelector('.message') || {}).textContent || document.getElementById('ui').textContent`);

app.whenReady().then(async () => {
  await sleep(1500);
  const ed = BrowserWindow.getAllWindows()[0]; ed.setSize(1440, 900);
  await js(ed, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);

  /* ---------- editor ---------- */
  await js(ed, `DB.open('recipes'); 0`); await sleep(700);
  check('Recipes says to turn Crafting on first', /Turn Crafting on/.test(await js(ed, `document.querySelector('.db-form').textContent`)));
  await js(ed, `DB.tab = 'features'; DB.draw(); 0`); await sleep(600);
  check('Features has a Crafting card with its icon', await js(ed, `(() => { const c = document.querySelector('.ft-card[data-feature=crafting]'); return !!c && c.querySelector('.ft-icon').naturalWidth > 0; })()`));
  await js(ed, `document.querySelector('.ft-card[data-feature=crafting] .ft-switch input').click(); 0`); await sleep(900);
  check('the switch turns Crafting on', await js(ed, 'App.proj.system.crafting.enabled') === true);
  await js(ed, `[...document.querySelectorAll('.ft-card button')].find(b => /starter crafting set/.test(b.textContent)).click(); 0`); await sleep(900);
  const got = await js(ed, `(() => { const P = App.proj, C = P.system.crafting; return { recipes: C.recipes.map(r => r.id + ':' + P.items.find(i => i.id === r.output.item).kind), mats: P.items.filter(i => i.kind === 'material').map(i => i.name) }; })()`);
  check('the starter set adds 4 materials and 3 recipes (using the project\'s ball and healing items)', got.mats.join() === 'Wood,Stone,Plant Fibre,Rope' && got.recipes.join() === 'rope:material,capture_orb:ball,potion:heal', got);
  await js(ed, `[...document.querySelectorAll('.ft-card button')].find(b => /starter crafting set/.test(b.textContent)).click(); 0`); await sleep(600);
  check('adding it twice doesn\'t make copies', await js(ed, 'App.proj.system.crafting.recipes.length') === 3);
  await shot(ed, 'K1-features-crafting');
  // Recipes tab: a recipe the player has to find: 2 Stone → Rope is "Wood + Stone"; make Stone + Rope → 3 Wood, unknown
  await js(ed, `DB.tab = 'recipes'; DB.draw(); 0`); await sleep(700);
  check('Recipes lists the three recipes', await js(ed, `document.querySelectorAll('.db-list .item, .db-list li, .db-list .row').length >= 3 || /Rope ← 2× Plant Fibre/.test(document.querySelector('.db-list').textContent)`));
  await js(ed, `[...document.querySelectorAll('.db-list button')].find(b => /New/.test(b.textContent)).click(); 0`); await sleep(600);
  await js(ed, `(() => { const P = App.proj, C = P.system.crafting, r = C.recipes[C.recipes.length - 1], id = n => P.items.find(i => i.name === n).id;
    r.inputs = [{ item: id('Stone'), n: 1 }, { item: id('Rope'), n: 1 }]; r.output = { item: id('Wood'), n: 3 }; r.known = false; r.id = 'secret_wood'; DB.sel.recipes = 'secret_wood'; DB.draw(); })(); 0`); await sleep(700);
  const form = await js(ed, `document.querySelector('.db-form').textContent`);
  check('a recipe shows its station, ingredients, result and how it is found', /Made at/.test(form) && /Ingredients/.test(form) && /Makes/.test(form) && /know this recipe from the start/.test(form), form.slice(0, 100));
  await shot(ed, 'K2-recipes-tab');
  await js(ed, `[...document.querySelectorAll('.modal-foot button')].find(b => b.textContent === 'Done').click(); 0`); await sleep(500);
  // the Crafting station quick event
  await js(ed, `App.selectMap('map001'); App.setMode('events'); 0`); await sleep(500);
  const menu = await js(ed, `QuickEvent.menuItems(3, 3).map(m => m.label).join(' | ')`);
  check('Quick events include Crafting station (when Crafting is on)', /Crafting station/.test(menu));
  await js(ed, `QuickEvent.open('station', 4, 12); 0`); await sleep(1200);
  await shot(ed, 'K3-station-quick-event');
  await js(ed, `[...document.querySelectorAll('.modal-foot button')].find(b => b.textContent === 'Create').click(); 0`); await sleep(800);
  const ev = await js(ed, `(() => { const e = App.proj.maps.map001.events.find(e => e.quick && e.quick.type === 'station'); return e ? e.pages[0].commands.map(c => c.cmd).join() + ' ' + e.pages[0].sprite : null; })()`);
  check('it makes an event that opens crafting, with the workbench sprite', /craft/.test(ev || '') && /workbench/.test(ev || ''), ev);
  check('the workbench sprite was copied in', fs.existsSync(path.join(proj, 'assets', 'characters', 'workbench.png')));
  await js(ed, `App.save(); 0`); await sleep(1000);

  /* ---------- playtest ---------- */
  await js(ed, `App.playtest({ mapId: 'map001', x: 4, y: 13, dir: 'up' }); 0`); await sleep(500);
  await js(ed, `(() => { const b = [...document.querySelectorAll('.modal-foot button')].find(b => /anyway/.test(b.textContent)); if (b) b.click(); })(); 0`);
  await sleep(2500);
  const play = BrowserWindow.getAllWindows().find(w => w !== ed);
  const itemIds = await js(play, `(() => { const list = G.db.raw && G.db.raw.items || G.db.itemsList || G.db.items; const arr = Array.isArray(list) ? list : Object.values(list || {}); const o = {}; arr.forEach(i => { o[i.name] = i.id; }); return o; })()`);
  check('the game knows the materials', !!itemIds.Wood && !!itemIds['Plant Fibre'], Object.keys(itemIds).slice(0, 8));
  await js(play, `(() => { const b = G.state.bag; b[${JSON.stringify(itemIds['Plant Fibre'])}] = 3; b[${JSON.stringify(itemIds.Wood)}] = 1; b[${JSON.stringify(itemIds.Stone)}] = 1; })(); 0`);
  // talk to the workbench
  await key(play, 'Z', 1, 900);
  check('the workbench opens the crafting screen', /Workbench/.test(await js(play, `document.getElementById('ui').textContent`)));
  const list = await opts(play);
  check('it lists put-two-together and the three known recipes (not the secret one)', list.length === 4 && /Put two things together/.test(list[0]) && !list.some(t => /^3× Wood/.test(t)), list);
  await shot(play, 'K4-crafting-screen');
  await pick(play, 'Rope'); await sleep(700);
  check('making Rope takes 2 Plant Fibre', await js(play, `G.state.bag[${JSON.stringify(itemIds.Rope)}] === 1 && G.state.bag[${JSON.stringify(itemIds['Plant Fibre'])}] === 1`));
  await shot(play, 'K5-made-rope');
  await key(play, 'Z', 1, 600);
  // not enough for a second rope
  await pick(play, 'Rope'); await sleep(700);
  check('not enough: a message, nothing taken', /don't have everything/.test(await js(play, `document.getElementById('ui').textContent`)) && await js(play, `G.state.bag[${JSON.stringify(itemIds.Rope)}] === 1`));
  await key(play, 'Z', 1, 600);
  // put two things together: Stone + Rope finds the secret recipe
  await pick(play, '✚ Put two things together…'); await sleep(600);
  await pick(play, 'Stone'); await sleep(600);
  await pick(play, 'Rope'); await sleep(800);
  check('Stone + Rope finds the secret recipe and makes 3 Wood', await js(play, `G.state.bag[${JSON.stringify(itemIds.Wood)}] === 4 && !!G.state.recipes.secret_wood`), await js(play, 'G.state.bag'));
  check('…and says it is a new recipe', /New recipe/.test(await js(play, `document.getElementById('ui').textContent`)));
  await shot(play, 'K6-new-recipe');
  await key(play, 'Z', 1, 700);
  check('the found recipe is now in the list', (await opts(play)).some(t => /^3× Wood/.test(t)), await opts(play));
  // two things that make nothing
  await pick(play, '✚ Put two things together…'); await sleep(600);
  await pick(play, 'Wood'); await sleep(600);
  await pick(play, 'Plant Fibre'); await sleep(800);
  check('Wood + Plant Fibre: nothing happens, nothing taken', /Nothing happened/.test(await js(play, `document.getElementById('ui').textContent`)) && await js(play, `G.state.bag[${JSON.stringify(itemIds.Wood)}] === 4`));
  await key(play, 'Z', 1, 600);
  await key(play, 'X', 2, 500);
  // Learn a recipe command
  await js(play, `G.state.recipes = {}; G.exec({ cmd: 'learnRecipe', recipe: 'secret_wood', silent: true }, { data: { id: 0, name: 'Book' } }); 0`); await sleep(300);
  check('Learn a recipe teaches it', await js(play, '!!G.state.recipes.secret_wood'));
  play.close(); await sleep(600);

  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
