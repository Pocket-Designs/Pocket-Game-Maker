/* The player fights wild monsters themselves (src/shared/fighter.js): G.battle adds the player to the end of the
   party for wild battles, so they fight when there are no monsters (or, with stepIn, when all have fainted).
   Their battle picture is the chosen one, or the player's own sprite seen from behind, enlarged. */
(function () {
  'use strict';

  const PF = window.PlayerFight = {
    on(G) { return !!(G.cfg.playerFight && G.cfg.playerFight.enabled); },
    // The player as a battler, kept in G.state.fighter (rebuilt if the settings changed).
    mon(G) {
      const cfg = G.cfg.playerFight;
      return (G.state.fighter = MF.Fighter.build(cfg, G.state.playerName, id => G.db.move(id), G.state.fighter, MF.Fighter.gearBonus(PF.worn(G))));
    },
    /* ---------- gear ---------- */
    gearOn(G) { return PF.on(G) && G.cfg.playerFight.useGear !== false; },
    gearItem(G, id) { const it = id && G.db.item(id); return it && it.kind === 'gear' ? it : null; },
    // The gear the player has on (and still owns).
    worn(G) { const g = (G.state && G.state.gear) || {}; return Object.keys(g).map(s => G.state.bag[g[s]] > 0 && PF.gearItem(G, g[s])).filter(Boolean); },
    owned(G, slot) { return Object.keys(G.state.bag).filter(id => G.state.bag[id] > 0 && PF.gearItem(G, id) && ((PF.gearItem(G, id).gear || {}).slot || 'weapon') === slot); },
    bonusText(it) { const b = (it.gear && it.gear.bonus) || {}; return MF.Fighter.STATS.filter(k => +b[k]).map(k => MF.Fighter.STAT_NAMES[k] + ' ' + (b[k] > 0 ? '+' : '') + b[k]).join(', '); },
    // Put on (or take off) one piece of gear.
    equip(G, id) {
      const it = PF.gearItem(G, id); if (!it) return;
      const slot = (it.gear || {}).slot || 'weapon', g = G.state.gear = G.state.gear || {};
      if (g[slot] === id) delete g[slot]; else g[slot] = id;
      PF.mon(G);
    },
    // The Equipment screen: a row per slot; choose from the gear the player owns. Shows the player's stats.
    async screen(G, focusId) {
      if (!PF.gearOn(G)) return RUI.message('There\'s no use for that right now.');
      if (focusId) { PF.equip(G, focusId); const it = PF.gearItem(G, focusId), on = Object.values(G.state.gear || {}).includes(focusId); GameAudio.se('confirm'); await RUI.message((on ? 'Equipped ' : 'Took off ') + it.name + '.' + (on && PF.bonusText(it) ? ' ' + PF.bonusText(it) + '.' : '')); return; }
      let idx = 0;
      for (;;) {
        const me = PF.mon(G), g = G.state.gear = G.state.gear || {};
        const stats = RUI.el('div', 'win equip-stats', '<b>' + RUI.esc(G.state.playerName) + '</b> Lv' + me.level + '<br>' + MF.Fighter.STATS.map(k => MF.Fighter.STAT_NAMES[k] + ' ' + (k === 'hp' ? me.hp + '/' : '') + me.stats[k]).join(' · '));
        Object.assign(stats.style, { left: '6px', right: '6px', bottom: '6px', fontSize: '9px' });
        document.getElementById('ui').appendChild(stats);
        const rows = MF.Fighter.SLOTS.map(([s, label]) => ({ label, right: (PF.gearItem(G, g[s]) || { name: '(nothing)' }).name, slot: s }));
        const c = await RUI.choose({ title: 'Equipment', items: rows, left: 6, top: 6, w: 220, index: idx });
        stats.remove();
        if (c < 0) return;
        idx = c;
        const slot = rows[c].slot, have = PF.owned(G, slot);
        const opts = [{ label: '(nothing)', id: '' }].concat(have.map(id => ({ label: PF.gearItem(G, id).name, right: PF.bonusText(PF.gearItem(G, id)), id })));
        if (opts.length === 1) { await RUI.message('You haven\'t got anything to wear there yet.'); continue; }
        const k = await RUI.choose({ title: rows[c].label, items: opts, left: 6, top: 6, w: 280, index: Math.max(0, opts.findIndex(o => o.id === (g[slot] || ''))) });
        if (k < 0) continue;
        if (opts[k].id) g[slot] = opts[k].id; else delete g[slot];
        GameAudio.se('confirm');
        PF.mon(G);
      }
    },
    alive(G) { return PF.on(G) && PF.mon(G).hp > 0; },
    // Does the player fight in this battle? Wild battles only; alone if no monster can fight, or at the end of the party (stepIn).
    joins(G, o) {
      if (!PF.on(G) || !o.isWild || !PF.alive(G)) return false;
      return !G.healthy() || !!G.cfg.playerFight.stepIn;
    },
    // A battle picture: the chosen one, or the player's sprite facing up (seen from behind), enlarged without blurring.
    picture(G) {
      const cfg = G.cfg.playerFight;
      if (cfg.picture) return cfg.picture;
      const sheet = (window.Home && Home.playerSheet(G)) || G.img((G.db.system.player || {}).sprite);
      if (!sheet) return '';
      const fw = sheet.width / 3, fh = sheet.height / 4, k = Math.max(1, Math.round(64 / fw));
      const c = document.createElement('canvas'); c.width = fw * k; c.height = fh * k;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      g.drawImage(sheet, fw, 3 * fh, fw, fh, 0, 0, fw * k, fh * k);
      try { return c.toDataURL('image/png'); } catch (e) { return ''; }
    },
    // Before the battle: put the player's species in the database and the player at the end of the party.
    begin(G, o) {
      const real = G.state.party, me = PF.mon(G);
      G.db.monsters.__player = MF.Fighter.species(G.cfg.playerFight, PF.picture(G));
      G.state.party = real.concat([me]);
      const alone = !real.some(m => m.hp > 0);
      return { real, o: alone ? Object.assign({}, o, { canCapture: false }) : o };
    },
    // After it: the party is just the monsters again; the player's HP and PP stay as they ended.
    end(G, real) {
      G.state.fighter = G.state.party.find(m => m.fighter) || G.state.fighter;
      G.state.party = real;
      delete G.db.monsters.__player;
    },
    heal(G) { if (G.state && G.state.fighter) MF.healMonster(G.db, G.state.fighter); }
  };
})();
