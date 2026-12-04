// Writing inside a kept paragraph (a triple-click, or the caret running on into it): the room
// draws the words being written in the paragraph's place but lays nothing out again until Enter
// keeps them, and its box grows from its middle, over the lines above and below (core gap 18:
// reads.marks.draft is null for a thought opened again). So, until the room says so, the plugin
// moves what is drawn: the box keeps the paragraph's top, and what follows it on its page and
// the pages under that page slides down (or up) by as much as the box grew, the page growing with
// it. Only where things are drawn changes, for as long as the words are written; Enter keeps
// them and the room lays the book out again, pages and all. Read off the canvas, as zoom.js and
// slots.js do: the room keeps no API word for where it drew a thing.

import { RULE } from './column.js';

// What moves, from where things were drawn when the writing began: { moves: [i], page: j | -1 }.
//   row: { top, bottom, x } the paragraph's first piece, in world units
//   items: [{ top, cx }] each other thing drawn (its top edge, its middle across)
//   pages: [{ top, left, w, h, item }] the pages among them (item: its index in items)
// What starts at or under the paragraph's foot moves; on pages, only in the column of pages the
// paragraph's page heads (each thing goes with the page of that row of pages whose middle it is
// nearest), so a page beside it in a spread or grid stays.
export function plan({ row, items, pages = [] }) {
  const host = pages.findIndex((p) => row.x >= p.left && row.x <= p.left + p.w && row.top >= p.top - 1 && row.top <= p.top + p.h);
  const peers = host < 0 ? [] : pages.filter((p) => Math.abs(p.top - pages[host].top) < 1);
  const mine = (cx) => {
    if (host < 0) return true;
    let best = null, gap = Infinity;
    for (const p of peers) { const d = Math.abs(p.left + p.w / 2 - cx); if (d < gap) { gap = d; best = p; } }
    return best === pages[host];
  };
  const moves = [];
  items.forEach((it, i) => { if (host >= 0 && pages[host].item === i) return; if (it.top >= row.bottom - 0.5 && mine(it.cx)) moves.push(i); });
  return { moves, page: host < 0 ? -1 : pages[host].item };
}

// How far what follows moves: the box's height now against its height when the writing began
// (`h0`), or, for a paragraph drawn in pieces across pages (written in, it is drawn whole), against
// its first piece (`first`).
export const shiftBy = (h, h0, first, pieces) => Math.round((pieces > 1 ? h - first : h - h0) * 100) / 100;

