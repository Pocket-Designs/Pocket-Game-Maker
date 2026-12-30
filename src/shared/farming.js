/* Farming: tilling, planting, watering and harvesting on maps marked "Players can farm on this map".
 * Turned on in Database → Features. Settings live in system.farming:
 *   enabled, dayMinutes (minutes of play in one game day; 0 = days only pass with the Next day event command),
 *   seasonDays (days in a season), seasons (four names), plants (Database → Plants):
 *   { id, name, seedItem, harvestItem, harvestMin, harvestMax, days (to fully grow), regrow (days to grow again after
 *     a harvest; 0 = the plant is used up), needsWater, dies, dryDays, seasons: [0..3] (empty = every season),
 *     stages: [seeds, growth, growth 2, fully grown] (pictures in assets/decorations), dead (picture) }
 * Items: kind 'seed' (seedPlant = plant id), kind 'farmtool' (farmTool = 'hoe' | 'water' | 'scythe', icon picture),
 * and the harvest is any item (usually the kind 'material').
 * In the game, G.state.farm = { day, clock, held, plots: { mapId: { 'x,y': plot } } }, where a plot is
 * { w: day it was last watered, p: plant id, age: days grown, dry: days without water, dead }.
 * Shared by the editor and the runtime. */
(function (root) {
  'use strict';

  const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
  const TOOLS = [['hoe', 'Hoe (tills the ground)'], ['water', 'Watering can (waters plants)'], ['scythe', 'Scythe (harvests and clears plants)'], ['pickaxe', 'Pickaxe (breaks rocks: Mining)']];
  function withDefaults(s) {
    const o = Object.assign({ enabled: false, dayMinutes: 10, seasonDays: 7, seasons: SEASONS.slice(), plants: [] }, s || {});
    if (!Array.isArray(o.seasons) || o.seasons.length !== 4) o.seasons = SEASONS.slice();
    if (!Array.isArray(o.plants)) o.plants = [];
    o.seasonDays = Math.max(1, o.seasonDays | 0 || 7);
    return o;
  }
  const plantDefaults = p => Object.assign({ harvestMin: 1, harvestMax: 1, days: 4, regrow: 0, needsWater: true, dies: true, dryDays: 2, seasons: [], stages: ['', '', '', ''], dead: '' }, p);
  // Season number (0–3) and day of the season (1…) for a game day (1 = the first day).
  function seasonOf(cfg, day) { const n = Math.max(1, cfg.seasonDays | 0 || 7), d = Math.max(1, day | 0) - 1; return Math.floor(d / n) % 4; }
  function dayOfSeason(cfg, day) { const n = Math.max(1, cfg.seasonDays | 0 || 7); return ((Math.max(1, day | 0) - 1) % n) + 1; }
  function label(cfg, day) { return cfg.seasons[seasonOf(cfg, day)] + ', day ' + dayOfSeason(cfg, day); }
  const inSeason = (plant, season) => !plant.seasons || !plant.seasons.length || plant.seasons.includes(season);
  // One night passes on a plot: prevDay is the day that just ended, season the new day's season.
  function grow(plot, plant, prevDay, season) {
    if (!plot.p || plot.dead || !plant) return plot;
    plant = plantDefaults(plant);
    if (!inSeason(plant, season)) { if (plant.dies) plot.dead = true; return plot; }
    if (plot.w === prevDay || !plant.needsWater) { plot.age = Math.min((plot.age || 0) + 1, plant.days); plot.dry = 0; }
    else { plot.dry = (plot.dry || 0) + 1; if (plant.dies && plot.dry >= Math.max(1, plant.dryDays || 2)) plot.dead = true; }
    return plot;
  }
  const ready = (plot, plant) => !!(plot && plot.p && !plot.dead && plant && (plot.age || 0) >= Math.max(1, plantDefaults(plant).days));
  // Which picture to show: 0 seeds, 1 growth, 2 growth 2, 3 fully grown; 'dead'.
  function stage(plot, plant) {
    if (!plot || !plot.p) return -1;
    if (plot.dead) return 'dead';
    const days = Math.max(1, plantDefaults(plant || {}).days), a = plot.age || 0;
    if (a >= days) return 3;
    if (a <= 0) return 0;
    return a / days < 0.5 ? 1 : 2;
  }
  // After a harvest: how many, and what's left of the plant.
  function harvest(plot, plant, rnd) {
    plant = plantDefaults(plant);
    const lo = Math.max(1, plant.harvestMin | 0), hi = Math.max(lo, plant.harvestMax | 0);
    const n = lo + Math.floor((rnd || Math.random)() * (hi - lo + 1));
    if (plant.regrow > 0) plot.age = Math.max(0, plant.days - plant.regrow); else { delete plot.p; plot.age = 0; plot.dry = 0; }
    return n;
  }

  // The starter set added from Database → Features → Farming: tools, seeds, crops and plants.
  const STARTER = {
    tools: [['hoe', 'Hoe', 'pictures/tool-hoe.png'], ['water', 'Watering Can', 'pictures/tool-watering-can.png'], ['scythe', 'Scythe', 'pictures/tool-scythe.png']],
    // id, name, seasons, days, regrow, seed price, crop price, harvest min, max
    plants: [['turnip', 'Turnip', [0], 3, 0, 20, 60, 1, 1], ['carrot', 'Carrot', [0, 2], 4, 0, 30, 80, 1, 2], ['tomato', 'Tomato', [1], 5, 2, 40, 50, 2, 3], ['pumpkin', 'Pumpkin', [2], 6, 0, 60, 220, 1, 1]]
  };

  const Farming = { SEASONS, TOOLS, STARTER, withDefaults, plantDefaults, seasonOf, dayOfSeason, label, inSeason, grow, ready, stage, harvest };
  if (root.MF) root.MF.Farming = Farming;
  if (typeof module !== 'undefined' && module.exports) module.exports = Farming;
})(typeof window !== 'undefined' ? window : globalThis);
