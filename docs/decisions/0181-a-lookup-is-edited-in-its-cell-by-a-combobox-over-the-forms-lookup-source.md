# 0181 — A lookup is edited in its cell, by a combobox over the form's lookup source

- **Status:** accepted; narrows [0179](0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md): its "a lookup is edited in the record's form" holds only for a lookup whose source cannot be searched, and F2 on its cell says so on the grid's line; a lookup the form searches is edited in its cell, through the very source the record's form asks; extends [0180](0180-a-new-record-is-a-row-pinned-under-the-page-and-tab-past-its-last-cell-creates-it-and-opens-the-next.md): the new record's row edits its lookups the same way, asked under the create's filter as the new record's form asks; extended by [0193](0193-a-form-that-narrows-a-lookup-is-generated-in-spec-7-and-the-host-page-forwards-its-answers.md): the cell's search is told the answers its list reads, from the open record's engine, as the form's select is
- **Date:** 2026-12-11
- **Deciders:** Daniel Bacher
- **Verified by:** what it rests on was measured on 2026-12-11 in jsdom
  and in Chromium with Playwright 1.63.0, against AG Grid Community 36.2.0
  as the page configures it, with throwaway harnesses since deleted. The
  change was written on 2026-12-11 on a machine with Docker, one host file
  at a time, over databases holding more than a page of tenant 1's orders,
  as a CI shard's files leave them.
  Ran without a database, each watched failing first:
  `apps/host/src/lookup-cell.test.ts` -- what each key does in the
  combobox, what leaving the cell writes (the option moved to, the answer
  kept, the answer cleared, or text that names no option refused), what
  its status and the grid's line say in the form's words, and which side
  of the cell its list hangs on (every case failing on the module not
  being there); `apps/host/src/grid-edit.test.ts` -- a lookup the form
  searches edited in its cell, one it cannot search in the record's form
  with the line's reason, and one written on create only in the new row
  alone (three cases failing on the rule not being there);
  `apps/host/src/lookup-editor.test.tsx` -- AG Grid as the page configures
  it, the page's own edit over a real session and engine, and a client
  whose lookups a fake `fetch` answers: F2 opening the combobox named for
  its field and record on the stored label, axe and a name on every
  control with its list closed and open, the arrows, Enter, Escape twice
  and Tab, a search sent once the typing stops, a page that goes on said
  in the form's words, text naming no option and a search that fails each
  said on the line with the answer kept, a search out aborted by the
  typing after it and by the editor closing (both watched failing with
  the abort taken out), and F2 on a lookup the form draws as a list
  sending the keyboard to the record's form with the line's reason
  (watched failing with the reason's sentence taken out); and without the
  suites' setup's stand-in for a cell's box under a popup editor,
  `apps/host/src/test-setup.ts`, AG Grid ending the edit within its
  tracker's first 200 ms, every case failed but the lookup the form
  lists, which opens no combobox, and text naming no option;
  `apps/host/src/grid-at-rest.test.tsx` -- the combobox opened asking for
  no frame and AG Grid's one interval running, and closed leaving nothing
  changing, no frame and no interval.
  `cell-editors.test.tsx` ran again and passes.
  Ran on both engines: `apps/host/src/grid-lookup-cell.test.tsx` -- in
  React and in Angular, a customer picked in the open row's cell being the
  record's form's, Enter saving it and the database holding its key; tenant
  3's customers, a lookup page and ten more, said as going on; Tab taking
  the customer moved to, and Escape twice giving the cell up; text naming
  no customer and a search the network lost each keeping the customer and
  saying why on the line; a search out aborted when the cell is left; the
  new record's row searching under the create's filter into the new
  record's form, and a customer picked there before its name has come
  drawn by its name once the record is created (watched failing on both
  engines with the cell taking the key it listed for the name, the
  Created row then drawing the key); and under Both the React pane's form
  alone taking the pick. With the cell's editor withdrawn -- `editorOf`
  giving a lookup none, so that F2 takes the keyboard to the record's
  form -- all eighteen of its cases failed, on both engines, each waiting
  for a combobox named for its cell, which the form's own is not.
  `apps/host/src/page.test.tsx` -- axe and a name on every control with
  the combobox open in a cell, its list closed and open, watched failing
  with the combobox's name taken out.
  `grid-editing.test.tsx`, `grid-new-row.test.tsx`, `open-lookup.test.tsx`,
  `lookup-box.test.tsx`, `grid-at-rest.test.tsx`,
  `lookup-editor.test.tsx` and `cell-editors.test.tsx` then ran in one
  sequence, one file at a time, 118 of 120 tests passing: the two were
  `grid-new-row.test.tsx`'s required field the grid does not show, on
  each engine, whose line now names Customer as its cell's to fix and
  Order date alone as the form's. The case says so now, and finds the
  keyboard in the new row's combobox, and passed on both engines.
  `apps/host/scripts/browser/editing.mjs` gained the combobox in the open
  row and in the new record's row: F2 putting the keyboard in it inside
  the well, ArrowDown opening its list with the keyboard still in the box,
  the active option drawn where a person sees it -- inside the window,
  nothing over it, no ancestor clipping it, the page scrolling nothing
  sideways -- at every width down to 320 pixels, axe over the page while
  it is open and the contrast of the list's own text decided over the
  popup, Enter taking another customer than the cell's -- one of the
  pass's own, searched for by its name -- into the box, and Escape giving
  the cell up, the cell showing the customer it held. It ran on 2026-12-11
  in Chromium alone, on that machine, at every width of the gate. Its
  first run failed one check at every width: the contrast decided over
  the whole page left the grid's filter boxes under the open list
  undecided, and what the list covers is the measure's after the state,
  with the list closed, so the list's own text is decided over the popup
  alone. The second run passed the whole gate.
  Its Enter and Escape checks then took the customer the cell held, which
  Enter wrote and Escape put back unchanged, so they passed whatever
  either did; they move to another customer since, and were watched
  failing on 2026-12-11 in Chromium, in a run of the gate cut to its
  sign-in and editing states at 360 and 1440 pixels: "Enter takes another
  customer" with Enter's pick taken out, and "the cell shows the customer
  it held" with Escape's putting back taken out. The whole gate then ran
  again in Chromium on that machine, every width of it, and passed. What a
  cell scrolled out of view does was measured once, as the costs below
  say, and nothing checks it. None of the other new checks was watched
  failing with a rule of the page taken out. Firefox and WebKit run it first in CI, and a check one of them
  fails becomes a fact of 0058's table.

## Context

0179 made the open record's row of the Records grid its form's draft,
edited in its cells, and left four kinds of field to the record's form: a
textarea, a time, a timestamp and a lookup. Of those, the lookup is the
one a person changes most -- an order's customer, a line's product --
and the one whose answer the row shows least well: a key the person
cannot read, drawn as its label only once the row's save has asked for
it. Entering records row after row (0180) stopped at every lookup, the
keyboard sent off into the form and back.

A lookup is not a free value. Its options are the server's, under the
operation's filter and the person's rows (0018, 0085), searched a page at
a time with a deadline the database enforces (0061), and what is stored is
a token, never a label. The record's form already asks for them, through
`lookupSources` over the session's operation, and says what it finds in
the form's words. A cell that asked any other way -- another source,
another operation, another row's record -- could offer what the save then
refuses, or say a list is complete that is not.

AG Grid Community has no searchable select editor -- its rich select is
Enterprise -- and its plain select lists fixed values. A cell editor is
drawn inside the cell, whose row and container clip it, so a list hanging
under it is cut at the row's edge unless AG Grid draws the editor as a
popup; and AG Grid 36.2.0 draws a popup, unless the grid is given a
`popupParent`, in its own root wrapper, which hides what overflows it, so
a list hanging below a cell near the grid's edge is cut there too.

## Decision

A lookup the record's form searches is edited in its cell, by a combobox
of the page's own over the session's own lookup source: F2 or a double
click opens it on the stored label; typing searches as the form's
typeahead does; the arrows move the active option with the keyboard in
the box; Enter picks it into the form's engine, one draft, and its label
into the row; Tab and Shift+Tab take the option moved to and go on as
0179's Tab does; Escape closes the list, and Escape again gives the cell
up. Text that names no option is never written, and a search that cannot
be answered changes nothing; the grid's line says why, in the form's
words. AG Grid draws it as a popup over the cell, in the grid's well. A
lookup the form cannot search is still edited in the form, and F2 on it
says so.

## Consequences

- **One source, one draft.** The cell asks the open record's session's
  source, so the grid and the form ask under one operation -- the update's
  for a saved record, the create's for the new record's row -- and a pick
  is the engine's at once, the form's typeahead showing it. Which cells
  are edited is still the drawn copy's rule (`apps/host/src/grid-edit.ts`):
  a lookup written on create only is edited in the new row alone, one the
  person may only read nowhere. Under Both the grid edits the React pane's
  engine alone, as 0179's cells do. Its options are asked only while its
  editor is open, for the open record's row and no other, each request
  under a signal that the editor's closing aborts, and a search's under
  one that more typing aborts too.
- **The form's words.** What the list says -- searching, more than a page,
  rows withheld, nothing matching -- is `@formancy/core`'s `optionsStatus`
  over the same `acceptRemoteAnswer` and `capRemoteAnswer` the renderers
  use, in a status of the combobox's own; a refusal and a failure are said
  on the grid's line, where 0179's row says what its save came to. A pick
  draws its label in the row at once where the cell knows it -- an option
  of a page, or the stored answer's once its label has come; the stored
  answer picked before then, and a lookup changed in the record's form,
  still show the token there until a save asks for its label.
- **The keyboard path is as before**, with the combobox's own: the input
  keeps the keyboard, the active option its `aria-activedescendant`, and a
  press on the list keeps it in the box; every key stops at the box, so AG
  Grid's own keys never act under it.
- **What it costs.** The combobox is the page's, not the renderer's: it
  follows `@formancy/react` 0.14.0's typeahead -- its 250 ms debounce, its
  stored answer listed first where the page does not hold it, its words --
  by a copy of that behaviour, since the renderer's hook is not exported.
  The words and the answer's rules are the shared functions; the debounce
  and the order of the list are a copy nothing fails on when the renderer
  changes them. AG Grid keeps its popup on the cell by reading the cell's
  box every 200 ms while it is open, so the combobox follows the grid's
  scroll a moment late. A cell scrolled out of view does not end the
  edit: AG Grid keeps an editing row drawn, and its tracker holds the
  popup inside the well, at the edge the cell left by, the keyboard still
  in the box, until the cell is scrolled back; and the list keeps the side
  it hangs on until it draws anything new, a key or a page come, which
  places it again by the cell's box, one the page then does not show.
  Measured on 2026-12-11 in Chromium at 1440 pixels, by a throwaway state
  in a run of the browser gate, since deleted: with an order's Customer
  open in its cell and its list open, the wheel scrolled the grid 900
  pixels; within 750 ms the combobox sat on the well's top edge, over the
  grid's header, its list still hanging above it over the panel, the edit
  open and the keyboard in the box; a letter typed hung the list below it,
  and scrolled back the combobox was on its cell again. The list hangs
  below the cell where there is room in what the page shows of it -- the
  window and every scrolling panel around the well -- else above, at most
  256 pixels tall, scrolling inside; it may hang past the well's edge over
  the panel, never past what the page shows as it was placed. A lookup
  whose source cannot be searched -- the generator's plain list of a
  first page (0066) -- is still the form's. jsdom lays nothing out, so AG
  Grid's tracker would end every edit at once there: the host's suites
  say a cell under a popup editor has a one-pixel box
  (`apps/host/src/test-setup.ts`), and where the list sits is the browser
  gate's alone.
- **What it forecloses.** A lookup searched for every row, or its labels
  asked for a page of rows: the cell asks only for the open record.

## Alternatives considered

- **The renderer's own typeahead field inside the cell.** It is a field of
  a form -- its label, its description, its error -- dressed by a theme
  through `data-formancy-part` on paper (formancy.ai 0101), and its hook
  is not exported to draw a bare combobox with. In the cell it would be a
  form's field outside any paper, and a second engine's control over the
  row's draft.
- **AG Grid's rich select editor.** Enterprise only; this page uses AG Grid
  Community. Its plain select lists fixed values, with no search, no page
  and no abort.
- **The editor inside the cell, or the popup in AG Grid's default
  parent**, its root wrapper. Both are inside the wrapper, which hides
  what overflows it -- measured on 2026-12-11 in Chromium as `overflow:
  hidden` -- so a list hanging from the cell is cut at the grid's edge.
- **The popup in `document.body`.** The host's rules for inputs, written
  for every input outside a paper or a grid, reach it there. In the well
  (`popupParent`) no rule of the host's reaches it (0047).
- **A popup holding its list**, the box and the list one element. AG Grid
  keeps a popup inside its parent by moving it: measured on 2026-12-11 in
  Chromium at 1280 pixels, a list of eight options opened on a well's
  last row drew the box 332 pixels above its cell with the well as its
  parent, and 291 with AG Grid's root wrapper. The popup is the cell's size, inside the
  well wherever the cell is, and the list hangs from it on the side with
  room.
- **Free text written as the answer when it names one option.** A label is
  not a key, and two customers may share one; the form's typeahead never
  writes typed text, and neither does the cell.
- **Options fetched with the page**, so the cell opens on a list already
  there. Every row's lookup would be a request, under a filter for a
  record nobody opened, and every one of them a database's work.
