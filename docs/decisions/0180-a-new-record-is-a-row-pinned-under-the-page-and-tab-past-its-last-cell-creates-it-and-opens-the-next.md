# 0180 — A new record is a row pinned under the page, and Tab past its last cell creates it and opens the next

- **Status:** accepted; extends [0179](0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md): a new record the detail holds is a row of the Records grid too, pinned under the page, edited in its cells as the open record's draft, and Tab past the page's last row goes on to it; extends [0107](0107-a-record-is-duplicated-into-a-new-one-of-the-fields-the-server-names.md): Duplicate record's copy is drawn in that row; extends [0122](0122-a-host-page-draws-a-saved-record-for-the-update-and-a-new-one-for-the-create.md): the row's cells are the create's copy's, with its starting defaults (0149), and say why in the create's words where a field is not given; extended by [0181](0181-a-lookup-is-edited-in-its-cell-by-a-combobox-over-the-forms-lookup-source.md): the row's lookups the record's form searches are edited in their cells, asked under the create's filter; amended by [0201](0201-ag-grid-37-draws-the-host-pages-grids-and-the-page-says-itself-what-a-rows-keys-do.md): AG Grid 37 reads a hidden grid's height as 0, so the theme's rule and the suites' correction that said it are gone, and a grid rests whatever hides it; amended by [0218](0218-the-host-page-calls-a-record-what-the-list-calls-it.md): a row created under the page says Created and its key
- **Date:** 2026-11-29
- **Deciders:** Daniel Bacher
- **Verified by:** written on a machine with Docker on 2026-11-28 and
  2026-11-29, one host file at a time.
  Ran without a database, each watched failing against the rules before
  they were written (nine of the new cases failing on missing rules):
  `apps/host/src/grid-edit.test.ts` -- the new row's cells read from the
  create's copy, a field written on create only edited there, one the
  create does not take in the create's words, its state field a select of
  the states a create starts in; the row's mark, New record or Created and
  its token, the state's mark first; where Tab past a row goes, the page's
  next row, then each record created under it, then the new row or
  nowhere; no new row where the person may not create or a together child
  requires rows of a new record; the pinned rows, the oldest created leaving
  first where the well has no room; the line's words for a create and a
  lost one; and that what was set while a new record had no token is the
  record it created and no other form's (watched failing with that rule
  taken out). `apps/host/src/grid-sizing.test.ts` -- a well's height with
  rows pinned under its page, and how many it can pin at its cap.
  `apps/host/src/session-work.test.ts` -- a lost create holds the form in
  HELD's words until the person says to enter it again (watched failing
  with the hold left out of `held()`). `cell-editors.test.tsx`,
  `choose-column.test.tsx` and `grid-widths.test.tsx` ran and pass.
  Ran on both engines: `apps/host/src/grid-new-row.test.tsx` -- in React
  and in Angular, New record drawing a row under the page, its first cell
  New record, Status at its default, and a cell's typing in the record's
  form; a price's product, written on create only, edited in the new row;
  a required field the grid does not show named on the line as the
  record's form's, nothing sent; Tab past the page's last row saving it and
  opening a new record, Tab past that row's last cell creating it, pinned
  where it was as Created and its token while the next opens with the
  keyboard in its first cell and the line still saying what was created,
  Enter creating the last with the keyboard on its cell, and the page read
  again listing them and pinning none; a lost create holding the row, its
  line saying no new row opens until it is checked, F2 saying HELD and
  nothing sent; the arrows reaching the row from the page's last and back,
  the line saying what it is; and no new row where a together child
  requires rows of a new record. Its first run failed fourteen of sixteen
  -- the row never drawn, the render that held the new record not drawing
  it -- and, as it was mended, the editor of a row drawn as it opened lost
  the keyboard to its own cell, a create drew the new row away before its
  answer, and the line said the row's words over what was created: each
  fixed, and the together case and the held case watched failing with
  their rules taken out. A review's cases followed on 2026-11-29, in the
  same file on both engines, each watched failing with its rule taken out:
  Duplicate record drawing its copy as the row, its notes and its status
  placed (failing with the new row drawn from the page and not from the
  engine); Tab past the new row's last cell and Enter creating it where its
  answers were typed in the record's form and not in its cells (failing
  with each create left to the saved row's rule); a record created there
  with no box, no Delete and no value for `=` (failing with each of the
  three rules out); a lost create's Tab asking nothing further (failing
  with the onward step run on a lost answer); in Drill down a click and
  Space on the new row going down to the record (the click failing before
  `form-view.tsx` moved on it, Space with Space's rule out); and the
  together case read again once AG Grid's frames have run (failing with
  its rule out). `grid-edit.test.ts` gained a field the new row does not
  write said in the create's words where its answers hold an end or the
  person may create and not update (failing with each `fresh` guard out).
  `apps/host/src/page.test.tsx` -- axe and a name on
  every control with the new row drawn, in edit, its create out, created
  with the next under it, and a lost create held. `grid-editing.test.tsx`,
  `in-flight.test.tsx` and `grid-keys.test.tsx` ran again, 0179's flows
  being touched, and `duplicate.test.tsx`, `defaults.test.tsx` and
  `journey.test.tsx`, whose new records now draw the row; each passed.
  `apps/host/scripts/browser/editing.mjs`'s state of the new row ran on
  2026-11-29 in Chromium alone, on that machine, at every width of the
  gate, the whole gate passing: the row drawn and named, ArrowDown reaching
  it and ArrowUp leaving it, the line saying what it is, the row drawn
  below the page's last inside the well, Tab leaving the grid in one stop
  and Shift+Tab coming back onto it, F2's editor named for the new record,
  and axe and its text's contrast. Firefox and WebKit run it first in CI,
  and a check one of them fails becomes a fact of 0058's table. What it
  rests on was measured beforehand, on 2026-11-28, in jsdom and in
  Chromium with Playwright 1.63.0, against AG Grid Community 36.2.0 as the
  page configures it, with throwaway harnesses since deleted.
  CI's first run of it (run 46216215980) failed 26 tests in 11 host files
  on both engines -- `drill.test.tsx`, `grid-new-row.test.tsx`,
  `grid-editing.test.tsx`, `children.test.tsx`, `plane.test.tsx` among
  them -- each waiting out a page or a save not answered within fifteen
  seconds, and every host file with a grid ran slower; each had passed
  alone. Measured on 2026-11-30 on a machine with Docker, over databases
  holding more than a page of tenant 1's orders, as a shard's files leave
  them, with a profile of the test's worker: PinnedRowModule gives every
  grid AG Grid's pinned row model, whose every drawing of rows asks for a
  read of the viewport in the next animation frame; jsdom's computed
  height for the viewport is "auto", read as NaN, which no earlier read
  equals, so each read drew the rows again -- a drawing at every frame for
  every grid mounted, each measuring the scrollbar with a box added to the
  body and taken away, and each of those changes running every
  `waitFor`'s query again, in the one thread the file's server answers in.
  A search's two rows arrived 6.6 s after they were asked for, against
  0.7 s on main's code. `apps/host/src/test-setup.ts` says that height as
  0px; `apps/host/src/grid-at-rest.test.tsx` -- a page with more after
  it, with nothing pinned and with the new row pinned, asking for no frame
  and changing nothing at rest -- was watched failing without it (36 and
  42 frames, and as many changes, in half a second) and passes with it,
  as its first case does on main's code. With it the search arrived in
  0.7 s, and Drill down's axe case took 31 s on each engine, as on main's
  code, against 49 s without it. The 11 files and `grid-at-rest.test.tsx`
  then ran in one sequence, one file at a time, over those databases, all
  241 tests passing; the parallel load of a CI shard, under which the
  waits ran out, was not reproduced on that machine.
  A review of that correction on 2026-11-30 found two things more, each
  measured and mended on 2026-12-01 on a machine with Docker, one host
  file at a time. A grid under an element the page hides loops in a
  browser too, since a browser reads the viewport of a grid drawn nowhere
  as "auto", as jsdom reads every one: against AG Grid's ESM build with
  the page's options, in Playwright 1.63.0, a hidden grid that drew its
  rows once asked for 120 animation frames a second in Chromium and 42 in
  Firefox, none without PinnedRowModule, and none with the theme's rule
  that says that height as 0px (`apps/host/src/grid-theme.ts`), the
  viewport 698px tall with it and without it once shown again. The
  browser gate's Drill down journey (`apps/host/scripts/browser/drilling.mjs`)
  gained the check that a grid drawn in a hidden tab asks for no frame
  once drawn, run alone in Chromium against the built page: 120 frames in
  half a second without the rule, none with it. jsdom has none of AG
  Grid's theme CSS, so no host suite can hold it. And past page 1, AG
  Grid looks a row pinned under the page up by its index alone -- on
  every focus of one, in its `EditService.onCellFocused`, and in its
  moves -- as a row of page 1, whose block the page turn purged:
  ArrowDown onto the new row on page 2 asked the server for page 1, and
  the grid took the answer for its page read again, its line saying rows
  1-50 and Previous rows offered no more, over page 2's rows.
  `grid-new-row.test.tsx`'s case on a later page, on both engines -- the
  arrows, Ctrl and an arrow, Page Up, Page Down and a press on the new row
  asking for no list, and Previous rows then drawing page 1 -- was
  watched failing three ways, each with one rule taken out: with a block
  of a page AG Grid does not show asked of the server
  (`grid-datasource.ts`'s `shows`), ArrowDown asked for page 1; with a
  page AG Grid already holds not asked for again when moved to
  (`use-held-rows.ts`), Previous rows left the line at "Loading rows
  1–50."; and with Page Down left to AG Grid, the keyboard reached no row
  of the page. A second case there, a list that starts again (0108) on
  page 2 after the keyboard was on the new row, was watched failing with
  that rule taken out of the restart, the line left at "Loading rows
  101–150." and page 1 never drawn. `grid-datasource.test.ts` gained the
  datasource's own case, watched failing without `shows`: such a block
  asked the server, said it was loading and aborted the page turn's ask.
  Then `grid-new-row.test.tsx`, `grid-datasource.test.ts`,
  `grid-at-rest.test.tsx`, `grid-theme.test.ts`, `grid-keys.test.tsx`,
  `held-rows.test.tsx`, `workspace.test.tsx`, `delete-rows.test.tsx`,
  `actions.test.tsx`, `filter.test.tsx`, `drill.test.tsx`,
  `grid-editing.test.tsx`, `children.test.tsx` and `plane.test.tsx` ran
  in one sequence, one file at a time, 283 tests passing.

## Context

0179 made the open record's row of the Records grid its form's draft,
edited in its cells and saved when it is left. A new record had no row:
New record and Duplicate record emptied the detail's form, and the
records a person types one after another were each a New record, a form
filled in and a Save, the grid shown again only once the page was read.
Entry of many records is the case a grid is best at, and the one the page
served worst.

AG Grid's infinite row model has no row of its own for a record that is
not listed yet, and inserting one into a page would shift every row under
the keyboard and the pager's count. Pinned rows sit outside the page: the
measurements of 2026-11-28 found them drawn under page 1 and page 2 alike,
reached by the arrows from the page's last row, and given focus and
editors by AG Grid's own calls -- as long as every call says the row is
pinned, since a row's index alone is the page's. They said the arrows
reached the row without a datasource request on page 2 as well; that
holds only while page 1's block is in AG Grid's cache. After a page turn
it is not, and AG Grid's own code looks a pinned row up by its index
alone on every focus of one, which makes that block again and asks for it
(Consequences).

## Decision

Wherever the detail holds a new record -- New record, Duplicate record, or
Tab past the page's last row -- the Records grid draws it as a row pinned
under the page, its cells the create's copy's with their starting
defaults, its first cell saying New record. It is the open record's
draft as 0179's open row is: the same engine, the same editors, the same
save. Tab past its last editable cell creates it, and so does Enter,
whether or not the grid typed in it; created, it keeps its place under the
page, Created and its token, until the page is read again, and Tab opens a
new record under it with the keyboard in its first editable cell, once the
created one is every pane's. A create whose answer was lost holds the row,
as the session holds its Save, and opens no further one. Where the person
may not create, or a together child requires rows of a new record (0155),
there is no new row.

## Consequences

- **Entry row after row.** Tab past a row's last cell goes to the next row
  drawn -- the page's, then each record created under it, then the new
  row -- so a person types records one after another without leaving the
  grid, each created as they leave it, and sees what they made in the
  rows above. The line says Created and the token; the detail shows each
  record as it is created and then the next new one.
- **One draft, one truth, still.** The row is the session's engine, so a
  required field the grid does not show -- hidden in Columns, or a lookup
  the record's form edits -- is named on the line as the record's form's,
  and the form shows it; the create is the form's own, with the outcomes
  every create has. A created row keeps the new row's id in the grid, so
  AG Grid draws it in place with the keyboard where it was.
- **What is heard.** AG Grid's live region says nothing of a pinned row, so
  the row's first cell names it -- New record, or Created and its token --
  and the grid's line says what the row is and what its keys do when the
  person's keyboard comes to it, by an arrow, Home, End, the page keys or
  a press; never when the page put the keyboard there, which would speak
  over what was just created. An editor there is named "Status, new
  record".
- **What it costs.** A row pinned under the page is of no page: it has no
  box and no Delete, `=` keeps no value of it, it is never selected -- AG
  Grid refuses to -- so its bar is drawn by the edit and `aria-selected`
  says nothing of it, and Space on the new row opens nothing, it being
  open, while Enter shows the record as on the open row -- and in Drill
  down a click and Space do too, as every open does there (0090). With more rows
  after the page, its `aria-rowindex` skips one, the infinite model's
  overflow row, and the grid's `aria-rowcount` is -1; nothing mends that
  short of telling AG Grid a last row. The records created stay pinned only
  until the page is read again -- a page turn, a search, a sort, a filter,
  Ask again, the form's Save -- when the list places them by its sort, and
  where the well cannot hold them all above two of the page's rows, the
  oldest leave first. Home, End, Page Up and Page Down on the pinned row go
  to the page's rows, never within the pinned rows: Home and End as AG
  Grid moves them, to the first row's first cell and the last row's last;
  Page Up and Page Down by the page, to its first row and its last in the
  same column, since AG Grid works their target out from the page's row of
  the pinned row's index, which past page 1 is a row of page 1, not drawn.
  Past page 1, AG Grid makes a block of page 1 whenever the keyboard
  reaches a pinned row, its own lookups taking the row's index as the
  page's; the datasource answers it as failed, asking the server nothing
  and telling the grid's line nothing, and a page turn or a restart onto
  page 1 asks for that page again rather than draw the block AG Grid holds.
  That rests on AG Grid 36.2.0's code, read and measured, and on every
  block of the page's own being the page AG Grid shows when it asks. A create
  from the grid sends no rows with it, which is why a together child that
  requires them removes the row; a lost create stops the entry until its
  notice checks it. Firefox and WebKit were not measured before the browser
  gate's first run. Every record grid carries AG Grid's pinned row model,
  whether or not it pins a row, and AG Grid 36.2.0's asks for a read of
  the viewport in the next frame after every drawing of rows. Where that
  height reads as "auto" -- in a browser a grid under an element the page
  hides, in jsdom every grid -- AG Grid reads NaN, a change at every read,
  and draws the rows at every frame for as long as that lasts. So the
  grid's theme carries one rule that is no colour: a viewport under an
  element hidden by its `hidden` attribute is 0px tall
  (`apps/host/src/grid-theme.ts`), which the browser gate's Drill down
  journey holds. A grid hidden any other way would loop again; the page
  hides its grids by that attribute alone, as its sizing takes them
  (`apps/host/src/grid-sizing.ts`'s `hiddenWell`). jsdom has none of AG
  Grid's theme CSS: the host's suites run with that height said as 0px
  for every viewport in their setup (`apps/host/src/test-setup.ts`), a
  correction keyed to AG Grid's own class for the viewport, which
  `apps/host/src/grid-at-rest.test.tsx` fails without, so they cannot see
  a hidden grid loop.
- **What it forecloses.** Several new records at once, each a draft: there
  is one new row, the detail's, as there is one open row.

## Alternatives considered

- **A row inserted into the page**, where the new record would sort. It
  would move every row under it, change the pager's count, and ask the
  datasource for a block that does not exist; the infinite model's rows
  are the server's answer, and a row of the page's own among them would be
  the grid's second truth.
- **The created record moved into the page at once**, its place found by
  reading the page again after each create. Every row would move under
  the keyboard on each Tab, which 0179 refused for a saved row for the
  same reason.
- **A new row always drawn**, whether or not the detail holds a new record.
  It would be a second draft beside the open record's, which 0179's
  one-draft rule forecloses; drawn only for the detail's new record, the
  row and the form stay one.
- **Created rows given their token as their id**, as the measurements
  first suggested. AG Grid drew the row anew in a later frame, and the
  keyboard was lost with the row it was in; keeping the new row's id draws
  it in place.
- **Tab past a new row's last cell ending the edit**, Enter alone creating.
  Entry would stop at each record, the one thing the row is for.
- **A rule of the host's stylesheet for a hidden grid's viewport**, or
  that height set on AG Grid's element by a ResizeObserver while the well
  is hidden, which the same measurement found stopping the loop too. The
  first is a host rule inside the grid, which `grid-theme.test.ts` and the
  browser gate refuse; the second writes a style on AG Grid's element from
  outside its theme, with an observer per grid. A part of the theme is
  AG Grid's own way to add a rule to its grid.
- **PinnedRowModule given to the Records grid alone**, among its own
  modules. The child grids, which pin nothing, would not loop; the Records
  grid would, hidden in Separate views' record view and in Drill down.
- **The page moving the keyboard onto and along a pinned row itself**,
  by AG Grid's `navigateToNextCell`. It kept AG Grid's moves from the
  row's index, but not AG Grid's focus handler, which looks the row up as
  the page's on every focus of a pinned cell, however it came there; the
  datasource's answer covers every way, and the page takes only Page Up
  and Page Down, whose target AG Grid works out wrong.
