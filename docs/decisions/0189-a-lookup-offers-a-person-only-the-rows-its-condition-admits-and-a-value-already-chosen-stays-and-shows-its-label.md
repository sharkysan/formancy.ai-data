# 0189 — A lookup offers a person only the rows its condition admits, and a value already chosen stays and shows its label

- **Status:** accepted; extended by [0191](0191-a-lookup-may-be-narrowed-by-another-field-of-its-record-and-a-save-checks-the-value-the-record-will-hold.md): a lookup may also be narrowed by another field of its record, its terms appended after the condition's for a pick, and a town the record keeps rechecked under the narrowing alone where the field narrowing it changes, never picked again; a regeneration keeps a lookup whose narrowing's column is gone and leaves the narrowing out, saying so; amended by [0224](0224-a-write-decided-from-a-record-read-at-another-version-is-stale-and-nothing-is-sent.md): over a record read at another version than the write names nothing is decided and nothing is sent, and the answer is stale
- **Date:** 2026-12-16
- **Deciders:** Daniel Bacher
- **Verified by:** written on 2026-12-16 on a Windows machine without
  Docker, each test before the code it holds where it needs no database,
  and each case named here watched failing, before its code or with one
  rule taken out and the file put back byte for byte.
  Ran without a database:
  `packages/data-core/src/lookup/filters.test.ts` -- a yes/no term and
  an empty term read by `rowFilterTerms`, and an empty term carrying a
  value, a type or anything else refused (watched failing before the
  terms existed: the yes/no term refused as untyped, the empty term as
  no value); `packages/data-core/src/lookup/pick.test.ts` -- the
  condition appended to the actor's filters, `unrestricted` narrowed to
  the condition alone, and no condition leaving the filters as they are
  (watched failing before `pick.ts` existed);
  `packages/data-core/src/generate/only-where.test.ts` -- each condition
  bound typed from the snapshot, the note saying what the lookup offers,
  and every refusal in its words, an empty condition allowed on a column
  of any kind (watched failing before `only-where.ts`: no binding, no
  note, nothing refused);
  `packages/data-core/src/records/selections.test.ts` -- a create's
  selections checked under the condition, an update's unchanged one
  under the policy's filter alone and a changed one under the condition,
  one it cannot compare -- no read, another record, another version, a
  field the actor may not read -- under the condition, a change of
  chosen records' under it, and a change from a date's compared with the
  version it ends (watched failing before the picks: every check under
  the policy's filter alone; and with each rule taken out in turn: every
  update selection under the policy's filter, a missing read taken as
  unchanged, `allPicked` unread, and a change from a date taken as a
  create);
  `packages/data-core/src/drift/relationships.test.ts` -- a condition's
  column dropped blocks the lookup, empty or not, one compared with a
  value retyped blocks it, and an empty one's retyping does not (watched
  failing before the condition was read: no change), and an empty
  condition's column made NOT NULL blocks it while a valued one's does
  not (watched failing with nullability read by nothing: no change);
  `packages/data-core/src/drift/privileges.test.ts` -- a condition's
  column the account may no longer SELECT stops create and update
  (watched failing with the key and the display alone asked: the lost
  grant was information);
  `packages/data-fixtures/src/cases.test.ts` -- `PICK_PARITY` a family
  of shared cases (watched failing with its entry taken out);
  `packages/data-server/src/generation.test.ts` -- the request's
  `onlyWhere` read as given, and a condition of any other shape refused
  with the shape (watched failing before the reader read it: dropped
  without a word); `packages/data-server/src/bundle-picks.test.ts` -- a
  bundle as generated stored, a request and bindings disagreeing about a
  condition refused on read either way, a binding's condition that is not
  a list refused even beside a request that names none, and a condition
  in format 1 refused (watched failing before the comparison: each
  served; and with a binding that is not a list read as none);
  `packages/data-server/src/routes/runtime-picks.test.ts`, over fake
  ports -- a search for a create or an update handed the condition, a
  read's search and every resolve the tenant's filter alone (watched
  failing before the query route appended it, and with every lookup of
  the route narrowed); a create's check under the condition and its
  refusal in the words another tenant's token gets; an update that sends
  back the value it read checked under the tenant's filter and stored,
  and a changed one held to the condition (watched failing with every
  update selection taken as a pick: the unrelated save refused); a
  change of chosen records' selection checked once, under the condition
  (watched failing without `allPicked`: a record already holding the
  value checked again); and a file's labels asked under the condition
  (watched failing before `pageLabelled` passed it);
  `apps/studio/src/choose-conditions.test.tsx`, against the real server
  behind a fake `fetch` -- a version published with a condition,
  regenerated from the Drift step and taken up, asks for the condition
  again from Generate in the Choose step and from Generate again in the
  Policy step (watched failing with `proposalFor` rebuilding a lookup
  choice without it: the proposal named none).
  Ran only in CI, where Docker runs, and never on the machine that wrote
  them: `packages/data-postgres/src/lookups-picks.integration.test.ts`
  and `packages/data-sqlserver/src/lookups-picks.integration.test.ts` --
  the shared `PICK_PARITY` cases, each declared with `covers()`: a
  search, `rejects` and `byLabel` under a yes/no each way, an empty
  column and both, and `resolve` under the tenant's filter naming every
  customer; `packages/data-client/src/lookups.integration.test.ts` --
  an inactive customer absent from a search for a create or an update,
  listed by a read's, and named under every operation, on both engines;
  and `apps/host/src/picks.test.tsx` -- an order holding a customer made
  inactive shows its name, and a save of its amount is stored with it;
  a customer chosen while active and made inactive before the save is
  refused on Customer.

