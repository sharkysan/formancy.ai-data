# 0201 — AG Grid 37 draws the host page's grids, and the page says itself what a row's keys do

- **Status:** accepted; amends [0047](0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md): the grids are AG Grid Community 37.0.0's, whose focused cell is outlined in forced colours, and what the page does with a row is said in a live region of the page's own, `LocaleModule` with it gone; amends [0132](0132-each-column-header-filters-its-column.md): the filter under a header's box is one of AG Grid's filter handlers' kind (`NO_FILTER`), where `NeverFilter` was a class of the kind AG Grid now deprecates; amends [0166](0166-a-person-chooses-a-pages-records-by-a-column-of-boxes-and-runs-an-action-over-them-from-a-bar-above-the-grid.md) and [0179](0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md): what Space does on a row's box and its Delete, and that F2 edits a cell, are said by that region; amends [0180](0180-a-new-record-is-a-row-pinned-under-the-page-and-tab-past-its-last-cell-creates-it-and-opens-the-next.md): the theme's rule that says a hidden grid's height as 0px, and the suites' correction that said every grid's, are gone; amended by [0205](0205-a-column-is-filtered-from-a-funnel-in-its-header-and-the-typed-line-is-behind-as-text.md): the boxes under the headers are gone, and `NO_FILTER`, `enableFilterHandlers` and `CustomFilterModule` with them
- **Date:** 2026-12-23
- **Deciders:** Daniel Bacher
- **Verified by:**
  - `apps/host/src/row-voice.test.tsx`, AG Grid as the page configures it
    over three fake rows, without a server: only the words of the cell the
    keyboard rests on are said; the same words said of the next row are a
    new element; a row whose record opens under the keyboard is said
    again as the open one, and not once the keyboard has left the grid;
    a row that cannot be opened, and one pinned under the page, say
    nothing and leave no words of the row before; and the region with
    nothing to say is nothing in the tree. Watched failing on
    2026-12-23 with each rule taken out: each cell said as it came, the
    element kept, the selection unheard, the keyboard's place not asked,
    and every row and every pinned row said.
  - `pnpm test:pictures`: what is read of the page in the README's and
    the guide's pictures is what was read with AG Grid saying the words,
    each in its place. It failed in CI on 2026-12-23 with the region a
    paragraph, empty beside every grid at rest, and again with it after
    the grid.
  - `apps/host/src/choose-column.test.tsx` and `cell-editors.test.tsx`:
    the words of a box, a Delete and a cell F2 edits, which failed on
    37.0.0 with AG Grid saying nothing, and a row being edited saying
    nothing (watched failing with it said); and AG Grid's own live region
    empty beside the page's (watched failing with AG Grid's click
    selection on). `drill.test.tsx` holds Drill down's words on both
    engines against the real server.
  - `apps/host/src/header-filter.test.tsx`: the boxes drawn with nothing
    for AG Grid to warn of (watched failing without
    `enableFilterHandlers`: "warning #343" and "warning #344").
  - `apps/host/src/grid-at-rest.test.tsx`, without the correction its
    setup made; and in Chromium, Firefox and WebKit the host's browser
    gate, whose Drill down journey counts the frames a grid drawn in a
    hidden tab asks for (`apps/host/scripts/browser/drilling.mjs`),
    without the theme's rule.
  - The host's browser gate again: the focused cell's teal border at 3:1
    or more, read where 37 draws it, on the cell's `::before`; the headers'
    text at 4.5:1 or more in "A view shown", which failed in CI on
    2026-12-23 at 4.05:1 on the index of a sort by two columns; and nothing
    past the window's edge at any width, which failed with the region's
    words in a `<span>`.
  - `apps/host/src/grid-pin.test.ts`, both packages at one release;
    `scripts/browsers.test.mjs`, the browser facts read at that release;
    `scripts/dependabot.test.mjs`, both packages in one group.
  - `apps/host/src/grid-new-row.test.tsx`, on both engines: past page 1,
    the keyboard on a pinned row asks for no list, which is the workaround
    below that stays.

## Context

AG Grid 37.0.0 came out in December 2026, and Dependabot offered
`ag-grid-community` alone, a pull request `grid-pin.test.ts` refuses: the
React wrapper is built for one release of the grid.

Its upgrade guide was read against what the page uses, and its code
against each place here that rests on 36.2.0's. Most of what changed is
in parts the page does not register. Four things are not:

