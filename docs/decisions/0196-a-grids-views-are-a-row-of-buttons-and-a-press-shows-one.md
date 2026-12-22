# 0196 — A grid's views are a row of buttons, and a press shows one

- **Status:** accepted; amends [0105](0105-a-forms-list-offers-views-its-administrator-named.md): the host's View select and Show view are a row of buttons, a toolbar named Views, whose arrow keys send nothing and whose press on a view not shown asks the one first page Show view asked; amends [0106](0106-a-hosts-grid-keeps-its-columns-sort-and-view-in-the-viewers-browser.md): Columns stands between the row of views, one Tab stop on the view shown, and Filter, where it stood between Show view and Filter; amends [0126](0126-a-person-keeps-their-own-list-views-on-the-server-for-themselves-alone.md): a person's own views are buttons of the row, each named "Your view" and its name, Save your view is Save as view, and a save or a remove leaves the keyboard on the button pressed then, or on the name box where no row is left
- **Date:** 2026-12-22
- **Deciders:** Daniel Bacher
- **Verified by:** the host's six files below, run on 2026-12-22 against
  the select and Show view: 51 of their 90 cases failed, those against the
  real server on both engines alike, at their first read of the row, no
  toolbar named Views, at their press on Save as view, which the select
  called Save your view, or where the keyboard stood, on the select.
  Against the row all of them pass in CI. Three pass against the select
  too, by design, since they hold what a form without views drew under
  both: "has no row of views", "draws nothing where there is nothing to
  pick or keep" and `columns-panel`'s "still offers Columns". The rest of
  what passed there is what the change leaves as it was. The browser
  gate's checks pass in CI too, but what each fails on against the select
  was read from the code, not watched.
  - `apps/host/src/view-picker.test.tsx`, on both engines against the
    real server:
    - the grid opens on the default view in one first page, the row
      offering "All records" and each view, the default pressed, and Tab
      from Search reaches the button pressed, then Columns, then Filter;
    - the row is one Tab stop: Tab from Search lands on the button
      pressed, Tab leaves the row for Columns from the button pressed and
      from "All records", reached by Home, and Shift+Tab from Columns comes
      back to the button pressed, not to the one the keyboard was last on;
    - the Left and Right arrows, Home and End move along the row, wrapping
      at its ends, and ask nothing; Space on a view then asks one first page
      in its filter and its sort; a press on the button already pressed asks
      nothing;
    - Enter on a view: one first page, its conditions in the chips, its
      order on the headers, the keyboard on its button and nothing in the
      address;
    - a condition applied over a view presses "Your own filter and sort"
      at once, Tab from Search landing there; arrows off it and back, and
      Enter on it, ask nothing; the view's own condition put back presses
      the view again;
    - a filter of the person's own saved by Save as view, pressed as "Your
      view" and its name with the keyboard on it, offered when the form is
      opened again in a browser that kept nothing, and removed, the
      keyboard then on "Your own filter and sort";
    - All records, a default naming a field the person may not read, a
      file of the view's records, a child section's views, and a view
      saved in one grid of a form offered in its other grids;
    - "has no row of views", where the form offers none and the person
      keeps none: the guard that no empty toolbar is drawn.
  - `apps/host/src/view-save.test.tsx`, without a server: Save as view,
    the row then pressing the view saved and the keyboard on its button; a
    refusal keeping the name and the keyboard where they were; one save
    sent while one is on its way; a remove where the form offers no views
    taking the keyboard to the name box, and where it offers some, to "Your
    own filter and sort"; a view of the person's own pressed as the form's
    are; and nothing drawn where there is nothing to pick or keep.
  - `remembered.test.tsx`, `columns-panel.test.tsx`,
    `filter-line.test.tsx` and `plane.test.tsx` in `apps/host/src`, each
    pressing a button of the row, or Save as view, where it chose in the
    select and pressed Show view or Save your view.
  - The browser gate's `apps/host/scripts/browser/viewing.mjs`, in
    Chromium, Firefox and WebKit at every width the gate measures: Tab from
    Search reaches the view pressed, then Columns, then Filter; "the arrows
    along the views" send nothing, change nothing and leave the keyboard on
    the last view; "a view shown" is one first page, its button pressed
    and the keyboard staying on it; "a sort of your own" is pressed, Tab
    from Search reaches it, and arrows off it and back, and Enter on it,
    send nothing; "a view of your own saved" and "removed" leave the
    keyboard on the button pressed then; "the views wrap at 320 pixels,
    nothing past either edge", made at the gate's 320-pixel width with four
    buttons in the row; and "all records: its button pressed". The gate's
    `measured` runs axe's colour-contrast and target-size rules in each of
    those states, over the row's buttons and the pressed one's violet fill.

## Context

A form's list views were a native select labelled View, and Show view
after it, before a grid's filter
([0105](0105-a-forms-list-offers-views-its-administrator-named.md)); a
person's own were options of the same select under "Your views", with
"Name of your view" and Save your view, or Remove your view, beside it
([0126](0126-a-person-keeps-their-own-list-views-on-the-server-for-themselves-alone.md)).

Show view was there for one reason. A browser may change a closed
select's value with each arrow key and fire `change` each time, so a
select applied on change would send a request per step and throw the
person's own conditions away on the way past (0105). The select therefore
held a draft, and only Show view applied it. That kept one first page per
choice, and it cost the rest:

