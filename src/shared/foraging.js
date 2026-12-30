/* Foraging: spots on maps (berry bushes, mushrooms, herbs…) where players pick things by pressing the action button.
 * Turned on in Database → Features. Settings live in system.foraging:
 *   enabled, spots (Database → Foraging): { id, name, sprite, emptySprite (shown once picked; empty = the spot
 *     disappears), respawn (minutes of play until it can be picked again; 0 = never), seasons ([0..3]; empty = all
 *     year; only used when Farming's seasons are on), drops: [{ item, min, max, chance }] }
 * A spot on a map is an event made with the Foraging spot quick event (the command 'forage').
 * In the game, G.state.foraged = { 'mapId:eventId': { at, back } }, like broken rocks (src/shared/mining.js).
 * Shared by the editor and the runtime. */
(function (root) {
  'use strict';
  const Mining = (root.MF && root.MF.Mining) || (typeof require === 'function' ? require('./mining') : null);

  function withDefaults(s) {
    const o = Object.assign({ enabled: false, spots: [] }, s || {});
    if (!Array.isArray(o.spots)) o.spots = [];
    return o;
  }
  const spotDefaults = s => Object.assign({ name: 'Spot', sprite: '', emptySprite: '', respawn: 15, seasons: [], drops: [] }, s);
  const roll = (spot, rnd) => Mining.roll(spotDefaults(spot), rnd); // the same drop rules as rocks
  const gone = (entry, now) => Mining.gone(entry, now);
  const inSeason = (spot, season) => season == null || !spot.seasons || !spot.seasons.length || spot.seasons.includes(season);

  // The starter set: things to forage and three kinds of spot. { kind } picks the project's first item of a kind.
  const STARTER = {
    // key, name, price, use, description
    items: [['red_berry', 'Red Berry', 12, 'both', 'A sweet, juicy berry. Good for cooking.'], ['blue_berry', 'Blue Berry', 20, 'both', 'A sharp-tasting berry. Good for cooking.'],
      ['brown_mushroom', 'Brown Mushroom', 15, 'both', 'An earthy mushroom. Good for cooking.'], ['glowing_mushroom', 'Glowing Mushroom', 250, 'sell', 'A rare mushroom that glows softly. Collectors pay well for it.'],
      ['wild_herb', 'Wild Herb', 10, 'both', 'A fragrant herb. Good for cooking and medicine.']],
    // id, name, sprite, empty sprite, respawn minutes, seasons, drops [[item key or { kind }, min, max, chance]]
    spots: [['berry_bush', 'Berry Bush', 'characters/forage-berry-bush.png', 'characters/forage-bush-empty.png', 15, [0, 1], [['red_berry', 2, 3, 100], ['blue_berry', 1, 1, 30]]],
      ['mushroom_patch', 'Mushroom Patch', 'characters/forage-mushrooms.png', '', 20, [2], [['brown_mushroom', 1, 2, 100], ['glowing_mushroom', 1, 1, 10], [{ kind: 'evolution' }, 1, 1, 3]]],
      ['wild_herbs', 'Wild Herbs', 'characters/forage-herbs.png', '', 10, [], [['wild_herb', 1, 2, 100]]]]
  };

  const Foraging = { STARTER, withDefaults, spotDefaults, roll, gone, inSeason };
  if (root.MF) root.MF.Foraging = Foraging;
  if (typeof module !== 'undefined' && module.exports) module.exports = Foraging;
})(typeof window !== 'undefined' ? window : globalThis);
