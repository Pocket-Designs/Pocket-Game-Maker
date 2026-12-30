/* Map canvas + tileset palette. */
(function () {
  'use strict';
  const DIR_ROW = { down: 0, left: 1, right: 2, up: 3 };
  const ME = window.MapEditor = {
    tsImg: null, ts: 16, cols: 8, rows: 0,
    brush: { x: 0, y: 0, w: 1, h: 1 },
    cache: null, cacheMapId: null,
    undoStack: [], redoStack: [],
    sprites: {},
    hover: null, drag: null,

    init() {
      this.canvas = document.getElementById('map-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.pal = document.getElementById('palette');
      this.pctx = this.pal.getContext('2d');
      const c = this.canvas;
      c.addEventListener('mousedown', e => this.onDown(e));
      window.addEventListener('mousemove', e => this.onMove(e));
      window.addEventListener('mouseup', e => this.onUp(e));
      c.addEventListener('dblclick', e => this.onDbl(e));
      c.addEventListener('contextmenu', e => e.preventDefault());
      c.addEventListener('mouseleave', () => { this.hover = null; this.render(); });
      HeightTools.initDrop(c); // drag hills and cliffs onto the map (Height mode)
      this.pal.addEventListener('mousedown', e => this.palDown(e));
      this.pal.addEventListener('contextmenu', e => e.preventDefault());
      this.pal.addEventListener('mousemove', e => {
        const ts = App.tileset(); if (!ts || !this.tsImg) return;
        const r = this.pal.getBoundingClientRect(), S = this.ts * this.palZ;
        const i = Math.floor((e.clientY - r.top) / S) * this.cols + Math.floor((e.clientX - r.left) / S);
        const own = (this.parts || {})[i]; if (own !== undefined) i = own;
        const f = (ts.flags || [])[i] || {};
        const label = ((ts.names || [])[i] || 'Tile ' + i) + ' · ' + (f.over ? 'above player' : f.pass ? 'walkable' : 'blocked') + (f.enc ? ' · encounters' : '') + (f.auto ? ' · autotile' : '') + (f.anim > 1 ? ' · animated (' + f.anim + ' frames)' : '');
        this.pal.title = label; document.getElementById('palette-hint').textContent = label;
      });
      document.getElementById('map-scroll').addEventListener('wheel', e => {
        if (!e.ctrlKey) return;
        e.preventDefault();
        App.stepZoom(e.deltaY < 0 ? 1 : -1);
      }, { passive: false });
    },

    async loadTileset() {
      const ts = App.tileset();
      this.cacheMapId = null;
      document.getElementById('tileset-name').textContent = ts ? ts.name : '';
      if (!ts) { this.tsImg = null; return; }
      this.ts = ts.tileSize || 16;
      this.tsImg = await UI.loadImage(ts.image);
      this.cacheMapId = null; // the map may have been drawn while the image was still loading
      if (this.tsImg) {
        this.cols = Math.floor(this.tsImg.width / this.ts);
        this.rows = Math.floor(this.tsImg.height / this.ts);
        const n = this.cols * this.rows;
        ts.flags = ts.flags || [];
        while (ts.flags.length < n) ts.flags.push({ pass: true, enc: false, over: false });
      }
      this.brush = { x: 0, y: 0, w: 1, h: 1 };
    },

    /* ---------- tile cache ---------- */
    // One cached canvas per layer, so each layer can be hidden or faded independently.
    cacheKey(m) { return m.id + ':' + m.width + 'x' + m.height + ':' + m.tilesetId + ':' + m.layers.length; },
    rebuildCache() {
      const m = App.map(); if (!m) return;
      MF.Layers.migrate(m);
      this.caches = m.layers.map(() => { const c = document.createElement('canvas'); c.width = m.width * this.ts; c.height = m.height * this.ts; return c; });
      this.cacheMapId = this.cacheKey(m);
      this.redrawTiles(0, 0, m.width, m.height);
    },
    redrawTiles(x0, y0, w, h) {
      const m = App.map(); if (!m || !this.caches) return;
      if (this.cacheMapId !== this.cacheKey(m)) return this.rebuildCache();
      const ts = this.ts, tsd = App.tileset() || { flags: [] };
      // one square of margin: autotiles next to a changed square may change shape too
      const x1 = Math.min(m.width, x0 + w + 1), y1 = Math.min(m.height, y0 + h + 1);
      x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1);
      for (let L = 0; L < m.layers.length; L++) {
        const g = this.caches[L].getContext('2d');
        g.clearRect(x0 * ts, y0 * ts, (x1 - x0) * ts, (y1 - y0) * ts);
        if (!this.tsImg) continue;
        const layer = m.layers[L];
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const t = layer[y * m.width + x];
          if (t < 0 || t === undefined || t === null) continue;
          MF.Tiles.drawTile(g, this.tsImg, tsd, this.cols, ts, t, x * ts, y * ts, layer, m.width, m.height, x, y, 0);
        }
      }
    },

    sprite(rel) {
      if (!rel) return null;
      if (this.sprites[rel] === undefined) {
        this.sprites[rel] = null;
        UI.loadImage(rel).then(img => { this.sprites[rel] = img || false; this.render(); });
      }
      return this.sprites[rel] || null;
    },

    /* ---------- render ---------- */
    render() {
      const m = App.map(), c = this.canvas, g = this.ctx;
      if (!m) { c.width = c.height = 0; return; }
      if (this.cacheMapId !== this.cacheKey(m)) this.rebuildCache();
      const z = App.zoom, ts = this.ts, S = ts * z;
      c.width = m.width * S; c.height = m.height * S;
      g.imageSmoothingEnabled = false;
      g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
      m.layers.forEach((l, L) => {
        const info = m.layerInfo[L] || {};
        if (info.visible === false) return;
        const dim = App.dimOthers && App.mode === 'map' && L !== App.layer ? 0.3 : 1;
        g.globalAlpha = Math.max(0, Math.min(1, info.opacity == null ? 1 : info.opacity)) * dim;
        g.drawImage(this.caches[L], 0, 0, c.width, c.height);
      });
      g.globalAlpha = 1;

      const tsd = App.tileset();
      if (App.showPass && tsd) {
        for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) {
          const f = this.cellFlags(m, tsd, x, y);
          if (!f.pass) { g.fillStyle = 'rgba(255,60,80,.35)'; g.fillRect(x * S, y * S, S, S); }
          else if (f.enc) { g.fillStyle = 'rgba(80,255,120,.28)'; g.fillRect(x * S, y * S, S, S); }
        }
      }
      HeightTools.drawOverlay(g, m, S); // 2.5D height levels and cliff edges
      if (App.mode === 'map' && (m.layerInfo[App.layer] || {}).above) { g.fillStyle = 'rgba(60,120,255,.08)'; g.fillRect(0, 0, c.width, c.height); }

      if (App.showGrid && z >= 1) {
        g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; g.beginPath();
        for (let x = 0; x <= m.width; x++) { g.moveTo(x * S + .5, 0); g.lineTo(x * S + .5, c.height); }
        for (let y = 0; y <= m.height; y++) { g.moveTo(0, y * S + .5); g.lineTo(c.width, y * S + .5); }
        g.stroke();
      }

      // map edges that lead to other maps
      Object.entries(m.edges || {}).forEach(([d, e]) => {
        const to = App.proj.maps[e.mapId]; if (!to) return;
        const B = Math.max(4, S * 0.22);
        g.fillStyle = 'rgba(255,200,60,.35)';
        if (d === 'up') g.fillRect(0, 0, c.width, B); else if (d === 'down') g.fillRect(0, c.height - B, c.width, B);
        else if (d === 'left') g.fillRect(0, 0, B, c.height); else g.fillRect(c.width - B, 0, B, c.height);
        const label = { up: '↑ ', down: '↓ ', left: '← ', right: '→ ' }[d] + to.name;
        g.font = 'bold 11px sans-serif'; const tw = g.measureText(label).width + 10;
        let lx = (c.width - tw) / 2, ly = (c.height - 16) / 2;
        if (d === 'up') ly = B + 2; if (d === 'down') ly = c.height - B - 18; if (d === 'left') lx = B + 2; if (d === 'right') lx = c.width - B - tw - 2;
        g.fillStyle = 'rgba(20,16,4,.8)'; g.fillRect(lx, ly, tw, 16); g.fillStyle = '#ffd36b'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(label, lx + 5, ly + 8);
      });

      // monster encounter areas
      const zoneOf = ev => { const pg = (ev.pages || []).find(p => p.trigger === 'encounter' && p.encounter); return pg ? MF.Quick.zoneRect(ev, pg.encounter) : null; };
      const pv = window.QuickEvent && QuickEvent.preview;
      m.events.forEach(ev => {
        let r = zoneOf(ev);
        if (pv && pv.ev === ev && pv.q.type === 'encounter') r = MF.Quick.zoneRect(ev, pv.q);
        if (!r) return;
        if (this.drag && this.drag.kind === 'event' && this.drag.id === ev.id && this.hover) { r.x += this.hover.x - ev.x; r.y += this.hover.y - ev.y; }
        g.fillStyle = App.mode === 'event' ? 'rgba(255,70,160,.20)' : 'rgba(255,70,160,.10)'; g.fillRect(r.x * S, r.y * S, r.w * S, r.h * S);
        g.strokeStyle = '#ff5fb0'; g.setLineDash([6, 4]); g.lineWidth = 2; g.strokeRect(r.x * S + 1, r.y * S + 1, r.w * S - 2, r.h * S - 2); g.setLineDash([]);
        if (App.mode === 'event') { g.fillStyle = '#ff9fd0'; g.font = 'bold 11px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText('❖ ' + ev.name, r.x * S + 4, r.y * S + 4); }
      });
      if (pv && !pv.ev && pv.q.type === 'encounter') { const r = MF.Quick.zoneRect({ x: pv.x, y: pv.y }, pv.q); g.fillStyle = 'rgba(255,70,160,.25)'; g.fillRect(r.x * S, r.y * S, r.w * S, r.h * S); g.strokeStyle = '#ff5fb0'; g.lineWidth = 2; g.strokeRect(r.x * S + 1, r.y * S + 1, r.w * S - 2, r.h * S - 2); }
      if (App.mode === 'event') {
        let sel = this.area;
        if (this.drag && this.drag.kind === 'area' && this.hover) sel = this.normRect(this.drag.sx, this.drag.sy, this.hover.x, this.hover.y);
        if (sel) { g.fillStyle = 'rgba(89,180,255,.18)'; g.fillRect(sel.x * S, sel.y * S, sel.w * S, sel.h * S); g.strokeStyle = '#59b4ff'; g.setLineDash([5, 3]); g.lineWidth = 2; g.strokeRect(sel.x * S + 1, sel.y * S + 1, sel.w * S - 2, sel.h * S - 2); g.setLineDash([]); }
      }

      // cut-scene trigger areas and the selected event's route
      m.events.forEach(ev => {
        const pg = (ev.pages || []).find(p => p.trigger === 'touch' && p.area);
        if (!pg) return;
        g.fillStyle = 'rgba(120,200,255,.12)'; g.fillRect(ev.x * S, ev.y * S, pg.area.width * S, pg.area.height * S);
        g.strokeStyle = '#7cc8ff'; g.setLineDash([3, 3]); g.lineWidth = 1.5; g.strokeRect(ev.x * S + 1, ev.y * S + 1, pg.area.width * S - 2, pg.area.height * S - 2); g.setLineDash([]);
      });
      const selEv = App.mode === 'event' && App.selectedEvent();
      if (selEv) (selEv.pages || []).forEach(pg => {
        if (pg.move !== 'route' || !pg.route || !(pg.route.steps || []).length) return;
        const D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
        let x = selEv.x, y = selEv.y;
        g.strokeStyle = 'rgba(255,210,100,.9)'; g.lineWidth = 2; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(x * S + S / 2, y * S + S / 2);
        pg.route.steps.forEach(st => { const d = D[st]; if (!d) return; x += d[0]; y += d[1]; g.lineTo(x * S + S / 2, y * S + S / 2); });
        g.stroke(); g.setLineDash([]);
      });

      // events
      const evAlpha = App.mode === 'event' ? 1 : .55;
      m.events.forEach(ev => {
        let ex = ev.x, ey = ev.y;
        if (this.drag && this.drag.kind === 'event' && this.drag.id === ev.id && this.hover) { ex = this.hover.x; ey = this.hover.y; }
        const p = ev.pages[0] || {};
        const img = this.sprite(p.sprite);
        g.globalAlpha = evAlpha;
        if (img) {
          const fw = img.width / 3, fh = img.height / 4;
          const scale = z;
          const dw = fw * scale, dh = fh * scale;
          g.drawImage(img, fw, (DIR_ROW[p.dir] || 0) * fh, fw, fh, ex * S + (S - dw) / 2, ey * S + S - dh, dw, dh);
        }
        g.globalAlpha = 1;
        if (App.mode === 'event') {
          const sel = ev.id === App.selectedEventId;
          g.strokeStyle = sel ? '#ff9f43' : 'rgba(255,255,255,.75)';
          g.lineWidth = sel ? 2 : 1;
          g.strokeRect(ex * S + 1.5, ey * S + 1.5, S - 3, S - 3);
          if (!img) { g.fillStyle = 'rgba(255,159,67,.18)'; g.fillRect(ex * S + 2, ey * S + 2, S - 4, S - 4); }
        }
      });

      // start position
      const st = App.proj.system.start;
      if (st && st.mapId === m.id) {
        g.fillStyle = 'rgba(80,170,255,.35)'; g.fillRect(st.x * S, st.y * S, S, S);
        g.strokeStyle = '#59b4ff'; g.lineWidth = 2; g.strokeRect(st.x * S + 1, st.y * S + 1, S - 2, S - 2);
        g.fillStyle = '#fff'; g.font = 'bold ' + Math.max(9, 7 * z) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('S', st.x * S + S / 2, st.y * S + S / 2);
      }

      // cursor / brush preview
      if (App.mode === 'map' && App.tool === 'select') {
        this.drawSelection(g, S, ts);
        if (this.hover && !this.drag) { g.strokeStyle = this.inSel(this.hover.x, this.hover.y) ? 'rgba(89,180,255,.9)' : 'rgba(255,159,67,.8)'; g.lineWidth = 1; g.strokeRect(this.hover.x * S + .5, this.hover.y * S + .5, S - 1, S - 1); }
      } else if (this.hover && App.mode === 'map' && App.tool === 'pick') {
        g.strokeStyle = '#59b4ff'; g.lineWidth = 2; g.strokeRect(this.hover.x * S + 1, this.hover.y * S + 1, S - 2, S - 2);
      } else if (this.hover && App.mode === 'map') {
        if (this.drag && this.drag.kind === 'rect') {
          const r = this.normRect(this.drag.sx, this.drag.sy, this.hover.x, this.hover.y);
          g.strokeStyle = '#ff9f43'; g.lineWidth = 2; g.strokeRect(r.x * S, r.y * S, r.w * S, r.h * S);
        } else {
          const bw = App.tool === 'erase' || App.tool === 'fill' ? 1 : this.brush.w, bh = App.tool === 'erase' || App.tool === 'fill' ? 1 : this.brush.h;
          if (App.tool === 'pencil' && this.tsImg) {
            g.globalAlpha = .55;
            for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
              const t = this.brushTileAt(i, j);
              g.drawImage(this.tsImg, (t % this.cols) * ts, Math.floor(t / this.cols) * ts, ts, ts, (this.hover.x + i) * S, (this.hover.y + j) * S, S, S);
            }
            g.globalAlpha = 1;
          }
          g.strokeStyle = App.tool === 'erase' ? '#ff5c6c' : '#ff9f43'; g.lineWidth = 2;
          g.strokeRect(this.hover.x * S + 1, this.hover.y * S + 1, bw * S - 2, bh * S - 2);
        }
      } else if (App.mode === 'height') {
        HeightTools.drawCursor(g, m, S, this.hover);
      } else if (this.hover && App.mode === 'event') {
        g.strokeStyle = 'rgba(255,159,67,.8)'; g.setLineDash([4, 3]); g.lineWidth = 1;
        g.strokeRect(this.hover.x * S + .5, this.hover.y * S + .5, S - 1, S - 1); g.setLineDash([]);
      }
      this.drawRulers();
    },

    /* ---------- rulers: square numbers along the top (X) and left (Y), as in the status bar and event positions ---------- */
    drawRulers() {
      const rx = document.getElementById('ruler-x'), ry = document.getElementById('ruler-y'), m = App.map();
      if (!rx || !ry) return;
      if (!App.showRulers || !m) { rx.width = ry.width = 0; return; }
      const center = rx.parentNode.getBoundingClientRect(), cr = this.canvas.getBoundingClientRect();
      const S = this.ts * App.zoom, W = Math.round(center.width), H = Math.round(center.height), RX = 18, RY = 26;
      const ox = cr.left - center.left, oy = cr.top - center.top;
      const step = S >= 24 ? 1 : S >= 14 ? 2 : 5; // label every square when there is room
      const hv = this.hover, ev = App.mode === 'event' && App.selectedEvent && App.selectedEvent();
      const sel = App.mode === 'map' && App.tool === 'select' && this.sel;
      // top ruler (X)
      rx.width = W; rx.height = RX; rx.style.width = W + 'px';
      let g = rx.getContext('2d');
      g.fillStyle = '#171a21'; g.fillRect(0, 0, W, RX);
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, RX - 1, W, 1);
      const markX = (x, w, col) => { g.fillStyle = col; g.fillRect(ox + x * S, 0, w * S, RX - 1); };
      if (sel) markX(sel.x, sel.w, 'rgba(89,180,255,.25)');
      if (ev) markX(ev.x, 1, 'rgba(255,159,67,.35)');
      if (hv) markX(hv.x, 1, 'rgba(255,211,107,.35)');
      g.font = '10px ui-monospace, Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let x = 0; x <= m.width; x++) {
        const px = Math.round(ox + x * S) + .5; if (px < RY - 2 || px > W + 2) continue;
        const big = x % step === 0;
        g.fillStyle = 'rgba(255,255,255,' + (x % 10 === 0 ? .45 : .2) + ')'; g.fillRect(px - .5, big ? RX - 7 : RX - 4, 1, big ? 6 : 3);
        if (big && x < m.width) { const on = (hv && hv.x === x) || (ev && ev.x === x); g.fillStyle = on ? '#ffd36b' : (x % 10 === 0 ? '#cfd3dc' : '#8b90a0'); g.fillText(String(x), px + S / 2, 7.5); }
      }
      // left ruler (Y)
      ry.width = RY; ry.height = H; ry.style.height = H + 'px';
      g = ry.getContext('2d');
      g.fillStyle = '#171a21'; g.fillRect(0, 0, RY, H);
      g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(RY - 1, 0, 1, H);
      const markY = (y, h, col) => { g.fillStyle = col; g.fillRect(0, oy + y * S, RY - 1, h * S); };
      if (sel) markY(sel.y, sel.h, 'rgba(89,180,255,.25)');
      if (ev) markY(ev.y, 1, 'rgba(255,159,67,.35)');
      if (hv) markY(hv.y, 1, 'rgba(255,211,107,.35)');
      g.font = '10px ui-monospace, Consolas, monospace'; g.textAlign = 'right'; g.textBaseline = 'middle';
      for (let y = 0; y <= m.height; y++) {
        const py = Math.round(oy + y * S) + .5; if (py < RX - 2 || py > H + 2) continue;
        const big = y % step === 0;
        g.fillStyle = 'rgba(255,255,255,' + (y % 10 === 0 ? .45 : .2) + ')'; g.fillRect(big ? RY - 7 : RY - 4, py - .5, big ? 6 : 3, 1);
        if (big && y < m.height) { const on = (hv && hv.y === y) || (ev && ev.y === y); g.fillStyle = on ? '#ffd36b' : (y % 10 === 0 ? '#cfd3dc' : '#8b90a0'); g.fillText(String(y), RY - 8, py + S / 2); }
      }
    },

    cellFlags(m, tsd, x, y) { return MF.Layers.cellFlags(m, tsd, x, y); },

    renderPalette() {
      if (window.TileMix) TileMix.renderTabs();
      const p = this.pal, g = this.pctx;
      if (!this.tsImg) { p.width = 200; p.height = 60; g.fillStyle = '#888'; g.font = '12px sans-serif'; g.fillText('No tileset image', 10, 30); return; }
      // fit the palette to the panel: bigger for small tiles, and halved (or quartered) for big 64-pixel tilesets
      const fit = 260 / (this.cols * this.ts), z = fit >= 1 ? Math.floor(fit) : fit >= .5 ? .5 : .25;
      this.palZ = z;
      const S = this.ts * z;
      p.width = this.cols * S; p.height = this.rows * S;
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, p.width, p.height);
      g.drawImage(this.tsImg, 0, 0, this.cols * this.ts, this.rows * this.ts, 0, 0, p.width, p.height);
      const tsd = App.tileset();
      // autotile parts and later animation frames are dimmed: paint with the block's first tile
      const parts = tsd ? MF.Tiles.partsOf(tsd, this.cols) : {};
      this.parts = parts;
      Object.keys(parts).forEach(i => { i = +i; g.fillStyle = 'rgba(20,22,28,.62)'; g.fillRect((i % this.cols) * S, Math.floor(i / this.cols) * S, S, S); });
      if (tsd) (tsd.flags || []).forEach((f, i) => {
        if (!f || (!f.auto && !(f.anim > 1))) return;
        const x = (i % this.cols) * S, y = Math.floor(i / this.cols) * S;
        const tag = (f.auto ? 'A' : '') + (f.anim > 1 ? '▶' : '');
        g.font = 'bold 10px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
        const tw = g.measureText(tag).width + 4;
        g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x + 1, y + 1, tw, 12); g.fillStyle = '#ffd28a'; g.fillText(tag, x + 3, y + 2);
      });
      // tiles with no layer yet get a small “?” — picking one asks which layer it goes on
      if (tsd) for (let i = 0; i < this.cols * this.rows; i++) {
        const f = tsd.flags[i]; if (parts[i] !== undefined || (f && f.layer)) continue;
        const x = (i % this.cols) * S + S - 11, y = (Math.floor(i / this.cols) + 1) * S - 11;
        g.font = 'bold 9px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(x, y, 10, 10); g.fillStyle = '#ff6b7a'; g.fillText('?', x + 5, y + 5.5);
      }
      if (App.showPass && tsd) {
        g.font = 'bold ' + Math.max(10, S * .45) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (let i = 0; i < this.cols * this.rows; i++) {
          const f = tsd.flags[i] || {}; const x = (i % this.cols) * S, y = Math.floor(i / this.cols) * S;
          const mark = f.over ? '☆' : f.pass ? (f.enc ? '♣' : '○') : '×';
          g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y, S, S);
          g.fillStyle = f.pass ? (f.enc ? '#7dff9a' : '#cfe3ff') : '#ff6b7a';
          g.fillText(mark, x + S / 2, y + S / 2);
        }
      }
      g.strokeStyle = 'rgba(255,255,255,.06)';
      for (let x = 0; x <= this.cols; x++) { g.beginPath(); g.moveTo(x * S + .5, 0); g.lineTo(x * S + .5, p.height); g.stroke(); }
      for (let y = 0; y <= this.rows; y++) { g.beginPath(); g.moveTo(0, y * S + .5); g.lineTo(p.width, y * S + .5); g.stroke(); }
      const b = this.brush;
      g.strokeStyle = '#ff9f43'; g.lineWidth = 2; g.strokeRect(b.x * S + 1, b.y * S + 1, b.w * S - 2, b.h * S - 2);
    },

    palDown(e) {
      if (!this.tsImg) return;
      const r = this.pal.getBoundingClientRect(), S = this.ts * this.palZ;
      const at = ev => ({ x: Math.max(0, Math.min(this.cols - 1, Math.floor((ev.clientX - r.left) / S))), y: Math.max(0, Math.min(this.rows - 1, Math.floor((ev.clientY - r.top) / S))) });
      let s = at(e);
      const own = (this.parts || {})[s.y * this.cols + s.x];
      if (own !== undefined) { s = { x: own % this.cols, y: Math.floor(own / this.cols) }; } // clicked inside an autotile block: use its first tile
      const set = ev => { const c = own !== undefined ? s : at(ev); this.brush = this.normRect(s.x, s.y, c.x, c.y); this.renderPalette(); };
      set(e);
      const mv = ev => set(ev);
      const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); if (App.mode !== 'map') App.setMode('map'); if (App.tool === 'erase') App.setTool('pencil'); this.autoLayer(); };
      window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
    },

    /* ---------- map mouse ---------- */
    cellAt(e) {
      const m = App.map(); if (!m) return null;
      const r = this.canvas.getBoundingClientRect(), S = this.ts * App.zoom;
      const x = Math.floor((e.clientX - r.left) / S), y = Math.floor((e.clientY - r.top) / S);
      return { x, y, inside: x >= 0 && y >= 0 && x < m.width && y < m.height };
    },
    normRect(ax, ay, bx, by) { return { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax) + 1, h: Math.abs(by - ay) + 1 }; },
    eventAt(x, y) { const m = App.map(); return m ? m.events.find(e => e.x === x && e.y === y) : null; },

    onDown(e) {
      const c = this.cellAt(e); if (!c || !c.inside) return;
      const m = App.map();
      if (App.mode === 'height') return HeightTools.down(c, e);
      if (App.mode === 'map') {
        if (e.button === 2) { this.pickTile(c.x, c.y); return; }
        if (e.button !== 0) return;
        const li = m.layerInfo[App.layer] || {};
        if (li.locked && App.tool !== 'pick' && App.tool !== 'select') { UI.toast('The layer “' + li.name + '” is locked. Unlock it in the Layers panel to paint on it.'); return; }
        if (li.visible === false && App.tool !== 'pick' && App.tool !== 'select') { UI.toast('The layer “' + li.name + '” is hidden. Show it in the Layers panel to paint on it.'); return; }
        if (App.tool === 'pick') { this.pickTop(c.x, c.y); return; }
        if (App.tool === 'select') {
          if (this.sel && this.inSel(c.x, c.y)) this.drag = { kind: 'moveSel', sx: c.x, sy: c.y, all: e.shiftKey };
          else { this.sel = null; this.drag = { kind: 'select', sx: c.x, sy: c.y }; }
          this.render(); return;
        }
        if (App.tool !== 'erase' && !this.brushReady()) return;
        if (App.tool === 'pencil' || App.tool === 'erase') { this.pushUndo(); this.drag = { kind: 'paint' }; this.paintAt(c.x, c.y); }
        else if (App.tool === 'rect') { this.drag = { kind: 'rect', sx: c.x, sy: c.y }; }
        else if (App.tool === 'fill') { this.pushUndo(); this.floodFill(c.x, c.y); }
        return;
      }
      // event mode
      const ev = this.eventAt(c.x, c.y);
      if (e.button === 2) {
        if (ev) { App.selectedEventId = ev.id; this.render(); App.renderInspector(); }
        UI.menu(e.clientX, e.clientY, [
          ev && ev.quick ? { label: 'Edit ' + QuickEvent.TYPES[ev.quick.type].label.toLowerCase() + '…', action: () => QuickEvent.edit(ev) } : null,
          ev ? { label: ev.quick ? 'Full event editor…' : 'Edit event…', action: () => EventEditor.open(ev) } : { label: 'New event here…', action: () => EventEditor.open(App.newEvent(c.x, c.y)) },
          ...(ev ? [] : ['-'].concat(QuickEvent.menuItems(c.x, c.y, this.area && c.x >= this.area.x && c.y >= this.area.y && c.x < this.area.x + this.area.w && c.y < this.area.y + this.area.h ? this.area : null))),
          ev ? { label: 'Copy event', action: () => { App.clipboardEvent = JSON.stringify(ev); UI.toast('Event copied'); } } : null,
          !ev ? { label: 'Paste event', disabled: !App.clipboardEvent, action: () => App.pasteEvent(c.x, c.y) } : null,
          ev ? { label: 'Delete event', action: () => App.deleteEvent(ev.id) } : null,
          '-',
          { label: 'Set player start here', action: () => App.setStart(c.x, c.y) },
          { label: 'Playtest from here', action: () => App.playtest({ mapId: m.id, x: c.x, y: c.y }) }
        ]);
        return;
      }
      App.selectedEventId = ev ? ev.id : null;
      if (ev) this.drag = { kind: 'event', id: ev.id, sx: c.x, sy: c.y };
      else { this.area = null; this.drag = { kind: 'area', sx: c.x, sy: c.y }; }
      this.render(); App.renderInspector();
    },
    onMove(e) {
      const c = this.cellAt(e);
      if (!c) return;
      const prev = this.hover;
      if (c.inside) this.hover = { x: c.x, y: c.y };
      const m = App.map();
      if (c.inside) {
        const tsd = App.tileset();
        const t = m.layers[App.layer][c.y * m.width + c.x];
        const f = tsd ? this.cellFlags(m, tsd, c.x, c.y) : {};
        document.getElementById('st-pos').textContent = 'X ' + c.x + '  Y ' + c.y + '   (' + m.name + ')';
        const ev = this.eventAt(c.x, c.y);
        const tname = tsd && tsd.names && t >= 0 && tsd.names[t] ? ' ' + tsd.names[t] : '';
        if (App.mode === 'height') document.getElementById('st-tile').textContent = HeightTools.status(m, c.x, c.y) + (ev ? '  ·  event: ' + ev.name : '');
        else document.getElementById('st-tile').textContent = 'Layer ' + (App.layer + 1) + ' (' + ((m.layerInfo[App.layer] || {}).name || '') + ') tile ' + (t < 0 ? '—' : t + tname) + '  ·  ' + (f.pass ? 'passable' : 'blocked') + (f.enc ? ' · encounters' : '') + (ev ? '  ·  event: ' + ev.name : '');
      }
      // cursor: a move cross over the selection, crosshair for Select and Eyedropper
      const cur = App.mode === 'map' && App.tool === 'select' ? (this.drag && this.drag.kind === 'moveSel' ? 'grabbing' : c.inside && this.inSel(c.x, c.y) ? 'move' : 'crosshair')
        : App.mode === 'map' && App.tool === 'pick' ? 'crosshair'
        : App.mode === 'event' ? (this.drag && this.drag.kind === 'event' ? 'grabbing' : c.inside && this.eventAt(c.x, c.y) ? 'grab' : '') : '';
      if (this.canvas.style.cursor !== cur) this.canvas.style.cursor = cur;
      if (this.drag && this.drag.kind === 'paint' && c.inside) this.paintAt(c.x, c.y);
      if (this.drag && this.drag.kind === 'height' && c.inside) HeightTools.paint(c.x, c.y);
      if (!prev || !this.hover || prev.x !== this.hover.x || prev.y !== this.hover.y || this.drag) this.render();
    },
    onUp(e) {
      const d = this.drag; this.drag = null;
      if (!d) return;
      if (d.kind === 'height') { HeightTools.up(); this.render(); return; }
      const m = App.map();
      if (d.kind === 'rect' && this.hover) {
        this.pushUndo();
        const r = this.normRect(d.sx, d.sy, this.hover.x, this.hover.y);
        for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
          this.setTile(x, y, this.brushTileAt(x - r.x, y - r.y), this.brushLayerAt(x - r.x, y - r.y));
        }
        this.redrawTiles(r.x, r.y, r.w, r.h); App.markDirty();
      }
      if (d.kind === 'select' && this.hover) {
        this.sel = this.normRect(d.sx, d.sy, this.hover.x, this.hover.y);
        // with Auto layer on, the selection works on the top layer that has something in it (a fridge, not the floor under it)
        let L = App.layer;
        if (App.autoLayer) { const top = this.topLayerIn(this.sel); if (top >= 0) L = top; }
        if (L !== App.layer) App.setLayer(L, true);
        const li = m.layerInfo[App.layer] || {};
        UI.toast('Selected ' + this.sel.w + '×' + this.sel.h + ' on layer ' + (App.layer + 1) + ' (' + (li.name || '') + '). Drag inside the box, or use the arrow keys, to move it. Other layers stay where they are (hold Shift to move every layer).');
        App.toolLabel();
      }
      if (d.kind === 'moveSel' && this.hover) this.moveSelection(this.hover.x - d.sx, this.hover.y - d.sy, d.all);
      if (d.kind === 'area' && this.hover) {
        const r = this.normRect(d.sx, d.sy, this.hover.x, this.hover.y);
        this.area = (r.w > 1 || r.h > 1) ? r : null;
        if (this.area) UI.toast('Selected ' + r.w + '×' + r.h + ' squares. Right-click inside to make a monster encounter area.');
      }
      if (d.kind === 'event' && this.hover) {
        const ev = m.events.find(x => x.id === d.id);
        const { x, y } = this.hover;
        if (ev && (x !== ev.x || y !== ev.y)) {
          if (this.eventAt(x, y)) UI.toast('There is already an event on that tile');
          else { ev.x = x; ev.y = y; App.markDirty(); App.renderInspector(); }
        }
      }
      this.render();
    },
    onDbl(e) {
      if (App.mode !== 'event') return;
      const c = this.cellAt(e); if (!c || !c.inside) return;
      const ev = this.eventAt(c.x, c.y);
      if (ev && ev.quick) QuickEvent.edit(ev); else EventEditor.open(ev || App.newEvent(c.x, c.y));
    },

    brushTileAt(i, j) {
      const b = this.brush;
      const t = (b.y + (j % b.h)) * this.cols + b.x + (i % b.w);
      const own = (this.parts || {})[t];
      return own !== undefined ? own : t;
    },
    setTile(x, y, t, L) {
      const m = App.map();
      if (x < 0 || y < 0 || x >= m.width || y >= m.height) return;
      m.layers[L === undefined ? App.layer : L][y * m.width + x] = t;
    },
    /* ---------- tile layers ---------- */
    // Tiles of the current brush (palette indices, top-left first).
    brushTiles() { const b = this.brush, out = []; for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) out.push((b.y + j) * this.cols + b.x + i); return out; },
    // Which layer brush square (i, j) is painted on. With Auto layer on, a brush that mixes layers
    // (e.g. a 2×2 tree: top half above the player, trunk on the objects layer) puts each tile on its own layer.
    brushLayerAt(i, j) {
      if (!App.autoLayer) return App.layer;
      const ts = App.tileset(), m = App.map(), b = this.brush, flags = (ts && ts.flags) || [];
      const first = flags[b.y * this.cols + b.x], f = flags[(b.y + (j % b.h)) * this.cols + b.x + (i % b.w)];
      if (!f || !f.layer || !first || f.layer === first.layer) return App.layer;
      const L = MF.Layers.layerForRole(m, f.layer), li = (m.layerInfo || [])[L];
      return L < 0 || !li || li.locked || li.visible === false ? App.layer : L;
    },
    // A tile was chosen: make sure it has a layer (ask if not), then switch to that layer.
    async autoLayer() {
      const ts = App.tileset(), m = App.map();
      if (!ts || !m || !this.tsImg) return true;
      const tiles = this.brushTiles(), parts = this.parts || {};
      TileLayers.ensureFlags(ts, this.cols * this.rows);
      const unset = tiles.filter(t => parts[t] === undefined && !ts.flags[t].layer);
      if (unset.length) {
        if (this._asking) return false;
        this._asking = true;
        const role = await TileLayers.ask(ts, this.tsImg, unset, this.cols).finally(() => { this._asking = false; });
        this.renderPalette();
        if (!role) { UI.toast('Choose a layer for this tile before painting with it.'); return false; }
      }
      if (!App.autoLayer) return true;
      const role = (ts.flags[parts[tiles[0]] !== undefined ? parts[tiles[0]] : tiles[0]] || {}).layer;
      const L = MF.Layers.layerForRole(m, role);
      if (L < 0) { UI.toast('This map has no layer for “' + TileLayers.roleName(role) + '” tiles. Add one in the Layers panel.'); return true; }
      if (L !== App.layer) {
        App.setLayer(L, true);
        UI.toast(TileLayers.roleName(role) + ' tile → painting on layer ' + (L + 1) + ' (' + ((m.layerInfo[L] || {}).name || '') + ')');
      }
      return true;
    },
    // Painting with a brush whose tiles have no layer yet? Ask first (returns false to stop the stroke).
    brushReady() {
      const ts = App.tileset(); if (!ts || !this.tsImg) return true;
      const parts = this.parts || {};
      TileLayers.ensureFlags(ts, this.cols * this.rows);
      if (!this.brushTiles().some(t => parts[t] === undefined && !ts.flags[t].layer)) return true;
      this.autoLayer();
      return false;
    },
    paintAt(x, y) {
      if (App.tool === 'erase') { this.setTile(x, y, -1); this.redrawTiles(x, y, 1, 1); App.markDirty(); return; }
      const b = this.brush;
      for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) this.setTile(x + i, y + j, this.brushTileAt(i, j), this.brushLayerAt(i, j));
      this.redrawTiles(x, y, b.w, b.h); App.markDirty();
    },
    floodFill(x, y) {
      const m = App.map(), L = m.layers[App.layer], W = m.width;
      const target = L[y * W + x];
      const seen = new Uint8Array(W * m.height);
      const st = [[x, y]];
      while (st.length) {
        const [cx, cy] = st.pop();
        if (cx < 0 || cy < 0 || cx >= W || cy >= m.height) continue;
        const i = cy * W + cx;
        if (seen[i] || L[i] !== target) continue;
        seen[i] = 1;
        L[i] = this.brushTileAt(((cx - x) % this.brush.w + this.brush.w) % this.brush.w, ((cy - y) % this.brush.h + this.brush.h) % this.brush.h);
        st.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
      }
      this.redrawTiles(0, 0, W, m.height); App.markDirty(); this.render();
    },
    /* ---------- eyedropper and select tools ---------- */
    // Eyedropper: take the tile you can see on top at this square (the highest visible layer that has one).
    pickTop(x, y) {
      const m = App.map();
      for (let L = m.layers.length - 1; L >= 0; L--) {
        if ((m.layerInfo[L] || {}).visible === false) continue;
        const t = m.layers[L][y * m.width + x];
        if (t >= 0) {
          this.brush = { x: t % this.cols, y: Math.floor(t / this.cols), w: 1, h: 1 };
          if (App.tool !== 'pencil') App.setTool('pencil');
          if (!App.autoLayer && L !== App.layer) App.setLayer(L, true);
          this.renderPalette(); this.autoLayer();
          const ts = App.tileset(), nm = ts && ts.names && ts.names[t];
          UI.toast('Picked ' + (nm || 'tile ' + t) + ' from layer ' + (L + 1) + ' (' + ((m.layerInfo[L] || {}).name || '') + ')');
          return t;
        }
      }
      UI.toast('There is no tile on this square');
      return -1;
    },
    inSel(x, y) { const s = this.sel; return !!s && x >= s.x && y >= s.y && x < s.x + s.w && y < s.y + s.h; },
    // Layers the select tool works on: the current layer only, or (all = true, Shift) every layer that is shown and not locked.
    selLayers(all) {
      const m = App.map(), ok = L => { const li = m.layerInfo[L] || {}; return !li.locked && li.visible !== false; };
      if (all) return m.layers.map((_, L) => L).filter(ok);
      return ok(App.layer) ? [App.layer] : [];
    },
    // The highest shown, unlocked layer that has a tile inside rectangle r (-1 if none).
    topLayerIn(r) {
      const m = App.map();
      for (let L = m.layers.length - 1; L >= 0; L--) {
        const li = m.layerInfo[L] || {}; if (li.locked || li.visible === false) continue;
        for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (m.layers[L][y * m.width + x] >= 0) return L;
      }
      return -1;
    },
    // Move the selected tiles by (dx, dy) on the current layer (or every unlocked layer with all = true).
    // Where they were is left empty; empty squares in the selection don't wipe out what they land on.
    moveSelection(dx, dy, all) {
      const s = this.sel, m = App.map(); if (!s || (!dx && !dy)) return;
      const Ls = this.selLayers(all);
      if (!Ls.length) { const li = m.layerInfo[App.layer] || {}; UI.toast('The layer “' + (li.name || '') + '” is ' + (li.locked ? 'locked' : 'hidden') + '. Unlock or show it in the Layers panel to move its tiles.'); return; }
      this.pushUndo();
      const lifted = Ls.map(L => { const a = []; for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) a.push(m.layers[L][y * m.width + x]); return a; });
      Ls.forEach(L => { for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) m.layers[L][y * m.width + x] = -1; });
      Ls.forEach((L, k) => {
        let i = 0;
        for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++, i++) {
          const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= m.width || ny >= m.height) continue;
          if (lifted[k][i] >= 0) m.layers[L][ny * m.width + nx] = lifted[k][i];
        }
      });
      // events inside the box move with it (unless something else is already where they would land)
      const moving = m.events.filter(ev => this.inSel(ev.x, ev.y));
      let stuck = 0;
      moving.forEach(ev => {
        const tx = ev.x + dx, ty = ev.y + dy;
        if (tx < 0 || ty < 0 || tx >= m.width || ty >= m.height || m.events.some(o => o !== ev && !moving.includes(o) && o.x === tx && o.y === ty)) { stuck++; return; }
        ev.x = tx; ev.y = ty;
      });
      if (stuck) UI.toast(stuck + ' event' + (stuck > 1 ? 's' : '') + ' stayed where ' + (stuck > 1 ? 'they were' : 'it was') + ': there is another event, or the edge of the map, in the way.');
      if (moving.length) App.renderInspector();
      const nx = Math.max(0, s.x + dx), ny = Math.max(0, s.y + dy);
      this.sel = { x: nx, y: ny, w: Math.min(m.width, s.x + dx + s.w) - nx, h: Math.min(m.height, s.y + dy + s.h) - ny };
      if (this.sel.w <= 0 || this.sel.h <= 0) this.sel = null;
      this.cacheMapId = null; App.markDirty(); this.render(); App.toolLabel();
    },
    clearSelection(all) {
      const s = this.sel, m = App.map(); if (!s) return;
      if (!this.selLayers(all).length) { UI.toast('That layer is locked or hidden. Unlock or show it in the Layers panel first.'); return; }
      this.pushUndo();
      this.selLayers(all).forEach(L => { for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) m.layers[L][y * m.width + x] = -1; });
      // Shift+Delete clears everything in the box, events included
      let gone = 0;
      if (all) { const before = m.events.length; m.events = m.events.filter(ev => !this.inSel(ev.x, ev.y)); gone = before - m.events.length; if (gone && m.events.every(ev => ev.id !== App.selectedEventId)) App.selectedEventId = null; }
      this.cacheMapId = null; App.markDirty(); this.render(); if (gone) App.renderInspector();
      UI.toast('Cleared ' + s.w + '×' + s.h + ' squares ' + (all ? 'on every unlocked layer' + (gone ? ' and deleted ' + gone + ' event' + (gone > 1 ? 's' : '') : '') : 'on layer ' + (App.layer + 1)) + '. Undo brings ' + (gone ? 'them' : 'it') + ' back.');
    },
    drawSelection(g, S, ts) {
      const m = App.map();
      let s = this.sel;
      if (this.drag && this.drag.kind === 'select' && this.hover) s = this.normRect(this.drag.sx, this.drag.sy, this.hover.x, this.hover.y);
      if (!s) return;
      let ox = 0, oy = 0;
      if (this.drag && this.drag.kind === 'moveSel' && this.hover) {
        ox = this.hover.x - this.drag.sx; oy = this.hover.y - this.drag.sy;
        // show the lifted tiles at their new place
        g.fillStyle = 'rgba(10,12,18,.3)'; g.fillRect(s.x * S, s.y * S, s.w * S, s.h * S);
        if (this.tsImg) this.selLayers(this.drag.all).forEach(L => {
          for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) {
            const t = m.layers[L][y * m.width + x]; if (t < 0) continue;
            g.drawImage(this.tsImg, (t % this.cols) * ts, Math.floor(t / this.cols) * ts, ts, ts, (x + ox) * S, (y + oy) * S, S, S);
          }
        });
      }
      g.fillStyle = 'rgba(89,180,255,.12)'; g.fillRect((s.x + ox) * S, (s.y + oy) * S, s.w * S, s.h * S);
      g.lineWidth = 2; g.setLineDash([6, 4]);
      g.strokeStyle = '#000'; g.strokeRect((s.x + ox) * S + 1, (s.y + oy) * S + 1, s.w * S - 2, s.h * S - 2);
      g.strokeStyle = '#fff'; g.lineDashOffset = 5; g.strokeRect((s.x + ox) * S + 1, (s.y + oy) * S + 1, s.w * S - 2, s.h * S - 2);
      g.setLineDash([]); g.lineDashOffset = 0;
    },
    pickTile(x, y) {
      const m = App.map();
      for (let L = App.layer; L >= 0; L--) {
        const t = m.layers[L][y * m.width + x];
        if (t >= 0) { this.brush = { x: t % this.cols, y: Math.floor(t / this.cols), w: 1, h: 1 }; this.renderPalette(); if (App.tool !== 'pencil') App.setTool('pencil'); this.autoLayer(); return; }
      }
    },

    /* ---------- history ---------- */
    snapshot() { const m = App.map(); return m ? this.snapOf(m) : null; },
    snapOf(m) { return { mapId: m.id, ts: m.tilesetId, w: m.width, h: m.height, layers: m.layers.map(l => l.slice()), info: JSON.stringify(m.layerInfo), events: JSON.stringify(m.events), hts: JSON.stringify({ heights: m.heights, stairs: m.stairs }) }; },
    restore(s) {
      const m = App.proj.maps[s.mapId]; if (!m) return;
      m.layers = s.layers; m.width = s.w; m.height = s.h; m.events = JSON.parse(s.events); if (s.info) m.layerInfo = JSON.parse(s.info);
      const tsChanged = s.ts && s.ts !== m.tilesetId; if (s.ts) m.tilesetId = s.ts; // undoing "+ Tileset" puts the old tileset back
      if (tsChanged && App.mapId === s.mapId) this.loadTileset().then(() => { this.cacheMapId = null; this.renderPalette(); this.render(); });
      if (s.hts) { const o = JSON.parse(s.hts); if (o.heights) m.heights = o.heights; else delete m.heights; if (o.stairs) m.stairs = o.stairs; else delete m.stairs; }
      if (App.layer >= m.layers.length) App.layer = m.layers.length - 1;
      if (App.mapId !== s.mapId) App.selectMap(s.mapId);
      this.cacheMapId = null; App.markDirty(); this.render(); App.renderInspector(); App.renderMapList(); if (window.LayersPanel) LayersPanel.render();
    },
    pushUndo() { const s = this.snapshot(); if (!s) return; this.undoStack.push(s); if (this.undoStack.length > 100) this.undoStack.shift(); this.redoStack = []; this.updateHistoryButtons(); },
    // The ↶ Undo / ↷ Redo buttons in the top bar: greyed out when there is nothing to undo or redo.
    updateHistoryButtons() {
      const set = (id, n, what, key) => { const b = document.getElementById(id); if (!b) return; b.disabled = !n; b.title = n ? what + ' the last map change (' + key + ') · ' + n + ' step' + (n > 1 ? 's' : '') : 'Nothing to ' + what.toLowerCase() + ' (' + key + ')'; };
      set('btn-undo', this.undoStack.length, 'Undo', 'Ctrl+Z');
      set('btn-redo', this.redoStack.length, 'Redo', 'Ctrl+Y');
    },
    undo() {
      const s = this.undoStack.pop(); if (!s) return UI.toast('Nothing to undo');
      const cur = App.proj.maps[s.mapId];
      if (cur) this.redoStack.push(this.snapOf(cur));
      this.restore(s); this.updateHistoryButtons();
    },
    redo() {
      const s = this.redoStack.pop(); if (!s) return UI.toast('Nothing to redo');
      const cur = App.proj.maps[s.mapId];
      if (cur) this.undoStack.push(this.snapOf(cur));
      this.restore(s); this.updateHistoryButtons();
    },
    resetHistory() { this.undoStack = []; this.redoStack = []; this.sprites = {}; this.updateHistoryButtons(); }
  };
})();