- **The views were hidden.** A person saw the one shown, and found the
  others only by opening the select.
- **A choice was two presses and two Tab stops**, View and Show view, for
  one intent, and a person who chose in the select and moved on left it
  naming a view the grid did not list.

A button per view shows them all and makes a choice one press. What it
must not do is what 0105 refused: send a request for a key that only
moves.

## Decision

**A grid's views are one row of buttons**
(`apps/host/src/view-picker.tsx`): a `toolbar` named Views, before the
filter in the Records panel and in each child section, drawn where the
server offers views or the person keeps some, and not at all otherwise.
In order:

- "All records";
- the views the server offered this person, in its order;
- the person's own, in theirs, each named "Your view" and its name for
  the ear, the words hidden, and drawn in italics for the eye;
- last, "Your own filter and sort", only while the section's filter and
  sort are no view and not both empty.

**The button pressed is what the grid lists.** `aria-pressed` is derived
from the section's filter and sort by `views.ts`, as the select's value
was, and never kept: a condition applied or a header pressed presses "Your
own filter and sort" at once, and a view's own conditions and order put
back press the view again. The button pressed is filled in the room's
violet, the colour of what a person acts on, and weighted; its border,
transparent and twice as wide, is what forced colours draw in place of the
fill, which no gate here measures.

**The row is one Tab stop, and its keys only move.** The stop is on the
button pressed. The Left and Right arrows move the keyboard along the row,
wrapping at its ends, and Home and End go to them; none of them sends
anything or changes the button pressed. While the keyboard is in the row,
the stop goes with it, so Tab leaves the row from where it is; once it has
left, the stop is the button pressed again. A key with a modifier is the
browser's.

**A press is the choice.** A click, Enter or Space on a button not pressed
puts its view's filter and sort into the section together -- neither, for
All records -- so the grid asks one first page (0105); on the button
pressed it asks nothing. The keyboard stays on the button, pressed now.
There is no draft and no second press.

**A person's own views are saved and removed beside the row**, as 0126
had them: "Name of your view" and Save as view while the filter and sort
are their own, Remove your view while one of theirs is pressed. Once the
server has answered, the keyboard goes to the button pressed then: the
view saved, or "Your own filter and sort" after a remove. With no row left
-- the form offers no views and the person removed their last -- it goes
to the name box. A refusal keeps the name and the keyboard where they
were.

**The row wraps.** As many buttons as fit stand on a line and the rest on
the lines under it; a long name wraps inside its button. None is hidden,
and nothing scrolls sideways down to 320 pixels.

What does not change: one first page per choice, nothing of a view in the
address (0105), the person's own views shared by the open form's grids
([0128](0128-the-grids-of-an-open-form-share-a-persons-own-views.md)),
what the server answered said in its teal for a moment
([0146](0146-the-page-says-what-the-server-did.md)), one save or remove
on its way at a time, and the limits 0126 sets on how many views a person
keeps and how long a name is. The runtime plane, `@formancy/data-client` and every request are
as they were; only the host page's controls changed.

## Consequences

**What it buys.** Every view a person may pick is on the page, one press
away, the one shown pressed. The views are one Tab stop where the select
and Show view were two, and stepping along them asks the server nothing,
as the select's draft did, without a second button to apply it.

**What it costs.**

- **A press replaces the person's own filter and sort at once.** With the
  select, a choice waited for Show view. Now a press on another view is
  the choice: the conditions the person typed are gone, and nothing brings
  them back but typing them again. Saving them first as a view of their
  own keeps them.
- **The row takes room above the grid.** Each line it wraps to is a line
  the grid moves down by. A form with many views, and a person keeping
  as many as 0126 allows, can stand several lines of buttons above the
  grid on a phone, and nothing folds them into a menu. How many lines a real form's views
  take was not measured.
- **A view of the person's own is removed only while it is shown.**
  Removing one is a press to show it, which asks a first page, then Remove
  your view.
- **To the eye, a person's own view differs from the form's by its italics
  alone.** "Your view" before its name is heard, not seen.

**What it forecloses.** Nothing. A host of the deployment's own draws what
it likes from `list.views` and `list.own`, as before.

## Alternatives considered

- **A tablist**, the usual pattern for a row of named lists. With
  automatic activation the arrow that reaches a tab shows it: a request
  per arrow and the person's own conditions thrown away on the way past,
  which 0105 refused. With manual activation it behaves as this row does,
  but a tab that the keyboard reaches and does not show is not what a
  person expects of tabs, and the grid under the row is one grid, not a
  panel per tab.
- **A Remove beside each of the person's own views**, so any is removed
  without showing it. Each would be a Tab stop of its own: one more
  between Search and Columns for each view a person keeps, up to 0126's
  limit, where this decision set out to shorten that path.
- **A "More views" menu** for the buttons that do not fit, keeping the row
  to one line. It hides views again, which is what the select did, and
  which buttons fit is known only once the row is drawn and measured,
  which jsdom cannot do, so only the browser gate could hold it. Wrapping
  hides nothing and needs no measuring.
- **The select applied on change, without Show view.** Refused by 0105: a
  browser that fires `change` on a closed select's arrow would send a
  request per step.
- **The select and Show view, kept.** The views stay hidden, and a choice
  stays two presses and two Tab stops.
