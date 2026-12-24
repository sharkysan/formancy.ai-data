# 0209 — A person chooses how close together the host page draws its records

- **Status:** accepted; amended by [0210](0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md): on the everyday page Density is in Display
- **Date:** 2026-12-24
- **Deciders:** Daniel Bacher
- **Verified by:**
  - `apps/host/src/density.test.tsx`, on the page's own record grid over rows
    from memory: comfortable under a finger and compact under a mouse until
    the viewer chooses, nothing kept before; a kept value the page does not
    know ignored; 24 pixels and more in every row; and a density chosen
    redraws the rows and the well where they stand, the server asked for
    nothing. Watched failing with eight faults, one at a time, among them the
    grid's list made again with its heights, which asked the server at every
    change and which the first version did.
  - `apps/host/src/grid-sizing.test.ts`: a well holds whole rows of the
    density's height under its cap, and as many rows pinned as fit. Watched
    failing with one density's height counted in another's.
  - The browser gate's `apps/host/scripts/browser/density.mjs`, in Chromium,
    Firefox and WebKit at every width: the orders drawn dense and
    comfortable, each row as tall as its density says, nothing pressed in one
    past its cell's edge, the last row's controls under nothing with the page
    scrolled to its end -- watched failing at every density without the
    scrollbar's band -- the Records panel sticking where it is drawn, and
    contrast, target size and both edges measured as in every state. Every
    other state of the gate is measured at compact.

## Context

The host page was drawn at one size: rows of 36 pixels, controls of 40, a
rem around everything. The person it is for keeps it open all day beside
other programs, and said the layout looked very large. On a laptop the list
began under half the window, and a page of fifty orders was read ten at a
time.

No one size is right. A clerk who works through orders with a mouse wants
as many in sight as can be read; a person with a tablet needs something to
hit.

## Decision

**Three densities**, one for every grid and the controls around it
(`apps/host/src/density.ts`, `styles/density.css`):

| | A row | A one-line header | A control | Around a panel's edge |
| --- | --- | --- | --- | --- |
| Comfortable | 40 px | 44 px | 40 px | 16 px |
| Compact | 32 px | 36 px | 32 px | 12 px |
| Dense | 26 px | 32 px | 32 px | 10 px |

**Only the space goes.** Text is one size at every density: 14 pixels in a
cell, 13 in a header.

**Nothing pressed is under 24 pixels**, the least WCAG 2.5.8 asks. That is
what stops a dense row at 26, a row's box and its rule, and what keeps
dense's controls at compact's 32: an option of the Layout group is 8 less
than its control. In a window as narrow as a phone's every control is 44
pixels whatever the density, as before.

**Compact with a mouse, comfortable under a finger**, by the browser's main
pointer, until the person chooses. Then theirs, kept in their browser as
their layout is
([0145](0145-the-layout-is-the-persons.md)), and never sent.

**Chosen at the foot of Forms**, beside Sign out: it is the person's and
holds for every form, where Layout, in the form's header, is what is done
with the form open.

**A change of density is a change of drawing.** AG Grid takes the new
heights where it stands: the page of rows, the place it is scrolled to, the
keyboard, and a cell being edited with what is typed in it all stay, and the
server is asked for nothing.

**The scrollbar has a band of its own.** Where a browser draws scrollbars
over what scrolls, as phones and tablets do and Playwright's Chromium does,
in which it was measured, AG Grid lays its horizontal one over the last 16
pixels of the page of rows. In a row of
36 with its box at the top that left the box's middle free; in a row of 32 or
26 it does not, and the last row's box or Delete could not be pressed. The
page ends the grid's inside 16 pixels sooner there, which the well's height
always counted, and the bar goes under the rows, those pinned there too
(`scrollbarBand` in `apps/host/src/grid-sizing.ts`).

## Consequences

**What it buys.** Over rows from memory in Chromium at 1440 by 900, Side by
side, measured on 2026-12-24: the first row stands 455 pixels from the top at
comfortable, 394 at compact and 384 at dense, and the window shows 10, 15 and
18 whole rows. A row's box and its Delete now stand in the middle of their
row; the box hung from its upper edge.

**What it costs.**
- Every person's page changes with the upgrade: rows are 32 pixels with a
  mouse and 40 under a finger, where they were 36.
- An administrator cannot set it, for a form or for the page.
- The record's form is as large at every density. Its size is its theme's,
  which is formancy's, and no theme it ships has a denser one.
- A header whose label wraps takes its two lines at every density.
- In dense the boxes of two rows are 2 pixels apart, and a pointer that slips
  ticks the next.
- The page reads AG Grid's scrollbar and sets a style on it and on the
  element it is placed in, which no option of AG Grid's does: both to be read
  again at its next release.
- What a tablet with a mouse calls its main pointer decides its default.
- The choice is one Tab stop more on the way to the form, and on a shared
  machine it is the last viewer's.
- A row's height is said in `density.ts` and again in the browser gate, which
  cannot import it, and a control's in the stylesheet.

**What it forecloses.** A size fixed in pixels in one of the page's
stylesheets: the panels that stick are placed by sums of these lengths.

## Alternatives considered

- **One smaller size for everybody.** It is what the complaint asked for and
  takes the page from the person with a finger.
- **Smaller type.** It fits more and is what makes a dense page tiring; the
  browser's zoom already does it for whoever wants it.
- **Beside Layout, as a second group of buttons.** The two do not fit one
  row of a window 1280 pixels wide, and a header of two rows moves every
  panel that sticks under it.
- **In each grid's Columns panel.** Every grid would have one, and each
  would change the others.
- **Set by the administrator in the presentation.** How much fits is about
  the person's eyes, pointer and screen, not about the form.
- **Following the window's height.** The rows would change size as the
  window is dragged, and the person could not say otherwise.
