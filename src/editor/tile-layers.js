/* Tile layers: which map layer each tileset tile belongs on.
 * Every tile has flags[i].layer = 'ground' | 'detail' | 'above' (see src/shared/layers.js).
 * - Picking a tile in the palette switches the map editor to the matching layer (Auto layer, on by default).
 * - Tiles with no layer yet (custom tilesets) must be given one before they can be painted.
 * - New tilesets get a best guess from the image (solid tiles = ground, see-through tiles = objects,
 *   ☆ tiles = above the player) that the user checks and confirms when the tileset is added. */
(function () {
  'use strict';
  const { h } = UI;
  const ROLES = MF.Layers.TILE_LAYERS, MARK = MF.Layers.TILE_LAYER_MARK;
  const COLOR = { ground: '#7dff9a', detail: '#ffd28a', above: '#8ac8ff' };
  const HELP = {
    ground: 'Fills the whole square: grass, paths, floors, water, walls.',
    detail: 'See-through objects that sit on the ground: trees, rocks, fences, signs, furniture.',
    above: 'Drawn over the player: tree tops, roofs, the top of a lamp post.'
  };
  const roleName = r => (ROLES.find(x => x[0] === r) || [r, r])[1];
  const blank = () => ({ pass: true, enc: false, over: false });

  function ensureFlags(ts, count) {
    ts.flags = ts.flags || [];
    while (ts.flags.length < count) ts.flags.push(blank());
    for (let i = 0; i < ts.flags.length; i++) if (!ts.flags[i]) ts.flags[i] = blank();
    return ts.flags;
  }
  function grid(ts, img) {
    const size = ts.tileSize || 16;
    const cols = img ? Math.max(1, Math.floor(img.width / size)) : 1, rows = img ? Math.max(1, Math.floor(img.height / size)) : 1;
    return { size, cols, rows, count: cols * rows };
  }

  // For each tile: true = every pixel solid, false = has see-through pixels, null = empty tile or unreadable.
  function opacity(ts, img) {
    const { size, cols, count } = grid(ts, img);
    const out = new Array(count).fill(null);
    if (!img) return out;
    try {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, img.width, img.height).data;
      for (let i = 0; i < count; i++) {
        const x0 = (i % cols) * size, y0 = Math.floor(i / cols) * size;
        let solid = 0, clear = 0;
        for (let y = y0; y < y0 + size; y++) for (let x = x0; x < x0 + size; x++) { const a = d[(y * img.width + x) * 4 + 3]; if (a >= 250) solid++; else clear++; }
        out[i] = solid === 0 ? null : clear === 0;
      }
    } catch (e) { /* image not readable: guesses fall back to the walkable/blocked flags */ }
    return out;
  }

  // Guess a layer for every tile that has none. Returns how many were filled in.
  function guessMissing(ts, img, all) {
    const { count } = grid(ts, img);
    const flags = ensureFlags(ts, count), op = opacity(ts, img);
    const parts = MF.Tiles.partsOf(ts, grid(ts, img).cols);
    let n = 0;
    for (let i = 0; i < count; i++) {
      if (parts[i] !== undefined) continue; // parts of an autotile / animation follow their first tile
      if (flags[i].layer && !all) continue;
      flags[i].layer = MF.Layers.guessTileLayer(flags[i], op[i]); n++;
    }
    for (let i = 0; i < count; i++) if (parts[i] !== undefined && flags[parts[i]]) flags[i].layer = flags[parts[i]].layer;
    return n;
  }
  function missing(ts, img) {
    const { count, cols } = grid(ts, img);
    const flags = ensureFlags(ts, count), parts = MF.Tiles.partsOf(ts, cols), out = [];
    for (let i = 0; i < count; i++) if (parts[i] === undefined && !flags[i].layer) out.push(i);
    return out;
  }

  // Draw tiles (indices) side by side, zoomed, for a dialog.
  function preview(ts, img, tiles, cols) {
    const size = ts.tileSize || 16, z = Math.max(2, Math.floor(64 / size));
    const c = h('canvas', { class: 'tile-layer-preview' });
    const n = Math.min(tiles.length, 8);
    c.width = n * size * z + (n - 1) * 4; c.height = size * z;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    tiles.slice(0, n).forEach((t, k) => {
      const x = k * (size * z + 4);
      for (let yy = 0; yy < size * z; yy += 8) for (let xx = 0; xx < size * z; xx += 8) { g.fillStyle = ((xx + yy) / 8) % 2 ? '#3a3f4b' : '#2a2e37'; g.fillRect(x + xx, yy, 8, 8); }
      if (img) g.drawImage(img, (t % cols) * size, Math.floor(t / cols) * size, size, size, x, 0, size * z, size * z);
    });
    return c;
  }

  /* Ask which layer the chosen tiles go on (they have none yet). Resolves to the role, or null if cancelled. */
  async function ask(ts, img, tiles, cols) {
    const op = opacity(ts, img);
    const guess = MF.Layers.guessTileLayer(ts.flags[tiles[0]], op[tiles[0]]);
    const names = tiles.map(t => (ts.names && ts.names[t]) || ('tile ' + t));
    let whole = false;
    const body = h('div', null,
      h('p', null, (tiles.length === 1 ? 'This tile (' + names[0] + ') does' : 'These ' + tiles.length + ' tiles do') + ' not have a layer yet. Choose where ' + (tiles.length === 1 ? 'it goes' : 'they go') + ' on the map before painting — the editor will remember and switch to that layer for you next time.'),
      h('div', { style: { margin: '8px 0' } }, preview(ts, img, tiles, cols)),
      h('ul', { class: 'muted tile-layer-help' }, ROLES.map(([k, n]) => h('li', null, h('b', null, n + ': '), HELP[k]))),
      h('p', { class: 'muted' }, 'Suggested: ' + roleName(guess) + (op[tiles[0]] === false ? ' (the tile has see-through pixels)' : op[tiles[0]] === true ? ' (the tile is solid)' : '') + '.'),
      h('label', { class: 'tb-check' }, h('input', { type: 'checkbox', onchange: e => { whole = e.target.checked; } }), ' Also give every other tile in this tileset that has no layer its suggested layer (you can change them in Database → Tilesets → Layer)'));
    App._suppressDirty = true;
    const role = await UI.modal({ title: 'Which layer does this go on?', body,
      buttons: [{ label: 'Cancel', value: null }].concat(ROLES.map(([k, n]) => ({ label: n, primary: k === guess, value: k }))) });
    App._suppressDirty = false;
    if (!role) return null;
    tiles.forEach(t => { ts.flags[t].layer = role; });
    if (whole) guessMissing(ts, img);
    // keep autotile parts in step with their first tile
    const parts = MF.Tiles.partsOf(ts, cols);
    Object.keys(parts).forEach(i => { if (ts.flags[i] && ts.flags[parts[i]]) ts.flags[i].layer = ts.flags[parts[i]].layer; });
    App.markDirty();
    return role;
  }

  /* The whole tileset at once: every tile shows G / O / ↑; click a tile to change it.
   * Missing layers are guessed first. Resolves true when saved. */
  async function setup(ts, opts) {
    opts = opts || {};
    const img = await UI.loadImage(ts.image);
    if (!img) return false;
    const { size, cols, rows, count } = grid(ts, img);
    ensureFlags(ts, count);
    const before = ts.flags.map(f => f.layer);
    guessMissing(ts, img);
    const parts = MF.Tiles.partsOf(ts, cols);
    const z = Math.max(1, Math.min(4, Math.floor(560 / (cols * size)))), S = size * z;
    const cv = h('canvas', { class: 'tile-flags' }); cv.width = cols * S; cv.height = rows * S;
    let brush = null; // clicking with a layer chosen in the row of buttons paints that layer; otherwise clicks cycle
    const paint = () => {
      const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, cv.width, cv.height);
      g.drawImage(img, 0, 0, cols * size, rows * size, 0, 0, cv.width, cv.height);
      g.font = 'bold ' + Math.max(11, S * .45) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i < count; i++) {
        const x = (i % cols) * S, y = Math.floor(i / cols) * S, r = ts.flags[i].layer;
        g.fillStyle = parts[i] !== undefined ? 'rgba(10,12,18,.72)' : 'rgba(0,0,0,.35)'; g.fillRect(x, y, S, S);
        if (parts[i] === undefined) { g.fillStyle = COLOR[r] || '#ff6b7a'; g.fillText(MARK[r] || '?', x + S / 2, y + S / 2); }
        g.strokeStyle = 'rgba(255,255,255,.08)'; g.strokeRect(x + .5, y + .5, S - 1, S - 1);
      }
    };
    const at = e => { const r = cv.getBoundingClientRect(); return Math.floor((e.clientY - r.top) / S) * cols + Math.floor((e.clientX - r.left) / S); };
    const hover = h('div', { class: 'muted', style: { minHeight: '18px', margin: '4px 0' } }, 'Click a tile to change its layer.');
    cv.onmousemove = e => { let i = at(e); if (parts[i] !== undefined) i = parts[i]; const f = ts.flags[i]; if (f) hover.textContent = 'Tile ' + i + ': ' + ((ts.names && ts.names[i]) || '(no name)') + ' · ' + roleName(f.layer); };
    cv.onclick = e => {
      let i = at(e); if (parts[i] !== undefined) i = parts[i];
      const f = ts.flags[i]; if (!f) return;
      const order = ROLES.map(r => r[0]);
      f.layer = brush || order[(order.indexOf(f.layer) + 1) % order.length];
      Object.keys(parts).forEach(k => { if (parts[k] === i) ts.flags[k].layer = f.layer; });
      paint(); cv.onmousemove(e);
    };
    const seg = h('div', { class: 'tb-group seg', style: { margin: '6px 0' } });
    const drawSeg = () => {
      UI.clear(seg);
      seg.appendChild(h('button', { class: brush ? '' : 'active', onclick: () => { brush = null; drawSeg(); } }, 'Click cycles'));
      ROLES.forEach(([k, n]) => seg.appendChild(h('button', { class: brush === k ? 'active' : '', title: HELP[k], onclick: () => { brush = k; drawSeg(); } }, MARK[k] + ' ' + n)));
    };
    drawSeg(); paint();
    const body = h('div', null,
      h('p', null, opts.intro || 'Tell the editor which map layer each tile belongs on. When you pick a tile to paint with, the editor switches to its layer for you, so trees and rocks never replace the grass underneath.'),
      h('ul', { class: 'muted tile-layer-help' }, ROLES.map(([k, n]) => h('li', null, h('b', { style: { color: COLOR[k] } }, MARK[k] + ' ' + n + ': '), HELP[k]))),
      h('p', { class: 'muted' }, 'Each tile has been given a best guess from the image: solid tiles → Ground, tiles with see-through pixels → Objects, ☆ tiles → Above the player. Check them and click any that are wrong.'),
      seg, hover, h('div', { style: { overflow: 'auto', maxHeight: '52vh' } }, cv),
      h('div', { class: 'row', style: { marginTop: '6px' } },
        h('button', { class: 'small', title: 'Throw away the current layers and guess every tile again from the image', onclick: () => { guessMissing(ts, img, true); paint(); } }, 'Guess all again')));
    App._suppressDirty = true;
    const ok = await UI.modal({ title: opts.title || ('Tile layers · ' + ts.name), size: 'large', dismissable: false, body,
      buttons: [{ label: opts.cancelLabel || 'Cancel', value: null }, { label: opts.saveLabel || 'Save layers', primary: true, value: true }] });
    App._suppressDirty = false;
    if (!ok) { ts.flags.forEach((f, i) => { if (before[i]) f.layer = before[i]; else delete f.layer; }); return false; }
    App.markDirty();
    return true;
  }

  // Older projects: fill in missing layers on library tilesets from the asset library's saved settings.
  async function fillFromLibrary(proj) {
    let n = 0;
    for (const ts of proj.tilesets || []) {
      if (!ts.library || !(ts.flags || []).some(f => f && !f.layer)) continue;
      let m = null;
      try { m = await window.api.libraryMapping(ts.library); } catch (e) { /* not in the library */ }
      if (!m || !Array.isArray(m.tiles)) continue;
      ts.flags.forEach((f, i) => { const t = m.tiles[i]; if (f && !f.layer && t && t.layer) { f.layer = t.layer; n++; } });
    }
    return n;
  }

  window.TileLayers = { ROLES, MARK, COLOR, HELP, roleName, ensureFlags, opacity, guessMissing, missing, ask, setup, fillFromLibrary };
})();
