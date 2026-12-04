// Book (app/optional/extra/book) 0.5.2: typing that keeps its place, and scrolling.
// - live.js: writing inside a kept paragraph, what follows it on its page and the pages under it
//   moves by as much as the box grew; a page beside it in a spread stays (plan, shiftBy).
// - editor.js: Ctrl+Enter / Shift+Enter, a new line inside the paragraph being written, never a
//   thought started afresh outside the book.
// - scroll.js: Alt+wheel down, Alt+Shift+wheel (or a sideways wheel) across, PageDown / PageUp and
//   Shift+PageDown / Shift+PageUp, in a room seen as Book or Book · blocks; the view moves, the zoom
//   stays.

import { test, assert } from 'folio/testing';
import { makeHost } from './host.js';

async function load(id, file) {
  try { return await import(new URL(`../../${id}/${file}`, import.meta.url).href); }
  catch { return import(new URL(`../../../optional/extra/${id}/${file}`, import.meta.url).href); }
}
const book = await load('book', 'Book.js');
const L = await load('book', 'live.js');
const SC = await load('book', 'scroll.js');
const S = await load('book', 'tests/sample.js');

function setUp() {
  const host = makeHost({ thoughts: 2 });
  const { t, off } = host.plug('book', book.install, { api: 3, needs: ['files'] });
  host.lib.model.declareFamilies(host.app.slot('world.groups').items);
  const s = S.sampleInto(host.lib, host.w, host.tick);
  host.world.save();
  host.choose(s.room);
  const keys = (id) => host.app.slot('keys').items.find((k) => k.id === id);
  return { host, t, s, keys, off };
}
const mode = (host, room, m) => { host.w.views = { ...(host.w.views || {}), [room]: { ...(host.w.views?.[room] || {}), mode: m } }; host.world.save(); };

test('book live: one column: what starts under the paragraph being written moves; what is above it or level with it (its margin note) stays', () => {
  const row = { top: 100, bottom: 160, x: 0 };
  const items = [
    { top: 20, cx: 0 },    // a paragraph above
    { top: 100, cx: 400 }, // its margin note, level with it
    { top: 175, cx: 0 },   // the paragraph under it
    { top: 175, cx: 400 }, // that one's note
    { top: 400, cx: 0 },   // further down
  ];
  assert.deepEqual(L.plan({ row, items }), { moves: [2, 3, 4], page: -1 });
});

test('book live: pages side by side: only the column of pages the paragraph is in moves, its page grows; the facing page stays', () => {
  // Two pages across (a spread), two rows of them: [0 1] / [2 3]; the paragraph on page 1 (right).
  const pages = [
    { top: 0, left: -620, w: 600, h: 900 }, { top: 0, left: 20, w: 600, h: 900 },
    { top: 960, left: -620, w: 600, h: 900 }, { top: 960, left: 20, w: 600, h: 900 },
  ];
  const items = pages.map((p) => ({ top: p.top, cx: p.left + p.w / 2 }));
  pages.forEach((p, i) => { p.item = i; });
  items.push({ top: 300, cx: -320 }); // 4: a paragraph lower on the left-hand page
  items.push({ top: 300, cx: 320 });  // 5: the paragraph under it, on its own page
  items.push({ top: 1100, cx: 320 }); // 6: on the page under it
  items.push({ top: 1100, cx: -320 }); // 7: on the page under the facing one
  items.push({ top: 300, cx: 700 });  // 8: a margin note beside its page (outer margin)
  const got = L.plan({ row: { top: 200, bottom: 260, x: 320 }, items, pages });
  assert.equal(got.page, 1, 'its own page grows');
  assert.deepEqual(got.moves, [3, 5, 6, 8], 'the page under it, what follows on its page and below it, and the notes beside');
});

test('book live: how far what follows moves: against the box as it began, or the first piece of a paragraph drawn across pages', () => {
  assert.equal(L.shiftBy(140, 100, 100, 1), 40);
  assert.equal(L.shiftBy(80, 100, 100, 1), -20, 'words taken out: what follows comes up');
  assert.equal(L.shiftBy(300, 300, 120, 2), 180, 'in pieces: drawn whole from the first piece, so what follows the first piece moves');
});

