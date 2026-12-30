/* Help window (top bar "? Help" button, Help → User Guide & Tips…, F1): Tips and the User Guide.
 * The User Guide is docs/USER-GUIDE.md, shipped with the app and shown here with a small Markdown
 * renderer (headings, paragraphs, lists, tables, pictures, bold, italic, code) plus contents and search.
 * App.TIPS is also used by the Tips section of the inspector. */
(function () {
  'use strict';
  const { h, clear } = UI;

  App.TIPS = [
    ['Painting', [
      'Pick a tile in the palette and the editor switches to the layer it belongs on (Auto layer in the toolbar). Trees and rocks go on Obstacles, so the grass shows underneath.',
      'Right-click on the map picks a tile (Map mode) or opens the event menu (Events mode).',
      'Select (S): drag over squares, then drag the selection to move them. Lock the Ground layer to move only trees, houses and other objects.',
      'Drag maps up and down the Maps list to change their order.',
      'Rulers along the top and left show square numbers (X and Y), to line up doors and exits between maps.',
      'Drag across the palette to paint with a block of tiles, such as a 2×2 tree.',
      'Each layer has its own settings (Layers panel, double-click a layer): walkable or blocking, drawn above the player, wild encounters. If any layer blocks a square, it is blocked.',
      'Height mode (H): raise the ground into hills, cliffs and ledges for a 2.5D look, and drag ready-made shapes onto the map.'
    ]],
    ['Events and the game', [
      'Database → Features turns extra game systems on and off: the character creator, farming, crafting, mining, foraging, cooking, the player fighting, decorating and the Wardrobe. Hair and clothes drawn in greys take the colour the player picks.',
      'Farming: tick “Players can farm on this map” in a map\'s properties, and put a Next day command on a bed so players can sleep until their plants grow.',
      'Events mode: right-click an empty square for quick events (treasure chest, item on the ground, sign, shopkeeper, exit / door, monster encounter area, save point).',
      'The light-blue S square is where a new game starts. Move it with right-click → Set player start here in Events mode.',
      'Title & Credits (toolbar) sets up the start screen, its menu and the Credits and Licence screens.',
      'In a playtest: F9 opens the debugger, F10 shows the event overlay, and the 🔊 button (or F8) turns the music down or off.'
    ]],
    ['Saving your work', [
      'The project saves itself a few seconds after each change (Autosave in the status bar; click it to change how often).',
      'Undo and Redo are in the top bar, or Ctrl+Z / Ctrl+Y. They remember the last 100 map changes.',
      'How players save in your game (autosave, save points, the Save menu, a save item) is in Database → Menus & screens → Saving.'
    ]],
    ['Shortcuts', [
      'B / R / F / X: pencil, rectangle, fill, eraser · S: select and move tiles · 1–9: layers · M / E / H: Map, Events, Height mode.',
      'D: dim other layers · P: passability · + / −: zoom · Ctrl+S: save · F5: playtest · F9: Database · F1: this Help window.'
    ]],
    ['More art', [
      'Need more tiles or sprites? Click Assets (F10) to add free pixel art from the asset library, or Draw to make your own in the pixel editor.',
      'Help → Art Templates opens ready-sized templates for tilesets, characters and monsters.'
    ]]
  ];

  /* ---------- a small Markdown renderer for the User Guide ---------- */
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const slug = s => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  function inline(s, base) {
    const codes = [];
    s = s.replace(/\\([\\`*_<>#\[\]|])/g, (m, c) => '\u0000E' + c.charCodeAt(0) + '\u0000');
    s = s.replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return '\u0000C' + (codes.length - 1) + '\u0000'; });
    s = esc(s);
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, src) => '<img class="guide-img" alt="' + alt.replace(/"/g, '&quot;') + '" src="' + (/^[a-z]+:/i.test(src) ? src : base + src) + '">');
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t) => '<span class="guide-link">' + t + '</span>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<i>$2</i>');
    s = s.replace(/\u0000C(\d+)\u0000/g, (m, i) => '<code>' + esc(codes[+i]) + '</code>');
    s = s.replace(/\u0000E(\d+)\u0000/g, (m, c) => esc(String.fromCharCode(+c)));
    return s;
  }
  function render(md, base) {
    const lines = md.replace(/\r/g, '').split('\n');
    const out = [], toc = [], seen = {};
    let i = 0;
    const isTable = k => /^\|.*\|\s*$/.test(lines[k] || '') && /^\|\s*:?-{3,}/.test(lines[k + 1] || '');
    const isList = l => /^(\s*)([-*]|\d+\.)\s+/.test(l);
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) { i++; continue; }
      let m;
      if ((m = /^(#{1,4})\s+(.*)$/.exec(l))) {
        const lvl = m[1].length, text = m[2].trim(), base0 = 'g-' + slug(text);
        seen[base0] = (seen[base0] || 0) + 1;
        const id = seen[base0] > 1 ? base0 + '-' + seen[base0] : base0;
        if (lvl >= 2 && lvl <= 3) toc.push({ lvl, text: text.replace(/[*`]/g, ''), id });
        out.push('<h' + lvl + ' id="' + id + '">' + inline(text, base) + '</h' + lvl + '>'); i++; continue;
      }
      if (/^```/.test(l)) { const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out.push('<pre>' + esc(buf.join('\n')) + '</pre>'); continue; }
      if (isTable(i)) {
        const cells = r => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim());
        let t = '<table class="guide-table"><tr>' + cells(lines[i]).map(c => '<th>' + inline(c, base) + '</th>').join('') + '</tr>';
        i += 2;
        while (i < lines.length && /^\|/.test(lines[i])) { t += '<tr>' + cells(lines[i]).map(c => '<td>' + inline(c, base) + '</td>').join('') + '</tr>'; i++; }
        out.push(t + '</table>'); continue;
      }
      if (isList(l)) {
        // nested lists by indent
        const stack = [];
        let html = '';
        while (i < lines.length && (isList(lines[i]) || (lines[i].trim() && /^\s{2,}/.test(lines[i]) && stack.length))) {
          const li = lines[i];
          const lm = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(li);
          if (!lm) { html += ' ' + inline(li.trim(), base); i++; continue; }
          const ind = lm[1].length, tag = /\d/.test(lm[2]) ? 'ol' : 'ul';
          while (stack.length && ind < stack[stack.length - 1].ind) { html += '</li></' + stack.pop().tag + '>'; }
          if (!stack.length || ind > stack[stack.length - 1].ind) { html += '<' + tag + '>'; stack.push({ ind, tag }); }
          else html += '</li>';
          html += '<li>' + inline(lm[3], base);
          i++;
        }
        while (stack.length) html += '</li></' + stack.pop().tag + '>';
        out.push(html); continue;
      }
      if (/^>/.test(l)) { const buf = []; while (i < lines.length && /^>/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, '')); out.push('<blockquote>' + inline(buf.join(' '), base) + '</blockquote>'); continue; }
      const buf = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|\|)/.test(lines[i]) && !isList(lines[i])) buf.push(lines[i++].trim());
      const para = buf.join(' ');
      out.push(/^!\[[^\]]*\]\([^)]*\)$/.test(para) ? '<figure>' + inline(para, base) + '<figcaption>' + esc(/^!\[([^\]]*)\]/.exec(para)[1]) + '</figcaption></figure>' : '<p>' + inline(para, base) + '</p>');
    }
    return { html: out.join('\n'), toc };
  }

  let guide = null; // { html, toc } once loaded
  const Help = window.Help = {
    tab: 'tips',
    render, // for tests
    async loadGuide() {
      if (guide) return guide;
      const g = await window.api.helpGuide();
      if (!g || !g.text) return null;
      guide = render(g.text, g.base);
      return guide;
    },
    async open(tab) {
      if (tab) Help.tab = tab;
      if (Help.win && document.body.contains(Help.win.box)) return Help.draw();
      if (UI.anyModal()) return UI.toast('Close the open window first');
      Help.body = h('div', { class: 'help-win' });
      Help.win = UI.modal({ title: 'Help', size: 'full', body: Help.body, buttons: [{ label: 'Close', primary: true, value: true }] });
      Help.draw();
      return Help.win;
    },
    async draw() {
      const body = clear(Help.body);
      const tabs = h('div', { class: 'tb-group seg help-tabs' },
        [['tips', '💡 Tips'], ['guide', '📖 User Guide']].map(([k, n]) => h('button', { class: Help.tab === k ? 'active' : '', onclick: () => { Help.tab = k; Help.draw(); } }, n)),
        h('span', { class: 'tb-spacer' }),
        h('button', { class: 'small', title: 'Open the folder of ready-sized art templates', onclick: () => window.api.artTemplates && window.api.artTemplates() }, 'Art templates…'));
      body.appendChild(tabs);
      if (Help.tab === 'tips') {
        body.appendChild(h('div', { class: 'help-tips' }, App.TIPS.map(([title, list]) => h('div', { class: 'help-card' }, h('h3', null, title), h('ul', null, list.map(t => h('li', null, t))))),
          h('p', { class: 'muted' }, 'For the full details of every part of Pocket-Game-Maker, open the User Guide tab.')));
        return;
      }
      const wrap = h('div', { class: 'help-guide' }, h('div', { class: 'muted', style: { padding: '20px' } }, 'Loading the User Guide…'));
      body.appendChild(wrap);
      const g = await Help.loadGuide();
      clear(wrap);
      if (!g) { wrap.appendChild(h('p', { class: 'muted', style: { padding: '20px' } }, 'The User Guide file (docs/USER-GUIDE.md) is missing from this copy of Pocket-Game-Maker.')); return; }
      const content = h('div', { class: 'guide-content' });
      content.innerHTML = g.html; // our own guide, escaped by the renderer
      const search = h('input', { type: 'search', placeholder: 'Search the guide…', class: 'guide-search' });
      const results = h('div', { class: 'guide-results muted' });
      const toc = h('div', { class: 'guide-toc' }, g.toc.map(t => h('div', { class: 'toc-' + t.lvl, title: t.text, onclick: () => { const el = content.querySelector('#' + CSS.escape(t.id)); if (el) el.scrollIntoView({ block: 'start' }); } }, t.text)));
      let hits = [], at = 0;
      const clearMarks = () => content.querySelectorAll('mark.guide-hit').forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
      const find = () => {
        clearMarks(); content.normalize(); hits = []; at = 0;
        const q = search.value.trim().toLowerCase();
        if (q.length < 2) { results.textContent = ''; return; }
        const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
        const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
        nodes.forEach(n => {
          let idx, node = n;
          while (node && (idx = node.textContent.toLowerCase().indexOf(q)) >= 0) {
            const after = node.splitText(idx); const rest = after.splitText(q.length);
            const mk = document.createElement('mark'); mk.className = 'guide-hit'; mk.textContent = after.textContent; after.replaceWith(mk);
            hits.push(mk); node = rest;
          }
        });
        results.textContent = hits.length ? hits.length + ' found · Enter for the next' : 'Nothing found';
        if (hits.length) hits[0].scrollIntoView({ block: 'center' });
      };
      search.addEventListener('input', find);
      search.addEventListener('keydown', e => { if (e.key === 'Enter' && hits.length) { e.preventDefault(); at = (at + 1) % hits.length; hits[at].scrollIntoView({ block: 'center' }); results.textContent = (at + 1) + ' of ' + hits.length + ' · Enter for the next'; } });
      wrap.append(h('div', { class: 'guide-side' }, search, results, toc), content);
    }
  };
})();
