# 0215 — The live demo has a building services firm of its own, whose sums the database keeps

- **Status:** accepted; extends [0070](0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md), whose fixture's schema and rows stay as they are; extended by [0222](0222-a-german-firm-stands-beside-the-swiss-one-in-the-live-demo-of-the-same-tables-and-rules.md), under which a German firm of the same tables stands beside this one, and an order says when it was done and whether it bills a business
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:**
  - `apps/live-demo/src/firm/generate.test.ts`: the same rows for one seed, more
    than 100,000 of them, the books in order from four seeds, and each rule
    broken in a copy and watched named, with no SQL written of it.
  - `apps/live-demo/src/firm/load.integration.test.ts`, on PostgreSQL 17: the
    three kept sums equal to what the invoiced orders' lines come to as loaded,
    unmoved by a line changed in an order nobody has invoiced, and right again
    after two of one month are; twenty orders set to invoiced, each with its
    invoice at what the generator would ask for, its lines refused a change from
    then on; over two connections, a line changed while its invoice is written,
    whichever comes first (watched failing: 3,150.10 billed for lines that came
    to 3,619.25); and the list of the firm's tables against the tables.
  - `apps/live-demo/src/image/publish.integration.test.ts`: the fifteen forms
    published through the real administrator's plane, offering what their
    bookkeeper may do and to nobody else; and her whole path over the runtime
    plane, a quantity, the invoice, the month's turnover.
  - `scripts/live-demo-gate/journey.mjs` and `firm.mjs`, on the image: each
    person's menu, and Nora's order set to invoiced, its invoice at what its
    lines come to and its lines held.

## Context

The demo showed one thing well: a clerk's orders, in four forms over 840 of
them. A visitor who asks what a firm's whole trade would look like in it, or how
a list becomes an invoice and a chart, had nowhere to look. Formancy Report is
to have a page beside it that prints from the same server, and a report needs
more than an order and its lines.

The fixture's schema is what every adapter's suite loads, byte for byte, and is
no place for a story.

## Decision

**A second schema, `firm`, in the demo's own database**: a small building
services firm near Bern, invented, five years of it. Its customers and what
stands at their place, articles, suppliers, quotations, orders with their lines,
work reports, invoices, payments and reminders, some 107,000 rows from a seed of
its own. `deploy/demo/firm.sql` makes it, `apps/live-demo/src/firm` fills it, and
the fixture is not touched.

**An order carries its billing address, its invoice's dates and QR reference, and
from the moment it is invoiced its number**, the next one free, given by the
database. What was billed stays as it was billed when a customer moves, and
whoever prints an invoice reads one record.

**The database keeps the sums a chart reads**: turnover by month, by customer and
year, and by article group and month, three small tables the invoice's trigger
moves. Turnover is what was billed: an order changed before its invoice moves
none. The demo's account may read them and write none.

**The books hold together**, as whoever keeps some would look for: invoices are
numbered as they went out, one not sent yet is dated today, the firm's own day
being 30 September 2026, nobody owes for years, and an invoiced order bills the
hours its work reports hold. Of those not invoiced, some bill fewer, the one that
has waited longest among them: that is what there is to put right.

**A table says what there is**: `firm.contents`, each table by the name its
people give it, counted by the database, so that no page types a number.

**An order set to invoiced has its invoice**, written by the database from what
its lines say, tax and five Rappen included, and its lines are held from then
on: a change to one is refused in the firm's own words (0156). A line changed
while the invoice is written waits for it, or is waited for and counted. In the page that is the button under an order's state (0213).

**One person of its own, Nora, its bookkeeper.** She reads all of the firm,
takes an order on to its invoice and rights a line before that. Clara, Otto and
Vera see their four forms and nothing of it.

## Consequences

**What it buys.** A demo in which a changed quantity is seen again on an invoice
and in a chart, on the product as it is, and tables enough to look around in.

**What it costs.**
- **A larger image and more memory, on the same instance.** Measured by
  `pnpm test:live-demo` on 2026-12-25, one run on a workstation (Docker 29.9.3
  under WSL 2, 0.25 CPU and 1,024 MB a container): the image 596,378,249 bytes,
  where 0070's last runs had 532,038,618; a start to `/health` in 6,976 to
  10,879 ms, where 8,831 to 14,176 ms were measured there; peak memory after the
  journey 231,301,120 bytes, where it was 118,931,456; a search of the firm's
  orders from a lookup in 11 to 91 ms, of the 3,232 it has. Cloudflare's
  own times are not measured.
- **Two writers of one rule.** An invoice's amount is worked out by the
  generator for what was billed and by a trigger for what a visitor bills; the
  integration test holds the one to the other.
- **A fourth person on the sign-in**, and the ten servers are shared by the
  visitors of both pages.
- **No line is put in or taken away** in the page: Data offers no delete on a
  line whose version starts again, and one put in would have to be given what
  its article says.

## Alternatives considered

- **Views for the sums.** Nothing to keep. But a form over a view cannot be
  listed: a view has no key, and a list needs one to page by.
- **The chart over the lines.** One truth, and some 700 requests of fifty rows
  for one picture, at 600 a minute.
- **More tables in the fixture's schema.** Every adapter's suite would load them.
- **A tenant of the firm's** in the tables there are. They hold no address, no
  article and no invoice.
