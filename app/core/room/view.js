// Part of the room feature. A room: its look and settings (Settings → Rooms, a room's ⚙), its rail and modes, laying out
// its canvas, and clearing space between thoughts.
// Its methods join the Room class (see mixIn in Room.js), so `this` is the feature.

import {
  room, name, addRoom, view, create, peek, isBig,
  rooms, roomSetting, setRoomSetting, resetRoomSettings, seedRoomSettings, applySettingsToAll,
  light, twinOf, relationsRow, reading, showSizes,
} from './world.js';
import { clearSpace, OVERLAP } from './clear.js';
import { goView } from './centre.js';
import { patchChildren } from './patch.js';
import { ui } from 'folio';
import { el, railIcon, railWord, bandOf } from './shared.js';

export class RoomView {
  // ---- Settings → Rooms ----

  setPref(key, value) {
    this.w.setLook(key, value); // the rooms page and the open room repaint ('world:look')
  }

  // ---- Ontology settings: global ones here, each room's own in its rail ----

  // An ontology's settings, and the one every ontology has (clear space's overlap).
  settingsOf(o) { return [...(o?.settings || []), OVERLAP]; }

  globalSetting(of, st) { const v = this.ontPrefs[of]?.[st.key]; return v !== undefined ? v : st.default; }

  setOntPref(of, key, value) {
    this.w.setGlobal(of, key, value);
  }

  // Every room takes the global settings.
  applyToAllRooms() {
    applySettingsToAll(this.world, this.ontPrefs);
    this.w.write();
    this.toast('Every room now has the global settings.');
    this.repaint();
  }

  // The open room's value of one of its ontology's settings (an ontology reads it as c.setting(key)).
  setting(key, ont = this.ont) {
    const st = this.settingsOf(ont).find((x) => x.key === key);
    return st ? roomSetting(this.world, this.roomId, ont.id, st, this.ontPrefs) : undefined;
  }