export function installLive(t, { layout }) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return { stop() {} };
  const room = () => t.ui.chosen()?.context || null;
  let s = null;     // the writing in hand: { mark, el, float, world, row, pieces, h0, nodes, plan, page, pageH, by }
  let frame = 0;
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => apply()) : null;

  const zoomNow = () => t.ui.zoom.get()?.zoom || 1;
  // A thing's top edge and middle across in world units, from where it is on the screen against
  // a box of the room's whose place is known (its left and top are world units).
  const measureAll = (world, skip) => {
    const z = zoomNow();
    const kids = [...world.children].filter((n) => n !== skip);
    const ref = kids.find((n) => n.classList.contains('room-cell') && n.style.top) || null;
    const wr = world.getBoundingClientRect();
    const r0 = ref ? ref.getBoundingClientRect() : wr;
    const x0 = ref ? parseFloat(ref.style.left) || 0 : 0, y0 = ref ? parseFloat(ref.style.top) || 0 : 0;
    return kids.map((n) => {
      const r = n.getBoundingClientRect();
      return { n, top: y0 + (r.top - r0.top) / z, cx: x0 + (r.left + r.width / 2 - r0.left) / z, page: n.classList.contains('room-cell-page'), h: parseFloat(n.style.height) || 0, left: parseFloat(n.style.left) || 0, w: parseFloat(n.style.width) || 0 };
    });
  };

  const undo = () => {
    if (!s) return;
    for (const i of s.plan?.moves || []) s.nodes[i].n.style.translate = '';
    if (s.page >= 0) s.nodes[s.page].n.style.height = `${s.pageH}px`;
    if (s.float.isConnected) { s.float.style.top = s.floatTop; s.float.style.transform = ''; s.float.style.minHeight = s.floatMin; }
    watch?.disconnect();
    s = null;
  };

  // The writing began (or the room drew it again): where everything was, before anything moves.
  const begin = (mark, el) => {
    const r = room();
    const rows = layout(r).rows.filter((x) => x.mark === mark);
    if (!rows.length) return;
    const first = rows[0];
    const float = el.closest('.room-float');
    const world = float?.parentElement;
    if (!float || !world) return;
    const top = first.y - first.height / 2;
    s = { mark, el, float, world, pieces: rows.length, first: first.height, floatTop: float.style.top, floatMin: float.style.minHeight,
      row: { top, bottom: top + first.height, x: first.x }, by: 0 };
    // The box keeps the paragraph's top (the room centres it on its row, so it grew both ways).
    float.style.top = `${top}px`;
    float.style.transform = 'translate(-50%, 0)';
    float.style.minHeight = '0';
    s.nodes = measureAll(world, float);
    const pages = [];
    s.nodes.forEach((x, i) => { if (x.page) pages.push({ top: x.top, left: x.left, w: x.w, h: x.h, item: i }); });
    s.plan = plan({ row: s.row, items: s.nodes, pages });
    s.page = s.plan.page;
    s.pageH = s.page >= 0 ? s.nodes[s.page].h : 0;
    s.h0 = el.offsetHeight;
    watch?.observe(el);
  };

  const apply = () => {
    if (!s || !s.el.isConnected) return;
    const by = shiftBy(s.el.offsetHeight, s.h0, s.first, s.pieces);
    if (by === s.by) return;
    s.by = by;
    for (const i of s.plan.moves) s.nodes[i].n.style.translate = by ? `0 ${by}px` : '';
    if (s.page >= 0) s.nodes[s.page].n.style.height = `${Math.max(s.pageH, s.pageH + by)}px`;
  };

  // Heard at every key (t.ui.text.on), and only a look at the canvas then: the work is done when
  // the box changes height (the ResizeObserver) or a new paragraph is written in.
  const check = () => {
    frame = 0;
    try {
      const c = t.ui.text.caret();
      const r = room();
      if (!c?.mark || !r || t.marks.get(r)?.mode !== RULE) { undo(); return; }
      if (s && s.mark === c.mark && s.el.isConnected && s.float.isConnected) { apply(); return; }
      undo();
      const el = [...document.querySelectorAll(`.room[data-mode="${RULE}"] .room-draft`)].find((n) => n.offsetParent);
      if (el) { begin(c.mark, el); apply(); }
    } catch { undo(); }
  };
  const soon = () => { if (!frame) frame = requestAnimationFrame(check); };
  const off = t.ui.text.on?.(soon);

  // The words being written stop showing after a letter or two (core gap 20): the room draws the
  // canvas again when the box being written in grows (a rule that reads the draft, as Book does),
  // and puts the new drawing in place keeping every node drawn exactly as before; the box being
  // written in, just painted with the same words, is kept, and the room goes on painting the new
  // one it made, which is never shown. Each box being written in is marked as soon as it is on the
  // canvas, so it is never drawn exactly as a new one and always gives way to it.
  const mark = () => {
    for (const n of document.querySelectorAll(`.room[data-mode="${RULE}"] .room-draft:not([data-book-drawn])`)) n.setAttribute('data-book-drawn', '');
  };
  // Watched only while words are being written in a room seen as Book: the box appears with the
  // first key (heard here, marked at once), and every drawing after that is caught as it lands.
  const seen = typeof MutationObserver === 'function' ? new MutationObserver(mark) : null;
  let watching = false;
  const offMark = t.ui.text.on?.((c) => {
    const r = c ? room() : null;
    const on = !!r && t.marks.get(r)?.mode === RULE;
    if (on) mark();
    if (on === watching || !seen) return;
    watching = on;
    if (on) seen.observe(document.body, { childList: true, subtree: true }); else seen.disconnect();
  });
  return { stop() { undo(); cancelAnimationFrame(frame); off?.(); offMark?.(); seen?.disconnect(); watching = false; } };
}
