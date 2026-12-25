# 0216 — In Separate views a press on a row shows its record

- **Status:** accepted; amends [0047](0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md): a click on a row opened its record and left the page on the records in every layout, and in Separate views it now shows the record as Enter does; narrows [0179](0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md): there a double click edits no cell, and F2 does
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:**
  - `apps/host/src/workspace.test.tsx`, "opens the record view in Separate
    views, and Back returns to the row or says it is not on this page": a
    double press on a row shows its record and edits nothing. It needs both
    databases, and CI is its first run.
  - `apps/host/src/header-filter.test.tsx`, "opens its panel under a finger,
    and sorts nothing", and `apps/host/src/grid-presses.test.tsx`, "opens the
    record and leaves the list where it is", on the real grid over rows from
    memory (both watched failing before the change).
  - The host gate's pass under a finger, `apps/host/scripts/browser/touch.mjs`,
    in a page that has touch, 390 by 844 pixels: a funnel opens its filter and
    sorts nothing, a row shows its record with the keyboard on its heading, the
    records are a press away, and Space leaves the list in place.

## Context

A phone opens the host page in Separate views, the records and the record in
one place, one at a time
([0145](0145-the-layout-is-the-persons.md)). A press on a row opened its record
behind the records, as a click does where both are on the screen: the row was
marked, and nothing else happened. Enter went to the record, and a phone has no
Enter. On the live demo, on 2026-12-25, a person asked to look up an order on a
phone did not get to see one until they had changed the layout.

Every pass of the host's gate presses with a mouse, and its walk of Separate
views used Enter. So did the suite's.

Found with it, on the same page:

- **A funnel sorted under a finger**, and never opened its filter. AG Grid sorts
  a header from its touch events and prevents the click that follows them, so
  the button inside the header was never pressed.
- **Space scrolled the list by a page** as it opened a row, and the row left the
  screen. The page did prevent the key, but AG Grid tells it of one a moment
  after it was pressed, when the browser has scrolled.

## Decision

**In Separate views a press on a row shows its record**, by a finger or a mouse,
from the grid, the tree and the new record's row alike, with the keyboard on the
record's heading. Back to the records is there, as after Enter. Space still
opens a row and stays, for somebody who reads down a list by the keyboard, and
is said so.

**A double click edits no cell there.** The first click shows the record; whether
the second still found the list would be up to how fast the server answered. F2
edits a cell in Separate views as before. The second press of a double press does
nothing in the record's view (`apps/host/src/second-press.ts`, 0213).

**The funnel hears its own touch**, before the header, and keeps it from the grid.

**Space is prevented while it is pressed**, in the one callback of AG Grid's that
runs then. A row's Delete and its box keep theirs.

**The gate has a pass under a finger**, and the passes at a window of their own
are in one file, `apps/host/scripts/browser/own-passes.mjs`.

## Alternatives

- **Only under a finger.** The same layout would answer a press in two ways, and
  on the everyday page a mouse had no way to the record either but Enter.
- **Side by side on a phone, or Drill down by default.** Side by side does not
  fit, and Drill down puts a trail over a page whose person wants one order.
- **A Show record button that comes with the marked row.** One press more for the
  one thing a press on a row can mean there.

## Consequences

What it costs:

- **In Separate views a mouse cannot open a row and stay in the list**, nor edit a
  cell by a double click. Side by side and Stacked are for that, and Space and F2
  do both.
- The gate's page has touch and is no phone: what a real one's browser does with a
  long press or its own zoom is seen by no gate.
