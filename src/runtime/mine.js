/* Mining in the game: a rock event (the Mining rock quick event, command 'mine') breaks after enough swings of a
   pickaxe from the bag, gives its resources, and comes back after a while. Rules: src/shared/mining.js. */
(function () {
  'use strict';
  const { message } = RUI;

  const Mine = window.Mine = {
    on(G) { return !!(G.cfg.mining && G.cfg.mining.enabled); },
    key(G, ev) { return G.map.id + ':' + ev.data.id; },
    state(G) { return (G.state.mined = G.state.mined || {}); },
    rock(G, id) { const r = (G.cfg.mining.rocks || []).find(r => r.id === id); return r ? MF.Mining.rockDefaults(r) : null; },
    // The strongest pickaxe in the bag (its toolPower), or 0.
    power(G) {
      return Object.keys(G.state.bag).reduce((p, id) => {
        const it = G.state.bag[id] > 0 && G.db.item(id);
        return it && it.kind === 'farmtool' && it.farmTool === 'pickaxe' ? Math.max(p, +it.toolPower || 1) : p;
      }, 0);
    },
    // Used by G.pageFor: a broken rock is hidden until it comes back.
    hidden(G, ev) {
      if (!G.state || !G.state.mined) return false;
      const k = G.map.id + ':' + ev.data.id, e = G.state.mined[k];
      if (!e) return false;
      if (MF.Mining.gone(e, G.state.playTime)) return true;
      delete G.state.mined[k]; return false;
    },
    // Once a second: bring back rocks on this map whose time is up.
    tick(G) {
      if (!G.map || !G.state || !G.state.mined) return;
      const pre = G.map.id + ':';
      if (Object.keys(G.state.mined).some(k => k.startsWith(pre) && !MF.Mining.gone(G.state.mined[k], G.state.playTime))) G.refreshPages();
    },
    // The 'mine' command: one swing of the pickaxe.
    async hit(G, ev, rockId) {
      if (!Mine.on(G)) return;
      const rock = Mine.rock(G, rockId);
      if (!rock) return message('This rock isn\'t set up yet (choose its kind of rock in the event).');
      const power = Mine.power(G);
      if (!power) return message('A big ' + rock.name.toLowerCase() + '. A pickaxe could break it.');
      if (power < rock.hardness) { GameAudio.se('buzzer'); return message('This rock is too hard for your pickaxe.'); }
      G.rockHits = G.rockHits || {};
      const k = Mine.key(G, ev), hits = (G.rockHits[k] || 0) + 1;
      GameAudio.se('hit');
      Mine.shake(ev);
      if (hits < Math.max(1, rock.hits | 0)) { G.rockHits[k] = hits; return RUI.toast('Crack! (' + hits + ' / ' + rock.hits + ')'); }
      delete G.rockHits[k];
      const got = MF.Mining.roll(rock).filter(d => G.db.item(d.item));
      got.forEach(d => { G.state.bag[d.item] = (G.state.bag[d.item] || 0) + d.n; });
      Mine.state(G)[k] = { at: G.state.playTime, back: Math.max(0, +rock.respawn || 0) * 60 };
      G.refreshPages();
      GameAudio.se('item');
      await message(got.length ? G.state.playerName + ' got ' + got.map(d => (d.n > 1 ? d.n + '× ' : '') + G.db.item(d.item).name).join(', ') + '!' : 'The rock crumbled, but there was nothing inside.');
    },
    // A little wobble while it's being hit.
    shake(ev) {
      const x = ev.px; let n = 0;
      const t = setInterval(() => { ev.px = x + (n % 2 ? -0.06 : 0.06); if (++n >= 6) { ev.px = x; clearInterval(t); } }, 40);
    }
  };
})();
