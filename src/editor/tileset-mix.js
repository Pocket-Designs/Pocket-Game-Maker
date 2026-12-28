/* Using several tilesets on one map (for example Outdoor and Town together).
 *
 * A map still points at one tileset, so the game, the 2.5D view, collisions, autotiles and the exporter
 * work unchanged. When a second tileset is added to a map, the editor builds a combined tileset:
 *   - its picture (assets/tilesets/combined-….png) is the tilesets' pictures stacked top to bottom,
 *     each starting at the left edge (narrower ones are padded on the right);
 *   - its tile settings and names are copied from each tileset;
 *   - tileset.parts = [{ id, row, rows, cols }] records where each tileset sits.
 * The map's tiles are renumbered to the combined layout. When one of the tilesets is changed in the pixel
 * editor (for example new tiles added), every combined tileset using it is rebuilt and the maps renumbered.
 * The palette shows a tab per tileset to jump between them. */
(function () {
  'use strict';
  const TileMix = window.TileMix = {
    isCombined: ts => !!(ts && Array.isArray(ts.parts) && ts.parts.length),
    byId: id => (App.proj.tilesets || []).find(t => t.id === id),
    // The plain tilesets a tileset is made of (itself, if it is not combined).
    sources(ts) { return TileMix.isCombined(ts) ? ts.parts.map(p => TileMix.byId(p.id)).filter(Boolean) : [ts]; },
    // Where each source tileset sits in a tileset's picture.
    layoutOf(ts, img) {
      if (TileMix.isCombined(ts)) return { cols: ts.cols || Math.max(...ts.parts.map(p => p.cols)), parts: ts.parts.map(p => Object.assign({}, p)) };
      const T = ts.tileSize || 16, cols = img ? Math.floor(img.width / T) : 1, rows = img ? Math.floor(img.height / T) : 1;
      return { cols, parts: [{ id: ts.id, row: 0, rows, cols }] };
    },
    // old tile number → new tile number (or -1 when its tileset is no longer there)
    remapper(oldL, newL) {
      return t => {
        if (t == null || t < 0) return t;
        const r = Math.floor(t / oldL.cols), c = t % oldL.cols;
        const p = oldL.parts.find(q => r >= q.row && r < q.row + q.rows && c < q.cols);
        if (!p) return -1;
        const np = newL.parts.find(q => q.id === p.id);
        if (!np || r - p.row >= np.rows || c >= np.cols) return -1;
        return (np.row + r - p.row) * newL.cols + c;
      };
    },
    remapMaps(tsId, fn, only) {
      let n = 0;
      for (const m of Object.values(App.proj.maps)) {
        if (m.tilesetId !== tsId || (only && m.id !== only)) continue;
        m.layers.forEach(L => { for (let i = 0; i < L.length; i++) { const v = fn(L[i]); if (v !== L[i]) { L[i] = v; n++; } } });
      }
      return n;
    },

    // Stack the source tilesets' pictures into one. Returns { canvas, layout, flags, names, T }.
    async build(ids, keep) {
      const srcs = ids.map(TileMix.byId).filter(Boolean);
      const T = srcs[0].tileSize || 16;
      const bad = srcs.find(s => (s.tileSize || 16) !== T);
      if (bad) throw new Error(bad.name + ' uses ' + (bad.tileSize || 16) + '-pixel tiles but ' + srcs[0].name + ' uses ' + T + '-pixel tiles. Tilesets used together need the same tile size.');
      const imgs = await Promise.all(srcs.map(s => UI.loadImage(s.image)));
      const missing = srcs.find((s, i) => !imgs[i]);
      if (missing) throw new Error('The picture for ' + missing.name + ' (' + missing.image + ') could not be loaded.');
      const cols = Math.max(...imgs.map(i => Math.floor(i.width / T)));
      const parts = []; let row = 0;
      srcs.forEach((s, i) => { const rows = Math.floor(imgs[i].height / T), c = Math.floor(imgs[i].width / T); parts.push({ id: s.id, name: s.name, row, rows, cols: c }); row += rows; });
      const canvas = document.createElement('canvas'); canvas.width = cols * T; canvas.height = row * T;
      const g = canvas.getContext('2d');
      const flags = new Array(cols * row).fill(null), names = new Array(cols * row).fill('');
      srcs.forEach((s, i) => {
        const p = parts[i];
        g.drawImage(imgs[i], 0, 0, p.cols * T, p.rows * T, 0, p.row * T, p.cols * T, p.rows * T);
        for (let r = 0; r < p.rows; r++) for (let c = 0; c < p.cols; c++) {
          const from = r * p.cols + c, to = (p.row + r) * cols + c;
          const f = (s.flags || [])[from];
          flags[to] = f ? JSON.parse(JSON.stringify(f)) : { pass: true, enc: false, over: false };
          names[to] = (s.names || [])[from] || '';
        }
      });
      for (let i = 0; i < flags.length; i++) if (!flags[i]) flags[i] = { pass: true, enc: false, over: false };
      // tiles the combined tileset already had keep its settings and names (they may have been changed there);
      // only new tiles take theirs from the source tileset
      if (keep && keep.ts) {
        const fn = TileMix.remapper(keep.layout, { cols, parts });
        (keep.ts.flags || []).forEach((f, i) => { const j = fn(i); if (j >= 0 && f) { flags[j] = JSON.parse(JSON.stringify(f)); if ((keep.ts.names || [])[i]) names[j] = keep.ts.names[i]; } });
      }
      return { canvas, layout: { cols, parts }, flags, names, T };
    },
    async savePicture(rel, canvas) {
      await window.api.pixelSave(App.proj.path, rel, canvas.toDataURL('image/png').split(',')[1], null);
      App.assetVersion = Date.now();
      await UI.refreshAssets('tilesets');
    },
    credit(rel, srcs) {
      const P = App.proj; P.credits = P.credits || {};
      const cs = srcs.map(s => P.credits[s.image] || {});
      const uniq = k => [...new Set(cs.map(c => c[k]).filter(Boolean))].join('; ');
      P.credits[rel] = { name: srcs.map(s => s.name).join(' + '), origin: 'Combined in Pocket-Game-Maker from ' + srcs.map(s => s.image).join(', ') + (uniq('origin') ? '. ' + uniq('origin') : ''), author: uniq('author'), licence: uniq('licence') || 'Not set', status: cs.every(c => c.status && c.status === cs[0].status) ? cs[0].status : 'Custom' };
    },

    // Add tileset `addId` to a map (the current map if none given).
    async addToMap(addId, map) {
      map = map || App.map();
      const cur = App.proj.tilesets.find(t => t.id === map.tilesetId);
      if (!cur) return UI.toast('This map has no tileset yet. Choose one in Map Properties.');
      const ids = TileMix.sources(cur).map(s => s.id);
      if (ids.includes(addId)) return UI.toast('That tileset is already on this map');
      return TileMix.setMapTilesets(map, ids.concat(addId));
    },
    // Use exactly these tilesets (in this order) on a map. Tiles from a tileset that is left out are removed.
    async setMapTilesets(map, ids) {
      const P = App.proj, cur = P.tilesets.find(t => t.id === map.tilesetId);
      const curImg = cur && await UI.loadImage(cur.image);
      const oldL = TileMix.layoutOf(cur, curImg);
      let target;
      if (ids.length === 1) target = TileMix.byId(ids[0]);
      else {
        target = P.tilesets.find(t => TileMix.isCombined(t) && t.parts.map(p => p.id).join('|') === ids.join('|'));
        if (!target) {
          let built;
          try { built = await TileMix.build(ids); } catch (err) { UI.alert('Can’t use these tilesets together', err.message); return false; }
          const srcs = ids.map(TileMix.byId), name = srcs.map(s => s.name).join(' + ');
          const id = UI.slug('combined-' + srcs.map(s => s.id).join('-'), P.tilesets.map(t => t.id));
          const rel = 'tilesets/' + id + '.png';
          await TileMix.savePicture(rel, built.canvas);
          target = { id, name, image: rel, tileSize: built.T, flags: built.flags, names: built.names, animSpeed: srcs[0].animSpeed || 300, parts: built.layout.parts, cols: built.layout.cols };
          P.tilesets.push(target);
          TileMix.credit(rel, srcs);
        }
      }
      const tImg = await UI.loadImage(target.image);
      const newL = TileMix.layoutOf(target, tImg);
      const fn = TileMix.remapper(oldL, newL);
      let lost = 0;
      map.layers.forEach(L => { for (let i = 0; i < L.length; i++) { const v = fn(L[i]); if (L[i] >= 0 && v < 0) lost++; L[i] = v; } });
      map.tilesetId = target.id;
      App.markDirty();
      await App.selectMap(map.id);
      UI.toast(ids.length > 1 ? 'This map now uses ' + target.name + '. Use the tabs above the palette to switch between them.' : 'This map now uses ' + target.name + '.' + (lost ? ' ' + lost + ' squares that used the removed tileset were cleared.' : ''));
      return true;
    },
    async removeFromMap(id, map) {
      map = map || App.map();
      const cur = App.tileset(); if (!TileMix.isCombined(cur)) return;
      const p = cur.parts.find(q => q.id === id);
      const used = map.layers.reduce((n, L) => n + L.filter(t => t >= 0 && Math.floor(t / cur.cols) >= p.row && Math.floor(t / cur.cols) < p.row + p.rows).length, 0);
      if (used && !await UI.confirm('Stop using ' + p.name + ' on this map?', used + ' square' + (used > 1 ? 's' : '') + ' on this map use tiles from ' + p.name + '. They will be cleared. You can undo this with Undo.')) return false;
      MapEditor.pushUndo();
      return TileMix.setMapTilesets(map, cur.parts.map(q => q.id).filter(q => q !== id));
    },
    // Rebuild every combined tileset made from `rel`'s tileset (after its picture was changed).
    async afterImageSaved(rel) {
      const P = App.proj, src = P.tilesets.find(t => t.image === rel && !TileMix.isCombined(t));
      if (!src) return 0;
      let n = 0;
      for (const ts of P.tilesets.filter(t => TileMix.isCombined(t) && t.parts.some(p => p.id === src.id))) { await TileMix.rebuild(ts); n++; }
      if (n) UI.toast('Updated ' + n + ' combined tileset' + (n > 1 ? 's' : '') + ' that use' + (n > 1 ? '' : 's') + ' ' + src.name);
      return n;
    },
    async rebuild(ts) {
      const oldL = TileMix.layoutOf(ts);
      let built;
      try { built = await TileMix.build(ts.parts.map(p => p.id).filter(id => TileMix.byId(id)), { ts, layout: oldL }); } catch (err) { UI.alert('Could not update ' + ts.name, err.message); return false; }
      await TileMix.savePicture(ts.image, built.canvas);
      TileMix.remapMaps(ts.id, TileMix.remapper(oldL, built.layout));
      Object.assign(ts, { flags: built.flags, names: built.names, parts: built.layout.parts, cols: built.layout.cols });
      App.markDirty();
      if (App.tileset() === ts && window.MapEditor) { MapEditor.sprites = {}; await MapEditor.loadTileset(); MapEditor.cacheMapId = null; MapEditor.render(); MapEditor.renderPalette(); }
      return true;
    },
    // The source tileset whose tiles are selected in the palette (for ✎ and ＋ on a combined tileset).
    currentSource() {
      const ts = App.tileset(); if (!TileMix.isCombined(ts)) return ts;
      const r = MapEditor.brush ? MapEditor.brush.y : 0;
      const p = ts.parts.find(q => r >= q.row && r < q.row + q.rows) || ts.parts[0];
      return TileMix.byId(p.id);
    },

    // Choose a tileset to add to the current map.
    async chooseToAdd() {
      const map = App.map(), cur = App.tileset();
      if (!map) return;
      const have = cur ? TileMix.sources(cur).map(s => s.id) : [];
      const opts = App.proj.tilesets.filter(t => !TileMix.isCombined(t) && !have.includes(t.id));
      if (!opts.length) return UI.alert('No other tilesets', 'Every tileset in this project is already on this map. Add more in Database → Tilesets, or from the Asset Library.');
      const o = { id: opts[0].id };
      const ok = await UI.modal({ title: 'Use another tileset on this map', size: 'small',
        body: UI.h('div', null,
          UI.h('p', null, 'Its tiles are added below this map’s tiles in the palette. Use the tabs above the palette to switch between tilesets.'),
          UI.field('Tileset', o, 'id', { type: 'select', options: opts.map(t => [t.id, t.name + ' (' + (t.tileSize || 16) + ' px tiles)']) })),
        buttons: [{ label: 'Cancel', value: null }, { label: 'Add to this map', primary: true, value: true }] });
      if (!ok) return;
      MapEditor.pushUndo();
      return TileMix.addToMap(o.id, map);
    },

    // Tabs above the palette: one per tileset on this map, plus "+ Tileset".
    renderTabs() {
      const el = document.getElementById('palette-tabs'); if (!el) return;
      UI.clear(el);
      const ts = App.tileset(); if (!ts || !App.map()) { el.style.display = 'none'; return; }
      el.style.display = '';
      const h = UI.h;
      if (TileMix.isCombined(ts)) {
        const r = MapEditor.brush ? MapEditor.brush.y : 0;
        ts.parts.forEach(p => {
          const on = r >= p.row && r < p.row + p.rows;
          el.appendChild(h('span', { class: 'pal-tab' + (on ? ' on' : '') },
            h('button', { class: 'pal-tab-btn', title: 'Show ' + p.name + '’s tiles', onclick: () => TileMix.showPart(p) }, p.name),
            h('button', { class: 'pal-tab-x', title: 'Stop using ' + p.name + ' on this map', onclick: () => TileMix.removeFromMap(p.id) }, '×')));
        });
      } else el.appendChild(h('span', { class: 'pal-tab on' }, h('button', { class: 'pal-tab-btn', disabled: true }, ts.name)));
      el.appendChild(h('button', { class: 'pal-tab-add', title: 'Use another tileset on this map too (for example Outdoor and Town together)', onclick: () => TileMix.chooseToAdd() }, '+ Tileset'));
    },
    showPart(p) {
      const wrap = document.getElementById('palette-wrap'), S = MapEditor.ts * (MapEditor.palZ || 1);
      MapEditor.brush = { x: 0, y: p.row, w: 1, h: 1 };
      MapEditor.renderPalette();
      if (wrap) wrap.scrollTop = p.row * S;
    }
  };
})();
