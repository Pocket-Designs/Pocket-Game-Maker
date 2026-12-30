/* The player fights: until the player has a monster (and, if set, whenever all their monsters have fainted), the
 * player character fights wild monsters themselves. They can't catch monsters while fighting alone.
 * Turned on in Database → Features. Settings live in system.playerFight:
 *   enabled, picture (a battle picture from assets/monsters; empty = the player's own sprite, seen from behind),
 *   type (a type id), level (the starting level), stats { hp, atk, def, spa, spd, spe } (at the starting level),
 *   moves [move ids, up to 4], stepIn (the player also steps in when all their monsters have fainted),
 *   levelUp (the player gains experience and levels), growth (how fast: fast, medium, slow, erratic), maxLevel,
 *   perLevel { hp, atk, … } (what each new level adds), useGear (players can equip gear to raise their stats)
 * Gear is an item of the kind 'gear': gear = { slot: 'weapon' | 'armour' | 'accessory', bonus: { hp, atk, def, spa, spd, spe } }.
 * In the game, G.state.fighter is the player as a battler (a monster-like object with fighter: true), saved with
 * the game, and G.state.gear = { slot: item id } what they have equipped. Shared by the editor and the runtime. */
(function (root) {
  'use strict';
  const core = () => (root.MF && root.MF.expForLevel ? root.MF : require('./core.js'));
  const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const STAT_NAMES = { hp: 'HP', atk: 'Attack', def: 'Defense', spa: 'Sp. Atk', spd: 'Sp. Def', spe: 'Speed' };
  // About as strong as a level 5 monster.
  const DEFAULT_STATS = { hp: 22, atk: 11, def: 10, spa: 8, spd: 9, spe: 10 };
  const DEFAULT_PER_LEVEL = { hp: 3, atk: 2, def: 2, spa: 1, spd: 1, spe: 1 };
  const SLOTS = [['weapon', 'Weapon'], ['armour', 'Armour'], ['accessory', 'Accessory']];
  // Moves the feature adds the first time it is turned on, if the project hasn't got them.
  const MOVES = [
    { id: 'punch', name: 'Punch', type: 'normal', category: 'physical', power: 40, accuracy: 100, pp: 30, priority: 0, target: 'enemy', effect: { kind: 'none' }, description: 'A straight punch.' },
    { id: 'kick', name: 'Kick', type: 'normal', category: 'physical', power: 55, accuracy: 90, pp: 20, priority: 0, target: 'enemy', effect: { kind: 'none' }, description: 'A strong kick. It can miss.' },
    { id: 'brace', name: 'Brace', type: 'normal', category: 'status', power: 0, accuracy: 100, pp: 20, priority: 0, target: 'self', effect: { kind: 'stat', stat: 'def', stages: 1, who: 'self', chance: 100 }, description: 'Gets ready to take a hit, raising Defense.' }
  ];
  // The starter gear: name, slot, bonus, price, description
  const GEAR = [['Wooden Stick', 'weapon', { atk: 3 }, 100, 'A sturdy stick to swing. Attack +3.'], ['Iron Sword', 'weapon', { atk: 8 }, 1200, 'A proper blade. Attack +8.'],
    ['Leather Jacket', 'armour', { def: 3, hp: 5 }, 300, 'Tough leather. Defense +3, HP +5.'], ['Iron Armour', 'armour', { def: 8, hp: 10, spe: -1 }, 1500, 'Heavy but strong. Defense +8, HP +10, Speed −1.'],
    ['Lucky Charm', 'accessory', { spd: 2, spe: 2 }, 500, 'A little charm. Sp. Def +2, Speed +2.']];

  function withDefaults(s) {
    const o = Object.assign({ enabled: false, picture: '', type: 'normal', level: 5, stats: {}, moves: [], stepIn: true,
      levelUp: false, growth: 'medium', maxLevel: 50, perLevel: {}, useGear: true }, s || {});
    o.stats = Object.assign({}, DEFAULT_STATS, o.stats || {});
    STATS.forEach(k => { o.stats[k] = Math.max(1, Math.round(+o.stats[k] || DEFAULT_STATS[k])); });
    o.perLevel = Object.assign({}, DEFAULT_PER_LEVEL, o.perLevel || {});
    STATS.forEach(k => { o.perLevel[k] = Math.max(0, Math.round(+o.perLevel[k] || 0)); });
    o.level = Math.max(1, Math.min(100, o.level | 0 || 5));
    o.maxLevel = Math.max(o.level, Math.min(100, o.maxLevel | 0 || 50));
    if (!Array.isArray(o.moves)) o.moves = [];
    return o;
  }
  // The player's own stats at a level (without gear).
  function statsAt(cfg, level) {
    const n = Math.max(0, level - cfg.level), out = {};
    STATS.forEach(k => { out[k] = cfg.stats[k] + n * (cfg.levelUp ? cfg.perLevel[k] : 0); });
    return out;
  }
  // What equipped gear adds: items = the gear item objects.
  function gearBonus(items) {
    const out = {}; STATS.forEach(k => { out[k] = 0; });
    (items || []).forEach(it => { const b = (it && it.gear && it.gear.bonus) || {}; STATS.forEach(k => { out[k] += Math.round(+b[k] || 0); }); });
    return out;
  }
  const withBonus = (stats, bonus) => { const out = {}; STATS.forEach(k => { out[k] = Math.max(1, stats[k] + ((bonus || {})[k] || 0)); }); return out; };
  // The player as a battler. `old` (the saved one) keeps its HP share, status, move PP and (when levelling up) level and experience.
  function build(cfg, name, moveOf, old, bonus) {
    const level = cfg.levelUp && old && old.level ? Math.max(cfg.level, Math.min(cfg.maxLevel, old.level)) : cfg.level;
    const exp = cfg.levelUp && old && old.exp != null && old.level === level ? Math.max(old.exp, core().expForLevel(cfg.growth, level)) : core().expForLevel(cfg.growth, level);
    const stats = withBonus(statsAt(cfg, level), bonus);
    const ids = cfg.moves.filter(id => moveOf(id)).slice(0, 4);
    const moves = ids.map(id => { const was = old && (old.moves || []).find(m => m.id === id); return { id, pp: was ? Math.min(was.pp, moveOf(id).pp) : moveOf(id).pp }; });
    const hp = old && old.stats ? Math.max(0, Math.min(stats.hp, Math.round(old.hp * stats.hp / Math.max(1, old.stats.hp)))) : stats.hp;
    return { uid: 'player-fighter', speciesId: '__player', nickname: name || 'Player', level, exp, ivs: {}, stats, hp, status: old ? old.status || null : null, moves, fighter: true, ot: name || '',
      canLevel: !!cfg.levelUp, grow: cfg.levelUp ? { growth: cfg.growth, maxLevel: cfg.maxLevel, perLevel: Object.assign({}, cfg.perLevel) } : null };
  }
  // Experience for the player (from battle.js). Each new level adds perLevel to the stats (and heals that much HP).
  function gainExp(mon, amount) {
    const events = [], g = mon.grow;
    if (!g || mon.level >= g.maxLevel) return events;
    const E = core().expForLevel;
    mon.exp += amount;
    while (mon.level < g.maxLevel && mon.exp >= E(g.growth, mon.level + 1)) {
      mon.level++;
      STATS.forEach(k => { mon.stats[k] += g.perLevel[k] || 0; });
      mon.hp = Math.min(mon.stats.hp, mon.hp + (g.perLevel.hp || 0));
      events.push({ type: 'levelUp', level: mon.level });
    }
    if (mon.level >= g.maxLevel) mon.exp = E(g.growth, g.maxLevel);
    return events;
  }
  // The made-up species the battle engine looks up for the player (types, pictures, experience curve).
  function species(cfg, picture) {
    return { id: '__player', name: 'You', types: [cfg.type || 'normal'], baseStats: Object.assign({}, cfg.stats), growth: cfg.growth || 'medium', catchRate: 0, expYield: 0, front: picture, back: picture, learnset: [], evolutions: [] };
  }
  const Fighter = { STATS, STAT_NAMES, DEFAULT_STATS, DEFAULT_PER_LEVEL, SLOTS, MOVES, GEAR, withDefaults, statsAt, gearBonus, build, gainExp, species };
  if (root.MF) root.MF.Fighter = Fighter;
  if (typeof module !== 'undefined' && module.exports) module.exports = Fighter;
})(typeof window !== 'undefined' ? window : globalThis);
