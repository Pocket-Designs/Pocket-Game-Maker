/* Cooking: recipes cooked at a cooking station (a cooking pot or stove event on a map), using supplies bought in
 * shops, foraged things, crops and anything else, combined. It works like Crafting (the same recipe rules in
 * src/shared/crafting.js) but has its own settings, stations and recipes, in system.cooking:
 *   enabled, stations: [{ id, name }], freeCombine, recipes (Database → Cooking): { id, station, inputs, output, known }
 * Learned cooking recipes share G.state.recipes with crafting (recipe ids are unique across both).
 * Shared by the editor and the runtime. */
(function (root) {
  'use strict';

  const STATIONS = [{ id: 'cooking_pot', name: 'Cooking Pot' }];
  function withDefaults(s) {
    const o = Object.assign({ enabled: false, stations: STATIONS.map(x => Object.assign({}, x)), freeCombine: true, recipes: [] }, s || {});
    if (!Array.isArray(o.stations) || !o.stations.length) o.stations = STATIONS.map(x => Object.assign({}, x));
    if (!Array.isArray(o.recipes)) o.recipes = [];
    return o;
  }

  // The starter set (Database → Features → Cooking). Supplies are bought in shops; the foraged things come from the
  // foraging starter set (made here too if the project hasn't got them); crops are only used if the project has them.
  const STARTER = {
    // key, name, price, description
    supplies: [['flour', 'Flour', 10, 'For baking. Sold at the grocer\'s.'], ['milk', 'Milk', 15, 'Fresh milk. Sold at the grocer\'s.'], ['sugar', 'Sugar', 8, 'Sweet sugar. Sold at the grocer\'s.'],
      ['fresh_water', 'Fresh Water', 5, 'Clean water for cooking.']],
    // foraged things (the same names as the foraging starter set): key, name, price, description
    foraged: [['red_berry', 'Red Berry', 12, 'A sweet, juicy berry. Good for cooking.'], ['blue_berry', 'Blue Berry', 20, 'A sharp-tasting berry. Good for cooking.'],
      ['brown_mushroom', 'Brown Mushroom', 15, 'An earthy mushroom. Good for cooking.'], ['wild_herb', 'Wild Herb', 10, 'A fragrant herb. Good for cooking and medicine.']],
    // dishes: key, name, price, healing { healAmount | healPercent | cureStatus }, description
    dishes: [['berry_jam', 'Berry Jam', 60, { healAmount: 30 }, 'Sweet jam. Restores 30 HP to a monster.'],
      ['mushroom_soup', 'Mushroom Soup', 120, { healAmount: 60 }, 'Warming soup. Restores 60 HP to a monster.'],
      ['herbal_tea', 'Herbal Tea', 90, { cureStatus: 'all' }, 'A calming tea. Cures any status problem.'],
      ['berry_pie', 'Berry Pie', 300, { healPercent: 100 }, 'A whole pie. Fully restores a monster\'s HP.'],
      ['pumpkin_soup', 'Pumpkin Soup', 200, { healPercent: 50 }, 'Thick, golden soup. Restores half a monster\'s HP.']],
    // id, ingredients [[key, n]…], dish key, n; `needs` names an item that must already be in the project (a crop)
    recipes: [['cook_berry_jam', [['red_berry', 2], ['sugar', 1]], 'berry_jam', 1], ['cook_mushroom_soup', [['brown_mushroom', 1], ['milk', 1]], 'mushroom_soup', 1],
      ['cook_herbal_tea', [['wild_herb', 1], ['fresh_water', 1]], 'herbal_tea', 1], ['cook_berry_pie', [['red_berry', 1], ['blue_berry', 1], ['flour', 1]], 'berry_pie', 1],
      ['cook_pumpkin_soup', [['Pumpkin', 1], ['milk', 1]], 'pumpkin_soup', 1, 'Pumpkin']]
  };

  const Cooking = { STATIONS, STARTER, withDefaults };
  if (root.MF) root.MF.Cooking = Cooking;
  if (typeof module !== 'undefined' && module.exports) module.exports = Cooking;
})(typeof window !== 'undefined' ? window : globalThis);
