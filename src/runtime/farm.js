/* Farming in the game: till the ground with a hoe, plant seeds, water them each day, harvest with the scythe
   (or by hand). Works on maps marked "Players can farm on this map". Settings and growth rules:
   src/shared/farming.js. The state is G.state.farm (day, clock, held item, plots per map). */
(function () {
  'use strict';
  const { el, esc, message, toast } = RUI;
  const DIRV = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };
  const F = () => MF.Farming;

  const Farm = window.Farm = {
    on(G) { return !!(G.cfg.farming && G.cfg.farming.enabled); },
    here(G) { return Farm.on(G) && !!(G.map && G.map.farmable); },
    st(G) {
      const s = G.state.farm = G.state.farm || {};
      if (!s.day) s.day = 1;
      s.clock = s.clock || 0; s.plots = s.plots || {};
      return s;
    },
    plots(G, mapId) { const s = Farm.st(G); return (s.plots[mapId || G.map.id] = s.plots[mapId || G.map.id] || {}); },
    plot(G, x, y) { return G.map ? Farm.plots(G)[x + ',' + y] : null; },
    plant(G, id) { const p = (G.cfg.farming.plants || []).find(p => p.id === id); return p ? F().plantDefaults(p) : null; },
    label(G) { return F().label(G.cfg.farming, Farm.st(G).day); },
    season(G) { return F().seasonOf(G.cfg.farming, Farm.st(G).day); },

    /* ---------- days ---------- */
    tick(G, dt) {
      if (!Farm.on(G) || !G.state) return;
      const mins = +G.cfg.farming.dayMinutes || 0; if (mins <= 0) return;
      const s = Farm.st(G);
      s.clock += dt;
      if (s.clock >= mins * 60) { s.clock = 0; Farm.nextDay(G); }
    },
    // A night passes: every planted square in every map grows (or dries out, or dies out of season).
    nextDay(G, quiet) {
      const s = Farm.st(G), prev = s.day;
      s.day = prev + 1; s.clock = 0;
      const season = Farm.season(G);
      Object.values(s.plots).forEach(map => Object.values(map).forEach(plot => F().grow(plot, Farm.plant(G, plot.p), prev, season)));
      if (G.dbg) G.dbg('trace', 'Farming: a new day: ' + Farm.label(G) + '.');
      if (!quiet) toast(Farm.label(G));
      Farm.hud(G);
    },

    /* ---------- holding a tool or seeds ---------- */
    held(G) { const id = Farm.st(G).held; return id && G.state.bag[id] > 0 ? G.db.item(id) : null; },
    // Choosing a tool or seeds in the bag: hold it (or put it away if it was already held).
    hold(G, id) {
      const s = Farm.st(G);
      if (s.held === id) { s.held = null; toast('Put away'); }
      else { s.held = id; toast('Holding ' + G.db.item(id).name + (Farm.here(G) ? ': face the ground and press the action button' : '')); }
      Farm.hud(G);
    },
    // The little box at the top left: the day and season, and what the player is holding.
    hud(G) {
      let box = document.getElementById('farm-hud');
      const show = Farm.on(G) && G.scene === 'map' && G.map && (Farm.here(G) || Farm.held(G));
      if (!show) { if (box) box.remove(); return; }
      if (!box) { box = el('div', 'farm-hud'); box.id = 'farm-hud'; document.getElementById('ui').appendChild(box); }
      const it = Farm.held(G);
      const icon = it && it.icon ? '<img src="' + esc(G.asset(it.icon)) + '">' : '';
      const html = '<span class="fh-day">' + esc(Farm.label(G)) + '</span>' + (it ? '<span class="fh-held">' + icon + esc(it.name) + (it.kind === 'seed' ? ' ×' + G.state.bag[it.id] : '') + '</span>' : '');
      if (box.innerHTML !== html) box.innerHTML = html;
    },

    /* ---------- the action button ---------- */
    // Is there something to do on the square in front of the player? (Checked after events and furniture.)
    wants(G, x, y) { return Farm.here(G) && (!!Farm.plot(G, x, y) || !!Farm.held(G)); },
    tillable(G, x, y) {
      const m = G.map, p = G.player;
      if (x < 0 || y < 0 || x >= m.width || y >= m.height || (p.x === x && p.y === y)) return false;
      if (!G.flagsAt(x, y).pass) return false;
      if (G.evs.some(e => e.x === x && e.y === y && e.page >= 0)) return false;
      if (window.Home && Home.at && Home.at(G, x, y)) return false;
      return true;
    },
    async act(G, x, y) {
      const plots = Farm.plots(G), key = x + ',' + y, plot = plots[key], it = Farm.held(G), s = Farm.st(G);
      const plant = plot && Farm.plant(G, plot.p);
      const tool = it && it.kind === 'farmtool' ? it.farmTool : it && it.kind === 'seed' ? 'seed' : null;
      // Ready to pick: by hand or with the scythe
      if (plot && F().ready(plot, plant) && (!tool || tool === 'scythe' || tool === 'water')) return Farm.harvest(G, plot, plant);
      if (tool === 'hoe') {
        if (!plot) { if (!Farm.tillable(G, x, y)) return toast('You can\'t dig here.'); plots[key] = { w: 0 }; GameAudio.se('cursor'); return; }
        if (plot.dead) { delete plot.p; plot.dead = false; plot.age = 0; plot.dry = 0; GameAudio.se('cursor'); return toast('Cleared'); }
        return toast(plot.p ? 'Something is growing here.' : 'The ground is already dug.');
      }
      if (tool === 'water') {
        if (!plot) return toast('Dig the ground with a hoe first.');
        if (plot.w === s.day) return toast('Already watered today.');
        plot.w = s.day; GameAudio.se('cursor'); return toast('Watered');
      }
      if (tool === 'scythe') {
        if (!plot) return toast('Nothing to cut here.');
        if (plot.dead || !plot.p) { delete plots[key]; GameAudio.se('cursor'); return toast('Cleared'); }
        return toast(plant ? plant.name + ' isn\'t ready yet.' : 'Nothing to cut here.');
      }
      if (tool === 'seed') {
        const sp = Farm.plant(G, it.seedPlant);
        if (!sp) return message('These seeds don\'t grow into anything yet (set their plant in Database → Items).');
        if (!plot) return toast('Dig the ground with a hoe first.');
        if (plot.p) return toast('Something is already planted here.');
        if (!F().inSeason(sp, Farm.season(G))) return message(sp.name + ' doesn\'t grow in ' + G.cfg.farming.seasons[Farm.season(G)] + '.');
        Object.assign(plot, { p: sp.id, age: 0, dry: 0, dead: false });
        G.state.bag[it.id]--; if (G.state.bag[it.id] <= 0) { delete G.state.bag[it.id]; s.held = null; }
        GameAudio.se('cursor'); Farm.hud(G);
        return toast('Planted ' + sp.name);
      }
      // Nothing held: say how the square is doing
      if (plot && plot.dead) return message('This ' + (plant ? plant.name.toLowerCase() : 'plant') + ' has died. Clear it with a hoe or a scythe.');
      if (plot && plant) {
        const left = Math.max(0, plant.days - (plot.age || 0));
        return message(plant.name + ': ' + left + ' more day' + (left === 1 ? '' : 's') + ' to grow.' + (plant.needsWater ? (plot.w === s.day ? ' Watered today.' : ' It needs water today.') : ''));
      }
      if (plot) return toast(plot.w === s.day ? 'Dug and watered.' : 'Dug ground, ready for seeds.');
    },
    async harvest(G, plot, plant) {
      const n = F().harvest(plot, plant), item = G.db.item(plant.harvestItem);
      GameAudio.se('item');
      if (!item) return message('You picked the ' + plant.name.toLowerCase() + ', but it doesn\'t give an item yet (set it in Database → Plants).');
      G.state.bag[item.id] = (G.state.bag[item.id] || 0) + n;
      await message(G.state.playerName + ' harvested ' + (n > 1 ? n + '× ' : '') + item.name + '!');
    },

    /* ---------- drawing ---------- */
    // Dug ground (darker when watered), under everything that stands on the map.
    drawFloor(G, g, cx, cy, row) {
      if (!Farm.on(G) || !G.state || !G.map || !(G.state.farm && G.state.farm.plots[G.map.id])) return;
      const T = G.tileSize, today = Farm.st(G).day;
      Object.entries(Farm.plots(G)).forEach(([k, plot]) => {
        const [x, y] = k.split(',').map(Number);
        if (row != null && y !== row) return;
        const X = x * T - cx, Y = y * T - cy, wet = plot.w === today, u = Math.max(1, Math.round(T / 16));
        g.fillStyle = wet ? '#4a2f22' : '#7a5236'; g.fillRect(X + u, Y + u, T - 2 * u, T - 2 * u);
        g.fillStyle = wet ? '#3a2219' : '#5e3d27';
        for (let r = 0; r < 3; r++) g.fillRect(X + 3 * u, Y + Math.round(T * (0.25 + r * 0.25)), T - 6 * u, u);
      });
    },
    // Plants stand on the map like characters, so the player walks in front of or behind tall ones.
    sprites(G, cx, cy) {
      if (!Farm.on(G) || !G.state || !G.map || !(G.state.farm && G.state.farm.plots[G.map.id])) return [];
      const T = G.tileSize, out = [];
      Object.entries(Farm.plots(G)).forEach(([k, plot]) => {
        if (!plot.p) return;
        const [x, y] = k.split(',').map(Number), plant = Farm.plant(G, plot.p);
        const st = F().stage(plot, plant), rel = st === 'dead' ? (plant && plant.dead) : plant && plant.stages[st];
        const img = G.img(rel); if (!img) return;
        const w = img.width, h = img.height;
        out.push({ c: { py: y - 0.01 }, draw: g => g.drawImage(img, Math.round(x * T + (T - w) / 2 - cx), Math.round(y * T + T - h - cy)) });
      });
      return out;
    }
  };
})();
