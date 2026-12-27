# 0205 — A column is filtered from a funnel in its header, and the typed line is behind As text

- **Status:** accepted; supersedes [0132](0132-each-column-header-filters-its-column.md) on the host page: a filterable column's header has a funnel that opens a panel fitted to the column, and the row of boxes under the headers is gone; amends [0131](0131-a-person-types-a-grids-filter-as-a-line-and-sees-each-condition-as-a-chip.md): the filter line is shown by As text or `/`, not always; amends [0133](0133-a-cell-filters-by-its-value.md): the hint that names `=` on a cell names the funnel and its key too, and describes the grid; amends [0135](0135-a-lookup-field-filters-by-the-record-it-refers-to.md): a lookup's record is searched for and picked in its column's panel, and applied by the Enter or Done after; amends [0201](0201-ag-grid-37-draws-the-host-pages-grids-and-the-page-says-itself-what-a-rows-keys-do.md): with no box for AG Grid to draw, the grid has no filter of AG Grid's, no `enableFilterHandlers` and no `CustomFilterModule`; amended by [0208](0208-a-columns-panel-ticks-several-of-its-values.md): the panel of a column whose values are listed ticks several of them, and a lookup's takes several records; amended by [0216](0216-in-separate-views-a-press-on-a-row-shows-its-record.md): a funnel opens its panel under a finger, where it sorted the column; amended by [0238](0238-on-a-phone-the-everyday-page-gives-the-window-to-the-list-and-its-pages-are-in-sight.md): on a phone the everyday page shows the line from Display
- **Date:** 2026-12-23
- **Deciders:** Daniel Bacher
- **Verified by:**
  - `apps/host/src/filter-draft.test.ts`: every condition a panel can say
    comes back from its controls as it was, one it cannot -- a bound that
    leaves out its own value, a number or a text exactly, a value no choice
    names -- is kept until the first edit, and what is typed is refused as
    the filter line refuses it, naming the box. Watched failing with eight
    faults, one at a time: such a bound read into its box, a kept condition
    lost or left after an edit, a text sent unquoted, among them.
  - `apps/host/src/filter-panel.test.tsx`, the panel without a grid: Enter
    and Done apply once and only a change; Escape, Close and a press
    outside apply nothing; Tab stays inside; an input method keeps its
    Enter and Escape; a refusal is on its box, which has the keyboard; a
    filter changed elsewhere is followed until the panel is typed in; a
    lookup's search, its abandoned searches and its twins; and every kind
    of column at axe's WCAG 2.2 AA. Watched failing with fourteen faults.
  - `apps/host/src/header-filter.test.tsx`, on the page's own record grid
    over rows from memory: a funnel in each header the filter offers and no
    other, the header still named for its column; a press on it never
    sorts; Alt+Down opens the panel, and closing it gives the keyboard back
    to the header; one panel at a time, gone with its column. Watched
    failing with five faults, a funnel that sorts among them.
  - `apps/host/src/grid-filter.test.tsx`: the line behind As text, shown by
    `/` with the keyboard on it, its typing kept while it is closed.
  - On both engines against the real server: `filter.test.tsx`,
    `filter-line.test.tsx` and `lookup-filter.test.tsx` -- a panel's
    condition in the list's body, the line and the chips saying it, a
    check-listed column's own values, a lookup's record by its token.
  - The browser gate's `apps/host/scripts/browser/filtering.mjs`, in
    Chromium, Firefox and WebKit at every width: Alt+Down, a panel inside
    the window with nothing over it, a day set in the browser's own
    control, a lookup's records inside the panel.

## Context

The host page had three ways to say one filter in sight at once: the line
(0131), a box under each header that took the line's words without the
name (0132), and the chips. The two that set a condition were both a
syntax. A person who wanted the placed orders met `status = placed`, a
hint about joining conditions, and a row of empty boxes that did not say
what goes in them; "over 1000" was `> 1000`, a day was `2026-10-01` typed
out, and a box applied what was in it by being left.

People who work in lists know another way: a funnel in the column's
header, and under it the values, a from and a to, or a search. The person
this page is for is not the one who writes `amount >= 1000`, though that
one is on the page too and should lose nothing.

## Decision

**A column the filter offers has a funnel in its header**
(`apps/host/src/header-cell.tsx`), beside its name and its sort. Pressed,
or by Alt+Down on the header, it opens a panel under the header
(`filter-panel.tsx`), whose controls fit the column (`filter-values.tsx`):

| The column | Its panel |
| --- | --- |
| text | Contains |
| integer, decimal | From and To |
| date, timestamp | From and To, in the browser's date control; a timestamp's are whole days, and say on whose clock |
| state, enum, check-listed, boolean | one of its values, or any |
| uuid | Is |
| lookup | a search for its record |
| any of them that holds NULLs | also Empty and Not empty |

An enum's and a check's values are the ones the form's own select offers,
and the filter line completes them too.

**Only Done, Enter and Clear change the filter.** Escape, Close and a press
outside give up what was typed. The keyboard goes back to the header, but
after a press outside, which leaves it where it pressed. A panel is no
modal: the grid behind it can be seen and pressed.

**What a panel cannot say, it says and keeps.** A bound that leaves out its
own value (0130), a number or a text exactly, set by the line, a view or
`=`: the panel shows it in the chip's words, and Done leaves it as it is.
The first edit puts the person's own in its place.

**The line is behind As text**, a button beside the hint, closed until it
is asked for. `/` opens it and goes there. It says everything it said, and
it alone filters by a hidden column or through a lookup
([0139](0139-a-lookups-shown-columns-filter-its-records.md)). The chips
stay as they were.

**The header is AG Grid's and its inside the page's.** The funnel is an
`innerHeaderComponent`, so AG Grid keeps the sort, the edge and the keys;
the panel is the page's own, drawn over the page. The header is named for
its column alone, on the element AG Grid hands over for that, since with
the button in it its name was "Amount Filter Amount".

## Consequences

**What it buys.** A condition is chosen where its column is, in controls a
person has met before, with a date picker and a phone's number keys, which
went with the Build a condition panel (0134). Nothing is applied by
leaving a box. The grid gains the forty pixels its row of boxes took.

**What it costs.**
- A condition is a press further than typing into a box that was already
  there, and its value is not in sight in the column: the funnel is
  filled, and the chip says it.
- One value of a column's list at a time; several are typed nowhere yet.
- A bound that leaves out its own value, and a number or a text exactly,
  need the line or `=`.
- The funnel is 28 pixels in every filterable column's least width.
- The page draws inside AG Grid's header, and takes Alt+Down from it: an AG
  Grid upgrade is to be read for both.
- The studio's Browse keeps its boxes and its line in sight (0147).

**What it forecloses.** Alt+Down for a menu of the column's own, which
would have to hold the filter.

## Alternatives considered

- **AG Grid's own filter button and popup**, holding the page's panel.
  Its popup is drawn in the grid's well, which a short grid makes a few
  rows tall and where no rule of the page's stylesheet reaches; its words
  and its keys are AG Grid's.
- **One bar for everything**, as mail has: a single field that suggests a
  column, then a condition. It is the line with better completion, and
  still a thing to learn to type into.
- **A filter panel of rows**, a column, a condition and a value each: what
  0134 retired for asking three choices where the column is one press.
- **A box applied as it is typed**, as Search is (0199). A range is half
  typed after its first digit, and each half would list the records again.
- **The line kept in sight.** It is the first thing a newcomer sees and
  the last they need.
