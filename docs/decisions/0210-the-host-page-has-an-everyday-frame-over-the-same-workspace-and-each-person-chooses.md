# 0210 — The host page has an everyday frame over the same workspace, and each person chooses

- **Status:** accepted; extends [0047](0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md): the workspace has a second frame, the everyday page, and the one it had is the classic page; amends [0145](0145-the-layout-is-the-persons.md): a layout nobody chose is Side by side on the everyday page, and changes with the page; amends [0209](0209-a-person-chooses-how-close-together-the-host-page-draws-its-records.md): on the everyday page Density is in Display, not at the foot of Forms; extended by [0213](0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md): a step stands beside a record's state on both pages; amended by [0217](0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md): a save can be taken back, on both pages; amended by [0235](0235-the-everyday-list-has-the-windows-width-until-a-record-is-open-and-a-record-can-be-closed.md): side by side, the record's lane is there only for a record, which can be closed; amended by [0238](0238-on-a-phone-the-everyday-page-gives-the-window-to-the-list-and-its-pages-are-in-sight.md): on a phone the bar is two rows, and the page's own name is heard and not seen
- **Date:** 2026-12-24
- **Deciders:** Daniel Bacher
- **Verified by:**
  - `apps/host/src/everyday.test.tsx`, against the real server on both
    engines: the page changed and changed back under a record half typed is
    the same grid and the same form with what was typed in it, and sends no
    request; a host application gets the classic page until it says
    otherwise or the person chooses; a layout nobody chose changes with the
    page and a chosen one does not; the bar's search narrows the list and
    its foot says so; and axe and a name on every control in each state of
    the frame.
  - `apps/host/src/display.test.tsx`: the page kept for the viewer, and
    Display's keyboard -- taken, round, and given back by Escape, Close and
    Done, left where it pressed by a press outside.
  - The browser gate's `apps/host/scripts/browser/everyday.mjs`, in
    Chromium, Firefox and WebKit at every width: the bar over the list and
    the record both, the first record within 100 pixels of the window's top
    beside the sidebar, the window not scrolling there, the list within
    seven presses of Tab from main, Display inside the window with its
    columns open, and each state measured as every state is.

## Context

The host page put everything it can do in sight: five rows of tools over
the list, each in a panel, and a header over those. It was built a feature
at a time and each has its place, which is right for learning the page and
for showing it. The person it is for opens it in the morning and works
through a list until evening. They said it looked very large, and that they
wanted a version one would like to use every day.

Rows closer together
([0209](0209-a-person-chooses-how-close-together-the-host-page-draws-its-records.md))
moved the first record from 455 pixels below the window's top to 394. The
rest was the page's shape.

## Decision

**A second frame, the everyday page**, over the same workspace. One bar
holds the form's title, its views, Search, As text, Display and New record.
Under it the list and the record stand side by side and fill the window,
each scrolling by itself. The list's foot holds its line, Previous and Next
rows, Download and Import CSV, and, once records are chosen, what may be done
with them. The conditions a list is filtered by have a row only while there
are any. Nothing is a panel: a rule stands where two parts meet.

**A frame, not a second page.** The grid, the record, its forms, the
session, the filter, the views and the guard are the classic page's, the same
components in the same place of the same tree. The list's state is held apart
from what draws it (`apps/host/src/use-records.ts`); a frame decides only
where a control stands. So what saving, leaving, choosing or editing does
cannot differ between the two, and changing the page keeps the page of rows,
the scroll, an edit, the records chosen and everything typed, and asks the
server for nothing.

**Display** gathers how the page is drawn, from three places on the classic
page: Density, Layout, the grid's Columns and its tree, and which page it is.
Each choice is drawn as it is made. It is a dialog that behaves as a column's
filter does, by one piece of code (`use-over.ts`).

**Each person chooses, and the deployment says what they start with.** The
classic page is what a host application gets until it says otherwise, so an
upgrade moves nobody; the live demo starts on the everyday one. A choice is
kept in the browser, as the layout and the density are, and never sent.

**Side by side is the everyday page's own layout**, as Stacked is the
classic one's, for whoever has chosen none. All four are there in both.

**Violet is filled only for what a person has to do.** On the everyday page
New record is an outline and the view shown is underlined, so Save is what
stands out.

**In a narrow window Forms is folded away** once a form is open, behind Show
the forms.

## Consequences

**What it buys.** Measured on 2026-12-24 in Chromium over rows from memory, at
compact: at 1440 by 900 the first record begins 90 pixels from the top where
the classic page has 394, and 23 rows are whole in sight where it has 15; at
390 by 900 it begins at 299 where the classic page has 868 and shows none.

**What it costs.**
- Two frames to keep: a control added to the list is placed twice, and every
  state of the everyday one is measured in every browser, which the gate's
  time pays.
- The record's form is as large as before and on white paper, its theme's.
- What a hint said in sight on the classic page -- what Search looks in, how
  a column is filtered -- is heard on the everyday one and not seen.
- The form's id and what a person may do with it, the classic header's tags,
  are not shown.
- A move of a record's state, and an action, are where they were: in the form
  and in the record's header. No step stands beside the state yet, and
  nothing done can be undone: an action asks first
  ([0162](0162-the-host-page-runs-an-action-from-the-open-records-header-after-its-dialog-and-a-confirmation-in-place-and-reads-the-record-again.md)), a
  save does not.
- The list and the record share the bar's lines through CSS subgrid, which
  the gate's three browsers have; one without it was not tried.

**What it forecloses.** A control that works on one page only.

## Alternatives considered

- **The classic page made smaller.** It was tried first (0209) and is kept;
  it moves every row up a little and leaves five rows of tools.
- **A page of its own**, with its own list and record. It would be free to
  differ, and it would: in what a save says, in what leaving asks, one bug at
  a time.
- **The everyday page alone.** The classic one shows what the product does to
  somebody who has never seen it, and people know it. Whether it stays is
  decided once the other has been used.
- **The everyday page as every deployment's start.** A host application's
  people would find another page after an upgrade that promised fixes.
- **A menu for Download and Import CSV.** Each says how it went on a line
  beside it, which a closed menu would hide.
