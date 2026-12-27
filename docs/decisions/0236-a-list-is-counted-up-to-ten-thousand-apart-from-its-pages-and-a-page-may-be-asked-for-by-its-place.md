# 0236 — A list is counted up to ten thousand, apart from its pages and under a deadline, and a page may be asked for by its place

- **Status:** accepted; amends [0044](0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md): how many records a list holds can be asked, once and by a request of its own, where a page still carries no total; amends [0108](0108-a-forms-list-pages-after-the-last-row-it-showed-found-again-by-its-key.md): a page may start after a number of rows as well as after a row, where it could only be walked to; extends [0061](0061-a-lookup-statement-stops-when-its-request-is-abandoned-or-its-deadline-passes.md): a count stops at the lookups' deadline; extends [0198](0198-a-page-of-records-nobody-waits-for-stops-in-the-database.md): it runs on the lists' client and stops when its request is abandoned
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Verified by:**
  both adapters' `list.integration.test.ts`, against the fixture's default
  images, each case declared with `covers()` and its expectation written
  once in `LIST_PARITY` (`@formancy/data-fixtures`): `list: place` -- a page
  after a number of rows is the page a walk reaches there, from within a
  page, at the last row and past it, and under every order `list: after`
  walks; `list: count` -- a count is the number of rows the pages show,
  nothing narrowed and under a search, a filter, a parent and a through,
  another tenant's parent counting none, and is counted no further than it
  is asked to. Both adapters' `list-limits.integration.test.ts` -- a count
  given up on is gone from the database while the table it waits for is
  still locked, and leaves its connection to the next; on PostgreSQL, one
  under REPEATABLE READ is taken again behind the table's lock. Both
  adapters' `lookups-sized.integration.test.ts`, on a million customers --
  the rows a count reads, by the plan of the statement sent.
  `packages/data-server/src/routes/runtime-lookup-limits.integration.test.ts`,
  over HTTP on both engines -- a count past the deadline is 503
  `count-timeout` and its statement is gone. These ask real databases, run
  in CI, and were not watched failing.

  Over fake ports, each watched failing on 2026-12-27 with the piece it
  names taken out: `routes/runtime-counts.test.ts` -- the port is handed
  the list's own request and one past the bound; whoever a list refuses is
  refused in the same words before the port is asked; a table that no
  longer fits the form refuses the number as it refuses the page; the
  deadline stops the count and is cleared once it answered; a client that
  left is audited 499 `abandoned`; the audit says `count` and nothing the
  person sent. `packages/data-core/src/records/list-query.test.ts` -- what
  a count's body may hold, and `skip` up to the bound and never beside a
  cursor. `records/plan-list.test.ts` -- a count is planned as its list, and
  is exact at the bound. `packages/data-client/src/transport.test.ts` --
  exactly the routes' keys travel, and an answer that is no count is
  `unexpected`.

## Context

A list says "Rows 1–50; more follow" and offers Previous and Next. A
person asked why it has no real pager, which is the question a person has
in front of a list: how much is there, how far in am I, and take me to the
end or the middle. The list could answer none of them. 0044 gave a page no
total, because a `count(*)` on every page reads every row the person may
see on every page. 0108 made a page continue after a row, and foreclosed a
page asked for by its number.

Both reasons are about doing it on every page and without limit. Nobody
turns to the hundredth page of a list to find a record; they search. The
number helps while it is small enough to mean something, and past that
"more than 10,000" says the same: narrow this.

## Decision

**A list is counted by a request of its own.** `POST
/v1/forms/:id/records/count` takes a list's `search`, `parent` and
`filter`, and nothing else, and answers `{ count, more }`. A page is as it
was and waits for no count: a host asks once for a list, when its first
page has more, and not for each page. No sort, which changes no count, and
a property that would choose a page is `malformed`.

**It is exact up to `COUNT_BOUND`, ten thousand, and `more` past it.** The
statement counts rows up to one past the bound and stops there, so what it
reads does not grow with the table where nothing narrows the list. Two
hundred pages of fifty are more than anybody turns by hand.

