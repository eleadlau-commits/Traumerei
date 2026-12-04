// The core gaps of 4 Dec 2026 (app/core/core-gaps.md, 18 to 20 from Book's notes), fixed in 1.1.7:
// each is additive and changes nothing for a plugin that does not ask for it.

import { test, assert } from 'folio/testing';
import { makeHost } from './host.js';

// Gap 18: a thought opened again is the draft only for a rule that asks for it ({ opened: true }),
// and the remembered layout of such a rule follows its box as it grows.
test('gap 18: reads.marks.draft gives a thought opened again only when asked, and the layout follows it', () => {
  const host = makeHost({ thoughts: 3 });
  let draft = null;
  host.lib.draft.setSource((context) => (context === host.room ? draft : null));
  try {
    const [a, second] = host.lib.model.children(host.w, host.room).map((m) => m.id);
    const seen = {};
    host.plug('grows', (k) => k.slots.rules.add({ id: 'grows', name: 'Grows', arrange: (reads, context) => {
      const d = reads.marks.draft(context, { opened: true });
      seen.grows = d;
      let y = 0;
      return reads.marks.in(context).map((m) => { const h = d?.mark === m.id ? d.height : 40; const row = { mark: m.id, x: 0, y: y + h / 2 }; y += h; return row; });
    } }));
    host.plug('plain', (k) => k.slots.rules.add({ id: 'plain', name: 'Plain', arrange: (reads, context) => {
      seen.plain = reads.marks.draft(context);
      return reads.marks.in(context).map((m, i) => ({ mark: m.id, x: 0, y: i * 40 }));
    } }));
    const rule = (id) => host.added(id).find((x) => x.slot === 'world.ontologies').item;
    const yOf = () => host.lib.rules.layout(rule('grows'), host.w, host.room).get(second).y;
    assert.equal(yOf(), 60);
    draft = { text: 'words', mark: a, height: 40 };
    host.lib.rules.layout(rule('plain'), host.w, host.room);
    assert.equal(seen.plain, null, 'a rule that does not ask sees no draft for a thought opened again');
    assert.equal(yOf(), 60);
    assert.deepEqual({ ...seen.grows }, { text: 'words', mark: a, height: 40 });
    assert.ok(Object.isFrozen(seen.grows));
    draft = { ...draft, height: 100 };
    assert.equal(yOf(), 120, 'the box grew: what follows moves down');
    assert.ok(rule('grows').readsOpened(host.w, host.room));
    assert.ok(!rule('plain').readsOpened(host.w, host.room));
    // A new thought is the draft for both, as before, with no mark.
    draft = { text: 'new', after: a, height: 30 };
    host.lib.rules.layout(rule('plain'), host.w, host.room);
    assert.equal(seen.plain.after, a);
    assert.ok(!('mark' in seen.plain));
  } finally { host.lib.draft.setSource(null); }
});
