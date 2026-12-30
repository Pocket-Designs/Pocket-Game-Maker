// Electron test for "The player fights": Database → Features (turning it on adds Punch, Kick and Brace), the settings,
// and in a playtest with no monsters: wild encounters still happen, the player steps up to fight with their own
// picture, can't catch, wins without gaining experience, keeps their HP; and steps in when all monsters have fainted.
// Run: xvfb-run -a npx electron --no-sandbox test/fight-main.js <outDir>
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('fight-main.js') ? 'fight-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-fight-'));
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
const uiText = w => js(w, `document.getElementById('ui').textContent`);
// Press Z (Fight → first move → first target) until the battle is over.
async function fightOut(w, shotName) {
  let shotTaken = false;
  for (let i = 0; i < 120; i++) {
    if (await js(w, `G.scene === 'map' && !G.busy`)) return true;
    if (shotName && !shotTaken && await js(w, `!!document.querySelector('.battle .bmon:not(.hidden) img')`)) { await sleep(700); await shot(w, shotName); shotTaken = true; }
    await key(w, 'Z', 1, 280);
  }
  return false;
}

app.whenReady().then(async () => {
  await sleep(1500);
  const ed = BrowserWindow.getAllWindows()[0]; ed.setSize(1440, 900);
  await js(ed, `App.openProject(${JSON.stringify(proj)}); 0`); await sleep(1500);

  /* ---------- editor ---------- */
  await js(ed, `DB.open('features'); 0`); await sleep(700);
  check('Features has a "The player fights" card with its icon', await js(ed, `(() => { const c = document.querySelector('.ft-card[data-feature=playerFight]'); return !!c && c.querySelector('.ft-icon').naturalWidth > 0; })()`));
  await js(ed, `document.querySelector('.ft-card[data-feature=playerFight] .ft-switch input').click(); 0`); await sleep(1000);
  const F = await js(ed, `({ on: App.proj.system.playerFight.enabled, moves: App.proj.system.playerFight.moves, inDb: ['punch', 'kick', 'brace'].every(id => App.proj.moves.some(m => m.id === id)), stepIn: App.proj.system.playerFight.stepIn })`);
  check('turning it on gives the player Punch, Kick and Brace (added to Moves)', F.on && F.moves.join() === 'punch,kick,brace' && F.inDb && F.stepIn, F);
  const detail = await js(ed, `document.querySelector('.ft-card[data-feature=playerFight]').textContent`);
  check('its settings show the picture, type, level, stats and moves', /Battle picture/.test(detail) && /Level/.test(detail) && /Attack/.test(detail) && /Move 1/.test(detail) && /steps in/.test(detail));
  check('the preview shows the player from behind', await js(ed, `!!document.querySelector('.pf-preview canvas')`));
  await js(ed, `document.querySelector('.ft-card[data-feature=playerFight]').scrollIntoView(); 0`); await sleep(300);
  await shot(ed, 'P1-features-player-fights');
  // the starter gear
  await js(ed, `[...document.querySelectorAll('.ft-card[data-feature=playerFight] button')].find(b => /starter gear/.test(b.textContent)).click(); 0`); await sleep(800);
  check('Add the starter gear adds 5 pieces of gear', await js(ed, `App.proj.items.filter(i => i.kind === 'gear').map(i => i.name + ':' + i.gear.slot).join()`) === 'Wooden Stick:weapon,Iron Sword:weapon,Leather Jacket:armour,Iron Armour:armour,Lucky Charm:accessory');
  check('the settings have Levelling up and Equipment', /Levelling up/.test(await js(ed, `document.querySelector('.ft-card[data-feature=playerFight]').textContent`)) && /Equipment/.test(await js(ed, `document.querySelector('.ft-card[data-feature=playerFight]').textContent`)));
  await js(ed, `DB.tab = 'items'; DB.sel.items = App.proj.items.find(i => i.name === 'Iron Armour').id; DB.draw(); 0`); await sleep(700);
  check('Items: gear has a slot and a bonus for each stat', /Slot/.test(await js(ed, `document.querySelector('.db-form').textContent`)) && /Defense \+/.test(await js(ed, `document.querySelector('.db-form').textContent`)));
  await shot(ed, 'P4-item-gear');
  await js(ed, `DB.tab = 'features'; DB.draw(); 0`); await sleep(500);
  await js(ed, `App.proj.system.playerFight.stats.atk = 30; App.proj.system.playerFight.stats.hp = 60; [...document.querySelectorAll('.modal-foot button')].find(b => b.textContent === 'Done').click(); App.save(); 0`); await sleep(1200);

  /* ---------- playtest: no monsters ---------- */
  await js(ed, `App.playtest({ mapId: 'map001', x: 5, y: 8, dir: 'down' }); 0`); await sleep(500);
  await js(ed, `(() => { const b = [...document.querySelectorAll('.modal-foot button')].find(b => /anyway/.test(b.textContent)); if (b) b.click(); })(); 0`);
  await sleep(2500);
  const play = BrowserWindow.getAllWindows().find(w => w !== ed);
  check('the sample starts with no monsters', await js(play, 'G.state.party.length') === 0);
  check('wild battles can still happen (the player can fight)', await js(play, 'G.canFightWild()') === true);
  const sp = await js(play, `G.db.raw.monsters[0].id`);
  await js(play, `G.state.bag.capture_orb = 3; G.busy = true; G.exec({ cmd: 'wildBattle', speciesId: ${JSON.stringify(sp)}, level: 2 }, { data: { id: 0, name: 'Test' } }).finally(() => { G.busy = false; }); 0`);
  await sleep(2500);
  check('the player steps up to fight', /steps up to fight/.test(await js(play, `(window.BattleScene && BattleScene.b ? '' : '') + document.getElementById('ui').textContent`)) || await js(play, `BattleScene.b.sides[0].party.some(m => m.fighter)`));
  check('their battle picture is their own sprite from behind', await js(play, `(() => { const i = document.querySelectorAll('.battle .bmon img'); return [...i].some(x => /^data:image/.test(x.src)); })()`));
  check('they can\'t catch while fighting alone', await js(play, `BattleScene.b.canCapture === false`));
  const won = await fightOut(play, 'P2-player-battle');
  check('the battle ends', won);
  const after = await js(play, `({ party: G.state.party.length, fighter: G.state.fighter && { hp: G.state.fighter.hp, max: G.state.fighter.stats.hp, exp: G.state.fighter.exp, level: G.state.fighter.level }, orbs: G.state.bag.capture_orb })`);
  check('the player is not added to the party, gains no experience, keeps their HP', after.party === 0 && after.fighter && after.fighter.exp === 125 && after.fighter.level === 5 && after.fighter.max === 60 && after.fighter.hp > 0, after);
  check('no capture balls were used', after.orbs === 3);
  await key(play, 'X', 1, 700);
  check('the menu shows the player\'s HP', /HP \d+\/60/.test(await uiText(play)));
  await shot(play, 'P3-menu-hp');
  await key(play, 'X', 1, 500);
  // with a fainted monster, the player steps in (stepIn)
  await js(play, `(() => { const m = MF.createMonster(G.db, ${JSON.stringify(sp)}, 5); m.hp = 0; G.state.party.push(m); })(); 0`);
  await js(play, `G.busy = true; G.exec({ cmd: 'wildBattle', speciesId: ${JSON.stringify(sp)}, level: 2 }, { data: { id: 0, name: 'Test' } }).finally(() => { G.busy = false; }); 0`);
  await sleep(2500);
  check('with all monsters fainted, the player steps in', await js(play, `BattleScene.b && BattleScene.b.sides[0].party.some(m => m.fighter) && BattleScene.b.mon(0, 0).fighter`));
  await fightOut(play);
  check('afterwards the party is just the monster again', await js(play, 'G.state.party.length === 1 && !G.state.party[0].fighter'));
  // gear: using the Wooden Stick from the bag equips it, and Attack goes up
  const ids = await js(play, `(() => { const o = {}; G.db.raw.items.forEach(i => { o[i.name] = i.id; }); return o; })()`);
  const atk0 = await js(play, 'PlayerFight.mon(G).stats.atk');
  await js(play, `G.state.bag[${JSON.stringify(ids['Wooden Stick'])}] = 1; G.state.bag[${JSON.stringify(ids['Leather Jacket'])}] = 1; G.busy = true; PlayerFight.screen(G, ${JSON.stringify(ids['Wooden Stick'])}).finally(() => { G.busy = false; }); 0`); await sleep(700);
  check('using gear from the bag equips it (Attack +3)', await js(play, 'PlayerFight.mon(G).stats.atk') === atk0 + 3 && /Equipped Wooden Stick/.test(await uiText(play)), [atk0, await js(play, 'PlayerFight.mon(G).stats.atk')]);
  await key(play, 'Z', 1, 500);
  // the Equipment screen from the menu: put on the Leather Jacket
  await key(play, 'X', 1, 700);
  check('the menu has Equipment', /Equipment/.test(await uiText(play)));
  await js(play, `(() => { const o = [...document.querySelectorAll('.win.menu .opt')].find(o => /Equipment/.test(o.textContent)); o.click(); })(); 0`); await sleep(700);
  check('Equipment shows the slots and the player\'s stats', /Weapon/.test(await uiText(play)) && /Wooden Stick/.test(await uiText(play)) && /Attack 3[0-9]/.test(await uiText(play)));
  await shot(play, 'P5-equipment');
  await js(play, `(() => { const o = [...document.querySelectorAll('.win.menu .opt')].find(o => /Armour/.test(o.textContent)); o.click(); })(); 0`); await sleep(600);
  await js(play, `(() => { const o = [...document.querySelectorAll('.win.menu .opt')].reverse().find(o => /Leather Jacket/.test(o.textContent)); o.click(); })(); 0`); await sleep(600);
  check('choosing the Leather Jacket puts it on (Defense +3, HP +5)', await js(play, `G.state.gear.armour === ${JSON.stringify(ids['Leather Jacket'])} && PlayerFight.mon(G).stats.hp === 65`));
  await key(play, 'X', 3, 500);
  // levelling up: turn it on and win a battle
  await js(play, `G.cfg.playerFight.levelUp = true; PlayerFight.mon(G); 0`);
  const exp0 = await js(play, 'PlayerFight.mon(G).exp');
  await js(play, `G.state.party = []; G.busy = true; G.exec({ cmd: 'wildBattle', speciesId: ${JSON.stringify(sp)}, level: 4 }, { data: { id: 0, name: 'Test' } }).finally(() => { G.busy = false; }); 0`);
  await sleep(2000);
  await fightOut(play);
  check('with levelling up on, the player gains experience', (await js(play, 'G.state.fighter.exp')) > exp0, [exp0, await js(play, 'G.state.fighter.exp')]);
  // a healer (Heal party) heals the player too
  await js(play, `G.state.fighter.hp = 1; G.exec({ cmd: 'heal' }, { data: { id: 0, name: 'Healer' } }); 0`); await sleep(600);
  check('healing the party heals the player too', await js(play, 'G.state.fighter.hp === G.state.fighter.stats.hp'), await js(play, 'G.state.fighter.hp'));
  play.close(); await sleep(600);

  check('no console errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? fails.length + ' FAILED' : 'ALL OK');
  app.exit(fails.length ? 1 : 0);
});
