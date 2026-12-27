# 0212 — The live demo's orders open on those to ship

- **Status:** accepted; amends [0070](0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md): the order form is published with three views, one of them the view its list opens on; extended by [0234](0234-a-person-arrives-on-the-list-they-used-last-and-with-none-on-their-forms-as-the-page.md): each of the demo's people arrives on their own list
- **Date:** 2026-12-24
- **Deciders:** Daniel Bacher
- **Verified by:**
  - `apps/live-demo/src/image/forms.test.ts`, "open the orders on those to
    ship, by the fields the views' columns have": each view over the field
    its column has, whatever its key, and a view over a column the form has
    no field for refused.
  - `apps/live-demo/src/image/publish.integration.test.ts`, "opens the orders
    on those to ship, the one that has waited longest first": the published
    form offers a clerk the three, and To ship lists that clerk's placed
    orders and no other's.
  - The live demo's gate, in CI's `live-demo` job:
    `apps/host/scripts/browser/demo.mjs` finds the orders filtered by their
    state with To ship pressed, goes on over All records, and finds that one
    pressed when it comes back.

## Context

The demo opened its orders by their number: the first screen was twenty-odd
orders of a spring long past, nearly every one shipped. A visitor saw a list, and
nothing of what one would do with it. The host page's everyday frame
([0210](0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md)),
which the demo opens on, is drawn around a form's views, and the demo had
none, so its bar was half empty.

## Decision

**The order form is published with three views**, and its list opens on the
first: **To ship**, the placed orders, the one that has waited longest first;
**Shipped** and **Drafts**, newest first. All records stands before them, as
in every list with views
([0196](0196-a-grids-views-are-a-row-of-buttons-and-a-press-shows-one.md)). A visitor who shows
another view finds that one when they come back: their browser keeps it, as on
any host page
([0106](0106-a-hosts-grid-keeps-its-columns-sort-and-view-in-the-viewers-browser.md)).

**A view names a column**, as the demo's labels name a foreign key, and is
mapped to the field the generator gave it when the image is built. One over a
column the form has no field for stops the build.

The data is as it was: 34 of tenant 1's 420 orders are placed and 41 of
tenant 2's.

## Consequences

**What it buys.** The first screen is a clerk's work, and a visitor meets
views, a filter and its chip before pressing anything.

**What it costs.**
- A search on arrival looks among the orders to ship. A visitor who looks for
  a shipped one finds none until they press All records; the chip and the
  line under the list say what the list is filtered by.
- An order a visitor ships stays in the list until it is asked for again, and
  is then gone from it, as any filtered list has it.

## Alternatives considered

- **Every order, newest first.** Nothing would be hidden, and the bar would
  still say nothing of why one opens the page.
- **To ship by the newest.** A clerk who ships the newest first keeps the
  oldest customer waiting.
- **Views on the deliveries too.** The demo has deliveries of shipped orders
  alone, so one of those still to go would be empty.
