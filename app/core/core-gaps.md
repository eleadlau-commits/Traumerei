# Reading notes: core gaps

Plan of record: E's edited plan of 23 Nov 2026. No core changes from the plugin. Every stage works
on plugin API 3 as it is (app 1.1.2), and none of these blocks anything.

**This is the batch (24 Nov 2026).** E asked for every gap found so far in one list, to hand to the
Träumerei core session together with Book's list, so core fixes them all at once. Each fix is
additive only, as the freeze allows (`v2.js`, `API.md` and `tests/api.test.js` together). Where
Book's list names the same gap, its number is given, so the core session fixes it once.

| # | Gap | Found by | Today's workaround |
|---|-----|----------|--------------------|
| 1 | No event when a room's mode changes | Book (B-a) and Reading | Watch the canvas's `data-mode` |
| 2 | `ui.zoom` gives no view position, no eased move | Book (B-d) and Reading | Read the canvas's CSS transform |
| 3 | Desktop file handles: path, show at a page, hash | Reading | Paste the path, pick the file again |
| 4 | A rule can't read what the person has open | Reading, stage 1 | Columns side by side, view slides |
| 5 | Clear-space pushes marks a `hand: false` rule places | Book 0.4.7 | Rows at least 20 units apart |
| 6 | A plugin's dock has no hide | Book (B-b) | Run the docks' own command |
| 7 | `rules.layout` lags the thought being written | Book (B-c) | Book works around it in `zoom.js` |
| 8 | A chosen slot has no API word | Book (B-e, its gap 11) | Choose the mark above the slot |
| 9 | The packer puts every file of a plugin in one scope | Reading, stage 1 | No top-level name in two files |
| 10 | A format can't say it only takes files it accepts | Reading, stage 5 | No format; .bib in from the dock |
| 11 | A plugin can't set a room's mode; a small room keeps one | Reading, stage 6 | New library is 2 × 2, its mode from a .traum |
| 12 | A file picked before can't be read again by its path | Reading, 0.7 (text reader) | Pick the book once per session |
| 18 | No draft for a thought opened again, so nothing makes room as it grows | Book 0.5.2 (`live.js`) | Book moves the drawn nodes itself |
| 19 | Enter after a thought opened again starts the next one loose | Book 0.5.2 (`editor.js`) | Book chooses the paragraph for that key |
| 20 | A redraw while writing paints a box that is not on the canvas | Book 0.5.2 (`live.js`) | Book marks each box being written in |

18 to 20 are Book's numbers (its README and code say "core gap 18"); they are not the open-core
audit's G18 (per-plugin speed accounting). 13 to 17 were never used.

**Status (24 Nov 2026, app 1.1.4).** Read against the philosophy (six tables, a rule a pure
function of them, the rooms page's own rules) and fixed where they fit:

- **Fixed:** 1 (`ui.chosen` carries `mode`), 2 (`ui.zoom.get` x, y; `ui.zoom.go`), 3 (desktop
  `ui.files` `path`, `show`, `hash`; a dropped file still has no path, and no viewer takes a page
  yet), 5 (`hand: false` or `clear: false`: no clear-space), 6 (`ui.docks.<side>.hide`/`show`),
  7 (`rules.layout` follows the draft), 8 (a box's `after`), 9 (the no-repo packer scopes each
  file; the repo's packer always did), 10 (a format's `asks: false`), 11 in part
  (`marks.edit(room, { mode })` for a 2 × 2 room, `marks.make` with `at.mode`).
- **Left out on purpose:** 4, a per-room view value handed to a rule: a rule is a pure function
  of the tables, so what the canvas shows must come from the file, never from unsaved session
  state (the same .traum would look different on each computer). Use the side-by-side columns
  and `ui.zoom.go` to bring the open source into view. And 11's second half, Tab between
  "sibling" modes in a small room: one mode for a small room is the rooms page's rule; two faces
  of one rule are a room setting (a thin rule's `toggle`).

**Status (4 Dec 2026, app 1.1.7).** Every gap still open was read again against the same
philosophy:

- **Fixed:** 12 (`ui.files.read(path)`: only a file `open` picked on this computer, refused in a
  browser, nothing kept and nothing in the tables; #324 had fixed the audit's G12 instead, so
  this one was still open), 18 (`reads.marks.draft(context, { opened: true })` gives a thought
  opened again, `{ text, mark, height? }`; opt-in, so no rule sees anything new unless it asks),
  19 (a thought opened again and kept with Enter is the one the next goes on from, for a rule with
  `land()` as for `goOn`), 20 (`patchChildren` always puts in the fresh node holding the box being
  written in).
- **Still left out on purpose:** 4 and 11's second half, for the reasons above: both would put
  session state into what a rule draws, or undo the rooms page's one-mode rule for a small room.
  Nothing since has changed that: the columns and `ui.zoom.go`, and a thin rule's `toggle`, still
  do the job.
- **Left as it is:** 3's two edges. A dropped file has no path (giving one would let any dropped
  file be reached later, past the "only what `open` picked" rule), and `show` takes no page (no
  Windows viewer takes one in the same way; a plugin can say the page in words).
- **Done already:** stage 0's speed harness flag (`tests/speed.mjs --plugin … --world …`, run on
  every PR for each plugin shipped apart).
