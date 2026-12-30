/* Mining: rocks on maps that players break with a pickaxe to get resources (and sometimes special items).
 * Turned on in Database → Features. Settings live in system.mining:
 *   enabled, rocks (Database → Rocks): { id, name, sprite, hardness (the pickaxe strength needed), hits (how many
 *     swings to break it), respawn (minutes of play before it comes back; 0 = never), drops: [{ item, min, max, chance }] }
 * A rock on a map is an event made with the Mining rock quick event (the command 'mine').
 * The pickaxe is an item of the kind 'farmtool' with farmTool 'pickaxe' and toolPower (1 = basic).
 * Resources are items of the kind 'material'; their `use` says what they are for: 'craft', 'sell' or 'both'.
 * In the game, G.state.mined = { 'mapId:eventId': { at: play time when broken, back: seconds until it returns (0 = never) } }.
 * Shared by the editor and the runtime. */
(function (root) {
  'use strict';

  function withDefaults(s) {
    const o = Object.assign({ enabled: false, rocks: [] }, s || {});
    if (!Array.isArray(o.rocks)) o.rocks = [];
    return o;
  }
  const rockDefaults = r => Object.assign({ name: 'Rock', sprite: '', hardness: 1, hits: 1, respawn: 10, drops: [] }, r);
  // What breaking a rock gives: [{ item, n }]. Each drop happens with its chance (%), in an amount from min to max.
  function roll(rock, rnd) {
    rnd = rnd || Math.random;
    const out = [];
    (rockDefaults(rock).drops || []).forEach(d => {
      if (!d || !d.item) return;
      if (rnd() * 100 >= (d.chance == null ? 100 : +d.chance)) return;
      const lo = Math.max(1, d.min | 0 || 1), hi = Math.max(lo, d.max | 0 || lo);
      const n = lo + Math.floor(rnd() * (hi - lo + 1));
      const have = out.find(o => o.item === d.item);
      if (have) have.n += n; else out.push({ item: d.item, n });
    });
    return out;
  }
  // Is a broken rock still gone at this play time (seconds)?
  const gone = (entry, now) => !!entry && (!entry.back || now - entry.at < entry.back);
  const USES = [['both', 'Crafting and selling'], ['craft', 'Crafting only (shops won\'t buy it)'], ['sell', 'Selling only (not used in crafting)']];
  const forCrafting = it => !it || it.kind !== 'material' || (it.use || 'both') !== 'sell';
  const forSelling = it => !it || it.kind !== 'material' || (it.use || 'both') !== 'craft';

  // The starter set: a pickaxe, resources and three kinds of rock. { kind } picks the project's first item of a kind.
  const STARTER = {
    pickaxe: ['Pickaxe', 'pictures/tool-pickaxe.png', 1],
    // key, name, price, use, description
    resources: [['stone', 'Stone', 8, 'craft', 'A hard, smooth stone.'], ['copper_ore', 'Copper Ore', 40, 'both', 'Reddish ore. Smiths pay well for it.'], ['iron_ore', 'Iron Ore', 80, 'both', 'Heavy, dark ore.'],
      ['crystal', 'Crystal', 300, 'sell', 'A glittering crystal. Collectors pay a lot for these.']],
    // id, name, sprite, hardness, hits, respawn minutes, drops [[resource key or { kind }, min, max, chance]]
    rocks: [['stone_rock', 'Stone Rock', 'characters/rock-stone.png', 1, 1, 10, [['stone', 1, 2, 100], ['copper_ore', 1, 1, 25]]],
      ['iron_rock', 'Iron Rock', 'characters/rock-iron.png', 1, 2, 20, [['stone', 1, 1, 100], ['iron_ore', 1, 2, 100], ['copper_ore', 1, 1, 30]]],
      ['crystal_rock', 'Crystal Rock', 'characters/rock-crystal.png', 1, 3, 60, [['crystal', 1, 1, 100], [{ kind: 'evolution' }, 1, 1, 10]]]]
  };

  const Mining = { USES, STARTER, withDefaults, rockDefaults, roll, gone, forCrafting, forSelling };
  if (root.MF) root.MF.Mining = Mining;
  if (typeof module !== 'undefined' && module.exports) module.exports = Mining;
})(typeof window !== 'undefined' ? window : globalThis);
