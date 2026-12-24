# 0206 — A filter's condition may hold several values of a field

- **Status:** accepted; extends [0104](0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md): a condition on a column may name several values, one of which a row holds; extends [0131](0131-a-person-types-a-grids-filter-as-a-line-and-sees-each-condition-as-a-chip.md): the filter line joins the values after one `=` by `or`; extends [0135](0135-a-lookup-field-filters-by-the-record-it-refers-to.md): a lookup field filters by one of several records; extended by [0208](0208-a-columns-panel-ticks-several-of-its-values.md): the host page's panel ticks several values, and a lookup's records
- **Date:** 2026-12-24
- **Deciders:** Daniel Bacher
- **Verified by:**
  - `packages/data-core/src/records/any-of.test.ts`: what offers it, and a
    boolean not; a body's values read as given, refused when they are none,
    not text or one of them twice, and counted over the whole filter; each
    value planned as its equality, two spellings once, one value as an
    `equals`, a value not held refusing the whole; a record's key held
    together; what an adapter is handed, and a page after a row still
    ordered by the column it filters; and two views that name the same
    values in another order one view. Watched failing with fifteen faults,
    one at a time: the bound counted by condition, a value not held left
    out, a key's columns compared apart, alternatives over two columns
    among them.
  - `packages/data-core/src/records/filter-line-values.test.ts`: the line
    reads, writes and offers the values an `or` joins, refuses a condition
    after `or` in words that say what `or` does, and an `or` where no
    further value may come. Watched failing with ten faults.
  - The shared case `column filter: several` (`COLUMN_FILTER_PARITY`), run
    by both `list.integration.test.ts` suites: text exact, numbers, a
    decimal, days, codes under a case-insensitive collation, a lookup's
    records and a line's under its through. Tenant 2 has the customer
    number that comes last among the values, so an `or` outside its
    parentheses would list it; `column-filters.test.ts` holds the case to
    that. `list: related` has one through a lookup, whose last value the
    lookup's filter hides.
  - `apps/host/src/filter-line.test.tsx`, on both engines against the real
    server: `amount = 3 or 1` beside another condition is one condition of
    the list's body, one chip, and the rows with either.
  - `apps/host/src/filter-terms.test.ts`, `known-records.test.ts`,
    `views.test.ts` and `filter-draft.test.ts`: the chip's words, the
    records' labels asked for together, the view a grid is on, and the
    panel keeping what it cannot draw. `apps/studio/src/view-form.test.ts`
    and `list-views.test.tsx`: a value on each line, said, stored and
    opened again, and a lookup's records kept. Watched failing with seven
    faults.

## Context

A person who wants the open orders wants the placed ones and the shipped
ones. A filter could not say so: 0104 joins its conditions by AND, one per
field, and each condition compared a column with one value or one range. So
the question took two lists read one after the other, or a view for each
state, and the filter line answered `or` with "There is no or".

The host page's funnels (0205) set one value of a state for the same
reason: a list of boxes to tick, which is what a person used to
spreadsheets expects there, needs a condition that holds several.

## Decision

**A condition may be `any-of`, with `values`** (`FilterCondition`,
`packages/data-core/src/runtime.ts`): a row holds it when it holds one of
them. It is one condition on one field, so a filter is still a set of
conditions that must all hold, each field once.

**It means what `equals` means, several times.** Each value is spelled as
its column holds it by the function that spells an equality's, two that
spell one value -- `7` and `07` -- are compared once, one value left is
planned as a plain `equals`, and a value the column cannot hold refuses the
whole condition: left out, a person would see fewer rows than they asked
for and not be told. It is offered wherever `equals` is, a boolean aside,
of whose two values one is `equals` and both are `not-null`. A lookup
offers it by its records' tokens, and a column through a lookup (0139) as
the column does.

