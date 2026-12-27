# 0235 — The everyday list has the window's width until a record is open, and a record can be closed

- **Status:** accepted; amends [0210](0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md): side by side, the record's lane is there only for a record; amends [0217](0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md): under the list of the everyday page the last save's line has its height from the first save on; amended by [0239](0239-the-everyday-page-says-each-thing-once-a-record-by-its-tab-and-a-form-by-its-title.md): Close is the last on the row of the record's tabs
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/host/src/leave.test.ts`: Close drops what New record drops, and the
  notice says so. Over both engines, whose first run was CI's:
  `apps/host/src/everyday.test.tsx`: a record is closed, what was typed asked about first,
  and the keyboard back on its row. In each browser: `apps/host/scripts/browser/everyday.mjs`:
  the list is as wide as the bar with no record open and narrower beside one, and the row
  pressed has not moved. That the second press of a double press on Close does nothing is
  `second-press.ts`'s rule, and that Close asks for it is held by review.

## Context

The everyday page is drawn for a record beside its list, and drew the record's lane with no
record in it: "No record open", in a dashed frame, on nearly half of the page. Beside it the list
of orders was cut off in the middle of its amounts. Once a record was open nothing closed it.
And over the list's foot a blank row was kept for the line that says what was saved last, so
that the list seemed to end above it: 21 rows, and "Rows 1–34".

## Decision

**With no record open, the list has both lanes.** A record opened takes its lane, and the row
that was pressed stays where it is, because a column is as wide as what is in it and never as
the window.

**Close, a cross in the corner of the record's lane, gives the width back.** It is one more way
out of a record, so it asks about what was typed as New record does. The keyboard goes back
to the cell the record was opened from. It takes the place of _Go to its row_ there.

**The record's lane is still in the tree while it is not seen**: its line speaks where the
server refuses a record, and the lane is seen again with it.

**The last save's line has its height from the first save on**, and not before.

## Consequences

**What it costs.**

- "Space opens a row. Enter opens it and moves here." is no longer read before a record is
  open. It stands on the classic page and in the guide.
- _For the demo_, which holds Record token, is there once a record is open or New record is
  pressed.
- The first save of a form shortens the list by one row, at its foot.
- The list is wide and then narrow: columns at its right edge go out of sight as a record
  opens, and come back.

## Alternatives considered

- **The lane kept, and narrower when empty.** It would say nothing in less room.
- **The record over the list, as a drawer.** It hides the rows next to the one pressed, which
  are what a person goes on to.
- **Esc closes the record.** Esc is the grid's, the open list's and the question's already,
  and a record half typed would be asked about by accident.
