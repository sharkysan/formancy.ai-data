# 0198 — A page of records nobody waits for stops in the database, on a PostgreSQL client of the lists' own

- **Status:** accepted; amends [0044](0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md): a list's statement stops when its request is abandoned, where the database finished it; amends [0079](0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md): an export left by its client stops the page it is on and gives its connection's gate back at once; extends [0061](0061-a-lookup-statement-stops-when-its-request-is-abandoned-or-its-deadline-passes.md) and [0121](0121-a-postgres-lookups-cancel-is-sent-again-while-a-delivered-one-leaves-it-running.md): the cancel they give a lookup is a list's too, and moved to `sql/cancel.ts`; extends [0099](0099-a-browse-role-reads-any-table-or-views-rows-as-the-connections-account-does.md): a browse's page stops as a form's does; extended by [0236](0236-a-list-is-counted-up-to-ten-thousand-apart-from-its-pages-and-a-page-may-be-asked-for-by-its-place.md): a count of a list's records runs on the lists' client and stops with its request, and has the deadline a page has not
- **Date:** 2026-12-22
- **Deciders:** Daniel Bacher
- **Verified by:** on real databases, each statement made to wait behind a
  table lock and seen gone while the lock is still held; every case was
  watched failing on 2026-12-22 against the code before this record:
  - `packages/data-postgres/src/list-limits.integration.test.ts`: a page
    given up on stops, rejects with exactly the reason and leaves its
    connection to the next; one given up on already sends nothing; without
    a client for lists nothing is cancelled and the write after it is made;
    a page another's late cancel stopped runs once more; and under
    REPEATABLE READ, given up on at the table's lock, its connection is in
    no transaction after. Each also failed alone with its own piece of
    `list-run.ts` undone: no cancel sent, one sent on the shared client, no
    second run behind the lock, no cancel there.
  - `packages/data-sqlserver/src/list-limits.integration.test.ts`: the
    same stop, at once, and the write queued behind it on the one
    connection is made.
  - `packages/data-server/src/routes/runtime-lookup-limits.integration.test.ts`,
    over HTTP on both engines: an abandoned page stops, and the trail says
    `abandoned`; and on PostgreSQL only a list waits as `formancy-data
    lists`.

  Over fake ports, in `packages/data-server/src/routes`:
  `runtime-lists.test.ts` and `admin-browse.test.ts`, a page stopped and
  audited 499 `abandoned`; `runtime-exports.test.ts`, the page an export is
  on stopped and its gate given back; each watched failing with no signal
  passed, the request never answered. `runtime-save.test.ts`, a save whose
  client left reads its rows and saves them, watched failing with that
  read's signal aborted. `packages/data-core/src/signal.test.ts` holds
  `NEVER_STOPPED`.

## Context

The host page's grid aborts the request for a page it no longer wants: a
person sorts again, picks another view or leaves the form. The abort
reached the server and stopped there. The routes passed no signal to the
adapter (0044), so the database read, sorted and answered the page for
nobody, on a pooled connection the next page then waited for. Search as a
person types, which is planned, would send a page for every pause.

A lookup's statement has stopped with its request since 0061. What it
learned is what decides here. SQL Server's attention travels on the
statement's own connection and can stop nothing else. PostgreSQL's cancel
travels on a connection of its own, and one that arrives late stops
whatever the backend runs next.

## Decision

**A list takes its caller's signal**, `RecordAdapter.list(request,
signal)`, last and required, under the contract a lookup's has: given up on
already, it sends nothing; given up on while its statement runs, the
database is told to stop it; either way it rejects at once with exactly the
signal's reason. The list route, an administrator's browse and an export
pass the signal `routes/abandoned.ts` aborts when the client leaves. Such a
request is answered 499 `abandoned`, which only the audit trail reads.

**A save's read of its rows is never stopped.** A save goes on after its
client leaves (0031), so it passes `NEVER_STOPPED`, by name.

**PostgreSQL's lists run on a client of their own**, `formancy-data lists`
in `pg_stat_activity`, opened by `drivers.ts` beside the records', the
lookups' and the actions'. A late cancel there can stop only another list,
which is a read and runs once more. An embedder hands that client over as
`createPostgresRecords(sql, { lists })`. Without it lists run on `sql` and
are never cancelled there, because what a late cancel stopped could be a
write, which 0015 never runs twice: the caller is answered at once, and the
statement finishes as it did before.

**A page asked again behind the table's lock (0041) stops there too.** On a
connection whose isolation is not READ COMMITTED the page is read a second
time in a transaction that locks the table first. The cancel ends the
statement the transaction is on, and its ROLLBACK follows.

**A list has no deadline of this server's.** A lookup's default is derived
from measured lookups (0061), and no list has been measured. And a lookup
refused can be narrowed by typing on, where a page refused leaves a person
with no page.

## Consequences

**What it buys.** A page nobody waits for costs the database what it had
read by then, on both engines, and gives its connection to the next. An
export whose client left no longer refuses every other export through its
connection until its page has run.

**What it costs.**
- **One more client per allowlisted PostgreSQL database**, four in all, each
  a pool at the driver's default of ten connections, opened as it is used
  and kept. A database whose `max_connections` was counted for three needs
  counting again, for each server process.
- **A list stopped by another list's late cancel runs twice**, and so does
  one stopped by an operator's own `statement_timeout` on the account. One
  stopped twice is answered `unavailable`.
- **A page somebody waits for is still bounded by nothing of this
  module's**: mssql ends it at its default 15 seconds, and PostgreSQL runs
  it to its end.
- **An export past its own deadline still finishes its page**, and keeps its
  connection's gate until then (0079). Only a client that left stops it.
- **An export's gate no longer waits for its statement** once its client
  left, so where a cancel cannot be delivered, a second export runs beside
  the first one's last page.
- **Behind a proxy the abort arrives only if the proxy closes its own
  connection** when its client goes, as for a lookup (0061). No test holds
  that.
- **`RecordAdapter.list` has an argument more**, which every caller of it
  outside this repository adds.
- The published performance figures were measured before this and are not
  measured again for it (0084). No list is among them.

**What it forecloses.** Nothing. A deadline for a list needs the
measurement 0044 describes first.

## Alternatives considered

**The records' client, as before, with a cancel.** One client fewer. A late
cancel could stop a write, whose outcome nobody would then know.

**The lookups' client.** One client fewer, and a late cancel lands on a read
either way. Ten slow pages would fill its pool, and every lookup would wait
for a connection past its deadline, 808 ms by default.

**A deadline for every page, or PostgreSQL's `statement_timeout`.** It would
bound the page somebody waits for as well. The number would be a guess, and
`statement_timeout` is a second clock beside the signal, on one engine only.

**Requiring the lists' client in `createPostgresRecords`.** No embedder
could then miss the cancel. Every embedder's code would stop working for
it, where leaving it out is safe and only as slow as before.
