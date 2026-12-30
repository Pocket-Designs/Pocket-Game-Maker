/* The character creator screen: the player chooses their skin colour, hair style and colour, and clothes,
   with a turning preview. Opens when a new game starts (if "Open when a new game starts" is ticked) and from
   the Open a screen event command. Settings: Database → Features → Character creator (src/shared/creator.js).
   The look is saved in G.state.look. */
(function () {
  'use strict';
  const { el, esc } = RUI;
  const DIR_ROW = { down: 0, left: 1, right: 2, up: 3 };
  const greys = {}; // sheet → does it have greys a colour can change?

  // The letters on the name screen's keyboard (for controllers, touch screens and the mouse; typing works too).
  const KEYS_UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''), KEYS_LOWER = 'abcdefghijklmnopqrstuvwxyz'.split('');
  const KEYS_MORE = '0123456789-.\'!'.split('');

  const CreatorScreen = window.CreatorScreen = {
    /* The name screen: type with the keyboard, or move around the letters with the arrows and press OK.
       Resolves with the new name, or the old one if cancelled. */
    nameEntry(G, current, max) {
      max = Math.max(1, Math.min(16, max || 10));
      let name = String(current || '').slice(0, max), lower = false, idx = 0, fresh = !!name; // fresh: the first letter typed replaces the starting name
      const COLS = 10;
      return new Promise(resolve => {
        const panel = el('div', 'win panel-full name-entry');
        panel.innerHTML = '<div class="wd-title">' + esc((G.terms && G.terms.nameTitle) || 'What is your name?') + '</div><div class="ne-field"></div><div class="ne-keys"></div><div class="muted wd-help">Type, or pick letters · Enter when done</div>';
        document.getElementById('ui').appendChild(panel);
        const field = panel.querySelector('.ne-field'), grid = panel.querySelector('.ne-keys');
        const keys = () => (lower ? KEYS_LOWER : KEYS_UPPER).concat(KEYS_MORE, ['SPACE', lower ? 'ABC' : 'abc', '⌫', 'OK']);
        const draw = () => {
          field.innerHTML = (fresh ? '<span class="ne-fresh">' + esc(name) + '</span>' : esc(name)) + '<span class="ne-caret">' + (name.length < max ? '_' : '') + '</span><span class="ne-count">' + name.length + '/' + max + '</span>';
          const ks = keys(); idx = Math.min(idx, ks.length - 1);
          grid.innerHTML = ks.map((k, i) => '<span class="ne-key' + (k.length > 1 ? ' wide' : '') + (i === idx ? ' sel' : '') + '" data-i="' + i + '">' + esc(k === 'SPACE' ? 'Space' : k) + '</span>').join('');
        };
        const add = ch => { if (fresh) { name = ''; fresh = false; } if (name.length < max) { name += ch; GameAudio.se('cursor'); } else GameAudio.se('buzzer'); };
        const finish = ok => {
          window.removeEventListener('keydown', onKey, true); pop(); panel.remove();
          const n = name.trim();
          GameAudio.se(ok ? 'confirm' : 'cancel');
          resolve(ok && n ? n : (current || n || 'Player'));
        };
        const press = k => {
          if (k === 'OK') return finish(true);
          if (k === '⌫') { name = name.slice(0, -1); fresh = false; GameAudio.se('cancel'); }
          else if (k === 'abc' || k === 'ABC') { lower = !lower; GameAudio.se('cursor'); }
          else add(k === 'SPACE' ? ' ' : k);
          draw();
        };
        // Real keyboard: letters type, Backspace deletes, Enter finishes, Esc cancels; arrows move on the letters.
        const onKey = e => {
          if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key)) return;
          if (e.key.length === 1) { e.preventDefault(); e.stopPropagation(); add(e.key); draw(); return; }
          if (e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); name = name.slice(0, -1); fresh = false; GameAudio.se('cancel'); draw(); return; }
          if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); finish(true); return; }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
        };
        window.addEventListener('keydown', onKey, true);
        // Arrows, controller and touch buttons (these arrive as actions, not key presses)
        const pop = Input.push(a => {
          const n = keys().length;
          if (a === 'left') idx = (idx - 1 + n) % n;
          else if (a === 'right') idx = (idx + 1) % n;
          else if (a === 'up') idx = (idx - COLS + n) % n;
          else if (a === 'down') idx = (idx + COLS) % n;
          else if (a === 'ok') return press(keys()[idx]);
          else if (a === 'cancel') { if (name) { name = name.slice(0, -1); fresh = false; GameAudio.se('cancel'); } else return finish(false); }
          draw();
        });
        grid.addEventListener('click', e => { const k = e.target.closest('.ne-key'); if (k) { idx = +k.dataset.i; press(keys()[idx]); } });
        draw();
      });
    },
    // Change the player's name (monsters they caught under the old name follow it).
    async rename(G) {
      const cfg = G.cfg.creator, old = G.state.playerName;
      const nn = await CreatorScreen.nameEntry(G, old, cfg.nameMax);
      if (nn !== old) {
        G.state.playerName = nn;
        [].concat(G.state.party || [], G.state.storage || []).forEach(m => { if (m && m.ot === old) m.ot = nn; });
      }
    },
    // true / false once the picture has loaded, undefined until then
    tintable(G, rel) {
      if (!rel) return false;
      if (rel in greys) return greys[rel];
      const img = G.img(rel); if (!img) return undefined;
      try {
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
        greys[rel] = MF.Creator.hasGreys(g.getImageData(0, 0, c.width, c.height).data);
      } catch (e) { greys[rel] = true; }
      return greys[rel];
    },
    open(G) {
      if (!Home.creatorOn(G)) return Promise.resolve();
      const cfg = G.cfg.creator, C = MF.Creator;
      const look = G.state.look = Object.assign(C.firstLook(cfg), G.state.look || {});
      const skins = C.offered(cfg.skins), hairCols = C.offered(cfg.hairColours), cloth = C.offered(cfg.clothesColours);
      const hairs = (cfg.allowNoHair ? [{ name: 'None', sheet: '' }] : []).concat(C.offered(cfg.hairs));
      const tops = C.offered(cfg.tops), bottoms = C.offered(cfg.bottoms);
      [cfg.body].concat(hairs, tops, bottoms).forEach(x => G.img(typeof x === 'string' ? x : x.sheet)); // start loading
      // the rows: a list of choices (pieces) or a row of colour swatches
      const ROWS = [
        { id: 'name', label: 'Name', name: true },
        { id: 'skin', label: 'Skin', colours: skins },
        { id: 'hair', label: 'Hair', pieces: hairs },
        { id: 'hairColour', label: 'Hair colour', colours: hairCols, of: 'hair' },
        { id: 'top', label: 'Top', pieces: tops },
        { id: 'topColour', label: 'Top colour', colours: cloth, of: 'top' },
        { id: 'bottom', label: 'Bottoms', pieces: bottoms },
        { id: 'bottomColour', label: 'Bottoms colour', colours: cloth, of: 'bottom' },
        { id: 'done', label: 'Done' }
      ];
      const rows = () => ROWS.filter(r => r.id === 'done' || (r.name ? cfg.askName !== false : (r.pieces ? r.pieces.length : r.colours.length) && (!r.of || (look[r.of] && CreatorScreen.tintable(G, look[r.of]) !== false))));
      let naming = false;

      return new Promise(resolve => {
        const panel = el('div', 'win panel-full creator');
        panel.innerHTML = '<div class="wd-title">' + esc(G.terms && G.terms.creatorTitle || 'Create your character') + '</div><div class="cc-body"><canvas class="cc-preview" width="48" height="64"></canvas><div class="cc-rows"></div></div><div class="muted wd-help">↑ ↓ choose · ← → change · ' + esc(RUI.keyName ? RUI.keyName('ok') : 'Enter') + ' done</div>';
        document.getElementById('ui').appendChild(panel);
        const cv = panel.querySelector('canvas'), list = panel.querySelector('.cc-rows');
        const rename = async () => { naming = true; panel.style.visibility = 'hidden'; await CreatorScreen.rename(G); panel.style.visibility = ''; naming = false; draw(); };
        let idx = 0, t0 = performance.now(), raf = 0, shown = '';
        const options = r => r.pieces ? r.pieces.map(p => p.sheet) : r.colours.map(c => c.color);
        const draw = () => {
          const rs = rows(); idx = Math.min(idx, rs.length - 1);
          const html = rs.map((r, i) => {
            const cls = 'cc-row' + (i === idx ? ' sel' : '') + (r.id === 'done' ? ' cc-done' : '');
            if (r.id === 'done') return '<div class="' + cls + '" data-i="' + i + '">' + esc(r.label) + '</div>';
            if (r.name) return '<div class="' + cls + '" data-i="' + i + '"><span class="wd-slot">' + esc(r.label) + '</span><span class="wd-val cc-name">' + esc(G.state.playerName) + ' ✎</span></div>';
            if (r.pieces) {
              const p = r.pieces.find(x => x.sheet === (look[r.id] || '')) || r.pieces[0], many = r.pieces.length > 1;
              return '<div class="' + cls + '" data-i="' + i + '"><span class="wd-slot">' + esc(r.label) + '</span><span class="wd-val">' + (many ? '◀ ' : '') + esc(p ? p.name : '') + (many ? ' ▶' : '') + '</span></div>';
            }
            return '<div class="' + cls + '" data-i="' + i + '"><span class="wd-slot">' + esc(r.label) + '</span><span class="cc-swatches">' +
              r.colours.map((c, n) => '<i class="cc-sw' + (c.color === look[r.id] ? ' on' : '') + '" data-n="' + n + '" title="' + esc(c.name) + '" style="background:' + esc(c.color) + '"></i>').join('') + '</span></div>';
          }).join('');
          if (html !== shown) { list.innerHTML = html; shown = html; }
        };
        const change = (r, d) => {
          const opts = options(r); if (opts.length < 2) return;
          const i = opts.indexOf(look[r.id] || '');
          look[r.id] = opts[((i < 0 ? 0 : i) + d + opts.length) % opts.length];
          GameAudio.se('cursor');
        };
        const anim = () => {
          const sheet = Home.lookSheet(G, look);
          if (sheet) {
            const g = cv.getContext('2d'), fw = sheet.width / 3, fh = sheet.height / 4, k = (performance.now() - t0) / 1000;
            const dir = ['down', 'left', 'up', 'right'][Math.floor(k / 1.4) % 4], frame = [1, 0, 1, 2][Math.floor(k * 4) % 4];
            if (cv.width !== fw) { cv.width = fw; cv.height = fh; }
            g.imageSmoothingEnabled = false; g.clearRect(0, 0, fw, fh);
            g.drawImage(sheet, frame * fw, DIR_ROW[dir] * fh, fw, fh, 0, 0, fw, fh);
          }
          draw(); // rows can appear once a picture has loaded (colour rows only show for pieces drawn in greys)
          raf = requestAnimationFrame(anim);
        };
        const close = () => { cancelAnimationFrame(raf); pop(); panel.remove(); Home.cache = {}; resolve(); };
        const pop = Input.push(a => {
          if (naming) return;
          const rs = rows(), r = rs[idx];
          if (r.name && (a === 'ok' || a === 'right')) { GameAudio.se('confirm'); rename(); return; }
          if (a === 'up') idx = (idx - 1 + rs.length) % rs.length;
          else if (a === 'down') idx = (idx + 1) % rs.length;
          else if ((a === 'left' || a === 'right') && r.id !== 'done') change(r, a === 'right' ? 1 : -1);
          else if (a === 'ok' && r.id !== 'done') { idx = (idx + 1) % rs.length; GameAudio.se('cursor'); }
          else if (a === 'ok' || a === 'cancel') { GameAudio.se('confirm'); return close(); }
          draw();
        });
        list.addEventListener('click', e => {
          const row = e.target.closest('.cc-row'); if (!row || naming) return;
          const rs = rows(), i = +row.dataset.i, r = rs[i]; idx = i;
          if (r.name) { GameAudio.se('confirm'); rename(); return; }
          const sw = e.target.closest('.cc-sw');
          if (sw && r.colours) { look[r.id] = r.colours[+sw.dataset.n].color; GameAudio.se('cursor'); }
          else if (r.id === 'done') { GameAudio.se('confirm'); return close(); }
          else if (r.pieces) change(r, 1);
          draw();
        });
        draw(); anim();
      });
    }
  };
})();