  // One setting as a row: the relations editor (type: 'relations'), a slider, an on/off switch (type: 'switch'), a row of words to pick
  // one from (type: 'choice', options [[value, word]]), or a list of words written with commas
  // (type: 'list'; word: what each must match, or clean(v): its own reading of what was written, and
  // text(list): its own way of writing it back; note: a line under it).
  settingRow(st, value, onChange) {
    // A room's relations: the world's relations editor (relationsview.js), shared by every mode
    // that names its lines.
    if (st.type === 'relations') return relationsRow(st, { el, value, onChange, c: this.roomId ? this : null, toast: (t) => this.toast(t) });
    if (st.type === 'list') {
      const plain = (v) => (Array.isArray(v) ? v : String(v ?? '').replace(/^\s*\[(.*)\]\s*$/s, '$1').split(','))
        .map((x) => String(x).trim()).filter((x, i, all) => x && (!st.word || st.word.test(x)) && all.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i);
      const words = st.clean || plain;
      const write = st.text || ((list) => list.join(', '));
      const shown = () => write(words(value).length ? words(value) : st.default);
      return el('label', { class: 'renderer-slider room-list-row' }, el('span', {}, st.label), el('span'),
        el('input', {
          type: 'text', class: 'room-edit-text', value: shown(), 'aria-label': st.label, spellcheck: 'false',
          onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.target.value = shown(); e.target.blur(); } },
          onchange: (e) => {
            const next = words(e.target.value);
            if (!next.length) { e.target.value = shown(); return; }
            value = next;
            e.target.value = write(next);
            onChange(next);
          },
        }),
        st.note ? el('span', { class: 'room-list-note' }, st.note) : null);
    }
    if (st.type === 'choice') {
      const words = st.options.map(([v, word]) => el('button', {
        type: 'button', role: 'radio', 'aria-checked': String(v === value),
        onclick: (e) => { for (const b of words) b.setAttribute('aria-checked', String(b === e.currentTarget)); onChange(v); },
      }, word));
      return el('div', { class: 'renderer-slider room-choice-row' }, el('span', {}, st.label),
        el('div', { class: 'seg', role: 'radiogroup', 'aria-label': st.label }, ...words));
    }
    if (st.type === 'switch') {
      return el('label', { class: 'renderer-slider room-switch-row' }, el('span', {}, st.label), el('span'),
        ui.toggle({ checked: !!value, label: st.label, onChange }));
    }
    const out = el('output', { class: 'renderer-value' }, String(value));
    return el('label', { class: 'renderer-slider' }, el('span', {}, st.label), out,
      el('input', { type: 'range', min: st.min, max: st.max, step: st.step ?? 0.01, value, 'aria-label': st.label,
        oninput: (e) => { out.textContent = e.target.value; onChange(+e.target.value); } }));
  }

  // A plain new room (Move to… → a new room), starting from the global settings.
  addPlainRoom() {
    const r = addRoom(this.world, 'Untitled', Date.now());
    seedRoomSettings(this.world, r.id, this.ontPrefs);
    this.floors?.place(r.id); // Floor 1's first free cell, else a new floor
    return r.id;
  }

  // Shows a change straight away, in the open room.
  repaint() {
    const sized = showSizes(!!this.prefs.sizes); // Varied sizes within a thought, turned on or off
    if (!this.roomId) return;
    const was = this.roomPage.style.getPropertyValue('--t-read');
    this.paintRoom();
    // Thought size changed: draw again and measure, so every layout stays tidy.
    if (sized || this.roomPage.style.getPropertyValue('--t-read') !== was) { this.drawWorld(); this.clearSoon(); }
  }

  // Settings → Rooms, in two folds. The colours come from Settings → Colour, and each room's own
  // colour from its pop-up on the rooms page.
  settingsPane() {
    const p = this.prefs;
    const slider = (label, key, min, max, step = 0.01) => {
      const out = el('output', { class: 'renderer-value' }, String(p[key]));
      return el('label', { class: 'renderer-slider' }, el('span', {}, label), out,
        el('input', { type: 'range', min, max, step, value: p[key], 'aria-label': label,
          oninput: (e) => { out.textContent = e.target.value; this.setPref(key, +e.target.value); } }));
    };
    const fold = (title, ...rows) => el('details', { class: 'advanced renderer-fold' }, el('summary', {}, title),
      el('div', { class: 'renderer-fold-body' }, el('div', { class: 'renderer-sliders' }, ...rows)));
    return el('div', { class: 'room-settings' },
      fold('The rooms page',
        slider('Mask opacity', 'mask', 0, 0.6),
        slider('Square strength', 'square', 0, 1.5),
        slider('Colour strength', 'vivid', 0.5, 3),
        slider('Glow', 'glow', 0, 1),
        // A square's last thoughts: shown when it is hovered over, or always.
        el('label', { class: 'renderer-slider' }, el('span', {}, 'Peek'), el('span'),
          el('select', { 'aria-label': 'Peek', onchange: (e) => this.setPref('peek', +e.target.value) },
            el('option', { value: 0, ...(p.peek < 0.5 ? { selected: '' } : {}) }, 'When hovered over'),
            el('option', { value: 1, ...(p.peek >= 0.5 ? { selected: '' } : {}) }, 'Always')))),
      fold('Inside a room',
        // Which rule a new room opens in: a plain setting, any rule that is on.
        el('label', { class: 'renderer-slider' }, el('span', {}, 'New rooms open in'), el('span'),
          el('select', { 'aria-label': 'New rooms open in', onchange: (e) => this.w.setDefaultRule(e.target.value) },
            ...this.ontologies.map((o) => el('option', { value: o.id, ...(o.id === this.w.defaultRule ? { selected: '' } : {}) }, o.name)))),
        slider('Thought size', 'size', 14, 28, 1),
        // Some words in a thought bigger or smaller: chosen while writing, Ctrl+Shift+. or Ctrl+Shift+,.
        el('label', { class: 'renderer-slider' }, el('span', {}, 'Varied sizes within a thought'), el('span'),
          el('select', { 'aria-label': 'Varied sizes within a thought', onchange: (e) => this.setPref('sizes', +e.target.value) },
            el('option', { value: 0, ...(p.sizes < 0.5 ? { selected: '' } : {}) }, 'Off'),
            el('option', { value: 1, ...(p.sizes >= 0.5 ? { selected: '' } : {}) }, 'On (Ctrl+Shift+. and ,)'))),
        slider('Lightness', 'light', 0.05, 0.98),
        slider('Messy lightness', 'lightMessy', 0.05, 0.98),
        // Each ontology's own settings (Joyce: its line's tension): the global ones, which a new
        // room starts from. Each room keeps its own (the ⚙ beside the mode in its rail).
        ...this.ontologies.flatMap((o) => [
          el('p', { class: 'room-settings-ont' }, o.name),
          ...this.settingsOf(o).map((st) => this.settingRow(st, this.globalSetting(o.id, st), (v) => this.setOntPref(o.id, st.key, v)))]),
        el('button', { type: 'button', class: 'btn small', onclick: () => this.applyToAllRooms() }, 'Apply to all rooms')),
      ui.hint('A room\'s own colour is in its pop-up on the rooms page: click its square.', { small: true }),
      el('button', { type: 'button', class: 'btn small', onclick: () => {
        this.w.resetLook();
        this.w.resetGlobals();
        this.repaint();
        this.app.shell?.refreshSettings?.();
      } }, 'Back to defaults'));
  }

  // The open room's colours, on the room page (and the menu's lines take its ink).
  paintRoom() {
    const look = this.lookOf(room(this.world, this.roomId));
    for (const [k, v] of Object.entries({ '--room-top': look.top, '--room-bottom': look.bottom, '--room-ink': look.ink })) {
      this.roomPage.style.setProperty(k, v);
      this.root.style.setProperty(k, v);
    }
    this.roomPage.classList.toggle('dark', look.dark);
    document.documentElement.classList.toggle('room-dark', look.dark);
    // Settings → Rooms → Thought size: every thought's text (base.css's --t-read, 19px by default).
    const size = Math.min(32, Math.max(12, +this.prefs.size || 19));
    this.roomPage.style.setProperty('--t-read', `${size}px`);
    this.frame?.update(this, { ink: look.ink }); // the frame's words take the room's ink
    return look;
  }

  drawRoom() {
    const r = room(this.world, this.roomId);
    this.drawnMode = this.mode; // (world:saved draws again when it changed outside the room)
    if (this.choiceHeard?.size) this.choiceSoon(); // the mode may have changed (an undo, a room opened): t.ui.chosen.on hears it
    this.paintRoom();
    const twin = twinOf(this.world, r.id); // a Twin's side: the Twin's name, then the side's
    if (this.renaming === r.id) {
      this.crumbName.replaceChildren(this.nameField(twin || r, () => { this.renaming = null; this.drawRoom(); }));
      this.crumbName.querySelector('input').focus();
    } else this.crumbName.replaceChildren(twin ? `${twin.name} · ${r.name}` : r.name);
    this.crumbDesc.textContent = r.desc || '';
    this.crumbDesc.hidden = !r.desc;
    this.roomPage.classList.toggle('locked', !!this.locked);
    const v = view(this.world, this.roomId);
    // The rail (Folio's column of veil, its width the frame's): under Modes, a big room (Messy, or
    // 2 × 2) lists the ontologies and switches between them; a small one shows its one. Each has
    // its icon (the ontology's own). Hovering over a mode shows a small ⚙ beside it, which opens
    // this room's settings for it. At the foot, ⋯ More (Time).
    const big = isBig(r);
    const items = [el('div', { class: 'rail-head', 'aria-hidden': 'true' }, big ? 'Modes' : 'Mode')];
    const mark = (m) => (m.icon ? railIcon(m.icon) : el('span', { class: 'rail-icon rail-num', 'aria-hidden': 'true' }, m.name.slice(0, 1)));
    // With the rail narrow the ⚙ is hidden, so clicking the current mode opens its settings.
    const gearOrSettings = (id) => (this.frame?.railNarrow ? this.openRoomSettings(id) : this.toggleGear(id));
    for (const m of big ? this.ontologies : [this.ont]) {
      const on = m.id === this.mode;
      const word = big
        ? el('button', { type: 'button', class: 'rail-item', role: 'radio', 'aria-checked': String(on), 'aria-current': String(on), title: m.name,
          onclick: () => { if (on) gearOrSettings(m.id); else this.setMode(m.id); } }, mark(m), railWord(m.name))
        : el('span', { class: 'rail-item room-rail-fixed', 'aria-current': 'true', title: `${m.name}: a small room keeps one mode. Make it 2 × 2 to switch.`,
          onclick: () => gearOrSettings(m.id) }, mark(m), railWord(m.name));
      const gear = this.settingsOf(m).length ? el('button', {
        type: 'button', class: 'room-gear rail-wide', 'aria-label': `${m.name} settings for this room`, title: 'Settings for this room',
        'aria-expanded': String(this.settingsFor === m.id), onclick: () => this.openRoomSettings(m.id),
      }, '⚙') : null;
      items.push(el('div', { class: 'room-rail-row' + (this.gearFor === m.id || this.settingsFor === m.id ? ' show' : '') }, word, gear));
    }
    // Settings: this room's own (its colour, tags, Lock…) and its mode's, in the right dock.
    if (this.panel) {
      items.push(el('button', { type: 'button', class: 'rail-item room-settings-btn', 'aria-expanded': String(!!this.settingsFor),
        title: 'This room\'s settings: its colour, tags and mode', onclick: () => this.openRoomSettings(this.mode) }, railIcon('gear'), railWord('Settings')));
    }
    // Tools: plugins' buttons for this room (the slot room.buttons), each an icon and a word.
    const tools = this.slot('room.buttons').items
      .filter((b) => { try { return b.visible ? !!b.visible() : true; } catch { return false; } });
    if (tools.length) {
      items.push(el('div', { class: 'rail-head', 'aria-hidden': 'true' }, 'Tools'),
        ...tools.map((b) => el('button', { type: 'button', class: 'rail-item room-tool', 'aria-pressed': String(!!(() => { try { return b.on?.(); } catch { return false; } })()),
          title: (() => { try { return b.title?.() || b.label; } catch { return b.label; } })(),
          onclick: () => { try { b.run(); } catch (err) { console.warn(`Room: the button ${b.id} failed`, err); } } },
        railIcon(b.icon || 'dots'), railWord(b.label))));
    }
    // Seen through Pessoa because its own mode's plugin is off: say so, with a word to turn it on.
    const away = v.mode !== this.mode && this.plugins?.offMode(v.mode);
    if (away) {
      items.push(el('div', { class: 'room-mode-off rail-wide' },
        el('span', {}, `${away.name} is off`),
        el('button', { type: 'button', class: 'word', title: `Turn ${away.name} on again (Settings → Plugins)`,
          onclick: () => this.plugins.turnOn(away.id) }, 'Turn on')));
    }
    items.push(...this.twinRail()); // a Twin: its two sides (twin.js)
    const more = this.frame?.more(); // ⋯ More, holding Time (the frame feature's)
    if (more) items.push(more);
    const card = !this.panel && this.settingsFor && this.roomSettingsCard();
    if (card) items.push(card);
    this.drawModeSettings();
    this.modes.setAttribute('role', 'group');
    this.modes.replaceChildren(...items);
    this.root.dataset.mode = this.mode;
    this.drawBarWords(); // plugins' words on the room's bar (bars.js)
    this.time?.refresh();
    this.place();
    this.drawWorld();
  }

  // An input for the room's name: Enter or leaving it keeps the name, Escape keeps the old one.
  nameField(r, done) {
    let finished = false;
    const finish = (keep) => {
      if (finished) return;
      finished = true;
      if (keep) { name(this.world, r.id, field.value); this.save(); }
      done();
    };
    const field = el('input', {
      class: 'room-name-field', value: r.name, 'aria-label': 'Room name', maxlength: 60,
      onkeydown: (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') finish(true);
        if (e.key === 'Escape') finish(false);
      },
      onblur: () => finish(true),
    });
    return field;
  }

  renameOpenRoom() {
    if (this.renaming) return;
    this.renaming = this.roomId;
    this.drawRoom();
  }

  // Touch has no hover: tapping the current mode shows its ⚙ (and tapping again hides it).
  toggleGear(id) {
    this.gearFor = this.gearFor === id ? null : id;
    this.drawRoom();
  }

  // The ⚙ beside a mode: this room's settings for it, in the right dock's Editor tab (without
  // docks, a card beside the rail). The same ⚙ again closes them (or brings them to the front).
  openRoomSettings(id) {
    if (this.panel && this.settingsFor === id && this.modeSettings && !this.panel.isShowing('mode-settings')) {
      this.panel.show('mode-settings');
      return;
    }
    this.settingsFor = this.settingsFor === id ? null : id;
    this.gearFor = null;
    this.drawRoom();
  }

  // This room's settings for one ontology, and Reset to global (redraw(): after a reset).
  // The docked tab's head already says "Settings for this room", so only the card adds the note.
  modeSettingsRows(o, redraw, { note = true } = {}) {
    return [
      note ? el('p', { class: 'room-mode-settings-note' }, 'For this room only') : null,
      ...this.settingsOf(o).map((st) => this.settingRow(st, this.setting(st.key, o), (v) => {
        const before = this.setting(st.key, o);
        setRoomSetting(this.world, this.roomId, o.id, st.key, v);
        o.settingChanged?.(this.world, this.roomId, st.key, before, v);
        this.w.write();
        this.drawWorld();
      })),
      el('button', { type: 'button', class: 'word room-mode-settings-reset', onclick: () => {
        resetRoomSettings(this.world, this.roomId, o.id);
        this.w.write();
        redraw();
      } }, 'Reset to global'),
    ];
  }

  // The settings in the Editor tab: opened while settingsFor names a mode, switched when it
  // changes, closed when it is cleared; the dock's × or Escape clears it.
  drawModeSettings() {
    if (!this.panel) return;
    const open = this.modeSettings;
    if (!this.settingsFor) {
      if (open) { this.modeSettings = null; this.panel.close('mode-settings', true); }
      return;
    }
    if (open && open.id === this.settingsFor && this.panel.isOpen('mode-settings')) return;
    const o = this.ontologies.find((x) => x.id === this.settingsFor);
    if (!o) { this.settingsFor = null; return; }
    // The room's own settings first (its name, line, tags, colour, lightness, opacity, Lock and
    // Export: the rooms page's, through its service), then this mode's settings for the room.
    // Not the card's class: the card is fixed beside the rail, which left these floating over the dock.
    const body = el('div', { class: 'room-mode-settings-docked' });
    const id = this.roomId;
    const changed = (what) => {
      if (this.roomId !== id) return;
      if (what === 'look') { this.paintRoom(); return; }
      fill();
      this.drawRoom();
    };
    const fill = () => {
      const own = this.rooms?.settingsRows?.(id, changed) || [];
      const mode = this.settingsOf(o).length ? this.modeSettingsRows(o, () => { fill(); this.drawWorld(); }, { note: false }).filter(Boolean) : [];
      body.replaceChildren(...own,
        ...(mode.length ? [el('details', { class: 'sec', open: '' }, el('summary', {}, `${o.name} in this room`), el('div', { class: 'sec-body' }, ...mode))] : []));
    };
    fill();
    const now = (this.modeSettings = { id: o.id });
    this.panel.open({ key: 'mode-settings', kind: 'Room settings', title: '', body,
      onClose: () => {
        if (this.modeSettings !== now) return; // switched to another mode, or the room was left
        this.modeSettings = null;
        this.settingsFor = null;
        if (this.roomId) this.drawRoom();
      } })
      .then((h) => { if (this.modeSettings === now && !h) { this.modeSettings = null; this.settingsFor = null; } });
  }

  // This room's settings for one ontology, in a card beside the rail (without docks).
  roomSettingsCard() {
    const o = this.ontologies.find((x) => x.id === this.settingsFor);
    if (!o) return null;
    const close = () => { this.settingsFor = null; this.drawRoom(); };
    return el('div', { class: 'panel pop room-options room-mode-settings', role: 'dialog', 'aria-label': `${o.name} settings for this room`,
      onpointerdown: (e) => e.stopPropagation(), onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } } },
      el('div', { class: 'room-mode-settings-head' },
        el('span', {}, o.name),
        el('button', { type: 'button', class: 'close-x room-history-close', 'aria-label': 'Close', onclick: close })),
      ...this.modeSettingsRows(o, () => this.drawRoom()));
  }

  // Whether Tab swaps modes now: a big room, nothing being written or edited, and the focus on
  // nothing (or on the canvas).
  tabSwaps() {
    if (this.draft || this.editing || !isBig(room(this.world, this.roomId))) return false;
    const a = document.activeElement;
    return !a || a === document.body || (this.stage.contains(a) && a !== this.input);
  }

  // Tab / Shift+Tab: the next mode of a big room, or the one before (round the list).
  nextMode(step = 1) {
    const list = this.ontologies;
    const at = list.findIndex((m) => m.id === this.mode);
    const next = list[(at + step + list.length) % list.length];
    if (next && next.id !== this.mode) this.setMode(next.id);
  }

  // Only a big room switches its mode.
  setMode(id) {
    if (!isBig(room(this.world, this.roomId))) return;
    const v = view(this.world, this.roomId);
    v.mode = id;
    this.sel = null;
    this.gearFor = null;
    if (this.settingsFor) this.settingsFor = id;
    this.save();
    this.drawRoom();
  }

  // The world's transform: the view's x, y (world units) sit at the middle of the screen.
  place() {
    const v = view(this.world, this.roomId);
    const { width, height } = this.stage.getBoundingClientRect();
    this.world$.style.transform = `translate(${width / 2 - v.x * v.zoom}px, ${height / 2 - v.y * v.zoom}px) scale(${v.zoom})`;
    this.positionEdit?.();
    this.placeOther?.(); // a Twin's other side fits its half again (twin.js)
    this.zoomed(v.zoom);
  }

  // ---- The zoom and its bands (t.ui.zoom, since 1.1.0): every zoom goes through place() ----

  // The stage's band class (room-band-far, -mid, -near: shared.js BANDS) follows the zoom, and
  // those listening (onZoom) hear each change of zoom, or of room.
  zoomed(zoom) {
    if (zoom === this.zoomWas && this.roomId === this.zoomRoom) return;
    this.zoomWas = zoom;
    this.zoomRoom = this.roomId;
    const band = bandOf(zoom);
    if (band !== this.band) {
      if (this.band) this.stage.classList.remove(`room-band-${this.band}`);
      this.stage.classList.add(`room-band-${band}`);
      this.band = band;
      this.stripSoon(); // an item may say something else under another band
    }
    for (const fn of [...(this.zoomers || [])]) {
      try { fn({ zoom, band, context: this.roomId }); } catch (err) { console.warn('Room: a zoom listener failed', err); }
    }
  }

  // Hears each change of zoom ({ zoom, band, context }); returns a function that stops hearing.
  onZoom(fn) {
    (this.zoomers ||= new Set()).add(fn);
    return () => this.zoomers.delete(fn);
  }

  // The open room's zoom and its band, and (since 1.1.4) the view's centre in world units, or null
  // outside a room.
  zoomNow() {
    if (!this.roomId || this.root.hidden) return null;
    const v = view(this.world, this.roomId);
    const zoom = v.zoom || 1;
    return { zoom, band: bandOf(zoom), x: v.x || 0, y: v.y || 0 };
  }

  // The view to { x, y, zoom }, eased over ms (centre.js goView; t.ui.zoom.go, since 1.1.4).
  goView(to, ms) { return goView(this, to, ms); }

  // Zooms the open room to `zoom` (kept within ZOOM), with the world point `at` ({ x, y }; the
  // middle of the screen by default) staying where it is on the screen. Saved as a wheel's is.
  setZoom(zoom, at = null) {
    if (!this.roomId || this.root.hidden || !Number.isFinite(zoom)) return null;
    cancelAnimationFrame(this.glideFrame); // a glide (centre.js) gives way
    const v = view(this.world, this.roomId);
    const point = at && Number.isFinite(at.x) && Number.isFinite(at.y) ? { x: at.x, y: at.y } : { x: v.x, y: v.y };
    const b = this.stage.getBoundingClientRect();
    this.zoomAt(b.left + b.width / 2 + (point.x - v.x) * v.zoom, b.top + b.height / 2 + (point.y - v.y) * v.zoom, zoom, point);
    clearTimeout(this.wheelSave);
    this.wheelSave = setTimeout(() => this.save(), 300);
    return this.zoomNow();
  }

  // A unit whose rule gives it words for a band (an arrange row's far, mid or near) carries them
  // as data-band-<band>; under that band the room's look shows them in place of the thought.
  // Marked on the nodes before they go in, so a patch still finds them drawn the same. Only a
  // rule that says it has some (banded(), a simple rule's) is looked at, so other rooms pay
  // nothing. Returns the nodes.
  markBands(nodes) {
    if (!this.ont.banded?.(this.world, this.roomId)) return nodes;
    const laid = this.ont.layout(this.world, this.roomId);
    for (const n of nodes) {
      const words = n.dataset?.thought ? laid.get(n.dataset.thought)?.bands : null;
      if (!words) continue;
      for (const band of ['far', 'mid', 'near']) if (words[band]) n.setAttribute(`data-band-${band}`, words[band]);
    }
    return nodes;
  }

  toWorld(clientX, clientY) {
    const v = view(this.world, this.roomId);
    const b = this.stage.getBoundingClientRect();
    return { x: v.x + (clientX - b.left - b.width / 2) / v.zoom, y: v.y + (clientY - b.top - b.height / 2) / v.zoom };
  }

  // What's on the screen, in world units, less a margin all round.
  visibleBox(margin = 0.18) {
    const v = view(this.world, this.roomId);
    const { width, height } = this.stage.getBoundingClientRect();
    const w = width / v.zoom, h = height / v.zoom;
    return { x: v.x - w / 2 + w * margin, y: v.y - h / 2 + h * margin, w: w * (1 - 2 * margin) * 0.75, h: h * (1 - 2 * margin) };
  }

  // (Inside reading(), the world lists who holds what once for the whole drawing, not once per
  // thought: a big room draws fast.)
  // patch: change only the nodes drawn differently from before (patch.js), for a step that
  // changes one thought (the first letter of a new one); the rest of the room is not laid out again.
  drawWorld(patch = false) {
    if (!this.roomId) return;
    this.drawnAt = this.drawnStamp?.(); // what it is drawn from (Room.js redrawSoon)
    reading(this.world, () => {
      const nodes = this.markBands(this.canvasNodes()); // with the words a rule gives a unit for a zoom band
      if (patch) patchChildren(this.world$, nodes, 0, this.draftEl); // the box being written in, just drawn, always goes in
      else this.world$.replaceChildren(...nodes);
      this.drawLinks(); // a plugin's links: lines, and a ↗ where the other end is elsewhere (linklayer.js)
      this.markPast();
      this.showStatus();
      this.drawBar();
      this.drawTray();
      this.drawTwin(); // a Twin's other side, beside (twin.js)
      this.mountSurfaces(); // a kind's or a box's surface, in the element drawn for it (surface.js)
    });
    this.stripSoon(); // the strip's words, when the room is still (strip.js)
    // Clearing space measures every block in the room: after a patch (one thought begun) it waits
    // until the letter is on the screen, so the thought shows first and the room makes room after.
    if (patch) requestAnimationFrame(() => setTimeout(() => this.clearSoon(), 0));
    else this.clearSoon();
  }

  // What the canvas shows: the ontology's own drawing, or each of its units where it says.
  canvasNodes() {
    const w = this.world;
    const nodes = [];
    this.draftEl = null;
    if (this.ont.draw) nodes.push(...this.ont.draw(this));
    else {
      // An ontology without a canvas of its own    } else {
      // Any other ontology: its units, each where it says.
      const ont = this.ont;
      // A simple rule's boxes (its draw(): a calendar's days), behind the marks; the chosen one is
      // where a new thought lands (writing.js: keepNew).
      const chosen = this.boxAt?.room === this.roomId ? this.boxAt.i : -1;
      // A box may have a style (title, heading, line, shelf, quiet), a level (1-3), words on its
      // right (a count, a page) and a mark it opens on a double-click (a chapter's room).
      (ont.boxes?.(w, this.roomId) || []).forEach((b, i) => nodes.push(el('div', {
        class: 'room-cell' + (b.style && b.style !== 'plain' ? ` room-cell-${b.style}` : '') + (b.level ? ` room-cell-l${b.level}` : '') + (b.opens ? ' room-cell-opens' : '') + (i === chosen ? ' chosen' : ''),
        'data-box': String(i), ...(b.opens ? { title: 'Double-click to open' } : {}), ...(b.surface ? { 'data-surface': b.surface } : {}),
        style: `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`,
      }, b.label ? el('span', { class: 'room-cell-label' }, b.label) : null, b.note ? el('span', { class: 'room-cell-note' }, b.note) : null,
      b.right ? el('span', { class: 'room-cell-right' }, b.right) : null)));
      // A unit drawn at the size its rule gave (width, height: the words wrap to it), or in
      // fragments, each showing the lines from..to of the thought (a paragraph across two pages).
      const sizeOf = (p) => (p.width ? `;width:${p.width}px;max-width:none` : '') + (p.height ? `;min-height:${p.height}px` : '');
      for (const th of ont.units(w, this.roomId)) {
        const p = ont.point(w, this.roomId, th.id) || { x: 0, y: 0 };
        const cls = 'room-float' + (p.align === 'start' ? ' room-float-start' : '') + (this.isSel(th.id) ? ' selected' : '') + (this.found === th.id ? ' found' : '');
        if (p.fragments && !(this.draft?.edit === th.id)) {
          for (const f of p.fragments) {
            const [from, to] = f.lines;
            nodes.push(el('div', { class: cls + ' room-fragment', 'data-thought': th.id, style: `left:${f.x}px;top:${f.y}px${sizeOf(f)}` },
              el('div', { class: 'room-fragment-clip', style: `height:${(to - from) * 1.45}em` },
                el('div', { style: `margin-top:${-from * 1.45}em` }, this.thoughtNode(th)))));
          }
          continue;
        }
        nodes.push(el('div', {
          class: cls,
          'data-thought': th.id,
          style: `left:${p.x}px;top:${p.y}px${sizeOf(p)}`,
        }, this.thoughtNode(th)));
      }
      if (this.draft && !this.draft.edit) {
        const p = ont.draftPoint?.(w, this.roomId) || (this.draft.train ? null : this.draft) || this.freeSpot();
        // Written after a mark (a simple rule with land(), since 1.1.1): under it, its top edge at
        // y, at the mark's width and alignment.
        const near = this.draft.near ? `;transform:translate(-50%,0)${p.width ? `;width:${p.width}px;max-width:none` : ''}` : '';
        nodes.push(el('div', { class: 'room-float' + (this.draft.near && p.align === 'start' ? ' room-float-start' : ''), style: `left:${p.x}px;top:${p.y}px${near}` }, this.draftNode()));
      }
    }
    return nodes;
  }

  // The frame's status bar: what is chosen, and the mode.
  showStatus() {
    const s = this.sel;
    const n = !s ? 0 : s.kind === 'many' ? s.ids.length : 1;
    const what = !s ? '' : s.kind === 'many' ? `${n} chosen` : s.kind === 'train' ? `1 ${this.groupName(this.world.things[s.id]).toLowerCase()} chosen` : '1 chosen';
    const mode = this.locked ? `${this.ont.name} · locked` : this.ont.name;
    this.frame?.update(this, { selection: what, mode: this.past ? `${pastWords(this.past.day)} · ${mode}` : mode });
  }

  // Gone back to a day in the Time dock (the time feature, through showDay): every thought stays
  // where it is now, but those made after that day fade, and those written that day glow.
  markPast() {
    const p = this.past;
    const later = new Set(p?.later || []), lit = new Set(p?.lit || []);
    this.world$.classList.toggle('room-past', !!p);
    for (const n of this.world$.querySelectorAll('[data-thought]')) {
      n.classList.toggle('room-later', later.has(n.dataset.thought));
      n.classList.toggle('room-lit-day', lit.has(n.dataset.thought));
    }
  }

  // ---- Clear space (clear.js): after any change, what overlaps is pushed apart ----

  clearSoon() {
    if (this.clearFrame) return;
    this.clearFrame = requestAnimationFrame(() => { this.clearFrame = 0; this.clearRoom(); });
  }

  // Measures each block on the canvas (world units) and moves the ones that overlap. What was
  // placed by hand is left out (it can be overlapped) or stays put while the rest moves around it,
  // as the room's 'overlap' setting says. The thought being written stays where it is.
  clearRoom(depth = 0) { reading(this.world, () => this.clearNow(depth)); }
  clearNow(depth) {
    if (!this.roomId || this.root.hidden || this.locked || this.gesture?.moved || this.roomPage.hidden) return;
    const w = this.world, ont = this.ont, roomId = this.roomId;
    // The ontology hears each thought's real size first (Joyce steps its trains by them).
    if (ont.measured && depth < 3) {
      const sizes = new Map([...this.drawnRects()].filter(([id]) => w.things[id]));
      if (ont.measured(sizes)) {
        this.drawWorld();
        cancelAnimationFrame(this.clearFrame);
        this.clearFrame = 0;
        this.clearRoom(depth + 1);
        return;
      }
    }
    if (ont.clears === false) return; // a rule that places every mark itself (hand: false, or clear: false; since 1.1.4)
    const overlap = this.setting('overlap') !== false;
    const blocks = ont.blocks ? ont.blocks(w, roomId) : ont.units(w, roomId).map((u) => ({ id: u.id, thoughts: [u.id], hand: false, at: u.at ?? 0 }));
    const nodes = new Map();
    for (const n of this.world$.querySelectorAll('[data-thought]')) nodes.set(n.dataset.thought, n);
    const editing = this.draft?.edit || null;
    const measured = [];
    const origin = this.world$.getBoundingClientRect(), zoom = view(w, roomId).zoom || 1;
    for (const b of blocks) {
      if (b.hand && overlap) continue;
      const els = b.thoughts.map((id) => nodes.get(id)).filter(Boolean);
      if (b.tail && b.group) els.push(...this.world$.querySelectorAll(`div[data-group="${b.group}"]:not([data-thought])`));
      if (!els.length) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const n of els) { // on the screen, then in world units (a thought may be centred by a transform)
        const r = n.getBoundingClientRect();
        x0 = Math.min(x0, (r.left - origin.left) / zoom); y0 = Math.min(y0, (r.top - origin.top) / zoom);
        x1 = Math.max(x1, (r.right - origin.left) / zoom); y1 = Math.max(y1, (r.bottom - origin.top) / zoom);
      }
      const writing = (b.tail && this.draft?.train && this.draft.train === b.group && !this.draft.edit)
        || (editing && (b.thoughts.includes(editing) || b.id === editing));
      measured.push({ id: b.id, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, fixed: !!b.hand || !!writing, at: b.at });
    }
    const moves = clearSpace(measured);
    const ids = Object.keys(moves);
    if (!ids.length) return;
    const saved = this.w.settled(); // nothing waiting to be saved as its own step
    for (const id of ids) {
      const { dx, dy } = moves[id];
      if (ont.shift) ont.shift(w, roomId, id, dx, dy);
      else {
        const p = ont.point(w, roomId, id);
        if (p) ont.drop(w, roomId, id, p.x + dx, p.y + dy);
      }
    }
    // The push belongs to the change that caused it: Ctrl+Z takes both back together.
    if (saved) this.w.fold();
    this.w.writeSoon(false);
    // Redrawn at once (a second pass may find what the first push made overlap).
    this.drawWorld();
    cancelAnimationFrame(this.clearFrame);
    this.clearFrame = 0;
    if (depth < 2) this.clearRoom(depth + 1);
  }
}

// What the status bar says while a past day shows.
const pastWords = (day) => `As on ${new Date(day).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}`;
