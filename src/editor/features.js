/* Database → Features: the optional game systems, each with an icon and an on/off switch.
   Character creator (src/shared/creator.js), Decorating and Wardrobe (src/runtime/home.js).
   Each feature's settings open below its card; the character creator has its own set-up page. */
(function () {
  'use strict';
  const { h, clear, field, section, row } = UI;
  const ICON = f => 'features/' + f + '.png';

  const Features = window.Features = {
    page: null, // null = the list of features; 'creator' = the character creator's set-up page
    preview: null,

    // The features, in the order shown. on(S) / set(S, v) read and change system settings.
    list() {
      return [
        { id: 'creator', name: 'Character creator', icon: ICON('character-creator'),
          desc: 'Players choose their skin colour, hair style and colour, and clothes, when a new game starts (and whenever an event opens it).',
          on: S => !!(S.creator && S.creator.enabled), set: (S, v) => Features.setCreator(S, v), detail: S => Features.creatorSummary(S) },
        { id: 'farming', name: 'Farming', icon: ICON('farming'),
          desc: 'Players dig the ground with a hoe, plant seeds, water them each day and harvest the crops with a scythe. Plants grow over game days and seasons.',
          on: S => !!(S.farming && S.farming.enabled), set: (S, v) => { S.farming = MF.Farming.withDefaults(S.farming); S.farming.enabled = v; }, detail: S => Features.farmingDetail(S) },
        { id: 'crafting', name: 'Crafting', icon: ICON('crafting'),
          desc: 'Players make things at a workbench (or another crafting station) from recipes: by default, two things put together make something else.',
          on: S => !!(S.crafting && S.crafting.enabled), set: (S, v) => { S.crafting = MF.Crafting.withDefaults(S.crafting); S.crafting.enabled = v; }, detail: S => Features.craftingDetail(S) },
        { id: 'mining', name: 'Mining', icon: ICON('mining'),
          desc: 'Players break rocks with a pickaxe to get resources (ore, stone, crystals) for crafting or selling, and now and then special items such as evolution items.',
          on: S => !!(S.mining && S.mining.enabled), set: (S, v) => { S.mining = MF.Mining.withDefaults(S.mining); S.mining.enabled = v; }, detail: S => Features.miningDetail(S) },
        { id: 'foraging', name: 'Foraging', icon: ICON('foraging'),
          desc: 'Players pick berries, mushrooms, herbs and other things from spots on the map. They grow back after a while, and some give rare or special items.',
          on: S => !!(S.foraging && S.foraging.enabled), set: (S, v) => { S.foraging = MF.Foraging.withDefaults(S.foraging); S.foraging.enabled = v; }, detail: S => Features.foragingDetail(S) },
        { id: 'cooking', name: 'Cooking', icon: ICON('cooking'),
          desc: 'Players cook dishes at a cooking pot or stove from recipes, using supplies bought in shops, foraged things and crops, combined. Dishes can heal monsters.',
          on: S => !!(S.cooking && S.cooking.enabled), set: (S, v) => { S.cooking = MF.Cooking.withDefaults(S.cooking); S.cooking.enabled = v; }, detail: S => Features.cookingDetail(S) },
        { id: 'playerFight', name: 'The player fights', icon: ICON('player-fights'),
          desc: 'Until the player has a monster, they fight wild monsters themselves, with their own HP and moves. They can\'t catch monsters while fighting alone, and can step in again when all their monsters have fainted.',
          on: S => !!(S.playerFight && S.playerFight.enabled), set: (S, v) => Features.setPlayerFight(S, v), detail: S => Features.playerFightDetail(S) },
        { id: 'decorating', name: 'Decorating', icon: ICON('decorating'),
          desc: 'Players buy furniture and place it in their home, turning it to face any way.',
          on: S => !!(S.decorating && S.decorating.enabled), set: (S, v) => { S.decorating = Object.assign(S.decorating || {}, { enabled: v }); }, detail: S => DB.decoratingDetail(S) },
        { id: 'wardrobe', name: 'Wardrobe', icon: ICON('wardrobe'),
          desc: 'Players change the player character\'s clothes, using clothing items from the bag.',
          on: S => !!(S.wardrobe && S.wardrobe.enabled), set: (S, v) => { S.wardrobe = Object.assign(S.wardrobe || { start: {} }, { enabled: v }); }, detail: S => DB.wardrobeDetail(S) }
      ];
    },

    tab(layout) {
      const S = App.proj.system;
      const f = h('div', { class: 'db-form features' });
      layout.appendChild(f);
      if (Features.page === 'creator') return Features.creatorPage(f, S);
      f.append(h('h2', null, 'Features'),
        h('div', { class: 'id-line' }, 'Extra game systems you can add to your game. Turn on the ones you want; each one\'s settings appear under it.'));
      Features.list().forEach(ft => {
        const on = ft.on(S);
        const sw = h('label', { class: 'ft-switch', title: on ? 'Turn ' + ft.name + ' off' : 'Turn ' + ft.name + ' on' },
          h('input', { type: 'checkbox', checked: on, 'data-feature': ft.id, onchange: async e => { await ft.set(S, e.target.checked); App.markDirty(); DB.draw(); } }),
          h('span', { class: 'ft-slider' }), h('b', null, on ? 'On' : 'Off'));
        f.appendChild(h('div', { class: 'ft-card' + (on ? ' on' : ''), 'data-feature': ft.id },
          h('div', { class: 'ft-head' }, h('img', { class: 'ft-icon', src: ft.icon, alt: '' }),
            h('div', { class: 'ft-text' }, h('div', { class: 'ft-name' }, ft.name), h('div', { class: 'muted' }, ft.desc)), sw),
          on ? h('div', { class: 'feature-detail' }, ft.detail(S)) : null));
      });
    },

    /* ---------- farming ---------- */
    farmingDetail(S) {
      const F = S.farming = MF.Farming.withDefaults(S.farming), P = App.proj;
      const farms = Object.values(P.maps).filter(m => m.farmable);
      const tools = P.items.filter(i => i.kind === 'farmtool'), seeds = P.items.filter(i => i.kind === 'seed');
      return h('div', null,
        h('p', { class: 'muted' }, F.plants.length + ' plant' + (F.plants.length === 1 ? '' : 's') + ' · ' + tools.length + ' tool' + (tools.length === 1 ? '' : 's') + ' · ' + seeds.length + ' kind' + (seeds.length === 1 ? '' : 's') + ' of seeds · ' +
          (farms.length ? 'players can farm on: ' + farms.map(m => m.name).join(', ') : 'no map is marked for farming yet: tick “Players can farm on this map” in a map\'s properties')),
        h('div', { class: 'asset-row' },
          h('button', { class: 'primary small', onclick: () => Features.addFarmStarter() }, 'Add the starter farming set'),
          h('button', { class: 'small', onclick: () => { DB.tab = 'plants'; DB.draw(); } }, 'Open Database → Plants')),
        h('p', { class: 'muted' }, 'The starter set adds a Hoe, Watering Can and Scythe, four plants (Turnip, Carrot, Tomato, Pumpkin) with their pictures, their seeds and their crops. Sell the seeds in a shop and give the tools with an event.'),
        h('div', { class: 'slot-grid' },
          field('Minutes of play in one game day (0 = only the Next day event command changes the day)', F, 'dayMinutes', { type: 'number', min: 0, max: 600 }),
          field('Days in a season', F, 'seasonDays', { type: 'number', min: 1, max: 120 })),
        h('div', { class: 'slot-grid' }, F.seasons.map((n, i) => field('Season ' + (i + 1), F.seasons, i))),
        h('p', { class: 'muted' }, 'Players hold a tool or seeds by choosing them in the bag, face the ground and press the action button: the hoe digs, seeds are planted, the watering can waters, and the scythe (or the action button on its own) harvests a fully grown plant. Each night, watered plants grow a day. Put a Next day command on a bed so players can sleep.'));
    },
    async addFarmStarter() {
      const P = App.proj, S = P.system, F = S.farming = MF.Farming.withDefaults(S.farming), ST = MF.Farming.STARTER;
      const keys = ST.tools.map(t => t[2]).concat(['decorations/crop-dead.png'], ST.plants.flatMap(([id]) => [1, 2, 3, 4].map(n => 'decorations/crop-' + id + '-' + n + '.png')));
      await UI.refreshAssets();
      const have = [].concat(App.assets.pictures || [], App.assets.decorations || []);
      const want = keys.filter(k => !have.includes(k));
      if (want.length) {
        try {
          const r = await window.api.libraryAdd(P.path, want, false, P.tilesets.map(t => t.id));
          P.credits = Object.assign(P.credits || {}, r.credits || {});
        } catch (e) { return UI.alert('Could not add the pictures', String(e.message || e)); }
      }
      const ids = () => P.items.map(i => i.id);
      let made = 0;
      ST.tools.forEach(([tool, name, icon]) => {
        if (P.items.some(i => i.kind === 'farmtool' && i.farmTool === tool)) return;
        P.items.push({ id: UI.slug(name, ids()), name, kind: 'farmtool', farmTool: tool, icon, price: 0, battleUsable: false, fieldUsable: true, description: { hoe: 'Digs the ground so seeds can be planted.', water: 'Waters seeds and plants. Watered plants grow overnight.', scythe: 'Harvests fully grown plants and clears dead ones.' }[tool] });
        made++;
      });
      ST.plants.forEach(([id, name, seasons, days, regrow, seedPrice, cropPrice, lo, hi]) => {
        if (F.plants.some(p => p.id === id)) return;
        const crop = P.items.find(i => i.name === name) || (() => { const it = { id: UI.slug(name, ids()), name, kind: 'material', price: cropPrice, battleUsable: false, fieldUsable: false, description: 'A fresh ' + name.toLowerCase() + '. Sells well.' }; P.items.push(it); made++; return it; })();
        const seed = { id: UI.slug(name + ' Seeds', ids()), name: name + ' Seeds', kind: 'seed', seedPlant: id, price: seedPrice, battleUsable: false, fieldUsable: true,
          description: 'Plant in dug ground. Grows in ' + seasons.map(s => F.seasons[s]).join(' and ') + ' in ' + days + ' days.' + (regrow ? ' Keeps growing more after a harvest.' : '') };
        P.items.push(seed); made++;
        F.plants.push({ id, name, seedItem: seed.id, harvestItem: crop.id, harvestMin: lo, harvestMax: hi, days, regrow, needsWater: true, dies: true, dryDays: 2, seasons,
          stages: [1, 2, 3, 4].map(n => 'decorations/crop-' + id + '-' + n + '.png'), dead: 'decorations/crop-dead.png' });
      });
      App.assetVersion = Date.now(); await UI.refreshAssets(); App.markDirty();
      UI.toast(!made && !want.length ? 'The starter farming set is already in this project.' : 'Added ' + want.length + ' pictures and ' + made + ' items. Sell the seeds in a shop and give the tools with an event.');
      DB.draw();
    },
    // Database → Plants
    plantsTab(layout) {
      const P = App.proj, S = P.system, F = S.farming = MF.Farming.withDefaults(S.farming);
      if (!F.enabled && !F.plants.length) {
        layout.appendChild(h('div', { class: 'db-form' }, h('h2', null, 'Plants'), h('p', { class: 'muted' }, 'Plants are part of Farming. Turn Farming on in Database → Features, then add the starter set or your own plants here.'),
          h('button', { class: 'primary small', onclick: () => { DB.tab = 'features'; Features.page = null; DB.draw(); } }, 'Open Features')));
        return;
      }
      const items = kind => [['', '(none)']].concat(P.items.filter(i => !kind || kind.includes(i.kind)).map(i => [i.id, i.name]));
      DB.listTab(layout, {
        items: () => F.plants,
        label: p => p.name + '  ·  ' + (p.days || 4) + ' days' + (p.seasons && p.seasons.length ? ' · ' + p.seasons.map(s => F.seasons[s]).join(', ') : ' · all year'),
        make: () => MF.Farming.plantDefaults({ id: UI.slug('plant', F.plants.map(p => p.id)), name: 'New Plant', dead: (App.assets.decorations || []).includes('decorations/crop-dead.png') ? 'decorations/crop-dead.png' : '' }),
        refs: p => P.items.filter(i => i.kind === 'seed' && i.seedPlant === p.id).length,
        form: (f, p, relist) => {
          Object.assign(p, MF.Farming.plantDefaults(p));
          const prev = h('div', { class: 'plant-stages' });
          const drawPrev = () => {
            clear(prev);
            ['Seeds', 'Growth', 'Growth 2', 'Fully grown', 'Died'].forEach((n, i) => {
              const rel = i < 4 ? p.stages[i] : p.dead, box = h('div', { class: 'plant-stage' }, h('span', null, n));
              if (rel) UI.loadImage(rel).then(img => { if (img) box.prepend(h('img', { src: img.src })); });
              prev.appendChild(box);
            });
          };
          drawPrev();
          const seasonBoxes = h('div', { class: 'row' }, F.seasons.map((n, i) => h('label', { class: 'field check' }, h('input', { type: 'checkbox', checked: p.seasons.includes(i), onchange: e => {
            p.seasons = p.seasons.filter(s => s !== i); if (e.target.checked) p.seasons.push(i); p.seasons.sort(); App.markDirty(); relist();
          } }), h('span', null, n))));
          const seedNote = P.items.filter(i => i.kind === 'seed' && i.seedPlant === p.id).map(i => i.name).join(', ');
          f.append(h('h2', null, p.name), h('div', { class: 'id-line' }, 'id: ' + p.id),
            section('General',
              row(field('Name', p, 'name', { onChange: relist }), field('Days to grow fully', p, 'days', { type: 'number', min: 1, max: 365, onChange: relist }),
                field('Days to grow again after a harvest (0 = picked once)', p, 'regrow', { type: 'number', min: 0, max: 365 })),
              row(field('Seeds (the item that plants it)', p, 'seedItem', { type: 'select', options: items(['seed']), onChange: v => { const it = P.items.find(i => i.id === v); if (it) it.seedPlant = p.id; } }),
                field('Harvest (the item players get)', p, 'harvestItem', { type: 'select', options: items() }),
                field('How many: at least', p, 'harvestMin', { type: 'number', min: 1, width: '130px' }), field('at most', p, 'harvestMax', { type: 'number', min: 1, width: '100px' })),
              h('p', { class: 'muted' }, seedNote ? 'Seeds that grow into this: ' + seedNote + '.' : 'No seed item grows into this yet: make an item of the kind Seeds and choose this plant.')),
            section('Seasons', h('p', { class: 'muted', style: { marginTop: 0 } }, 'Which seasons it grows in. Tick none for all year round.'), seasonBoxes),
            section('Water and dying',
              field('Needs watering each day to grow', p, 'needsWater', { type: 'checkbox' }),
              field('Can die (out of season, or not watered)', p, 'dies', { type: 'checkbox' }),
              field('Days without water before it dies', p, 'dryDays', { type: 'number', min: 1, max: 30, width: '220px' })),
            section('Pictures (from assets/decorations, one square at the project\'s pixel size; taller pictures stand up from the square)', prev,
              h('div', { class: 'slot-grid' }, ['Seeds', 'Growth', 'Growth 2', 'Fully grown'].map((n, i) => UI.assetPicker(n, p.stages, i, 'decorations', { onChange: drawPrev })),
                UI.assetPicker('Died', p, 'dead', 'decorations', { onChange: drawPrev }))));
        }
      });
    },

    /* ---------- crafting ---------- */
    recipeName(r) {
      const P = App.proj, nm = id => (P.items.find(i => i.id === id) || { name: id || '?' }).name;
      if (!r || !r.output) return (r && r.id) || '?';
      return (r.output.n > 1 ? r.output.n + '× ' : '') + nm(r.output.item) + ' ← ' + (r.inputs || []).filter(i => i.item).map(i => (i.n > 1 ? i.n + '× ' : '') + nm(i.item)).join(' + ');
    },
    craftingDetail(S) {
      const C = S.crafting = MF.Crafting.withDefaults(S.crafting), P = App.proj;
      const stations = Object.values(P.maps).reduce((n, m) => n + m.events.filter(e => e.pages.some(pg => (pg.commands || []).some(c => c.cmd === 'craft'))).length, 0);
      const stBox = Features.stationsBox(C, 'workbench', 'New crafting station', 'Forge', 'Name (for example Forge, Sewing Table or Alchemy Set)');
      return h('div', null,
        h('p', { class: 'muted' }, C.recipes.length + ' recipe' + (C.recipes.length === 1 ? '' : 's') + ' · ' + (stations ? stations + ' crafting station event' + (stations === 1 ? '' : 's') + ' on the maps' : 'no crafting station on a map yet: in Events mode, right-click a square → Quick event: Crafting station')),
        h('div', { class: 'asset-row' },
          h('button', { class: 'primary small', onclick: () => Features.addCraftStarter() }, 'Add the starter crafting set'),
          h('button', { class: 'small', onclick: () => { DB.tab = 'recipes'; DB.draw(); } }, 'Open Database → Recipes')),
        h('p', { class: 'muted' }, 'The starter set adds Wood, Stone, Plant Fibre and Rope, and three recipes: Rope (2 Plant Fibre), a capture ball (Wood + Stone) and a healing item (Plant Fibre + Rope), using this project\'s own ball and healing items.'),
        field('Players can put any two things together to find recipes they don\'t know yet', C, 'freeCombine', { type: 'checkbox' }),
        h('div', { class: 'field' }, h('span', null, 'Crafting stations (each recipe is made at one; Cooking has its own)'), stBox));
    },
    // The editable list of stations for crafting or cooking (the first, built-in station can't be removed).
    stationsBox(C, keep, title, value, label) {
      const stBox = h('div', { class: 'cc-pieces' });
      const drawSt = () => {
        clear(stBox);
        C.stations.forEach((st, i) => stBox.appendChild(h('div', { class: 'cc-piece' },
          h('input', { type: 'text', value: st.name, class: 'cc-name', oninput: e => { st.name = e.target.value; App.markDirty(); } }),
          h('span', { class: 'muted' }, C.recipes.filter(r => (r.station || keep) === st.id).length + ' recipes · id: ' + st.id),
          h('button', { class: 'icon-btn', title: 'Remove this station', disabled: C.stations.length <= 1 || st.id === keep, onclick: () => { C.stations.splice(i, 1); App.markDirty(); drawSt(); } }, '×'))));
        stBox.appendChild(h('button', { class: 'small', onclick: async () => {
          const name = await UI.prompt(title, value, label); if (!name) return;
          C.stations.push({ id: UI.slug(name, C.stations.map(s => s.id)), name }); App.markDirty(); drawSt();
        } }, '+ Add a station'));
      };
      drawSt();
      return stBox;
    },
    allRecipes() { const S = App.proj.system; return MF.Crafting.withDefaults(S.crafting).recipes.concat(MF.Cooking.withDefaults(S.cooking).recipes); },

    /* ---------- cooking ---------- */
    cookingDetail(S) {
      const C = S.cooking = MF.Cooking.withDefaults(S.cooking), P = App.proj;
      const stations = Object.values(P.maps).reduce((n, m) => n + m.events.filter(e => e.pages.some(pg => (pg.commands || []).some(c => c.cmd === 'cook'))).length, 0);
      return h('div', null,
        h('p', { class: 'muted' }, C.recipes.length + ' recipe' + (C.recipes.length === 1 ? '' : 's') + ' · ' + (stations ? stations + ' cooking station' + (stations === 1 ? '' : 's') + ' on the maps' : 'no cooking station on a map yet: in Events mode, right-click a square → Quick event: Cooking station')),
        h('div', { class: 'asset-row' },
          h('button', { class: 'primary small', onclick: () => Features.addCookStarter() }, 'Add the starter cooking set'),
          h('button', { class: 'small', onclick: () => { DB.tab = 'cooking'; DB.draw(); } }, 'Open Database → Cooking')),
        h('p', { class: 'muted' }, 'The starter set adds shop supplies (Flour, Milk, Sugar, Fresh Water), the foraged things it needs (Red and Blue Berries, Brown Mushroom, Wild Herb), and five dishes that heal monsters: Berry Jam, Mushroom Soup, Herbal Tea, Berry Pie, and Pumpkin Soup if the project has Pumpkins (from Farming). Sell the supplies in a shop, such as a grocer.'),
        field('Players can put any two things together to find recipes they don\'t know yet', C, 'freeCombine', { type: 'checkbox' }),
        h('div', { class: 'field' }, h('span', null, 'Cooking stations (each recipe is cooked at one)'), Features.stationsBox(C, 'cooking_pot', 'New cooking station', 'Oven', 'Name (for example Oven, Grill or Campfire)')));
    },
    async addCookStarter() {
      const P = App.proj, C = P.system.cooking = MF.Cooking.withDefaults(P.system.cooking), ST = MF.Cooking.STARTER;
      await UI.refreshAssets();
      if (!(App.assets.characters || []).includes('characters/cooking-pot.png')) {
        try { const r = await window.api.libraryAdd(P.path, ['characters/cooking-pot.png'], false, P.tilesets.map(t => t.id)); P.credits = Object.assign(P.credits || {}, r.credits || {}); } catch (e) { /* the picker shows (missing) */ }
      }
      const ids = () => P.items.map(i => i.id), key = {};
      let made = 0;
      const ensure = (k, name, it) => { let x = P.items.find(i => i.name === name); if (!x) { x = Object.assign({ id: UI.slug(name, ids()), name }, it); P.items.push(x); made++; } key[k] = x.id; };
      ST.supplies.forEach(([k, name, price, description]) => ensure(k, name, { kind: 'material', use: 'both', price, battleUsable: false, fieldUsable: false, description }));
      ST.foraged.forEach(([k, name, price, description]) => ensure(k, name, { kind: 'material', use: 'both', price, battleUsable: false, fieldUsable: false, description }));
      ST.dishes.forEach(([k, name, price, heal, description]) => ensure(k, name, Object.assign({ kind: 'heal', price, battleUsable: true, fieldUsable: true, description }, heal)));
      let recipes = 0;
      ST.recipes.forEach(([id, ins, out, n, needs]) => {
        if (C.recipes.some(r => r.id === id)) return;
        const byName = nm => (P.items.find(i => i.name === nm) || {}).id;
        if (needs && !byName(needs)) return; // a crop the project hasn't got (Farming's Pumpkin)
        C.recipes.push({ id, station: C.stations[0].id, inputs: ins.map(([k, c]) => ({ item: key[k] || byName(k), n: c })), output: { item: key[out], n }, known: true });
        recipes++;
      });
      App.assetVersion = Date.now(); await UI.refreshAssets(); App.markDirty();
      UI.toast(made || recipes ? 'Added ' + made + ' items and ' + recipes + ' recipes. Sell the supplies in a shop and put a Cooking station on a map.' : 'The starter cooking set is already in this project.');
      DB.draw();
    },
    async addCraftStarter() {
      const P = App.proj, C = P.system.crafting = MF.Crafting.withDefaults(P.system.crafting), ST = MF.Crafting.STARTER;
      let made = 0;
      const ids = () => P.items.map(i => i.id);
      const mat = {};
      ST.materials.forEach(([key, name, price, desc]) => {
        let it = P.items.find(i => i.name === name);
        if (!it) { it = { id: UI.slug(name, ids()), name, kind: 'material', price, battleUsable: false, fieldUsable: false, description: desc }; P.items.push(it); made++; }
        mat[key] = it.id;
      });
      let recipes = 0;
      ST.recipes.forEach(([id, ins, out, n]) => {
        if (C.recipes.some(r => r.id === id)) return;
        const outId = typeof out === 'string' ? mat[out] : (P.items.find(i => i.kind === out.kind) || {}).id;
        if (!outId) return;
        C.recipes.push({ id, station: 'workbench', inputs: ins.map(([k, c]) => ({ item: mat[k], n: c })), output: { item: outId, n }, known: true });
        recipes++;
      });
      App.markDirty();
      UI.toast(made || recipes ? 'Added ' + made + ' materials and ' + recipes + ' recipes. Give materials with events or sell them in shops; put a Crafting station on a map.' : 'The starter crafting set is already in this project.');
      DB.draw();
    },
    // Database → Recipes
    // kind: 'crafting' (Database → Recipes) or 'cooking' (Database → Cooking)
    recipesTab(layout, kind) {
      const P = App.proj, cook = kind === 'cooking';
      const C = cook ? (P.system.cooking = MF.Cooking.withDefaults(P.system.cooking)) : (P.system.crafting = MF.Crafting.withDefaults(P.system.crafting));
      const home = cook ? 'cooking_pot' : 'workbench', tab = cook ? 'cooking' : 'recipes';
      if (!C.enabled && !C.recipes.length) {
        layout.appendChild(h('div', { class: 'db-form' }, h('h2', null, cook ? 'Cooking' : 'Recipes'), h('p', { class: 'muted' }, cook ? 'Cooking recipes are part of Cooking. Turn Cooking on in Database → Features, then add the starter set or your own recipes here.' : 'Recipes are part of Crafting. Turn Crafting on in Database → Features, then add the starter set or your own recipes here.'),
          h('button', { class: 'primary small', onclick: () => { DB.tab = 'features'; Features.page = null; DB.draw(); } }, 'Open Features')));
        return;
      }
      const itemOpts = [['', '(choose an item)']].concat(P.items.map(i => [i.id, i.name]));
      const stName = id => (C.stations.find(s => s.id === id) || { name: id }).name;
      DB.listTab(layout, {
        items: () => C.recipes,
        label: r => Features.recipeName(r) + '  ·  ' + stName(r.station || home),
        make: () => MF.Crafting.recipeDefaults({ id: UI.slug(cook ? 'cook' : 'recipe', Features.allRecipes().map(r => r.id)), station: C.stations[0].id }),
        form: (f, r, relist) => {
          Object.assign(r, MF.Crafting.recipeDefaults(Object.assign({ station: home }, r)));
          const ins = h('div', { class: 'cc-pieces' });
          const drawIns = () => {
            clear(ins);
            r.inputs.forEach((inp, i) => ins.appendChild(h('div', { class: 'cc-piece' },
              h('span', { class: 'muted', style: { width: '20px' } }, i ? '+' : ''),
              field('', inp, 'item', { type: 'select', options: itemOpts, onChange: relist }),
              field('', inp, 'n', { type: 'number', min: 1, max: 99, width: '80px', onChange: relist }),
              h('button', { class: 'icon-btn', title: 'Remove this ingredient', disabled: r.inputs.length <= 1, onclick: () => { r.inputs.splice(i, 1); App.markDirty(); relist(); drawIns(); } }, '×'))));
            ins.appendChild(h('button', { class: 'small', disabled: r.inputs.length >= 6, onclick: () => { r.inputs.push({ item: '', n: 1 }); App.markDirty(); drawIns(); } }, '+ Add an ingredient'));
          };
          drawIns();
          const clash = C.recipes.find(x => x !== r && (x.station || home) === r.station && Object.keys(MF.Crafting.needs(x)).sort().join('|') === Object.keys(MF.Crafting.needs(r)).sort().join('|'));
          f.append(h('h2', null, Features.recipeName(r)), h('div', { class: 'id-line' }, 'id: ' + r.id),
            section(cook ? 'Cooked at' : 'Made at', field('Station', r, 'station', { type: 'select', options: C.stations.map(s => [s.id, s.name]), onChange: relist })),
            section('Ingredients (two by default; the number is how many of each)', ins),
            section(cook ? 'Cooks' : 'Makes', row(field('Item', r.output, 'item', { type: 'select', options: itemOpts, onChange: relist }), field('How many', r.output, 'n', { type: 'number', min: 1, max: 99, width: '100px' }))),
            section('Finding it',
              field('Players know this recipe from the start', r, 'known', { type: 'checkbox' }),
              h('p', { class: 'muted' }, 'Otherwise players find it by putting its ingredients together (if that is allowed in Features → ' + (cook ? 'Cooking' : 'Crafting') + '), or an event teaches it with the command Learn a recipe.'),
              clash ? h('p', { class: 'warn' }, '⚠ ' + Features.recipeName(clash) + ' uses the same ingredients at this station, so putting them together finds the first of the two.') : null));
        }
      });
    },

    /* ---------- mining ---------- */
    miningDetail(S) {
      const M = S.mining = MF.Mining.withDefaults(S.mining), P = App.proj;
      const rocks = Object.values(P.maps).reduce((n, m) => n + m.events.filter(e => e.pages.some(pg => (pg.commands || []).some(c => c.cmd === 'mine'))).length, 0);
      const picks = P.items.filter(i => i.kind === 'farmtool' && i.farmTool === 'pickaxe');
      return h('div', null,
        h('p', { class: 'muted' }, M.rocks.length + ' kind' + (M.rocks.length === 1 ? '' : 's') + ' of rock · ' + picks.length + ' pickaxe' + (picks.length === 1 ? '' : 's') + ' · ' +
          (rocks ? rocks + ' rock' + (rocks === 1 ? '' : 's') + ' on the maps' : 'no rocks on a map yet: in Events mode, right-click a square → Quick event: Mining rock')),
        h('div', { class: 'asset-row' },
          h('button', { class: 'primary small', onclick: () => Features.addMineStarter() }, 'Add the starter mining set'),
          h('button', { class: 'small', onclick: () => { DB.tab = 'rocks'; DB.draw(); } }, 'Open Database → Rocks')),
        h('p', { class: 'muted' }, 'The starter set adds a Pickaxe, four resources (Stone and Copper Ore for crafting and selling, Iron Ore, and Crystal for selling only) and three rocks: Stone Rock, Iron Rock and Crystal Rock. The Crystal Rock sometimes gives this project\'s first evolution item.'),
        h('p', { class: 'muted' }, 'Players need a pickaxe in their bag: they face a rock and press the action button. Each resource item says what it is for (Database → Items → Used for): crafting, selling, or both.'));
    },
    async addMineStarter() {
      const P = App.proj, M = P.system.mining = MF.Mining.withDefaults(P.system.mining), ST = MF.Mining.STARTER;
      const want = [ST.pickaxe[1]].concat(ST.rocks.map(r => r[2]));
      await UI.refreshAssets();
      const have = [].concat(App.assets.pictures || [], App.assets.characters || []), missing = want.filter(k => !have.includes(k));
      if (missing.length) {
        try { const r = await window.api.libraryAdd(P.path, missing, false, P.tilesets.map(t => t.id)); P.credits = Object.assign(P.credits || {}, r.credits || {}); }
        catch (e) { return UI.alert('Could not add the pictures', String(e.message || e)); }
      }
      const ids = () => P.items.map(i => i.id);
      let made = 0;
      if (!P.items.some(i => i.kind === 'farmtool' && i.farmTool === 'pickaxe')) {
        P.items.push({ id: UI.slug(ST.pickaxe[0], ids()), name: ST.pickaxe[0], kind: 'farmtool', farmTool: 'pickaxe', toolPower: ST.pickaxe[2], icon: ST.pickaxe[1], price: 0, battleUsable: false, fieldUsable: true, description: 'Breaks rocks. Face a rock and press the action button.' });
        made++;
      }
      const res = {};
      ST.resources.forEach(([key, name, price, use, desc]) => {
        let it = P.items.find(i => i.name === name);
        if (!it) { it = { id: UI.slug(name, ids()), name, kind: 'material', use, price, battleUsable: false, fieldUsable: false, description: desc }; P.items.push(it); made++; }
        else if (it.kind === 'material' && !it.use) it.use = use;
        res[key] = it.id;
      });
      let rocks = 0;
      ST.rocks.forEach(([id, name, sprite, hardness, hits, respawn, drops]) => {
        if (M.rocks.some(r => r.id === id)) return;
        M.rocks.push({ id, name, sprite, hardness, hits, respawn, drops: drops.map(([k, min, max, chance]) => ({ item: typeof k === 'string' ? res[k] : (P.items.find(i => i.kind === k.kind) || {}).id || '', min, max, chance })).filter(d => d.item) });
        rocks++;
      });
      App.assetVersion = Date.now(); await UI.refreshAssets(); App.markDirty();
      UI.toast(made || rocks ? 'Added ' + made + ' items and ' + rocks + ' kinds of rock. Give the pickaxe with an event, and put rocks on a map.' : 'The starter mining set is already in this project.');
      DB.draw();
    },
    // Database → Rocks
    rocksTab(layout) {
      const P = App.proj, M = P.system.mining = MF.Mining.withDefaults(P.system.mining);
      if (!M.enabled && !M.rocks.length) {
        layout.appendChild(h('div', { class: 'db-form' }, h('h2', null, 'Rocks'), h('p', { class: 'muted' }, 'Rocks are part of Mining. Turn Mining on in Database → Features, then add the starter set or your own rocks here.'),
          h('button', { class: 'primary small', onclick: () => { DB.tab = 'features'; Features.page = null; DB.draw(); } }, 'Open Features')));
        return;
      }
      const itemOpts = Features.dropItemOpts();
      DB.listTab(layout, {
        items: () => M.rocks,
        label: r => r.name + '  ·  ' + (r.drops || []).length + ' drop' + ((r.drops || []).length === 1 ? '' : 's'),
        make: () => MF.Mining.rockDefaults({ id: UI.slug('rock', M.rocks.map(r => r.id)), name: 'New Rock', sprite: (App.assets.characters || []).includes('characters/rock-stone.png') ? 'characters/rock-stone.png' : '', drops: [{ item: '', min: 1, max: 1, chance: 100 }] }),
        refs: r => Object.values(P.maps).reduce((n, m) => n + m.events.filter(e => e.pages.some(pg => (pg.commands || []).some(c => c.cmd === 'mine' && c.rock === r.id))).length, 0),
        form: (f, r, relist) => {
          Object.assign(r, MF.Mining.rockDefaults(r));
          const tbl = Features.dropsTable(r, itemOpts, relist);
          f.append(h('h2', null, r.name), h('div', { class: 'id-line' }, 'id: ' + r.id),
            section('General',
              row(field('Name', r, 'name', { onChange: relist }), field('Hardness (the pickaxe strength it needs)', r, 'hardness', { type: 'number', min: 1, max: 9 }),
                field('Swings to break it', r, 'hits', { type: 'number', min: 1, max: 20 }), field('Comes back after (minutes of play; 0 = never)', r, 'respawn', { type: 'number', min: 0, max: 600 })),
              UI.assetPicker('Sprite (a character sheet; the same picture in every frame is fine)', r, 'sprite', 'characters', { preview: 'charFrame' })),
            section('What it gives', h('p', { class: 'muted', style: { marginTop: 0 } }, 'Each item is given with its chance (100% = always), in an amount between at least and at most. Resources are items of the kind Material; add special items such as evolution items with a low chance.'), tbl));
        }
      });
    },

    /* ---------- drops (mining and foraging) ---------- */
    dropItemOpts() {
      return [['', '(choose an item)']].concat(App.proj.items.map(i => [i.id, i.name + (i.kind === 'material' ? ' (' + ({ craft: 'crafting', sell: 'selling', both: 'crafting & selling' }[i.use || 'both']) + ')' : i.kind === 'evolution' ? ' (evolution item)' : '')]));
    },
    // An editable list of { item, min, max, chance } on obj.drops.
    dropsTable(obj, itemOpts, relist) {
      const tbl = h('div', { class: 'cc-pieces' });
      const draw = () => {
        clear(tbl);
        tbl.appendChild(h('div', { class: 'cc-piece muted drop-head' }, h('span', { style: { flex: 1 } }, 'Item'), h('span', { style: { width: '80px' } }, 'At least'), h('span', { style: { width: '80px' } }, 'At most'), h('span', { style: { width: '90px' } }, 'Chance %'), h('span', { style: { width: '24px' } })));
        obj.drops.forEach((d, i) => tbl.appendChild(h('div', { class: 'cc-piece' },
          field('', d, 'item', { type: 'select', options: itemOpts, onChange: relist }),
          field('', d, 'min', { type: 'number', min: 1, max: 99, width: '80px' }), field('', d, 'max', { type: 'number', min: 1, max: 99, width: '80px' }),
          field('', d, 'chance', { type: 'number', min: 1, max: 100, width: '90px' }),
          h('button', { class: 'icon-btn', title: 'Remove', onclick: () => { obj.drops.splice(i, 1); App.markDirty(); relist(); draw(); } }, '×'))));
        tbl.appendChild(h('button', { class: 'small', onclick: () => { obj.drops.push({ item: '', min: 1, max: 1, chance: 100 }); App.markDirty(); draw(); } }, '+ Add an item'));
      };
      draw();
      return tbl;
    },

    /* ---------- foraging ---------- */
    foragingDetail(S) {
      const F = S.foraging = MF.Foraging.withDefaults(S.foraging), P = App.proj;
      const spots = Object.values(P.maps).reduce((n, m) => n + m.events.filter(e => e.pages.some(pg => (pg.commands || []).some(c => c.cmd === 'forage'))).length, 0);
      return h('div', null,
        h('p', { class: 'muted' }, F.spots.length + ' kind' + (F.spots.length === 1 ? '' : 's') + ' of spot · ' + (spots ? spots + ' spot' + (spots === 1 ? '' : 's') + ' on the maps' : 'no spots on a map yet: in Events mode, right-click a square → Quick event: Foraging spot')),
        h('div', { class: 'asset-row' },
          h('button', { class: 'primary small', onclick: () => Features.addForageStarter() }, 'Add the starter foraging set'),
          h('button', { class: 'small', onclick: () => { DB.tab = 'foraging'; DB.draw(); } }, 'Open Database → Foraging')),
        h('p', { class: 'muted' }, 'The starter set adds Red and Blue Berries, Brown and Glowing Mushrooms and Wild Herbs, and three spots: a Berry Bush (spring and summer), a Mushroom Patch (autumn; it sometimes gives this project\'s first evolution item) and Wild Herbs (all year). Seasons only count when Farming is on.'),
        h('p', { class: 'muted' }, 'Players face a spot and press the action button to pick what grows there, with no tool needed. Then the spot is bare (or gone) until it grows back.'));
    },
    async addForageStarter() {
      const P = App.proj, F = P.system.foraging = MF.Foraging.withDefaults(P.system.foraging), ST = MF.Foraging.STARTER;
      const want = [...new Set(ST.spots.flatMap(s => [s[2], s[3]]).filter(Boolean))];
      await UI.refreshAssets();
      const missing = want.filter(k => !(App.assets.characters || []).includes(k));
      if (missing.length) {
        try { const r = await window.api.libraryAdd(P.path, missing, false, P.tilesets.map(t => t.id)); P.credits = Object.assign(P.credits || {}, r.credits || {}); }
        catch (e) { return UI.alert('Could not add the pictures', String(e.message || e)); }
      }
      const ids = () => P.items.map(i => i.id);
      let made = 0;
      const got = {};
      ST.items.forEach(([key, name, price, use, desc]) => {
        let it = P.items.find(i => i.name === name);
        if (!it) { it = { id: UI.slug(name, ids()), name, kind: 'material', use, price, battleUsable: false, fieldUsable: false, description: desc }; P.items.push(it); made++; }
        got[key] = it.id;
      });
      let spots = 0;
      ST.spots.forEach(([id, name, sprite, emptySprite, respawn, seasons, drops]) => {
        if (F.spots.some(s => s.id === id)) return;
        F.spots.push({ id, name, sprite, emptySprite, respawn, seasons, drops: drops.map(([k, min, max, chance]) => ({ item: typeof k === 'string' ? got[k] : (P.items.find(i => i.kind === k.kind) || {}).id || '', min, max, chance })).filter(d => d.item) });
        spots++;
      });
      App.assetVersion = Date.now(); await UI.refreshAssets(); App.markDirty();
      UI.toast(made || spots ? 'Added ' + made + ' items and ' + spots + ' kinds of spot. Put them on a map with the Foraging spot quick event.' : 'The starter foraging set is already in this project.');
      DB.draw();
    },
    // Database → Foraging
    foragingTab(layout) {
      const P = App.proj, S = P.system, F = S.foraging = MF.Foraging.withDefaults(S.foraging);
      if (!F.enabled && !F.spots.length) {
        layout.appendChild(h('div', { class: 'db-form' }, h('h2', null, 'Foraging'), h('p', { class: 'muted' }, 'Foraging spots are part of Foraging. Turn Foraging on in Database → Features, then add the starter set or your own spots here.'),
          h('button', { class: 'primary small', onclick: () => { DB.tab = 'features'; Features.page = null; DB.draw(); } }, 'Open Features')));
        return;
      }
      const seasons = MF.Farming.withDefaults(S.farming).seasons, farmOn = !!(S.farming && S.farming.enabled);
      const itemOpts = Features.dropItemOpts();
      DB.listTab(layout, {
        items: () => F.spots,
        label: s => s.name + '  ·  ' + (s.drops || []).length + ' item' + ((s.drops || []).length === 1 ? '' : 's') + (s.seasons && s.seasons.length ? ' · ' + s.seasons.map(i => seasons[i]).join(', ') : ''),
        make: () => MF.Foraging.spotDefaults({ id: UI.slug('spot', F.spots.map(s => s.id)), name: 'New Spot', drops: [{ item: '', min: 1, max: 1, chance: 100 }] }),
        refs: sp => Object.values(P.maps).reduce((n, m) => n + m.events.filter(e => e.pages.some(pg => (pg.commands || []).some(c => c.cmd === 'forage' && c.spot === sp.id))).length, 0),
        form: (f, sp, relist) => {
          Object.assign(sp, MF.Foraging.spotDefaults(sp));
          const seasonBoxes = h('div', { class: 'row' }, seasons.map((n, i) => h('label', { class: 'field check' }, h('input', { type: 'checkbox', checked: sp.seasons.includes(i), onchange: e => {
            sp.seasons = sp.seasons.filter(s => s !== i); if (e.target.checked) sp.seasons.push(i); sp.seasons.sort(); App.markDirty(); relist();
          } }), h('span', null, n))));
          f.append(h('h2', null, sp.name), h('div', { class: 'id-line' }, 'id: ' + sp.id),
            section('General',
              row(field('Name', sp, 'name', { onChange: relist }), field('Grows back after (minutes of play; 0 = never)', sp, 'respawn', { type: 'number', min: 0, max: 600 })),
              row(UI.assetPicker('Sprite', sp, 'sprite', 'characters', { preview: 'charFrame' }), UI.assetPicker('When picked (empty = it disappears until it grows back)', sp, 'emptySprite', 'characters', { preview: 'charFrame' }))),
            section('Seasons', h('p', { class: 'muted', style: { marginTop: 0 } }, 'Which seasons it gives things in. Tick none for all year round.' + (farmOn ? '' : ' Seasons come from Farming: while Farming is off, every spot gives things all year.')), seasonBoxes),
            section('What it gives', h('p', { class: 'muted', style: { marginTop: 0 } }, 'Each item is given with its chance (100% = always), in an amount between at least and at most. Add special items, such as evolution items or rare finds, with a low chance.'), Features.dropsTable(sp, itemOpts, relist)));
        }
      });
    },

    /* ---------- the player fights ---------- */
    // Turning it on for the first time gives the player some moves (Punch, Kick, Brace), added to the project if missing.
    setPlayerFight(S, v) {
      const F = S.playerFight = MF.Fighter.withDefaults(S.playerFight), P = App.proj;
      F.enabled = v;
      if (!v || F.moves.length) return;
      if (!(P.types.types || []).some(t => t.id === F.type)) F.type = ((P.types.types || [])[0] || { id: 'normal' }).id;
      MF.Fighter.MOVES.forEach(m => { if (!P.moves.some(x => x.id === m.id)) P.moves.push(Object.assign({}, m, { type: (P.types.types || []).some(t => t.id === m.type) ? m.type : F.type })); });
      F.moves = MF.Fighter.MOVES.map(m => m.id);
    },
    playerFightDetail(S) {
      const F = S.playerFight = MF.Fighter.withDefaults(S.playerFight), P = App.proj;
      const moveOpts = [['', '(none)']].concat(P.moves.map(m => [m.id, m.name + ' (' + m.type + ', ' + (m.category === 'status' ? 'status' : 'power ' + m.power) + ')']));
      const slots = { v: [0, 1, 2, 3].map(i => F.moves[i] || '') };
      const setMoves = () => { F.moves = slots.v.filter(Boolean); App.markDirty(); };
      const prev = h('div', { class: 'pf-preview' });
      const drawPrev = () => {
        clear(prev);
        if (F.picture) { UI.loadImage(F.picture).then(img => { if (img) prev.appendChild(h('img', { src: img.src })); }); return; }
        const rel = (S.player || {}).sprite;
        if (!rel) return prev.appendChild(h('span', { class: 'muted' }, 'No player sprite set (System → Player).'));
        UI.loadImage(rel).then(img => {
          if (!img) return;
          const fw = img.width / 3, fh = img.height / 4, k = Math.max(1, Math.round(64 / fw)), c = h('canvas', { width: fw * k, height: fh * k });
          const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(img, fw, 3 * fh, fw, fh, 0, 0, fw * k, fh * k);
          prev.appendChild(c);
        });
      };
      drawPrev();
      return h('div', null,
        h('p', { class: 'muted' }, 'In wild battles, the player fights when they have no monster that can fight. They use the stats and moves below, never gain experience, and keep their HP between battles until they rest (a healer, a bed, or a blackout). Trainer battles still need a monster.'),
        field('The player also steps in when all their monsters have fainted (wild battles)', F, 'stepIn', { type: 'checkbox' }),
        h('div', { class: 'row', style: { alignItems: 'flex-end', gap: '14px' } },
          UI.assetPicker('Battle picture (empty = the player\'s own sprite, seen from behind)', F, 'picture', 'monsters', { onChange: drawPrev }), prev),
        h('div', { class: 'slot-grid' },
          field('Type', F, 'type', { type: 'select', options: (P.types.types || []).map(t => [t.id, t.name || t.id]) }),
          field('Level (used in the damage sums; it never changes)', F, 'level', { type: 'number', min: 1, max: 100 })),
        h('div', { class: 'pf-stats' }, MF.Fighter.STATS.map(k => field({ hp: 'HP', atk: 'Attack', def: 'Defense', spa: 'Sp. Atk', spd: 'Sp. Def', spe: 'Speed' }[k], F.stats, k, { type: 'number', min: 1, max: 999 }))),
        h('p', { class: 'muted' }, 'To start with, the player is about as strong as a level 5 monster. Raise the numbers to make the early fights easier.'),
        h('div', { class: 'slot-grid' }, [0, 1, 2, 3].map(i => field('Move ' + (i + 1), slots.v, i, { type: 'select', options: moveOpts, onChange: setMoves }))),
        h('p', { class: 'muted' }, 'Turning this on added Punch, Kick and Brace to Database → Moves (if they weren\'t there). Change them there, or pick any other moves.'),
        h('h4', { class: 'pf-head' }, 'Levelling up'),
        field('The player gains experience and levels up, like a monster', F, 'levelUp', { type: 'checkbox', onChange: () => DB.draw() }),
        F.levelUp ? h('div', null,
          h('div', { class: 'slot-grid' },
            field('How fast they level up', F, 'growth', { type: 'select', options: [['fast', 'Fast'], ['medium', 'Medium'], ['slow', 'Slow'], ['erratic', 'Erratic']] }),
            field('Highest level', F, 'maxLevel', { type: 'number', min: 1, max: 100 })),
          h('p', { class: 'muted', style: { marginBottom: 0 } }, 'Each new level adds:'),
          h('div', { class: 'pf-stats' }, MF.Fighter.STATS.map(k => field(MF.Fighter.STAT_NAMES[k] + ' +', F.perLevel, k, { type: 'number', min: 0, max: 99 }))),
          h('p', { class: 'muted' }, 'The stats above are the player\'s stats at the starting level. They gain experience from wild monsters they help to beat.')) :
          h('p', { class: 'muted' }, 'Off: the player stays at the starting level and their stats only change with gear.'),
        h('h4', { class: 'pf-head' }, 'Equipment'),
        field('Players can equip gear (weapons, armour and accessories) to raise their stats', F, 'useGear', { type: 'checkbox', onChange: () => DB.draw() }),
        F.useGear ? h('div', null,
          h('p', { class: 'muted' }, P.items.filter(i => i.kind === 'gear').length + ' piece(s) of gear. Gear is an item of the kind “Gear for the player”: choose its slot and how much it adds to each stat in Database → Items. Players equip it from Equipment in the menu or by using it from the bag; sell better gear in shops further into the game.'),
          h('button', { class: 'small', onclick: () => Features.addStarterGear() }, 'Add the starter gear')) : null);
    },
    addStarterGear() {
      const P = App.proj, ids = () => P.items.map(i => i.id);
      let made = 0;
      MF.Fighter.GEAR.forEach(([name, slot, bonus, price, description]) => {
        if (P.items.some(i => i.name === name)) return;
        P.items.push({ id: UI.slug(name, ids()), name, kind: 'gear', gear: { slot, bonus: Object.assign({}, bonus) }, price, battleUsable: false, fieldUsable: true, description });
        made++;
      });
      App.markDirty();
      UI.toast(made ? 'Added ' + made + ' pieces of gear (a Wooden Stick, Iron Sword, Leather Jacket, Iron Armour and Lucky Charm). Sell them in shops or give them with events.' : 'The starter gear is already in this project.');
      DB.draw();
    },

    /* ---------- character creator ---------- */
    async setCreator(S, v) {
      S.creator = MF.Creator.withDefaults(S.creator);
      S.creator.enabled = v;
      if (!v) return;
      // Copy any built-in creator pictures the project doesn't have yet from the asset library.
      await UI.refreshAssets();
      const have = App.assets.characters || [];
      const want = MF.Creator.ART.filter(rel => !have.includes(rel));
      if (want.length) {
        try {
          const r = await window.api.libraryAdd(App.proj.path, want, false, App.proj.tilesets.map(t => t.id));
          App.proj.credits = Object.assign(App.proj.credits || {}, r.credits || {});
          await UI.refreshAssets();
          if (r.copied.length) UI.toast('Added ' + r.copied.length + ' character creator pictures to the project');
        } catch (e) { UI.alert('Could not add the pictures', String(e.message || e)); }
      }
    },
    creatorSummary(S) {
      const c = MF.Creator.withDefaults(S.creator), n = l => MF.Creator.offered(l).length;
      return h('div', null,
        h('p', { class: 'muted' }, n(c.skins) + ' skin colours · ' + n(c.hairs) + ' hair styles in ' + n(c.hairColours) + ' colours · ' + n(c.tops) + ' tops and ' + n(c.bottoms) + ' bottoms in ' + n(c.clothesColours) + ' colours. ' +
          (c.atStart ? 'Opens when a new game starts.' : 'Opens only from events (Open a screen → Character creator).')),
        h('button', { class: 'primary small', onclick: () => { Features.page = 'creator'; DB.draw(); } }, 'Set up the character creator…'));
    },
    creatorPage(f, S) {
      const c = S.creator = MF.Creator.withDefaults(S.creator);
      const redraw = () => { Features.creatorPage(clear(f), S); };
      const changed = () => { App.markDirty(); Features.drawPreview(c); };
      f.append(h('div', { class: 'row', style: { alignItems: 'center' } },
        h('button', { class: 'small', onclick: () => { Features.page = null; DB.draw(); } }, '← All features'),
        h('img', { class: 'ft-icon small', src: ICON('character-creator'), alt: '' }), h('h2', { style: { margin: 0 } }, 'Character creator')),
        h('div', { class: 'id-line' }, 'Choose what players can pick. Untick anything you don\'t want to offer. Hair, tops and bottoms drawn in shades of grey take the colour the player picks; pictures with colours of their own are used as they are.'));
      // preview
      const cv = h('canvas', { class: 'cc-ed-preview', width: 48, height: 64 });
      Features.preview = { cv, look: Features.preview && Features.preview.look || null, imgs: {} };
      const pv = h('div', { class: 'cc-ed-side' }, cv,
        h('button', { class: 'small', onclick: () => { Features.preview.look = Features.randomLook(c); Features.drawPreview(c); } }, '🎲 Try another look'),
        h('p', { class: 'muted pe-small' }, 'A preview of the player, using the ticked choices.'));
      const main = h('div', { class: 'cc-ed-main' },
        section('When it opens', field('Open the character creator when a new game starts', c, 'atStart', { type: 'checkbox' }),
          h('p', { class: 'muted' }, 'Events can open it at any time too: add the command Open a screen → Character creator (for example on a mirror).'),
          field('Players can choose no hair', c, 'allowNoHair', { type: 'checkbox' })),
        section('Name', field('Players type their name (a Name row at the top of the creator)', c, 'askName', { type: 'checkbox' }),
          field('Longest name (letters)', c, 'nameMax', { type: 'number', min: 1, max: 16, width: '180px' }),
          h('p', { class: 'muted' }, 'Players type on the keyboard, or pick letters with the arrow keys, a controller or the on-screen buttons. The name starts as the Default name in System → Player.')),
        section('Body', UI.assetPicker('Body (a character sheet with the skin drawn in greys)', c, 'body', 'characters', { preview: 'charFrame', onChange: changed })),
        Features.colourList('Skin colours', c, 'skins', MF.Creator.SKINS, changed, redraw),
        Features.pieceList('Hair styles', c, 'hairs', 'hair', changed, redraw),
        Features.colourList('Hair colours', c, 'hairColours', MF.Creator.HAIR_COLOURS, changed, redraw),
        Features.pieceList('Tops', c, 'tops', 'top', changed, redraw),
        Features.pieceList('Bottoms', c, 'bottoms', 'bottoms', changed, redraw),
        Features.colourList('Clothes colours (tops and bottoms)', c, 'clothesColours', MF.Creator.CLOTHES_COLOURS, changed, redraw));
      f.appendChild(h('div', { class: 'cc-ed' }, main, pv));
      Features.drawPreview(c);
    },
    // A list of colours: tick to offer, click the swatch to change it, name, remove; add and reset.
    colourList(title, c, key, basics, changed, redraw) {
      const list = c[key];
      const grid = h('div', { class: 'cc-colours' }, list.map((col, i) => h('div', { class: 'cc-colour' + (col.on === false ? ' off' : '') },
        h('input', { type: 'checkbox', checked: col.on !== false, title: 'Offer this colour', onchange: e => { col.on = e.target.checked; e.target.closest('.cc-colour').classList.toggle('off', !col.on); changed(); } }),
        h('input', { type: 'color', value: col.color, title: 'Change the colour', oninput: e => { col.color = e.target.value; changed(); } }),
        h('input', { type: 'text', value: col.name, class: 'cc-name', oninput: e => { col.name = e.target.value; App.markDirty(); } }),
        h('button', { class: 'icon-btn', title: 'Remove this colour', onclick: () => { list.splice(i, 1); App.markDirty(); redraw(); } }, '×'))));
      return section(title + ' (' + MF.Creator.offered(list).length + ' offered)', grid,
        h('div', { class: 'asset-row' },
          h('button', { class: 'small', onclick: () => { list.push({ name: 'New colour', color: '#888888', on: true }); App.markDirty(); redraw(); } }, '+ Add a colour'),
          h('button', { class: 'small', onclick: () => { list.forEach(x => { x.on = true; }); App.markDirty(); redraw(); } }, 'Tick all'),
          h('button', { class: 'small', onclick: () => { list.forEach(x => { x.on = false; }); App.markDirty(); redraw(); } }, 'Untick all'),
          h('button', { class: 'small', title: 'Put back the basic colours (your own colours are removed)', onclick: () => { c[key] = MF.Creator.defaults()[key]; App.markDirty(); redraw(); } }, 'Reset to the basic colours')));
    },
    // A list of pictures (hair styles, tops, bottoms): tick to offer, name, picture (import or draw your own), remove.
    pieceList(title, c, key, word, changed, redraw) {
      const list = c[key];
      const rows = list.map((p, i) => h('div', { class: 'cc-piece' + (p.on === false ? ' off' : '') },
        h('input', { type: 'checkbox', checked: p.on !== false, title: 'Offer this ' + word, onchange: e => { p.on = e.target.checked; e.target.closest('.cc-piece').classList.toggle('off', !p.on); changed(); } }),
        h('input', { type: 'text', value: p.name, class: 'cc-name', oninput: e => { p.name = e.target.value; App.markDirty(); } }),
        UI.assetPicker('', p, 'sheet', 'characters', { preview: 'charFrame', onChange: changed }),
        h('button', { class: 'icon-btn', title: 'Move up', disabled: i === 0, onclick: () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; App.markDirty(); redraw(); } }, '▲'),
        h('button', { class: 'icon-btn', title: 'Remove', onclick: () => { list.splice(i, 1); App.markDirty(); redraw(); } }, '×')));
      return section(title + ' (' + MF.Creator.offered(list).length + ' offered)', h('div', { class: 'cc-pieces' }, rows),
        h('div', { class: 'asset-row' },
          h('button', { class: 'small', onclick: () => { list.push({ name: 'New ' + word, sheet: '', on: true }); App.markDirty(); redraw(); } }, '+ Add a ' + word),
          h('button', { class: 'small', title: 'Put back the built-in ' + word + ' pictures (your own are removed from this list, not from the project)', onclick: () => { c[key] = MF.Creator.defaults()[key]; App.markDirty(); redraw(); } }, 'Reset to the built-in ones')),
        h('p', { class: 'muted pe-small' }, 'Use Import… to upload your own picture, or New… to draw one. It must be laid out like the body: 3 frames across and 4 rows (down, left, right, up), transparent except for the ' + word + '.'));
    },
    randomLook(c) {
      const C = MF.Creator, pick = (l, k) => { const o = C.offered(l); return o.length ? o[Math.floor(Math.random() * o.length)][k] : ''; };
      return { skin: pick(c.skins, 'color'), hair: pick(c.hairs, 'sheet'), hairColour: pick(c.hairColours, 'color'), top: pick(c.tops, 'sheet'), topColour: pick(c.clothesColours, 'color'), bottom: pick(c.bottoms, 'sheet'), bottomColour: pick(c.clothesColours, 'color') };
    },
    drawPreview(c) {
      const P = Features.preview; if (!P || !document.body.contains(P.cv)) return;
      const look = P.look || MF.Creator.firstLook(c);
      const need = MF.Creator.layers(c, look).map(l => l.sheet).filter(r => !(r in P.imgs));
      if (need.length) { need.forEach(r => { P.imgs[r] = null; UI.loadImage(r).then(img => { P.imgs[r] = img || false; Features.drawPreview(c); }); }); return; }
      const sheet = MF.Creator.compose(c, look, r => P.imgs[r] || null);
      const g = P.cv.getContext('2d');
      if (!sheet) { g.clearRect(0, 0, P.cv.width, P.cv.height); return; }
      const fw = sheet.width / 3, fh = sheet.height / 4;
      P.cv.width = fw * 4 + 12; P.cv.height = fh;
      g.imageSmoothingEnabled = false;
      for (let d = 0; d < 4; d++) g.drawImage(sheet, fw, d * fh, fw, fh, d * (fw + 4), 0, fw, fh); // facing down, left, right, up
    }
  };
})();
