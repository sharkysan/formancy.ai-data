# 0208 — A column's panel ticks several of its values

- **Status:** accepted; amends [0205](0205-a-column-is-filtered-from-a-funnel-in-its-header-and-the-typed-line-is-behind-as-text.md): a state's, an enum's and a check-listed column's panel ticks several values, where it chose one; amends [0135](0135-a-lookup-field-filters-by-the-record-it-refers-to.md): a lookup's panel takes several records; extends [0206](0206-a-filters-condition-may-hold-several-values-of-a-field.md): the condition of several values has a control
- **Date:** 2026-12-24
- **Deciders:** Daniel Bacher
- **Verified by:**
  - `apps/host/src/filter-draft.test.ts`: several values and several records
    come back from the panel as they were; nothing ticked is no condition,
    one is `equals`, more are any-of in the list's order; a value the list
    does not name, several numbers and a yes or no asked both ways are kept
    untouched; a record typed by its whole label joins those ticked, once.
    Watched failing with eight faults, one at a time.
  - `apps/host/src/filter-panel.test.tsx`, the panel without a grid: ticks
    applied by Done alone, and nothing where the same values are ticked;
    ticks and Empty put each other out; all and none from five values on;
    records gathered under the search, one unticked still there, none
    offered twice, only those the condition names heard of; one record in
    another's place where the lookup takes no more; the keyboard on the
    value ticked; every kind at axe's WCAG 2.2 AA. Watched failing with
    thirteen faults.
  - On both engines against the real server: `filter-line.test.tsx`, two
    values ticked are one condition of the list's body and one chip, and
    one left is its own; `lookup-filter.test.tsx`, a record found, taken
    and applied, and ticked when the panel opens again.
  - The browser gate's `apps/host/scripts/browser/filtering.mjs`, in
    Chromium, Firefox and WebKit at every width: Alt+Down, Space, Tab and
    Space tick two values, the panel inside the window with nothing over
    it, and Escape leaves the filter as it was.

## Context

A condition may hold several values since 0206, and the filter line writes
it: `status = placed or shipped`. The panel under a column's header, which
is where most people filter (0205), still chose one value by a radio, and
showed two set by the line as a condition it could not say. The person who
wants the open orders is the one the panel was made for, and had to learn
the line to ask for them.

## Decision

**A column whose values are listed has a box to tick for each**
(`Ticks`, `apps/host/src/filter-values.tsx`): a state's, an enum's, a
check's list. Several are one condition, any-of; one is `equals`, the same
condition `=` on a cell sets; none is no condition, so there is no "Any"
among them. They are sent in the list's order, whichever was ticked first.

**A yes or no keeps its radios.** It offers no any-of (0206): both of its
values are every row that has one.

**A lookup's records gather under its search.** The box finds a record, and
one taken stands ticked under it while the box is empty for the next. One
unticked stays until the panel closes, so a slip is a press to put right
and not a search again. What is ticked is not offered twice. The page hears
of each picked record the condition names, so its chip says labels.

**From five values on, one press selects all, or none**: "all but one" is
then two presses. A shorter list is ticked as fast.

**Whether the column has a value is asked apart**, under "Or only whether
it has a value", as in every other panel. It and the ticks put each other
out, since a field takes one condition (0206).

**A condition that names what the list does not is still kept and said**
(0205): a state no longer among the labels, several numbers. And a Done
that leaves the same values ticked asks the server for nothing, in
whatever order the line had them.

## Consequences

**What it buys.** The open orders are a press on the funnel, two ticks and
Done, or Space, Tab, Space and Enter. Two or three customers are one list.

**What it costs.**
- One value is a tick and Done as before, but changing it is an untick and
  a tick, where a radio was one press.
- All ticked is not the same as no filter: it leaves out the rows with no
  value, and any whose value the list does not name. The panel does not say
  so; its chip names every value.
- "One of these, or empty" still cannot be asked, and the panel's two
  groups say one or the other.
- A long list of values makes a tall panel, which scrolls; it has no search
  of its own.

**What it forecloses.** Nothing: the line and `=` on a cell set what they
did.

## Alternatives considered

**Keep the radios and add "Several…"**, which turns them into boxes. Two
controls for one question, and the first thing a person does with a list
of values in a spreadsheet is tick two.

**Apply each tick at once.** One press fewer, and a list request for each:
three ticks would list twice what nobody asked for, and the rows would move
under the panel. Done is one request.

**Make all ticked mean no filter**, as spreadsheets do. There the boxes are
the values the column holds, "(Blanks)" among them; here they are the
values the form offers, and dropping the condition would add rows no box
stands for.
