/* Foraging in the game: a foraging spot (the Foraging spot quick event, command 'forage') gives its items when the
   player presses the action button, then shows its picked picture (or disappears) until it grows back.
   With Farming's seasons on, a spot only gives things in its seasons. Rules: src/shared/foraging.js. */
(function () {
  'use strict';
  const { message } = RUI;

  const Forage = window.Forage = {
    on(G) { return !!(G.cfg.foraging && G.cfg.foraging.enabled); },
    spot(G, id) { const s = (G.cfg.foraging.spots || []).find(s => s.id === id); return s ? MF.Foraging.spotDefaults(s) : null; },
    spotOf(G, ev) { const pg = ev.data.pages[0], c = pg && (pg.commands || []).find(c => c.cmd === 'forage'); return c ? Forage.spot(G, c.spot) : null; },
    entry(G, ev) {
      if (!G.state || !G.state.foraged || !G.map) return null;
      const k = G.map.id + ':' + ev.data.id, e = G.state.foraged[k];
      if (!e) return null;
      if (MF.Foraging.gone(e, G.state.playTime)) return e;
      delete G.state.foraged[k]; return null;
    },
    season(G) { return window.Farm && Farm.on(G) ? Farm.season(G) : null; },
    // Nothing to pick: picked and not grown back yet, or out of season.
    bare(G, ev) {
      if (Forage.entry(G, ev)) return true;
      const sp = Forage.spotOf(G, ev);
      return !!sp && !MF.Foraging.inSeason(sp, Forage.season(G));
    },
    // Used by G.pageFor: a bare spot with no picked picture disappears.
    hidden(G, ev) { if (!Forage.on(G)) return false; const sp = Forage.spotOf(G, ev); return !!sp && !sp.emptySprite && Forage.bare(G, ev); },
    // Used by G.charList: a bare spot shows its picked picture.
    sprite(G, ev, normal) { if (!Forage.on(G)) return normal; const sp = Forage.spotOf(G, ev); return sp && sp.emptySprite && Forage.bare(G, ev) ? sp.emptySprite : normal; },
    tick(G) {
      if (!G.map || !G.state || !G.state.foraged) return;
      const pre = G.map.id + ':';
      if (Object.keys(G.state.foraged).some(k => k.startsWith(pre) && !MF.Foraging.gone(G.state.foraged[k], G.state.playTime))) G.refreshPages();
    },
    // The 'forage' command.
    async pick(G, ev, spotId) {
      if (!Forage.on(G)) return;
      const sp = Forage.spot(G, spotId);
      if (!sp) return message('This spot isn\'t set up yet (choose its kind in the event).');
      const season = Forage.season(G);
      if (!MF.Foraging.inSeason(sp, season)) return message('Nothing grows here in ' + G.cfg.farming.seasons[season] + '.');
      if (Forage.entry(G, ev)) return message('There\'s nothing left to pick. Come back later.');
      const got = MF.Foraging.roll(sp).filter(d => G.db.item(d.item));
      got.forEach(d => { G.state.bag[d.item] = (G.state.bag[d.item] || 0) + d.n; });
      G.state.foraged = G.state.foraged || {};
      G.state.foraged[G.map.id + ':' + ev.data.id] = { at: G.state.playTime, back: Math.max(0, +sp.respawn || 0) * 60 };
      G.refreshPages();
      GameAudio.se('item');
      await message(got.length ? G.state.playerName + ' found ' + got.map(d => (d.n > 1 ? d.n + '× ' : '') + G.db.item(d.item).name).join(', ') + '!' : 'There was nothing worth picking.');
    }
  };
})();