**It is the list's own plan.** `planCount` is `planList` with no order and
no page: the read filter, every through, the parent, the filter and the
search, refused for exactly what the list is refused for, since a number
of rows a person may not list is a fact about them all the same. Each
adapter writes the condition once for both statements (`listed` in its
`records/list.ts`). The table's description comes with the count in one
statement, and the count is decided over it as a page is (0041).

**It has a deadline, the lookups'** (`FORMANCY_DATA_LOOKUP_DEADLINE_MS`).
A page has none, because a page refused leaves a person with no page
(0198). A count refused leaves them their page and "more follow". A filter
few rows match has every row the person may see read before the count can
say so, which is what a search in a lookup reads and what that deadline
was derived from. Past it the answer is 503 `count-timeout`, a code of its
own, since the same count would take as long again. A count whose client
left is stopped as a page is.

**A page may be asked for by its place.** A list's body takes `skip`, how
many rows of the order come before the page, from none to the bound, and
refuses one beside `after`: a page has one place to start. The adapters run
it as the offset a browse has always had. A page turned to goes on by its
own `next`, so only the turn itself counts rows.

**The client** has `count`, and sends `skip` where it is given one. The
number of a count goes into no log line and no audit event.

## Consequences

**What it buys.** A host can say "Rows 101–150 of 1,240" and offer a last
page and a page by its number. The host page here does with the record
after this one.

**What it costs.**
- **One more statement for each list opened, searched or filtered** that
  has more than a page. It reads as many rows as it counts: ten thousand
  and one where nothing narrows a large list. It sorts nothing.
- **A search or filter that few rows match reads every row the person may
  see**, once more than the page itself did, up to the deadline. The
  figures time a lookup's search that no customer matches, which reads the
  same hundred thousand rows and sorts none, at 44 ms on PostgreSQL and
  40 ms on SQL Server (median, [performance.md](../performance.md)). A
  count is not among them. The sized suites print how long one took on a
  CI runner, once and cold: on 2026-12-27, 17 ms on PostgreSQL and 86 ms on
  SQL Server for the ten thousand of a list nothing narrows, and 356 ms on
  SQL Server for a search nobody matches, which it ran on one thread.
- **A count holds a connection of the lists' client** on PostgreSQL, and of
  the one pool on SQL Server, for as long as it runs, so many slow counts
  at once make pages wait, for the deadline at most.
- **A deployment that set the deadline for its lookups set it for its
  counts.** There is no setting for one alone.
- **A page asked for by its place reads every row before it**, up to the
  bound, and a row stored or deleted before it since moves what it holds:
  the row a person last saw at its edge can be shown again or missed. 0108's
  walk has neither, and Next still walks.
- **The number is of a moment.** Rows stored and deleted after it are not
  in it, and no page corrects it: a host counts again when it has changed
  something itself.
- **Past ten thousand there is no last page**, and no page beyond the bound
  by its number. Sorting the other way reaches the end.
- **`RecordAdapter` has a method more**, `count`, which an adapter written
  outside this repository adds, and the audit an operation more, `count`.
- **A server from before this has no such route**, and answers it 404; the
  client says that as any refusal. It refuses a `skip` as `malformed`.
- **A deployment behind a Cloudflare Tunnel runs `tunnel-config` again**
  (0037): until then its runtime door forwards no count, which fails closed.

**What it forecloses.** Nothing. The bound is one number, and raising it
raises what a count and the deepest page read, in proportion.

## Alternatives considered

**The count in the page's answer.** One request fewer. The first page would
wait for it, which is the wait 0231 to 0233 took off the start, and every
page would carry it.

**A count without a bound.** An exact number of a million rows is a scan of
a million rows for a figure nobody turns pages by.

**The planner's estimate** -- `reltuples`, `sys.dm_db_partition_stats`.
Free, for a whole table. For one person's rows under a filter it is a
guess, often wrong by a factor, and an estimate that says 0 over a page of
rows is worse than no number.

**A setting for the bound, or for the deadline of a count.** Nobody has
asked for another number, and each setting is one more an operator reads.

**A page's number resolved to a cursor by the server**, so that `after`
stays the only way to start. The statement that finds the row at that place
reads the same rows, and a second one then reads the page.

**A pager of the pages walked so far.** It would say "3 of 3" until Next
finds a fourth, which is what the list already says in other words.