test('book live: Ctrl+Enter and Shift+Enter put a new line in the paragraph being written, the caret after it; outside Book they are not Book\'s', () => {
  const { host, s, keys } = setUp();
  const k = keys('book.line-break');
  assert.ok(k, 'registered');
  assert.deepEqual([...k.keys], ['Ctrl+Enter', 'Shift+Enter']);
  assert.equal(k.zone, 'editing');
  let words = 'The lamp is lit', at = [6, 6];
  const caret = () => ({ mark: null, text: words, from: at[0], to: at[1] });
  host.writeIn({ caret, replace: (a, b, w) => { words = words.slice(0, a) + w + words.slice(b); return true; }, select: (a, b) => { at = [a, b]; return true; } });
  mode(host, s.room, 'book-page');
  assert.ok(k.when(), 'live while writing in Book');
  k.run();
  assert.equal(words, 'The la\nmp is lit');
  assert.deepEqual(at, [7, 7], 'the caret after the new line');
  at = [0, 3]; k.run();
  assert.equal(words, '\n la\nmp is lit', 'a selection is replaced by the new line');
  mode(host, s.room, 'pessoa');
  assert.ok(!k.when(), 'another mode keeps its own Ctrl+Enter');
});

test('book scroll: a wheel step in screen pixels: lines and pages counted, Shift turns it across', () => {
  assert.deepEqual(SC.wheelStep({ deltaY: 100 }), { dx: 0, dy: 100 });
  assert.deepEqual(SC.wheelStep({ deltaY: 3, deltaMode: 1 }), { dx: 0, dy: 3 * SC.LINE });
  assert.deepEqual(SC.wheelStep({ deltaY: 1, deltaMode: 2 }, 700), { dx: 0, dy: 700 });
  assert.deepEqual(SC.wheelStep({ deltaY: -120, shiftKey: true }), { dx: -120, dy: 0 });
  assert.deepEqual(SC.wheelStep({ deltaX: 50, deltaY: 0, shiftKey: true }), { dx: 50, dy: 0 }, 'a sideways wheel already across');
  assert.deepEqual(SC.moved({ x: 10, y: 20, zoom: 2 }, 100, -40), { x: 60, y: 0 }, 'screen pixels are world units over the zoom');
});

test('book scroll: PageDown / PageUp and Shift with them move the view (the zoom kept) in Book and Book · blocks only', () => {
  const { host, s, keys } = setUp();
  let view = { zoom: 2, band: 'mid', x: 0, y: 0 };
  const went = [];
  host.roomWith({ zoom: () => view, goView: (to, ms) => { went.push(ms); view = { ...view, ...to }; return view; } });
  const down = keys('book.scroll-down'), up = keys('book.scroll-up'), right = keys('book.scroll-right'), left = keys('book.scroll-left');
  assert.deepEqual([down, up, right, left].map((k) => [...k.keys][0]), ['PageDown', 'PageUp', 'Shift+PageDown', 'Shift+PageUp']);
  assert.ok([down, up, right, left].every((k) => k.zone === 'room'));
  mode(host, s.room, 'pessoa');
  assert.ok(!down.when(), 'not in another mode');
  mode(host, s.room, 'book-page');
  assert.ok(down.when());
  down.run();
  assert.ok(view.y > 0 && view.x === 0 && view.zoom === 2, 'down, the zoom kept');
  const y = view.y;
  up.run();
  assert.ok(Math.abs(view.y) < 1e-9, 'and back up');
  right.run();
  assert.ok(view.x > 0 && Math.abs(view.y) < 1e-9, 'across');
  left.run();
  assert.ok(Math.abs(view.x) < 1e-9);
  assert.ok(y > 0 && went.every((ms) => ms > 0), 'eased');
  mode(host, s.room, 'book-blocks');
  assert.ok(down.when(), 'Book · blocks too');
});
