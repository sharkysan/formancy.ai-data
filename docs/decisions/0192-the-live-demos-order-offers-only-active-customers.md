# 0192 — The live demo's order offers only active customers

- **Status:** accepted
- **Date:** 2026-12-16
- **Deciders:** Daniel Bacher
- **Verified by:**
  `apps/live-demo/src/image/forms.test.ts`, "are the forms the personas
  name, each generated on the demo connection from sales", in CI's
  `test (@formancy/data-live-demo)` job: the order's generation request
  asks its customer lookup for `active` customers only (watched failing on
  2026-12-16 before the demo asked for it: the request had no
  `onlyWhere`). The live demo's gate, `scripts/live-demo-gate/journey.mjs`,
  "the customer typeahead offers an order no customer who is no longer
  active", in CI's `live-demo` job: a customer of tenant 1's no longer
  active, named apart from the active ones, is not found by its own name
  in the order's typeahead; and "the customer typeahead offers a clerk
  their own tenant's customers and none of the other's" now finds an
  active name. The gate needs Docker and ran first in CI; it has not been
  watched failing. `apps/live-demo/src/data/generate.test.ts` holds that
  each tenant has an inactive customer to show it with.

## Context

A lookup may offer a person only the rows its condition admits, while a
value already chosen keeps its label and survives an unrelated save
([0189](0189-a-lookup-offers-a-person-only-the-rows-its-condition-admits-and-a-value-already-chosen-stays-and-shows-its-label.md)).
The live demo at formancy.ai/data/demo/
([0070](0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md))
showed it nowhere. Its data already has customers in each tenant who are
no longer active and have ordered nothing lately, and the order's
customer typeahead offered them beside the active ones.

## Decision

**The live demo's order asks its customer lookup for active customers
only**, `onlyWhere: [{ column: 'active', value: 'true' }]` in the
generation request `apps/live-demo/src/image/forms.ts` sends when the
image is built. A new order, or an order changed to another customer,
offers active customers; an older order of a customer since made inactive
still names it, and saves.

Nothing else of the demo changes: the customer form, its data and the
personas are as they were.

## Consequences

**What it buys.** A visitor meets a lookup's condition on the live demo,
with the data the demo already has.

**What it costs.** A visitor cannot create an order for an inactive
customer, and cannot make one active again: the demo's customer form
offers no change. The gate's new
check depends on the data having an inactive customer whose name no
active one shares; when it has none, the check fails saying so rather
than passing.

## Alternatives considered

- **Leave the demo as it was.** The condition would be shown only in the
  test suites, and a buyer reading the guide would have nothing to try.
- **A condition on the customer form's country lookup.** Countries have
  no column a condition reads naturally; a condition on a name or a code
  would look arbitrary.
- **Show the narrowing by another field as well.** The host page offers a
  narrowed lookup nothing until the renderers send a form's answers with
  a search, which waits on a formancy release; until then the demo would
  show an empty list.
