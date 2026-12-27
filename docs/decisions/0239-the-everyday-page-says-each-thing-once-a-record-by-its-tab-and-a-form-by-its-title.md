# 0239 — The everyday page says each thing once: a record by its tab, and a form by its title

- **Status:** accepted; amends [0142](0142-a-records-child-forms-are-tabs-beside-it.md): on the everyday page the row of a record's tabs is its title, and holds what is done with the record; amends [0144](0144-the-host-lists-its-forms-by-group.md): there Forms names a form by its title, with its id only where another has the same title, and has no "Linked to"; amends [0146](0146-the-page-says-what-the-server-did.md): there For the demo is in Display, and that a record was opened is heard and not seen; amends [0235](0235-the-everyday-list-has-the-windows-width-until-a-record-is-open-and-a-record-can-be-closed.md): Close is the last on the row of the record's tabs
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/host/src/record-head.test.tsx`: an open record has its tab in sight and
  its heading and "Opened 1." for a screen reader alone, the keyboard on that tab as it
  opens; Close stands on the tabs' row, and what Delete asks under it; For the demo is in
  Display, a record loaded from there has the keyboard, and the typing kept gives it back to
  Display; each form is in Forms once, by its title, with who is signed in; and the classic page
  is as it was. In each browser, whose first run is CI's:
  `apps/host/scripts/browser/everyday.mjs`: a record begins with the row of its tabs and its form
  right under it. What the row looks like, and that a save moves nothing, is held by review.

## Context

A record opened on the everyday page was named four times before its first field: "Order 3" as
the heading, "Opened 3." under it, "Order 3" on its tab, "REACT" over the paper, and the paper
begins with a section called "Order". For the demo, which shows what the module does and is not
what an order is worked on with, had a row of its own there.

Forms said each form twice: its title over its id, "Order line" over `order-line`, and under
"Linked to Order" the same forms again with a sentence about how each is linked. What is linked
to a record is beside it already: its children are its tabs, and a lookup has Open. The page was
called "Published forms, in both renderers", which says what the module is and not where a
person is.

Daniel Bacher asked why the menu was so confusing with its names and subtitles, why there was
both "Order 3" and "Opened 3.", and what the titles were for at all.

## Decision

**The row of tabs is the record's title.** The first tab says which record it is. At the end of
the row stand Duplicate, Change from a date, the record's actions, Delete, and Close, which
stands off from Delete because it is pressed after every record. What Delete or an action asks
opens under the row, which stays where it was pressed. A record
of a form with no children has no tabs, and keeps its heading in sight with the same buttons
beside it.

**What the eye has already is told to the ear alone.** The heading stays, for who moves by
headings. The keyboard is put on the tab shown as a record opens: on a heading nobody sees it
would be out of sight, and Left and Right go on from the tab. "Opened 3.", "Loaded record 3 into the
form." and "The form is empty, for a new record." are said and not drawn. What says more is
drawn: unsaved changes discarded, a record created meanwhile, a refusal. The renderer's name
is drawn where both are shown. "Saved." is heard too, since the line under the list says what
was saved and offers Undo (0217), and drawn over the paper it pushed the form down under the
pointer; "Saving…" is drawn once the answer has taken a second.

**For the demo is the last of Display.** A record loaded from there takes the keyboard, and
Display is put away.

**Forms names a form by its title.** The id is there where two forms have one title, and Find a
form still finds a form by it. There is no "Linked to".

**The page is called Formancy Data**, on both pages. Who is signed in stands over Sign out where
the sign-in knew a name: the live demo's people have one. A token is not read for one.

**The classic page keeps its header, its ids and its links.** It is for whoever builds with the
module, and has every tool in sight (0210).

## Consequences

**What it buys.** Measured in Chromium over the live demo's orders on 2026-12-27, at 1440 by 900
and compact: a record's form begins 61 pixels under the top of its lane, where it began at 193,
and stays there through a save.

**What it costs.**

- A form's id is not on the everyday page, where somebody setting up a host application might
  look for it: it is on the classic page and in the address.
- A form that refers to this one, or that its fields lead to, is reached from a record and no
  longer from the form.
- Whoever sees the page has no line that says a record was opened.
- In Drill down the levels from the second on keep their heading over their tabs: the trail
  names them, and which of the two would go is not decided here.
- In a lane too narrow for the tabs and the buttons, the buttons are a second row.
- The two pages differ in one more thing.

## Alternatives considered

- **The heading kept and the record's tab called "Details".** It takes a row more, and "Details"
  names no record where the heading has scrolled away.
- **The heading taken out altogether.** A person who moves by headings would find none for the
  record.
- **The keyboard on the hidden heading, and its tab ringed for it.** The ring would stand on
  something that has no keyboard: Left and Right would do nothing.
- **The ids behind a choice in Display.** One more choice, for what the classic page shows.
- **The same on the classic page.** A host application gets that one, and its people know it.
