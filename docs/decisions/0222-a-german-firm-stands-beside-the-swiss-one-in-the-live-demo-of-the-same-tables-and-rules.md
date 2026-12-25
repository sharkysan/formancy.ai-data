# 0222 — A German firm stands beside the Swiss one in the live demo, of the same tables and the same rules

- **Status:** accepted; extends [0215](0215-the-live-demo-has-a-building-services-firm-of-its-own-whose-sums-the-database-keeps.md), whose firm's rows stay as they are but for two columns
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:**
  - `apps/live-demo/src/firm/generate.test.ts`: each firm the same rows for one
    seed and its books in order from four; ISO 11649's own example of a creditor
    reference; the German firm's first order to invoice a business's, and what it
    billed in a year above 800,000 euro; no Swiss spelling among its words.
  - `apps/live-demo/src/firm/load.integration.test.ts`, on PostgreSQL 17: both
    firms loaded in one transaction, and every case of 0215 for each, twenty
    invoices at 8.1 % to five Rappen and twenty at 19 % to the cent; an order set
    to done given the day of its last report, or today's, and none once it is
    open again; and an invoice written in one firm's schema by a connection that
    stands in the other's, which moves nothing of the other.
  - `apps/live-demo/src/image/publish.integration.test.ts`: thirty forms of the
    two firms, each firm's to its own bookkeeper and refused to the other, and
    each bookkeeper's path from a quantity to the invoice.
  - `scripts/live-demo-gate/firm.mjs`, on the image: the same path, twice.

## Context

Formancy Report's page beside this demo prints a Swiss invoice with its QR-bill.
From 1 January 2027 a German business that billed more than 800,000 euro the year
before must send other German businesses e-invoices, and from 2028 nearly every
one must (§ 27 Abs. 38 UStG). Report writes such an invoice; a visitor from
Germany saw francs, five Rappen and a payment slip no German bank takes.

An e-invoice also asks for more than the firm's order held: the day the work was
done, and whether the customer is a business at all, since a person at home is
sent none.

## Decision

**A second firm, in Cologne, in a schema of its own, `firm_de`**, beside the
first: the same trade, five years, some 107,000 rows, invented like the first.
What differs is its country's, and `firms.ts` lists all of it: the tax, 19 %; the
smallest coin, a cent; the reference, ISO 11649's, which a SEPA transfer carries;
and its words. No customer of it is a builder, a town or a school, whose invoices
German law or custom has written otherwise.

**The tables, the triggers, the rules and the draws are written once.**
`deploy/demo/firm.sql` names no schema: each firm's generated SQL says its own,
its tax and its coin, and includes it. A function takes the schema along from
where it was made, so it reads its own firm's tables whoever calls it.

**An order says when it was done and whether it bills a business**: two columns
both firms have. The day is that of the last work report; an order a visitor sets
to done has it too, given by the database, and one taken back to open has none.

**One person of its own, Jonas, its bookkeeper**, who may in his firm what Nora
may in hers, and sees nothing of it, as she sees nothing of his.

## Consequences

**What it buys.** A German reader finds a German firm's books, and Report's page
prints an e-invoice from an order somebody has just changed.

**What it costs.**
- **A larger image and a slower start again**, on the same instance. The gate on
  GitHub's runner, 0.25 CPU and 1,024 MB a container, one run on 2026-12-25 (run
  51809360619) against the two of main before it: the image 669,071,171 bytes,
  where it was 609,309,565; a start to `/health` in 4,858 to 5,092 ms, where 3,304
  to 3,937 ms were measured; peak memory after the journey 207,646,720 bytes,
  where it was 195,178,496 and 201,523,200; a search of the second firm's orders
  in 11 to 87 ms. Cloudflare's own times are not measured.
- **A sign-in of five people**, on a phone one more to scroll past.
- **Visitors of both firms share the ten servers**, and each server starts with
  both, whichever is asked for.
- **SQL that does not run by itself.** `firm.sql` needs a psql that was told
  which firm: a client that knows no `\set` cannot load it.
- **No invoice to a town or a school**, which would be an XRechnung.

## Alternatives considered

- **One schema with a column for the firm**, kept apart as the demo keeps its two
  tenants apart. Fifteen forms instead of thirty, but every key, index and sum
  would carry the firm, and the first firm's forms would change with them.
- **`firm.sql` twice.** Two texts of one rule, and an invoice rounded in one as
  the other should be.
- **An image for each country.** Half the memory each, and a second Worker,
  a second ten servers and a second bill.
- **The Swiss firm billing a German customer in euro.** Work done across the
  border is taxed by rules neither page could say in a sentence.
