/* Crafting: recipes that turn items into other items at a crafting station (a workbench event on a map).
 * Turned on in Database → Features. Settings live in system.crafting:
 *   enabled, stations: [{ id, name }] (kinds of station; a station event opens the recipes made there),
 *   freeCombine (players can also put any two things together to find recipes),
 *   recipes (Database → Recipes): { id, station, inputs: [{ item, n }] (two by default), output: { item, n },
 *     known (players know it from the start; otherwise they find it by combining, or an event teaches it) }
 * In the game, G.state.recipes = { recipeId: true } holds the recipes the player has found or learned.
 * Shared by the editor and the runtime (and Cooking, which uses its own station). */
(function (root) {
  'use strict';

  const STATIONS = [{ id: 'workbench', name: 'Workbench' }];
  function withDefaults(s) {
    const o = Object.assign({ enabled: false, stations: STATIONS.map(x => Object.assign({}, x)), freeCombine: true, recipes: [] }, s || {});
    if (!Array.isArray(o.stations) || !o.stations.length) o.stations = STATIONS.map(x => Object.assign({}, x));
    if (!Array.isArray(o.recipes)) o.recipes = [];
    return o;
  }
  const recipeDefaults = r => Object.assign({ station: 'workbench', inputs: [{ item: '', n: 1 }, { item: '', n: 1 }], output: { item: '', n: 1 }, known: true }, r);
  // What a recipe needs in total, item by item (the same item can be listed twice).
  function needs(r) {
    const m = {};
    (r.inputs || []).forEach(i => { if (i && i.item) m[i.item] = (m[i.item] || 0) + Math.max(1, i.n | 0); });
    return m;
  }
  // How many times the bag has enough for the recipe.
  function times(r, bag) {
    const m = needs(r), ids = Object.keys(m);
    if (!ids.length || !r.output || !r.output.item) return 0;
    return Math.min(...ids.map(id => Math.floor(((bag || {})[id] || 0) / m[id])));
  }
  // Make it once: take the ingredients, give the result. Returns false if the bag hasn't got enough.
  function make(r, bag) {
    if (times(r, bag) < 1) return false;
    const m = needs(r);
    Object.keys(m).forEach(id => { bag[id] -= m[id]; if (bag[id] <= 0) delete bag[id]; });
    bag[r.output.item] = (bag[r.output.item] || 0) + Math.max(1, r.output.n | 0);
    return true;
  }
  // Which recipe at this station uses exactly these items (in any order, ignoring how many of each)?
  function match(recipes, station, items) {
    const want = items.filter(Boolean).slice().sort().join('|');
    return (recipes || []).find(r => (r.station || 'workbench') === station && Object.keys(needs(r)).sort().join('|') === want && r.output && r.output.item) || null;
  }
  const known = (r, learned) => r.known !== false || !!(learned && learned[r.id]);

  // The starter set (Database → Features → Crafting): materials and recipes. Items named in `uses` are found
  // in the project by kind ('ball', 'heal') when it has them.
  const STARTER = {
    materials: [['wood', 'Wood', 10, 'A sturdy piece of wood.'], ['stone', 'Stone', 8, 'A hard, smooth stone.'], ['plant_fibre', 'Plant Fibre', 5, 'Tough strands from wild plants.'], ['rope', 'Rope', 30, 'Plaited plant fibre. Useful for making things.']],
    // id, ingredients [[material, n]…], makes: a material id, or { kind } to use the project's first item of that kind
    recipes: [['rope', [['plant_fibre', 2]], 'rope', 1], ['capture_orb', [['wood', 1], ['stone', 1]], { kind: 'ball' }, 1], ['potion', [['plant_fibre', 1], ['rope', 1]], { kind: 'heal' }, 1]]
  };

  const Crafting = { STATIONS, STARTER, withDefaults, recipeDefaults, needs, times, make, match, known };
  if (root.MF) root.MF.Crafting = Crafting;
  if (typeof module !== 'undefined' && module.exports) module.exports = Crafting;
})(typeof window !== 'undefined' ? window : globalThis);
