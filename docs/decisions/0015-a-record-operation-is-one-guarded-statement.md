# 0015 — A record operation is one guarded statement, canonical in and out, never retried

- **Status:** accepted; extended by [0031](0031-an-answer-lost-after-a-write-is-unknown.md): a lost answer is carried to the host as unknown, and a test on both engines fails if anything replays it; narrowed by [0041](0041-the-runtime-refuses-what-drift-blocks.md): a read carries the table's description, and a write the definition it was decided over, refused `schema-changed` and not written when the table no longer has it; extended by [0043](0043-a-child-forms-rows-are-reached-only-through-a-parent-its-policy-admits.md): the WHERE that locates a record carries every through, the read that tells stale from not-found included; extended by [0044](0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md): `RecordAdapter.list`, one statement for a page of records and the table it was read from; extended by [0050](0050-a-record-is-deleted-one-at-a-time-by-its-token-and-the-version-its-person-read.md): `RecordAdapter.delete`, one guarded statement that deletes one row or none, never retried; extended by [0079](0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md): a file of records is many statements, each a list page's, each guarded, none retried, and a page that fails ends the file with its refusal; extended by [0113](0113-a-form-over-versions-changes-the-open-one-from-a-date.md): a change from a date is one statement on PostgreSQL, and on SQL Server an UPDATE and an INSERT in the one batch every write already is, committed or rolled back together; narrowed by [0155](0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md): a record and the rows of its together children are saved in one transaction of many guarded statements, none retried -- on SQL Server one batch, as 0113's change from a date is -- through `POST /v1/forms/:id/records/save`: data-core plans the one request, and each adapter runs it; extended by [0160](0160-an-action-runs-in-one-transaction-that-locks-the-record-moves-its-version-and-calls-the-routine-guarded-and-never-retried.md): an action's run is one transaction of two guarded statements on PostgreSQL and one batch on SQL Server, through a port of its own, bounded to one record and never retried; extended by [0165](0165-an-action-runs-over-a-selection-of-up-to-a-page-of-records-in-one-transaction-locked-in-key-order-all-or-nothing.md): a run over a selection is bounded to one page of records rather than one, still one transaction, never retried; extended by [0173](0173-chosen-records-are-deleted-each-on-its-own-with-one-answer-per-record.md): the chosen records of a page are deleted by a loop of the server's, each record one guarded statement in its own transaction, never retried, so the port still holds no bulk write; extended by [0175](0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md): the chosen records of a page are changed by a loop of the server's, each record one guarded update in its own transaction, never retried, so the port still holds no bulk write; extended by [0183](0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md): a file's lines are created by the loop of 0173, each line one guarded insert in its own transaction, never retried, so the port still holds no bulk write
- **Date:** 2026-10-09
- **Deciders:** Daniel Bacher
- **Verified by:** both adapters' record and lookup suites, against real
  servers: `packages/data-postgres/src/records.integration.test.ts` and
  `lookups.integration.test.ts` (0016), and
  `packages/data-sqlserver/src/records.integration.test.ts`,
  `records-failures.integration.test.ts` and `lookups.integration.test.ts`
  (0017). Each reads every fixture edge value back exactly, runs two concurrent
  updates with one expected version and gets one winner and one `stale`,
  returns `not-found` for another tenant's record exactly as for a missing
  one, translates each constraint the fixture can provoke, and never retries
  a write whose outcome is unknown. `discovery.integration.test.ts` in both
  checks that discovery through `DatabaseAdapter.discover` is the same
  snapshot, by fingerprint, as calling discovery directly. This line was
  written when the contract had no implementation and said it would be
  updated when the suites landed; it now is.

## Context

The spike (0006, 0007) answered the questions plan section 12 left open, and
each answer constrains the write path:

- Both drivers lose exact values by default somewhere. `tedious` returns
  `decimal(18,4)` as a JavaScript number and `date` as midnight UTC;
  `postgres.js` returns whatever the composition root configured. A `bigint`
  key bound as a JavaScript number addresses a different row on both engines.
- Optimistic concurrency holds on both: a stale `rowversion` or version-column
  update affects 0 rows. Under REPEATABLE READ PostgreSQL raises `40001`
  instead.
- `sql('a.b')` in `postgres.js` quotes a dotted name as two identifiers.
- A text length the codec accepted can still be refused: SQL Server's UTF-8
  `varchar(n)` counts bytes.

## Decision

`RecordAdapter` — `read`, `insert`, `update` — is a port of its own beside
`LookupAdapter`, not more methods on `DatabaseAdapter`, so the lookup and record
halves can be built and tested apart.

- **Canonical in, canonical out.** Values arrive as a codec returned them and
  are bound from that text; values leave converted to text in SQL, never
  through the driver's number or date handling.
- **One guarded statement per write.** An update names the key, the trusted
  filters and the expected version in one `WHERE`, and for a version column
  increments it in the same statement. Nothing can change between check and
  write.
- **Not found is not forbidden.** A record outside the filters does not exist
  for the call, so another tenant's row is never disclosed by a different answer.
- **Errors are values.** A database refusal is a `RecordFailure` with a stable
  code; `40001` is `stale`. Only a programming error throws.
- **An ambiguous write is never retried.** A connection lost after a write was
  sent is `unknown-outcome`, and the host reconciles (plan section 12).
- **Identifiers are quoted one part at a time** by the adapter, from the
  request, never with a helper that splits on dots.

## Consequences

**What it buys.** The server composes three ports per connection and can test
each against a fake; both adapters are held to one set of failure codes, so a
form shows the same message whichever engine refused.

**What it costs.** Every read converts every column to text in SQL, which is
slower than letting the driver parse and makes each adapter's SELECT list
engine-specific. A failed update costs a second query to tell `stale` from
`not-found`. `unknown-outcome` pushes real work onto the host, which must be
able to look a record up by something other than an identity it never received.

**What it forecloses.** Automatic retries of writes, and bulk writes, in this
port.

## Alternatives considered

**One `DatabaseAdapter` with every method.** Rejected: one interface with a
dozen methods for two implementations, and three parallel pieces of work forced
through one file.

**Pessimistic locking (`SELECT … FOR UPDATE` / `UPDLOCK`) between read and
write.** Rejected: a form is open for minutes, and a lock held across a person
thinking is a lock held across a lunch break.

**Let the driver parse values.** Rejected by the spike: on both engines the
default is lossy somewhere, and differently.