**A record's key stays whole.** One of several records of a lookup whose
key has two columns is planned as each record's columns together
(`RecordFilter`'s `any-of`, a list of values, each a list of comparisons
that all hold), so tenant 1's 2001 and tenant 2's 1001 never find tenant
1's 1001.

**Each adapter writes each value's own comparison, joined by `or`, in
parentheses.** The comparison is the one it already writes for that value
alone, so text is exact under every collation without a second spelling of
what exact means. The parentheses are not style: the statement joins its
conditions by `and`, the policy's row filter among them, and an open `or`
would list every row its other side holds for, another tenant's among them.
`listTerms` holds what may stand between them, at run time: at least two
values, each over the same columns as the first and by equality alone.

**A filter names at most 100 values in its `any-of` conditions, all
together** (`ANY_OF_MAX_VALUES`). SQL Server takes 2100 parameters in one
request. A value binds one, and a record one for each column of its key, of
which a SQL Server foreign key has at most 16: a hundred records of the
widest key bind 1600, and the rest is the statement's own. More is refused
as `not-filterable`, in a sentence with both numbers. The bound is worked
out, not measured, and what a list of a hundred values costs on a large
table is not measured either.

**The filter line says it as a person does**: `status = placed or shipped`
(`packages/data-core/src/records/filter-line.ts`). `or` joins the values
after one `=` and nothing else, and the line offers it there and then the
values not named yet. A whole condition after `or`, as SQL has it, is
refused with what `or` does.

**A view may hold it**, an administrator's and a person's own, with typed
values alone: none is relative to today or to the person (0125). Two views
that name the same values in another order ask the same, and are one; the
host page decides which view a grid is on by the same function,
`conditionText`. The studio's view form takes one value on each line, and
keeps a lookup's records another client stored, as it keeps one (0135).

The host page's chips say the condition, and a column's panel keeps one it
cannot draw (0205). The panel's boxes to tick are the next change.

## Consequences

**What it buys.** "Placed or shipped" is one line, one chip, one view and
one export, on a state, a list, a number, a day, a uuid and a lookup.

**What it costs.**
- A client of an earlier release takes no form that offers `any-of`: the
  data client refuses an offer it does not know, and every form whose list
  has a text, a number, a date or a lookup now offers it. Upgrade the
  clients first, then the server; a new client reads an older server's
  forms, which offer it nowhere.
- A server of an earlier release refuses a filter or a view holding it, as
  it refuses 0130's `exclusive`; and a server rolled back past this release
  does not serve a published version whose views hold one, nor offer the
  own views of a person who keeps one.
- "One of these, or empty" cannot be said: NULL equals nothing, and a field
  takes one condition.
- A hundred values is a choice inside a limit that is SQL Server's.
  PostgreSQL would take more.

**What it forecloses.** Little: a condition with one value is what it was,
and a filter that joined whole conditions by `or` could still be added
beside this one, at the price 0104 names for it.

## Alternatives considered

**One statement with `in (…)`, or `= any($1)` with an array.** Shorter,
and one parameter on PostgreSQL whatever the count. But it compares once,
in the column's own collation, and this module's equality on text is two
comparisons on PostgreSQL and three on SQL Server (0028); each engine would
need a second spelling of "exactly", which could drift from the first. And
an array is the one parameter whose type postgres.js infers.

**`or` between any two conditions.** What SQL offers, and what a tree of
conditions would need: brackets, a precedence to explain, and a filter a
panel or a chip cannot show as one thing about one column. Nobody has asked
for an order that is placed or above 1000.

**`status in (placed, shipped)` in the line.** It adds brackets and a
comma to a line whose words are otherwise a person's own, and a comma is
part of values people have today (`contains a,b`).

**Offer it only where the page knows the values** -- a state, an enum, a
check's list, a lookup. The server's offer is by a column's kind, and does
not know which of them a page can list; three order numbers from an email
are a fair question too.

**Bound each condition rather than the filter.** Easier to say, and two
conditions of a hundred records would pass the bound and fail in the
driver.
