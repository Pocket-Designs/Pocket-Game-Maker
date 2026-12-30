/* Character creator: players choose their skin colour, hair style and colour, and clothes.
 * Turned on in Database → Features. Settings live in system.creator:
 *   enabled        on or off
 *   askName        players type their name (the Name row); nameMax is the longest name allowed
 *   atStart        open the creator when a new game starts (it can also be opened by an event: Open a screen)
 *   body           the body sheet (skin drawn in greys)
 *   skins, hairColours, clothesColours   [{ name, color: '#rrggbb', on }]: the colours players can choose (on = offered)
 *   hairs, tops, bottoms                 [{ name, sheet, on }]: overlay sheets the same layout as the body
 * A look is saved in the game as G.state.look = { skin, hair, hairColour, top, topColour, bottom, bottomColour }
 * (colours as '#rrggbb', pieces as their sheet path, '' = none).
 * Recolouring: pixels in shades of grey (red = green = blue, between 40 and 250) take the chosen colour, with the
 * grey's brightness kept (grey 200 = exactly the colour, lighter greys are highlights, darker ones shadows).
 * Anything else (outlines, eyes, coloured details) is drawn as it is. Shared by the editor and the runtime. */
(function (root) {
  'use strict';

  const SKINS = [['Porcelain', '#f6d7c3'], ['Fair', '#eec1a0'], ['Light', '#e0ac85'], ['Medium', '#c68a62'], ['Tan', '#a96f48'], ['Brown', '#8a5636'], ['Dark brown', '#64402a'], ['Deep', '#45291b']];
  const HAIR_COLOURS = [['Black', '#2b2326'], ['Dark brown', '#4e3426'], ['Brown', '#7a4b2e'], ['Auburn', '#9c3b25'], ['Ginger', '#d0702c'], ['Blonde', '#e8c165'], ['Grey', '#9a9aa2'], ['White', '#e6e6ea'],
    ['Blue', '#3f6fd8'], ['Pink', '#e46fa8'], ['Green', '#4aa05a'], ['Purple', '#7b4bb0']];
  const HAIR_ON = 8; // the first eight hair colours are offered to start with
  const CLOTHES_COLOURS = [['Red', '#d8414a'], ['Blue', '#3b7dd8'], ['Green', '#4aa05a'], ['Yellow', '#e8c341'], ['Orange', '#e07a2e'], ['Purple', '#8a55c0'], ['Pink', '#e46fa8'], ['Black', '#3a3a46'], ['White', '#eeeeee'], ['Brown', '#8a5a3a']];
  const C = 'characters/creator-';
  const HAIRS = [['Short', 'hair-short'], ['Long', 'hair-long'], ['Spiky', 'hair-spiky'], ['Bun', 'hair-bun'], ['Bob', 'hair-bob']];
  const TOPS = [['T-shirt', 'top-tshirt'], ['Long sleeves', 'top-longsleeve'], ['Jacket', 'top-jacket'], ['Hoodie', 'top-hoodie']];
  const BOTTOMS = [['Trousers', 'bottom-trousers'], ['Shorts', 'bottom-shorts'], ['Skirt', 'bottom-skirt']];
  // Every built-in creator picture (the editor adds the missing ones from the asset library when the feature is turned on).
  const ART = ['body'].concat(HAIRS, TOPS, BOTTOMS).map(x => C + (Array.isArray(x) ? x[1] : x) + '.png');

  const colours = (list, onCount) => list.map(([name, color], i) => ({ name, color, on: onCount == null || i < onCount }));
  const pieces = list => list.map(([name, f]) => ({ name, sheet: C + f + '.png', on: true }));
  function defaults() {
    return {
      enabled: false, atStart: true, body: C + 'body.png',
      skins: colours(SKINS), hairs: pieces(HAIRS), hairColours: colours(HAIR_COLOURS, HAIR_ON),
      tops: pieces(TOPS), bottoms: pieces(BOTTOMS), clothesColours: colours(CLOTHES_COLOURS),
      allowNoHair: true, askName: true, nameMax: 10
    };
  }
  // Fill in anything missing (older projects have no creator settings).
  function withDefaults(s) {
    const d = defaults(), o = Object.assign({}, d, s || {});
    ['skins', 'hairs', 'hairColours', 'tops', 'bottoms', 'clothesColours'].forEach(k => { if (!Array.isArray(o[k])) o[k] = d[k]; });
    return o;
  }
  const offered = list => (list || []).filter(x => x && x.on !== false);
  // The look a new player starts with: the first offered choice of each.
  function firstLook(cfg) {
    const f = (list, key) => (offered(list)[0] || {})[key] || '';
    return { skin: f(cfg.skins, 'color'), hair: f(cfg.hairs, 'sheet'), hairColour: f(cfg.hairColours, 'color'),
      top: f(cfg.tops, 'sheet'), topColour: f(cfg.clothesColours, 'color'), bottom: f(cfg.bottoms, 'sheet'), bottomColour: f(cfg.clothesColours, 'color') };
  }
  // The layers of a look, bottom first: [{ sheet, color }]
  function layers(cfg, look) {
    look = look || firstLook(cfg);
    return [
      { sheet: cfg.body, color: look.skin },
      look.bottom ? { sheet: look.bottom, color: look.bottomColour } : null,
      look.top ? { sheet: look.top, color: look.topColour } : null,
      look.hair ? { sheet: look.hair, color: look.hairColour } : null
    ].filter(l => l && l.sheet);
  }
  const hex = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const isGrey = (d, i) => d[i + 3] > 0 && d[i] === d[i + 1] && d[i + 1] === d[i + 2] && d[i] >= 40 && d[i] <= 250;
  // Recolour the greys in RGBA pixel data (a Uint8ClampedArray or Buffer) in place.
  function tint(data, color) {
    const c = hex(color); if (!c) return data;
    for (let i = 0; i < data.length; i += 4) {
      if (!isGrey(data, i)) continue;
      const k = data[i] / 200;
      data[i] = Math.min(255, Math.round(c[0] * k)); data[i + 1] = Math.min(255, Math.round(c[1] * k)); data[i + 2] = Math.min(255, Math.round(c[2] * k));
    }
    return data;
  }
  // Does a picture have greys that a colour would change? (Pictures without any keep their own colours.)
  function hasGreys(data) { for (let i = 0; i < data.length; i += 4) if (isGrey(data, i)) return true; return false; }

  // Browser only: draw a look into a new canvas the size of the body sheet. img(rel) returns a loaded image or null.
  function compose(cfg, look, img, doc) {
    const ls = layers(cfg, look), imgs = ls.map(l => img(l.sheet));
    if (!imgs[0] || imgs.some(i => !i)) return null; // still loading
    doc = doc || document;
    const W = imgs[0].width, H = imgs[0].height;
    const out = doc.createElement('canvas'); out.width = W; out.height = H;
    const g = out.getContext('2d'); g.imageSmoothingEnabled = false;
    const tmp = doc.createElement('canvas'); tmp.width = W; tmp.height = H;
    const tg = tmp.getContext('2d', { willReadFrequently: true }); tg.imageSmoothingEnabled = false;
    ls.forEach((l, n) => {
      tg.clearRect(0, 0, W, H); tg.drawImage(imgs[n], 0, 0, W, H);
      const d = tg.getImageData(0, 0, W, H); tint(d.data, l.color); tg.putImageData(d, 0, 0);
      g.drawImage(tmp, 0, 0);
    });
    return out;
  }
  const key = (cfg, look) => layers(cfg, look).map(l => l.sheet + '@' + (l.color || '')).join('|');

  const Creator = { SKINS, HAIR_COLOURS, CLOTHES_COLOURS, ART, defaults, withDefaults, offered, firstLook, layers, tint, hasGreys, compose, key, hex };
  if (root.MF) root.MF.Creator = Creator;
  if (typeof module !== 'undefined' && module.exports) module.exports = Creator;
})(typeof window !== 'undefined' ? window : globalThis);
