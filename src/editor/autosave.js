/* Autosave for the editor: saves the open project a few seconds after the last change.
 * Settings are kept on this computer (localStorage 'pgm.autosave'), not in the project:
 *   on       — autosave is on
 *   seconds  — how long after the last change to save (5–600)
 *   playtest — save before every playtest
 *   leaving  — save when the editor window loses focus (switching to another program)
 * The game's own saving (autosave in the game, save points, the Save menu, a save item) is set per
 * project in Database → Menus & screens → Saving; the settings window links to it. */
(function () {
  'use strict';
  const { h, field } = UI;
  const KEY = 'pgm.autosave';
  const CHOICES = [[5, 'Every 5 seconds'], [10, 'Every 10 seconds'], [15, 'Every 15 seconds'], [30, 'Every 30 seconds'], [60, 'Every minute'], [120, 'Every 2 minutes'], [300, 'Every 5 minutes']];
  const DEFAULTS = { on: true, seconds: 15, playtest: true, leaving: true };

  const AutoSave = window.AutoSave = {
    DEFAULTS, s: Object.assign({}, DEFAULTS),
    saving: false, lastSaved: 0, timer: null,

    init() {
      try { Object.assign(AutoSave.s, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* first run */ }
      AutoSave.s.seconds = Math.max(5, Math.min(600, +AutoSave.s.seconds || DEFAULTS.seconds));
      const st = document.getElementById('st-autosave');
      if (st) st.addEventListener('click', () => AutoSave.settings());
      AutoSave.timer = setInterval(AutoSave.tick, 1000);
      window.addEventListener('blur', () => { if (AutoSave.s.on && AutoSave.s.leaving) AutoSave.saveNow('left the window'); });
      AutoSave.status();
    },
    store() { try { localStorage.setItem(KEY, JSON.stringify(AutoSave.s)); } catch (e) { /* storage unavailable */ } AutoSave.status(); },

    // Can we save right now? Not while a dialog is part-way through a change it might still cancel.
    ready() { return !!(App.proj && App.dirty && !AutoSave.saving && !App._suppressDirty); },
    tick() {
      if (!AutoSave.s.on || !AutoSave.ready()) return;
      if (Date.now() - (App.lastChange || 0) >= AutoSave.s.seconds * 1000) AutoSave.saveNow();
    },
    // Save quietly (no "Project saved" message). Returns true if the project is saved afterwards.
    async saveNow() {
      if (!AutoSave.ready()) return !App.dirty;
      AutoSave.saving = true;
      const seq = App.changeSeq;
      try {
        await window.api.saveProject(App.proj.path, App.proj);
        if (App.changeSeq === seq) App.clearDirty(); // a change made while saving waits for the next save
        AutoSave.lastSaved = Date.now(); AutoSave.failed = false;
        AutoSave.status();
        return true;
      } catch (err) {
        if (!AutoSave.failed) UI.toast('Autosave failed: ' + (err.message || err) + '. Use Save (Ctrl+S) to try again.', 'error');
        AutoSave.failed = true; AutoSave.status();
        return false;
      } finally { AutoSave.saving = false; }
    },
    // Called before a playtest starts.
    async beforePlaytest() { if (AutoSave.s.on && AutoSave.s.playtest && App.dirty) await AutoSave.saveNow(); },

    label() {
      if (!AutoSave.s.on) return 'Autosave: off';
      const t = AutoSave.lastSaved ? new Date(AutoSave.lastSaved).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : '';
      return (AutoSave.failed ? '⚠ Autosave failed' : 'Autosave: ' + (CHOICES.find(c => c[0] === AutoSave.s.seconds) || [0, 'every ' + AutoSave.s.seconds + ' s'])[1].toLowerCase()) + (t && !AutoSave.failed ? ' · last saved ' + t : '');
    },
    status() {
      const st = document.getElementById('st-autosave');
      if (!st) return;
      st.textContent = AutoSave.label();
      st.classList.toggle('off', !AutoSave.s.on);
      st.classList.toggle('failed', !!AutoSave.failed);
    },

    // The Autosave settings window (File → Autosave Settings…, or click "Autosave" in the status bar).
    async settings() {
      if (UI.anyModal()) return;
      const o = Object.assign({}, AutoSave.s);
      const body = h('div', null,
        h('h3', { class: 'sub' }, 'While you build'),
        field('Autosave the project', o, 'on', { type: 'checkbox' }),
        field('How often (after your last change)', o, 'seconds', { type: 'select', number: true, options: CHOICES }),
        field('Also save before every playtest', o, 'playtest', { type: 'checkbox' }),
        field('Also save when you switch to another program', o, 'leaving', { type: 'checkbox' }),
        h('p', { class: 'muted' }, 'Autosave saves the whole project, the same as Save (Ctrl+S). It waits until you close any half-finished window. These settings are for this computer and apply to every project.'),
        h('h3', { class: 'sub' }, 'In your game'),
        h('p', { class: 'muted', style: { marginTop: 0 } }, 'How players save is set for each project: autosave in the game (when they change map, after a battle, or every few minutes), save at a specific event (a save point such as a bed, or the “Save the game” command), or save with an action (the Save entry in the menu, or a save item in the bag).'),
        App.proj ? h('button', { class: 'small', onclick: () => { win.close(null); setTimeout(() => DB.openSaving(), 50); } }, 'Game saving options…') : h('p', { class: 'muted' }, 'Open a project to set its game saving options.'));
      App._suppressDirty = true;
      const win = UI.modal({ title: 'Autosave', size: 'small', body, buttons: [{ label: 'Cancel', value: null }, { label: 'Save settings', primary: true, value: true }] });
      const ok = await win;
      App._suppressDirty = false;
      if (!ok) return;
      Object.assign(AutoSave.s, o, { seconds: +o.seconds || DEFAULTS.seconds });
      AutoSave.store();
      UI.toast(AutoSave.s.on ? 'Autosave on: ' + AutoSave.label().replace(/^Autosave: /, '').replace(/ · .*/, '') : 'Autosave off: use Save (Ctrl+S) to save your project');
    }
  };
})();
