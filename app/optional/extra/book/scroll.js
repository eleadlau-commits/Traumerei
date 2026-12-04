// Scrolling the book: down the pages and across them (a spread, a grid, a strip of pages), as a
// mouse wheel cannot in a room, where the wheel zooms. In a room seen as Book or Book · blocks:
//   Alt+wheel (Ctrl+Alt+wheel too)        down and up
//   Alt+Shift+wheel, or a sideways wheel  across
//   PageDown / PageUp                     down or up most of a screen
//   Shift+PageDown / Shift+PageUp         across most of a screen
// The view moves, never the book (t.ui.zoom.go, the zoom kept). The wheel without Alt zooms as
// ever, and a trackpad still moves around as ever.

import { RULE } from './column.js';
import { BLOCKS } from './blocks.js';

// How far a wheel step goes, in screen pixels: { dx, dy } from a wheel event's deltas (pixels,
// lines or pages), across when Shift is held (or the wheel turns sideways).
export const LINE = 40;
export function wheelStep({ deltaX = 0, deltaY = 0, deltaMode = 0, shiftKey = false }, page = 800) {
  const k = deltaMode === 1 ? LINE : deltaMode === 2 ? page : 1;
  let dx = deltaX * k, dy = deltaY * k;
  if (shiftKey && !dx) { dx = dy; dy = 0; }
  return { dx, dy };
}
// The view's centre after moving by screen pixels at a zoom: world units.
export const moved = (view, dx, dy) => ({ x: view.x + dx / (view.zoom || 1), y: view.y + dy / (view.zoom || 1) });
export const PAGE_STEP = 0.85; // PageDown: most of a screen, so a line or two stays in sight

export function installScroll(t) {
  const room = () => t.ui.chosen()?.context || null;
  const inBoth = () => { const r = room(); const m = r && t.marks.get(r)?.mode; return m === RULE || m === BLOCKS; };
  const stage = () => (typeof document === 'undefined' ? null : [...document.querySelectorAll('.room-stage')].find((s) => s.offsetParent) || null);
  const go = (dx, dy, ms) => {
    const v = t.ui.zoom.get();
    if (!v || !Number.isFinite(v.x)) return false;
    return !!t.ui.zoom.go(moved(v, dx, dy), { ms })?.ok;
  };
  const screen = () => { const s = stage(); return { w: s?.clientWidth || 1000, h: s?.clientHeight || 700 }; };

  const onWheel = (e) => {
    try {
      if (!e.altKey || !inBoth()) return;
      const s = e.target?.closest?.('.room-stage');
      if (!s || !s.closest(`.room[data-mode="${RULE}"], .room[data-mode="${BLOCKS}"]`)) return;
      const { dx, dy } = wheelStep(e, s.clientHeight || 800);
      if (!dx && !dy) return;
      e.preventDefault();
      e.stopPropagation();
      go(dx, dy, 0);
    } catch { /* switched off */ }
  };
  if (typeof window !== 'undefined') window.addEventListener('wheel', onWheel, { capture: true, passive: false });

  const page = (dir, across) => { const { w, h } = screen(); return go(across ? dir * w * PAGE_STEP : 0, across ? 0 : dir * h * PAGE_STEP, 180); };
  const cmd = (o) => t.slots.commands.add({ order: 73, zone: 'room', when: inBoth, ...o });
  cmd({ id: 'book.scroll-down', keys: ['PageDown'], words: 'scroll down the book (Alt+wheel scrolls; Alt+Shift+wheel across)', run: () => page(1, false) });
  cmd({ id: 'book.scroll-up', keys: ['PageUp'], words: 'scroll up the book', run: () => page(-1, false) });
  cmd({ id: 'book.scroll-right', keys: ['Shift+PageDown'], words: 'scroll across the pages, to the right', run: () => page(1, true) });
  cmd({ id: 'book.scroll-left', keys: ['Shift+PageUp'], words: 'scroll across the pages, to the left', run: () => page(-1, true) });

  return { stop() { if (typeof window !== 'undefined') window.removeEventListener('wheel', onWheel, { capture: true }); } };
}
