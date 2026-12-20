# 0194 — The README says who the module is for, and where a production licence is asked for, before How it works

- **Status:** accepted; extends
  [0172](0172-the-readme-is-a-short-pitch-page-and-how-it-works-opens-with-a-sketch-drawn-by-hand.md):
  a section *Who it is for* follows the hero, a line under *Try it* names
  where a production licence is asked for, and the hero's caption calls its
  rows sample data rather than saying which were invented
- **Date:** 2026-12-20
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/licence-status.test.mjs`, in `pnpm test:repo`,
  which the `verify` job of `.github/workflows/gates.yml` runs on every pull
  request and before every release: README.md names no address but the one
  LICENSE.md's section on obtaining a production licence names, inside the
  generated block or outside it (`strayAddresses` in
  `scripts/licence-status.mjs`), and a package pinned at a version,
  `@formancy/data-client@0.6.0`, is no address. Watched failing on
  2026-12-20 with `sales@formancy.ai` written into README.md ("expected [
  'sales@formancy.ai' ] to deeply equal []"), and, for the pin, with the
  licence's own pattern, which ends in any label, in place of the one that
  ends in letters ("expected [ 'data-client@0.6.0' ] to deeply equal []");
  each put back.

  What held the README's sections holds them still, as 0172 lists:
  `scripts/pictures/readme.test.mjs` the hero and the five steps, the
  hero's shorter caption quoting only what its part says;
  `scripts/demo.test.mjs` and `scripts/live-demo-docs.test.mjs` *Try it*'s
  two addresses; `scripts/architecture.test.mjs` every link, the new one to
  *Licence, in one table* among them.

  **Held by review alone:** that each example under *Who it is for* is
  something `main` does, and that it says what the product page on
  formancy.ai says of the same reader.

## Context

0154 made the README a page for somebody deciding whether to use the
module, and 0172 made it a short pitch: the promise, four bullets, the hero,
*Try it*, *How it works*, and then what it does, what it does not do yet,
how to start, its status and its licence. Asked on 2026-12-20 whether the
README held what a person needs to want to buy it, two things were missing
from it that a buyer asks first.

**Who it is for.** The README said what the module does, never for whom or
for what job. The product page on formancy.ai says both -- an audience
paragraph and a list of jobs (formancy.ai 0242) -- and a reader who arrives
at the repository never sees them.

**How to buy it.** The only route to a production licence was the
licence's generated block, near the end of the page, under a table.
The opening paragraph links *paid for production use* to that table, and
nothing above it said where to write.

The hero's caption, 0172's, said which of its rows the capture script had
invented and that Muster AG was the test fixture's: true, and of interest
to whoever maintains the pictures, which `docs/images/README.md` says in
full.

## Decision

**A section *Who it is for* follows the hero.** One sentence of who --
teams and software vendors whose data is already in PostgreSQL or SQL
Server and whose people work with it in their own React or Angular
application -- and jobs, each something `main` does: order entry
over a database another system writes, master data each tenant sees only
its own of, an order and its rows saved in one transaction, status moves
by role, a routine run as a button, a CSV file turned into records, and a
lookup narrowed by another field. Its wording follows the product page's,
with that page's jobs about a SaaS product's own database, a download, a
schema migration and browsing left to *What you get*, and the two the
product page does not have yet, a file of records and a narrowed lookup,
added.

**A line under *Try it* names the address.** "To run it in production,
write to info@formancy.ai for a licence", with what is free and a link to
the licence's table. The address is written there, not rendered, so
`strayAddresses` holds every address README.md names to the one LICENSE.md
names.

**The hero's caption is shorter.** It says what the picture shows, links
0047, and calls the orders and customers sample data. Which rows were
invented, and how, stays where it was said already, in
`docs/images/README.md`. No picture is retaken.

The other sections, their order and their names are 0172's. *What you get*
names a lookup narrowed by another field (0191, 0193), and *What it does
not do yet* that the studio has no control to declare one.

## Consequences

**What it buys.** A buyer reads who the module is for, and the address to
write to, in the first screens, and the address cannot drift from the
licence's.

**What it costs.**

- **The README is longer.** Two sections' worth of lines, against 0172's
  aim of a short page.
- **The README and the product page say who it is for twice**, in two
  repositories, and nothing compares them. A job the module stops doing is
  taken out of both by hand.
- **The address is written twice in README.md**, in the line and in the
  block; the guard holds them to one, not that both are there.
- **The caption no longer says which rows are invented.** A reader of the
  README alone learns that the data is sample data and not which of it the
  fixture holds.

**What it does not do.** It changes no behaviour of the module, takes no
picture, sets no price and publishes nothing.

## Alternatives considered

**The licence's block moved to the top.** One address, rendered, and no
new guard; but the block says the licence's version, its date and that no
lawyer has reviewed it, which belongs beside the table, and the README
must keep it under *Licence, in one table*, where 0172 placed it.

**A second block of the same generator**, named, under *Try it*, which
`scripts/generated-block.mjs` allows: derived rather than checked, which
this repository prefers. Passed over because the line says more than the
licence does -- what is free, and a link to the table -- so a rendered
sentence would carry the address alone with the rest written by hand
beside it, and because the check also refuses an address written anywhere
else in the README.

**A link to the licence's table instead of the address.** Nothing to hold,
and a buyer one more click from the address.

**A price.** There is none published, and LICENSE.md's section 9 says a
licence is asked for by email.