## Context

A lookup offers every row of its target the person's policy filter admits
(0012). "Active customers only" is not a policy rule: it is the same for
every person, and a policy's rules are equalities to the verified
context, nothing more expressive (0011). Two facts make it more than a
filter. A customer made inactive after an order was placed is still that
order's customer: the order must show the name, and a save that changes
the order's note must not be refused for it. And a filter the browser
could leave out is not one: the server has to hold every save that picks
to it, in the words any selection outside the options gets, so a probe
cannot tell an inactive customer from another tenant's.

What the owner decided on 2026-12-16: the condition is declared in the
generation request and kept in the bindings, as a lookup's section
(0109) and `together` (0155) are; a condition is an equality of the kinds
a row filter compares, or a yes/no, or "is empty"; it is the same for
every person.

## Decision

1. **Where it is declared.** A lookup choice's `onlyWhere` is a list of
   conditions on its target's columns, all required: `{ column, value }`
   or `{ column, empty: true }`. `generate/only-where.ts` checks each
   against the snapshot: a column the target has and the account may
   read; a value spelled as the column holds it, of text, a whole
   number, a decimal, a uuid, a date, an enum or a yes/no (`true` or
   `false`); `empty` only on a column that may be empty; no column named
   twice; an empty list refused; and no condition on a lookup saved with
   its record, whose value the save supplies and nobody picks. The
   binding keeps each condition with its column's type, and the note
   says what the lookup offers. The bundle check reads it in the request
   (`generation.ts`), compares the request with the bindings on every
   read (`bundle-format2.ts`), regenerates at every write, and refuses a
   format 1 bundle naming one, since format 1 keeps no request.
2. **One function adds it, and only appends.** `pickFilters(actor,
   pickTerms(binding))` is the actor's filters with the condition's
   terms after them; `unrestricted` becomes the condition alone, never
   every row. A policy writes neither new term: a yes/no and an empty
   term reach a port only from a binding's condition, and
   `rowFilterColumnProblem` still refuses a policy that pins a boolean.
3. **Where it is asked.** A search for a create or an update; every
   selection of a create, a duplicate and a file's line; a file's labels;
   the value a change of chosen records sets; and an update's or a change
   from a date's selection that differs from the record as read at the
   version the write is guarded by. A selection the planner cannot
   compare -- no read, a read of another record or at another version, a
   field the actor may not read -- is a pick.
4. **Where it is not.** `lookupScope` never asks it, so `resolve`, a
   list's and an export's labels, a read's search and every read path
   name a value outside the condition as before; an update that sends
   back the value it read is checked under the policy's filter alone.
5. **The refusal** of a pick outside the condition is the one a token
   outside the options gets: 422 `invalid-values`, "A selection is not
   one of the options.", `not-an-option` on the field.
6. **The adapters.** A yes/no term is the column's own equality, bound as
   a bit on SQL Server and cast to `bool` on PostgreSQL; an empty term is
   `column is null` on both, which compare NULL alike.
7. **Drift.** A condition's column gone blocks the lookup, empty or not;
   a column compared with a value retyped blocks it, as a filter column's
   does (0028); an empty condition reads no type, but its column made NOT
   NULL blocks the lookup, which would offer no row. A condition's column
   the account may no longer read stops create and update, as a display
   column's does (0027): every search made to pick and every check of a
   pick names it.

## Consequences

What it buys: a lookup that offers what the business still uses, held at
every save that picks, while every record keeps showing and saving what
it holds. One function appends, so what a person picks is never more than
the policy lets them name, and the read paths are untouched.

What it costs:

- **A value outside the condition is shown as stored, and nothing flags
  it.** `resolve` does not say a stored value is no longer offered;
  saying so would change the port.
- **Every create picks every value it holds.** A duplicate of an order
  whose customer is now inactive shows the customer and is refused on
  its field at the copy's first save; a file's line naming one is
  refused as an invented one would be.
- **A record that moved on since it was read picks every selection.** The
  guarded statement would answer stale; a refusal of the customer may
  come first.
- **The condition is the same for every person.** A back-office role that
  may still pick an inactive customer is not offered.
- **A regeneration that finds a condition's column gone drops the whole
  lookup**, as it drops any lookup the generator refuses, rather than
  the condition alone, which would offer every row.
- **A form whose lookup offers only some rows is format 2 only.** A
  server older than this one refuses its stored request rather than
  offering every row.
- **Only equality, yes/no and "is empty".** No ranges, no "today", no
  condition on another field of the record (a later decision).
- **Nothing in the studio declares one yet.** A request names it; the
  studio's control is a later change. A version that has one and is
  regenerated in the studio keeps it in every proposal the studio asks
  for after, but the Choose step does not show it: only the generator's
  note in the Generate step says what the lookup offers.

## Alternatives considered

- **The policy, per role.** Buys a condition a back-office role is
  exempt from; costs the policy's one rule, that its terms are
  equalities to the verified context, and a rule the same for every
  person written once per role. Not chosen by the owner.
- **The presentation.** A presentation is a patch the server holds to the
  base it was made over (0030); a rule the server enforces at save is
  not one.
- **Hold every selection to the condition, an update's too.** Simpler,
  and it refuses the unrelated save the owner asked for: an order's note
  could not be changed while its customer is inactive.
- **Narrow `resolve` too.** A stored customer would show as an unnamed
  value, the label lost on every record that holds it.
- **A refusal of its own, "no longer offered".** Tells a probe an
  inactive customer from another tenant's, which 0018 forbids: one
  answer for every selection that is not this actor's to make.
