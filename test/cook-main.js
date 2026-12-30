// Electron test for Cooking: Database → Features (turning it on, the starter set with and without Farming's
// Pumpkin), Database → Cooking, the Cooking station quick event, and in a playtest: buying supplies in a shop,
// cooking with supplies and foraged things, finding a recipe by putting two things together, using a dish,
// Learn a recipe for a cooking recipe.
// Run: xvfb-run -a npx electron --no-sandbox test/cook-main.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('cook-main.js') ? 'cook-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-cook-'));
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
const opts = w => js(w, `[...document.querySelectorAll('.win.menu .opt')].map(o => o.textContent)`);
const pick = (w, text) => js(w, `(() => { const o = [...document.querySelectorAll('.win.menu .opt')].reverse().find(o => o.querySelector('span').textContent === ${JSON.stringify(text)}); if (o) o.click(); return !!o; })()`);

app.whenReady().then(async () => {
  await sleep(1500);
  const ed = BrowserWindow.getAllWindows()[0]; ed.setSize(1440, 900);
  await js(ed, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);

  /* ---------- editor ---------- */
  await js(ed, `DB.open('cooking'); 0`); await sleep(700);
  check('Cooking tab says to turn Cooking on first', /Turn Cooking on/.test(await js(ed, `document.querySelector('.db-form').textContent`)));
  await js(ed, `DB.tab = 'features'; DB.draw(); 0`); await sleep(600);
  check('Features has a Cooking card with its icon', await js(ed, `(() => { const c = document.querySelector('.ft-card[data-feature=cooking]'); return !!c && c.querySelector('.ft-icon').naturalWidth > 0; })()`));
  await js(ed, `document.querySelector('.ft-card[data-feature=cooking] .ft-switch input').click(); 0`); await sleep(900);
  check('the switch turns Cooking on', await js(ed, 'App.proj.system.cooking.enabled') === true);
  await js(ed, `[...document.querySelectorAll('.ft-card button')].find(b => /starter cooking set/.test(b.textContent)).click(); 0`); await sleep(2000);
  let got = await js(ed, `(() => { const P = App.proj, C = P.system.cooking; return { recipes: C.recipes.map(r => r.id), dishes: P.items.filter(i => i.kind === 'heal' && /Jam|Soup|Tea|Pie/.test(i.name)).map(i => i.name), supplies: P.items.filter(i => i.kind === 'material').map(i => i.name) }; })()`);
  check('without Pumpkins: 4 recipes (no Pumpkin Soup)', got.recipes.join() === 'cook_berry_jam,cook_mushroom_soup,cook_herbal_tea,cook_berry_pie', got.recipes);
  check('it adds the shop supplies, the foraged things and the dishes (healing items)', ['Flour', 'Milk', 'Sugar', 'Fresh Water', 'Red Berry', 'Brown Mushroom', 'Wild Herb'].every(n => got.supplies.includes(n)) && got.dishes.length === 5, got);
  check('the cooking pot sprite is copied in', fs.existsSync(path.join(proj, 'assets', 'characters', 'cooking-pot.png')));
  // with Farming's starter set (Pumpkin), adding again adds Pumpkin Soup and nothing else twice
  await js(ed, `document.querySelector('.ft-card[data-feature=farming] .ft-switch input').click(); 0`); await sleep(900);
  await js(ed, `[...document.querySelectorAll('.ft-card button')].find(b => /starter farming set/.test(b.textContent)).click(); 0`); await sleep(2500);
  await js(ed, `[...document.querySelectorAll('.ft-card button')].find(b => /starter cooking set/.test(b.textContent)).click(); 0`); await sleep(1500);
  got = await js(ed, `({ recipes: App.proj.system.cooking.recipes.map(r => r.id), milk: App.proj.items.filter(i => i.name === 'Milk').length })`);
  check('with Farming\'s Pumpkin, Pumpkin Soup is added too (no copies)', got.recipes.length === 5 && got.recipes.includes('cook_pumpkin_soup') && got.milk === 1, got);
  await shot(ed, 'C1-features-cooking');
  // Database → Cooking: make Herbal Tea a recipe players have to find
  await js(ed, `DB.tab = 'cooking'; DB.sel.cooking = 'cook_herbal_tea'; DB.draw(); 0`); await sleep(800);
  const form = await js(ed, `document.querySelector('.db-form').textContent`);
  check('Database → Cooking shows a recipe cooked at the Cooking Pot', /Cooked at/.test(form) && /Cooking Pot/.test(form) && /Cooks/.test(form), form.slice(0, 120));
  await js(ed, `App.proj.system.cooking.recipes.find(r => r.id === 'cook_herbal_tea').known = false; DB.draw(); 0`); await sleep(500);
  await shot(ed, 'C2-cooking-tab');
  check('Learn a recipe lists cooking recipes too', await js(ed, `Features.allRecipes().some(r => r.id === 'cook_berry_jam')`));
  await js(ed, `[...document.querySelectorAll('.modal-foot button')].find(b => b.textContent === 'Done').click(); 0`); await sleep(500);
  // the Cooking station quick event, and a grocer selling supplies
  await js(ed, `App.selectMap('map001'); App.setMode('events'); 0`); await sleep(500);
  check('Quick events include Cooking station', /Cooking station/.test(await js(ed, `QuickEvent.menuItems(3, 3).map(m => m.label).join(' | ')`)));
  await js(ed, `QuickEvent.open('kitchen', 4, 12); 0`); await sleep(1200);
  await shot(ed, 'C3-kitchen-quick-event');
  await js(ed, `[...document.querySelectorAll('.modal-foot button')].find(b => b.textContent === 'Create').click(); 0`); await sleep(800);
  const ev = await js(ed, `(() => { const e = App.proj.maps.map001.events.find(e => e.quick && e.quick.type === 'kitchen'); return e ? e.pages[0].commands.map(c => c.cmd + ':' + c.station).join() + ' ' + e.pages[0].sprite : null; })()`);
  check('it makes an event that cooks at the Cooking Pot', ev === 'cook:cooking_pot characters/cooking-pot.png', ev);
  await js(ed, `App.save(); 0`); await sleep(1000);

  /* ---------- playtest ---------- */
  await js(ed, `App.playtest({ mapId: 'map001', x: 4, y: 13, dir: 'up' }); 0`); await sleep(500);
  await js(ed, `(() => { const b = [...document.querySelectorAll('.modal-foot button')].find(b => /anyway/.test(b.textContent)); if (b) b.click(); })(); 0`);
  await sleep(2500);
  const play = BrowserWindow.getAllWindows().find(w => w !== ed);
  const ids = await js(play, `(() => { const o = {}; G.db.raw.items.forEach(i => { o[i.name] = i.id; }); return o; })()`);
  // buy Sugar at a grocer (a shop command)
  await js(play, `G.state.money = 500; G.exec({ cmd: 'shop', goods: [{ itemId: ${JSON.stringify(ids.Sugar)} }, { itemId: ${JSON.stringify(ids.Milk)} }], sell: false }, { data: { id: 0, name: 'Grocer' } }); 0`); await sleep(900);
  await key(play, 'Z', 1, 700); // Buy
  await pick(play, 'Sugar'); await sleep(700);
  await key(play, 'Z', 1, 600); await key(play, 'Z', 1, 600); await key(play, 'Z', 1, 600);
  check('Sugar is bought at the grocer', (await js(play, `G.state.bag[${JSON.stringify(ids.Sugar)}] || 0`)) >= 1, await js(play, `G.state.bag[${JSON.stringify(ids.Sugar)}]`));
  for (let i = 0; i < 8 && await js(play, 'G.busy || Input.stack.length > 0'); i++) await key(play, 'X', 1, 400);
  await js(play, `(() => { const b = G.state.bag; b[${JSON.stringify(ids['Red Berry'])}] = 2; b[${JSON.stringify(ids['Wild Herb'])}] = 1; b[${JSON.stringify(ids['Fresh Water'])}] = 1; b[${JSON.stringify(ids.Sugar)}] = 1; })(); 0`);
  // use the cooking pot
  await key(play, 'Z', 1, 900);
  check('the cooking pot opens the Cooking Pot screen', /Cooking Pot/.test(await uiText(play)));
  const list = await opts(play);
  check('it lists the known recipes (not Herbal Tea, which players must find)', list.some(t => /^Berry Jam/.test(t)) && !list.some(t => /^Herbal Tea/.test(t)) && list.some(t => /^Pumpkin Soup/.test(t)), list);
  await shot(play, 'C4-cooking-screen');
  await pick(play, 'Berry Jam'); await sleep(700);
  check('cooking Berry Jam uses 2 Red Berries and the Sugar', await js(play, `G.state.bag[${JSON.stringify(ids['Berry Jam'])}] === 1 && !G.state.bag[${JSON.stringify(ids['Red Berry'])}] && !G.state.bag[${JSON.stringify(ids.Sugar)}]`));
  check('the message says it was cooked', /cooked Berry Jam/.test(await uiText(play)));
  await key(play, 'Z', 1, 600);
  // put Wild Herb and Fresh Water together: finds Herbal Tea
  await pick(play, '✚ Put two things together…'); await sleep(600);
  await pick(play, 'Wild Herb'); await sleep(600);
  await pick(play, 'Fresh Water'); await sleep(800);
  check('Wild Herb + Fresh Water finds and cooks Herbal Tea', await js(play, `G.state.bag[${JSON.stringify(ids['Herbal Tea'])}] === 1 && !!G.state.recipes.cook_herbal_tea`) && /New recipe/.test(await uiText(play)));
  await shot(play, 'C5-new-recipe');
  await key(play, 'Z', 1, 600); await key(play, 'X', 2, 500);
  // the dish heals a monster (it's a healing item)
  check('Berry Jam is a healing item usable on monsters', await js(play, `(() => { const it = G.db.item(${JSON.stringify(ids['Berry Jam'])}); return it.kind === 'heal' && it.healAmount === 30 && it.fieldUsable; })()`));
  // Learn a recipe works for cooking recipes
  await js(play, `G.state.recipes = {}; G.exec({ cmd: 'learnRecipe', recipe: 'cook_herbal_tea', silent: true }, { data: { id: 0, name: 'Cookbook' } }); 0`); await sleep(300);
  check('Learn a recipe teaches a cooking recipe', await js(play, '!!G.state.recipes.cook_herbal_tea'));
  play.close(); await sleep(600);

  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