- **AG Grid's live region says what Space does only where Space selects a
  row by AG Grid's own hand.** `getAnnouncedSpaceKeyAction` asks
  `enableClickSelection`, which the page has off, since the page decides
  which row is open (0047). The page had put its own words into that
  region through `getLocaleText` -- "Space opens this record. Enter opens
  it and moves to it." -- so on 37 a screen reader user would hear
  nothing of what a row does, nor that F2 edits a cell, and nothing would
  have looked different. Two suites failed on it.
- **A custom filter or floating filter without `enableFilterHandlers` is
  deprecated**, and each writes a warning to the person's console.
- **A viewport drawn nowhere is read as 0 tall**, where 36.2.0 read NaN
  and drew a hidden grid's rows at every frame (0180).
- **The index of a sort by more than one column is fainter** than its
  header: 70% of the header's colour, 4.05:1 on the room's.

## Decision

**Both packages are pinned to 37.0.0, and Dependabot offers them
together**: a group of their own in `.github/dependabot.yml`, as Angular's
packages have one, major releases among them.

**What a row's keys do is said by the page**, in a polite live region
beside each record grid (`apps/host/src/row-voice.tsx`). The words are
0047's, 0090's, 0166's and 0179's, unchanged, and so is when they are
said: as the keyboard reaches a cell, and again as the row's record opens
or closes under it; nothing of a row that cannot be opened, of one being
edited, or of one pinned under the page, which the grid's line says
(0180). They are said once the keyboard has rested for 200 milliseconds,
the pause AG Grid's own announcer takes, and each time in a new element,
so the same sentence of the next row is heard. Where there is nothing to
say the region is emptied, which AG Grid's was not. `grid-keys.ts` decides
the words, and `getLocaleText` and `LocaleModule` go.

**The header's boxes are drawn by the filter handlers' API.** With the
infinite row model a column needs no logic of its own there: the server
lists what the filter holds. The boxes themselves are as they were.

**The index of a sort is in the header's own colour**, by the theme's new
parameter for it (`apps/host/src/grid-theme.ts`).

**0180's two corrections of a hidden grid's height go**, the theme's rule
and the suites'. Two workarounds of AG Grid's code stay, read again at
37.0.0 and found unchanged: a block is asked of the datasource a task
after it is made (`InfiniteBlock.loadFromDatasource`), and a pinned row is
looked up by its index alone as a row of the page (`_getRowCtrl`), which
past page 1 makes a block of page 1. So does the suites' one-pixel box for
a cell under a popup editor
([0181](0181-a-lookup-is-edited-in-its-cell-by-a-combobox-over-the-forms-lookup-source.md)).

## Consequences

**What it buys.** The page's words no longer hang on whether AG Grid
thinks a key is its own; a hidden grid rests whatever hides it, and the
suites run AG Grid's height as jsdom gives it; and under forced colours the
focused cell has an outline, by AG Grid's own rule for it, read and not
measured.

**What it costs.**
- The workspace's chunk is larger: 1,697 kB minified and 494 kB gzipped
  with 37.0.0, against 1,524 kB and 441 kB for the same source built with
  36.2.0, on 2026-12-23. It is loaded after sign-in, as before.
- The words are said by a region of the page's own, which stands before
  the grid as AG Grid's did, and were not listened to with a screen reader.
- A row's hover, its tint and its rule now reach the well's edge past the
  last column, which is AG Grid's and not the page's choice.
- React 16 and TypeScript before 5.9.3 are out of the grid's range, which
  the page was not in.

**What it forecloses.** Turning AG Grid's click selection on: both regions
would then speak of a row, and `choose-column.test.tsx` fails.

## Alternatives considered

- **AG Grid's click selection turned on**, so that its region speaks
  again. A click would then select a row before the page has decided to
  open it -- unsaved work may keep the open one -- and a click on the open
  row would deselect it. The selection would say something else than the
  detail shows.
- **The words written into AG Grid's own region.** It is AG Grid's
  element, found by a class of AG Grid's, and AG Grid empties it before
  each thing it says.
- **The words as each cell's description.** Read with every cell on every
  move, in the middle of the value, where a polite region waits until the
  value has been said.
- **`enableFilterHandlers: false`**, which keeps the old kind of filter and
  lowers the warning to a development one. It is the kind the next
  releases remove.
- **Staying on 36.2.0.** A filter in each column's header is next on this
  page, written against the header's API; written on 36 it would be read
  again on 37.
