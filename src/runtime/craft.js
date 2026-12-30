/* Crafting and cooking in the game: a station (an event with the Open crafting or Cook command, such as a workbench
   or a cooking pot) lists the recipes the player knows there, showing what each needs and what the bag has. Players
   can also put any two things together to find new recipes (if the game maker allows it).
   kind is 'crafting' (G.cfg.crafting) or 'cooking' (G.cfg.cooking): both use the same recipe rules,
   src/shared/crafting.js; cooking's settings are in src/shared/cooking.js. */
(function () {
  'use strict';
  const { el, esc, message, choose } = RUI;
  const C = () => MF.Crafting;

  const Craft = window.Craft = {
    cfg(G, kind) { return G.cfg[kind === 'cooking' ? 'cooking' : 'crafting'] || { stations: [], recipes: [] }; },
    on(G, kind) { return !!Craft.cfg(G, kind).enabled; },
    learned(G) { return (G.state.recipes = G.state.recipes || {}); },
    station(G, id, kind) { const c = Craft.cfg(G, kind), s = c.stations.find(s => s.id === id) || c.stations[0]; return s || { id: 'workbench', name: 'Workbench' }; },
    recipes(G, station, kind) { return Craft.cfg(G, kind).recipes.map(r => C().recipeDefaults(r)).filter(r => r.station === station && r.output.item && G.db.item(r.output.item)); },
    // Any recipe by id, crafting or cooking.
    find(G, id) { return Craft.cfg(G, 'crafting').recipes.concat(Craft.cfg(G, 'cooking').recipes).find(r => r.id === id) || null; },
    itemName(G, id) { const it = G.db.item(id); return it ? it.name : id; },
    // "2× Plant Fibre (have 3), 1× Stone (have 0)"
    needText(G, r) {
      const m = C().needs(r), bag = G.state.bag;
      return Object.keys(m).map(id => m[id] + '× ' + Craft.itemName(G, id) + ' (' + (bag[id] || 0) + ')').join(' + ');
    },
    // Open the station's crafting screen. Returns when the player leaves it.
    async open(G, stationId, opts) {
      opts = opts || {};
      const kind = opts.kind || 'crafting';
      if (!Craft.on(G, kind)) return;
      const st = Craft.station(G, stationId, kind), cfg = Craft.cfg(G, kind), bag = G.state.bag, verb = kind === 'cooking' ? 'cooked' : 'made';
      let idx = 0;
      for (;;) {
        const list = Craft.recipes(G, st.id, kind).filter(r => C().known(r, Craft.learned(G)));
        const rows = [];
        if (cfg.freeCombine) rows.push({ label: '✚ Put two things together…', combine: true });
        list.forEach(r => { const n = C().times(r, bag); rows.push({ label: (r.output.n > 1 ? r.output.n + '× ' : '') + Craft.itemName(G, r.output.item), right: n ? '✓' + (n > 1 ? ' ×' + n : '') : '', r, can: n > 0 }); });
        if (!list.length) rows.push({ label: cfg.freeCombine ? '(no recipes found yet)' : '(no recipes yet)', disabled: true });
        const help = el('div', 'win craft-help', '');
        Object.assign(help.style, { left: '6px', right: '6px', bottom: '6px', fontSize: '9px' });
        document.getElementById('ui').appendChild(help);
        const show = i => { const row = rows[i]; help.innerHTML = row && row.r ? '<b>Needs:</b> ' + esc(Craft.needText(G, row.r)) + (row.can ? '' : ' <span class="muted">· not enough yet</span>') : row && row.combine ? 'Choose two things from your bag to see what they make.' : ''; };
        const c = await choose({ title: opts.title || st.name, items: rows, left: 6, top: 6, w: 200, maxH: G.screen.height - 60, index: Math.min(idx, rows.length - 1), onMove: show });
        help.remove();
        if (c < 0) return;
        idx = c;
        const row = rows[c];
        if (row.combine) { await Craft.combine(G, st, kind); continue; }
        if (!row.can) { GameAudio.se('buzzer'); await message('You don\'t have everything for that yet.'); continue; }
        C().make(row.r, bag);
        GameAudio.se('item');
        await message(G.state.playerName + ' ' + verb + ' ' + (row.r.output.n > 1 ? row.r.output.n + '× ' : '') + Craft.itemName(G, row.r.output.item) + '!');
      }
    },
    // Put two things from the bag together. If they make something at this station, make it and remember the recipe.
    async combine(G, st, kind) {
      const verb = kind === 'cooking' ? 'cooked' : 'made';
      const bag = G.state.bag;
      const ids = Object.keys(bag).filter(id => bag[id] > 0 && G.db.item(id) && G.db.item(id).kind !== 'key' && MF.Mining.forCrafting(G.db.item(id))); // selling-only resources aren't for crafting
      if (!ids.length) return message('Your bag is empty.');
      const pick = async (title, skip) => {
        const opts = ids.filter(id => !(skip === id && bag[id] < 2)).map(id => ({ label: Craft.itemName(G, id), right: '×' + bag[id], id }));
        const c = await choose({ title, items: opts, left: 6, top: 6, w: 200, maxH: G.screen.height - 30 });
        return c < 0 ? null : opts[c].id;
      };
      const a = await pick('First thing'); if (!a) return;
      const b = await pick('Put it with…', a); if (!b) return;
      const r = C().match(Craft.cfg(G, kind).recipes.map(x => C().recipeDefaults(x)), st.id, [a, b]);
      if (!r) { GameAudio.se('buzzer'); return message('Nothing happened. Those don\'t make anything here.'); }
      const isNew = !C().known(r, Craft.learned(G));
      if (C().times(r, bag) < 1) {
        Craft.learned(G)[r.id] = true;
        return message('Those could make ' + Craft.itemName(G, r.output.item) + ', but you need ' + Craft.needText(G, r) + '.' + (isNew ? ' (New recipe!)' : ''));
      }
      C().make(r, bag); Craft.learned(G)[r.id] = true;
      GameAudio.se('item');
      await message(G.state.playerName + ' ' + verb + ' ' + (r.output.n > 1 ? r.output.n + '× ' : '') + Craft.itemName(G, r.output.item) + '!' + (isNew ? ' New recipe!' : ''));
    },
    learn(G, id) { Craft.learned(G)[id] = true; }
  };
})();