- **For the plugins:** Book can drop its workarounds for 18 to 20 (`live.js` moving drawn nodes
  and marking boxes, `editor.js` choosing the paragraph after Enter) in a release that needs app
  1.1.7; its rule lays an opened paragraph out at `draft.height`. Reading notes 0.7 already reads
  the book with `ui.files.read` once it is there.

1 to 5 matter most: 1 and 2 because two plugins scrape the same markup and break together, 3
because it is the jump readers feel most, 4 because it is the plan's canvas, 5 because it costs
seconds in any rule with close rows.

**Reading notes 0.6.1** uses the fixes: 10 (its .bib format says `asks: false`), 11 as core
suggests (blocks are Library's own setting, so any room switches; New library is no longer 2 × 2),
3 (Attach takes a picked file's path). Its helpers for 1 to 3 already use core's words on 1.1.4;
they stay for 1.1.3 until 1.1.4 is released. 4 stays as columns side by side.

## Fallback helpers from day one

Each gap sits behind one small helper in the plugin. The helper uses the new API if the app has it
and falls back to the workaround if it doesn't, so the plugin works on 1.1.2 and switches over with
no rewrite when core ships.

- `onModeChange()`: `ui.chosen.on` if present, else watch the canvas's `data-mode` (Book's `docks.js`).
- `viewGet()` / `viewGo()`: `ui.zoom.get` / `go` if present, else read the canvas transform (Book's `zoom.js`).
- File handles: `ui.files` `path` / `show` / `hash` if present, else paste the path and pick the
  file again to verify.

## The gaps

### 1. Mode change event (Book's B-a, now two plugins)
- **Missing:** no event when a room's mode changes. Book watches `data-mode` on the canvas with a
  MutationObserver (`book/docks.js`); Reading would do the same to open its docks when a room
  turns to Library.
- **Why now:** two plugins scraping the app's markup means one markup change breaks both at once.
- **Addition:** `ui.chosen()` also carries `mode` (the open room's), and `ui.chosen.on` fires when
  it changes.

### 2. View position (Book's B-d, now two plugins)
- **Missing:** `ui.zoom` tells the zoom, not where the view is. Book reads the world layer's CSS
  transform off the canvas for its smooth jumps (`book/zoom.js` `viewNow`); Reading's jump to a
  note or source would too.
- **Why now:** same as 1: both break together on a markup change.
- **Addition:** `ui.zoom.get()` also gives the view's centre `{ x, y }` in world units, and
  `ui.zoom.go({ x, y, zoom }, { ms? })` moves there eased (at once when the system asks for less
  motion).

### 3. Desktop file handles (R1, R2, R3 as one)
- **Missing:** a picked or dropped file has no path (only name, size, bytes); `ui.link` opens
  `https://` only; nothing re-reads a file later.
- **Why:** open the PDF at the quote's page is the jump readers will feel most.
- **Addition (desktop app only; only paths the app itself handed out, any other refused):**
  `ui.files.open` and dropped files also give `path`; `ui.files.show(path, { page? })` opens it in
  its own app (a PDF at a page where the viewer takes one) or reveals it in Explorer;
  `ui.files.hash(path)` gives `{ sha256, bytes }`, never the contents. `null` / refused in a
  browser.
- **Without it (the plan as written):** paste the path once on attach (kept relative to a
  per-computer library folder); Verify by picking the file again; Copy path and page on a quote.

### 4. A rule can't read what the person has open (found building stage 1)
- **Missing:** a rule's `arrange` and `draw` are handed only the tables and the room's settings.
  Which source is open is the session's choice, not content, so it is in neither; writing it into
  the room (`marks.edit` of the room's `rules`) would make every switch of source an undo step and
  a moment in the log.
- **Why it matters:** the plan's canvas shows the open source's stream only.
- **Meanwhile (0.1):** every source is its own column side by side, and opening one slides the view
  to it (`viewGo`), so the open source's stream is what the canvas shows; the others sit off to
  the side. Helper: the open source is kept by the plugin per room, for the session.
- **Also (stage 3):** Find and the Tags list can't narrow the canvas to what matches, for the same
  reason; the matches are listed in the left dock and a click goes to each.
- **Addition:** a rule's hooks also handed a per-room view value the plugin sets without a step
  (for example `t.rules.view(room, value)` read as `reads.view`), never saved in the tables.

### 5. Clear-space pushes what a rule lays out itself (found speeding up Book, 23 Nov)
- **Missing:** the room's clear-space (`room/view.js` `clearNow`) treats every thought as a block
  and keeps 18 units between them, even in a room whose rule places every mark itself
  (`hand: false`). It pushes through the rule's `drop`, which such a rule refuses, so the same push
  comes back after every redraw, with up to three redraws a change.
- **Why it matters:** Book 0.4.6 laid paragraphs 15 units apart; at 1,500 thoughts a room took
  12 s to open and 12 s to keep a thought.
- **Meanwhile (Book 0.4.7):** nothing a rule lays out sits closer than 20 units under another
  thought, and a drop inside a mark's own row is refused from the layout last drawn. Reading
  already spaces its rows 22 apart. Any rule with close rows meets this.
- **Addition:** clear-space leaves out the marks of a rule with `hand: false` (it places them; a
  push can't stick), or a rule may say `clear: false`.

Gaps 6 to 8 are Book's; Book's own list has the detail and is the one to fix them from. They are
here so the batch is whole.

### 6. A plugin's dock has no hide (Book's B-b)
- **Missing:** a plugin opens and closes its own tab in `ui.docks.left/right`, but can't tuck the
  dock away again; Book runs the docks' own command (`docks.left`) to do it.
- **Addition:** `ui.docks.left/right` also hide and show the dock.

### 7. `rules.layout` lags the thought being written (Book's B-c)
- **Missing:** `rules.layout` is remembered by table versions only, so while a thought is being
  written (which changes no table) it gives the layout from before the draft moved.
- **Addition:** the draft is part of what `rules.layout` remembers by.

### 8. A chosen slot has no API word (Book's B-e, its core gap 11)
- **Missing:** a rule can draw an invisible box (a slot) that is chosen as any box is, but there is
  no word for "a thought begun here goes in this slot"; Book chooses the mark above the slot, the
  moment a key begins a paragraph, so the room draws the words under it.
- **Addition:** a box a rule draws can say where a thought begun in it lands.

### 9. The packer puts every file of a plugin in one scope (found building stage 1)
- **Missing:** `build.py pack-plugin` joins a plugin's files into one script, so a top-level name
  declared in two files (`const { el } = ui` in each) fails only once packed, not in the tests.
- **Meanwhile:** Reading uses `ui.el` and keeps every top-level name in one file.
- **Addition (tooling, no API):** pack each file in its own scope, or `build.py check` names the
  clash before packing.

## Not core: stage 0

- **Speed harness flag.** `tests/speed.mjs` times the bare app; `build.py check` times a rule's
  layout and draw, not the room in the browser. Adding `--plugin <file> --world <sample.traum>`
  times room open (0.8 s), Enter (0.35 s) and keydown (20 ms) with a plugin imported and its room
  open. Tests only, no API. Book's in-browser timings get proven per PR too.

## Not gaps (checked)

- **Making a tag group as a note is kept:** Book's "just after the gesture" pattern, one step.
- **Editing a link's label** (a quote's page): unlink and link inside `together()`, one step.
- **Setting a room's mode:** a plugin can read it, not set it (`marks.edit` doesn't reach the
  room's view). But a `.traum` carries `mode:`, so New library lands a template through
  `carriers.land`, then `ui.open.room`. Confirmed in stage 1.
- Source metadata in `slots.groups` `fields`; quotes, comments and tags as lines, a quiet link
  kind and a group family; the hash computed by the plugin from the picked file's bytes; Word
  export from Book's `word.js` and `zip.js`, copied in; BibTeX through `slots.formats`; Enter
  keeps and Ctrl+Enter is a new line by the room's default.

## Out of this plan

- **Text reader** (explored 23 Nov): a per-computer copy of every text in `t.store.files` is the
  big storage problem again, and a second product. Moved to later; before planning it, check the
  store's limits, failure when a copy is missing or a write fails, and its cost to the 0.8 s open.
  Importing a text as thoughts was rejected outright: it would put the full text in the `.traum`.

## 10. A format can't say it only takes files it accepts (stage 5)

`world.formats` asks the first format with `importRoom` (or `importInto`) when the app's Import runs
with no file picked yet, whatever its `accepts` says. A plugin format that only takes its own files
(Reading notes' .bib) would answer that Import ahead of the room file, with no file. Wanted: the
no-file path skips a format that has no way to ask for a file (say an `asks: true` flag, or only
formats that `accepts(null)`). Fallback: Reading notes registers no format; .bib comes in from its
left dock's Import BibTeX… only.

## 11. A plugin can't set a room's mode, and a small room keeps one (stage 6)

Reading notes has two modes of one library, Library and Library · blocks (as Book has Book and
Book · blocks). A plugin can't set a room's mode, so a new library lands from a .traum that
carries it; and only a 2 × 2 room switches its mode (the rail, Tab), so a library made small can't
go to its blocks at all. Wanted: `rooms.mode(room, id)` (or `ui.open.room(id, { mode })`) to set
the open room's mode, one of the modes it may take, and a way for a rule to name its siblings so
a small room switches between them (Tab) without growing. Fallback: New library and the sample
are 2 × 2 (`material.size: 2` in the .traum), so Tab works there.

## 12. A file picked before can't be read again by its path (0.7, the text reader; 25 Nov 2026)

Reading notes 0.7 shows a source's book in a Book tab (plain text, Gutenberg HTML, EPUB), held in
memory only: no text goes in the tables or `t.store`. The app hands a plugin a file's contents
only from `ui.files.open`, so the person picks the book again in each session before its page
shows; `ui.files.hash(path)` reaches the same file by its path (desktop, a file `open` picked on
this computer) but never its contents. E asked for the book to reopen with the room. Wanted:
`ui.files.read(path)` → a `File` (or its bytes), with the same reach as `hash` and `show`: only a
file `open` picked on this computer, refused in a browser, nothing kept by the app. The plugin
still checks the hash against the source's before it shows a page. Fallback (0.7): pick the book
once per session (Book › Open the book…; the same file is checked by its hash). 0.7 uses
`ui.files.read` as soon as it is there, with no change to the plugin.

## 18. No draft for a thought opened again (Book 0.5.2)

Writing inside a kept paragraph, `reads.marks.draft` was `null` (a thought opened again is a mark
already), so the rule laid it out by its kept words and the room drew its growing box from its
middle, over the lines above and below. Book's `live.js` moved what was drawn below it for as
long as the words were written. Fixed in 1.1.7: `reads.marks.draft(context, { opened: true })`
gives `{ text, mark, height? }`, and the room lays such a rule's room out again as the box grows.

## 19. Enter after a thought opened again starts the next one loose (Book 0.5.2)

In a rule with `land()`, the next thought is written after the one kept just before, but not after
a thought opened again and kept with Enter: it started loose, under the last page. Fixed in 1.1.7:
the room goes on from it, as from one just kept.

## 20. A redraw while writing paints a box that is not on the canvas (Book 0.5.2)

A rule that reads the draft has the room drawn again as the box grows; the patch kept every node
drawn exactly as before, the box being written in too, and the room went on painting the new box,
never shown, so the words stopped after a letter or two. Fixed in 1.1.7: the fresh node holding
the box being written in always goes in.
