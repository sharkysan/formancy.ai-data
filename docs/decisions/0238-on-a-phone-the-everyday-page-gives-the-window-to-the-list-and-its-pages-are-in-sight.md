# 0238 — On a phone the everyday page gives the window to the list, and its pages are in sight

- **Status:** accepted; amends [0210](0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md): on a phone the bar is the title with its views and one row more, and the page's own name is heard and not seen; amends [0205](0205-a-column-is-filtered-from-a-funnel-in-its-header-and-the-typed-line-is-behind-as-text.md): there the filter as text is shown from Display
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/host/src/phone.test.tsx`: on a phone the bar has no As text, Display
  shows and hides the line, the search has its name in its box and for a screen reader, and a
  wider window is as it was. In each browser, whose first run was CI's:
  `apps/host/scripts/browser/everyday.mjs`: the first record begins within 260 pixels of the
  window's top at 320 to 640 pixels wide, and, as every state, nothing past either edge and
  every target large enough. That the list's foot is in the window as the page opens is held by
  review: it was measured by hand, below.

## Context

In a window of 390 by 844 pixels the everyday page had the page's name, the forms' row, the
views, the search and a row of As text, Display and New record over the list, and under it the
line, the pages and Download CSV, each a row. The first record began at 299, and the list was as
tall as a window without any of that, so its pages (0237) were under the window's edge until
the page was scrolled. Daniel Bacher asked whether it was not rather large.

## Decision

**What stands over the list is the forms' row, the views, and one row with the search, Display
and New record.** The page's name, "Forms" beside Show the forms, and the word Search are heard
and not seen. The word stands in the box until something is typed there.

**As text is in Display, on a phone.** It is a choice of two there, as the others are. `/` still
shows the line, where there is a keyboard to press it.

**Under the list are its line and one row: the pages, and what is done with the whole list.**

**The list is as tall as the window leaves it**, so that its foot is in sight as the page opens.

**The buttons in these rows are 40 pixels tall and not 44.** Every other control of a phone keeps
the 44 of before, a form's among them.

## Consequences

**What it buys.** Measured in Chromium over the live demo's orders on 2026-12-27: the first
record begins at 185 pixels where the window is 360 to 640 wide, and the foot ends in the window
at 360 by 740, 390 by 844, 430 by 932 and 640 by 900.

**What it costs.**

- At 320 pixels the views wrap onto a second row and Download CSV onto a third, and the page
  is scrolled by its last row.
- More than one row of conditions, or a line about the last save, pushes the foot out of the
  window by as much.
- 40 pixels are under what Apple and Google ask of a touch target, and over the 24 that WCAG
  2.2 AA does.
- Once something is typed in the search nothing on the screen says that the box is the search.
- Turning a phone on its side passes the width this is for, and As text is in the bar again.

## Alternatives considered

- **The foot fixed to the window's edge.** It would be in sight at any height, and lie over the
  last rows and over a phone's own keyboard.
- **As text left out on a phone.** A filter set at a desk could then not be typed on.
- **Everything at 44 pixels.** It is 16 pixels, half a row of the list.
- **Icons for Display and New record.** Two signs to learn, for the width of one word each.
