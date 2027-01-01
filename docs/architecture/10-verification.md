# 10. Verification

What is checked, how, and what each check actually proves. The organising
principle is **one expectation, two engines, real servers**: database
behaviour is proved against a real server of each kind
([0003](../decisions/0003-real-databases-in-every-test-run.md)), and a case
both engines share is written once and asserted through each adapter
([0005](../decisions/0005-one-fixture-written-twice.md),
[0028](../decisions/0028-filters-labels-and-refusals-mean-the-same-on-both-engines.md)).
Every gate is a job of one workflow, `.github/workflows/gates.yml`, which CI
calls on every pull request and a release calls before it publishes, so a
release passes exactly what CI does
([0035](../decisions/0035-a-release-report-is-derived-from-the-run-that-gated-it.md)).

## 10.1 Real servers, both engines, every run

Every adapter behaviour is tested against PostgreSQL and SQL Server started
through testcontainers. Each engine has a default image, `DEFAULT_IMAGES` in
`packages/data-fixtures/src/images.ts`, which every suite runs, and a
matrix, `MATRIX_IMAGES` beside it, the default first: the `test-images` job
runs data-fixtures and each engine's adapter suite on every other image of
it, `FORMANCY_IMAGES` choosing the image for the leg
([0067](../decisions/0067-the-adapter-suites-run-on-every-image-of-a-per-engine-matrix.md)). What the versions of one engine disagree on is a row of
`VERSION_FACTS` (`packages/data-fixtures/src/versions.ts`), asserted on
every leg by the major its server answered and never skipped. The table on
the guide's *What it is tested on*, `docs/guide/tested-on.md`, is generated
from what is installed and names the matrix. A file that needs an image of
its own names it:
`packages/data-postgres/src/discovery-pg18.integration.test.ts` names
PostgreSQL 18 for one catalog fact, a NOT NULL added NOT VALID, which it
holds to read as the nullable column and unvalidated check that the same
rule spelled as a check reads as
([0077](../decisions/0077-a-not-null-added-not-valid-is-read-as-the-unvalidated-check-it-is.md)), and
`packages/data-server/src/routes/admin-untested.integration.test.ts` names
PostgreSQL 14, outside the matrix, to show that a server this release was
not tested on is said to be untested and is served ([0068](../decisions/0068-a-snapshot-records-the-server-it-was-read-from-and-nothing-refuses-a-server-discovery-can-read.md)); the report names
such an image as outside the matrix, with its files.

Some engine facts are measured before anything is designed on them.
`packages/data-postgres/src/save-facts.integration.test.ts` and
`packages/data-sqlserver/src/save-facts.integration.test.ts` hold what a
save of a record with its rows in one transaction rests on: plain statements through each adapter's own driver, on
tables of the file's own, with no product code run, on every image of the
matrix. A measured fact has no code to revert, so each case was watched
failing with the opposite asserted, on the default images, PostgreSQL
17.11 and SQL Server 2022 CU27, on 2026-11-15; what the other images
answer, their legs show.
[0155](../decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md)
rests on them, and names these files in its Verified by.

| Engine | What was measured | Why a save needs to know |
|---|---|---|
| PostgreSQL | Under REPEATABLE READ neither `SET LOCAL` nor `LOCK TABLE` takes the transaction's snapshot, and a `select set_config(...)` does | A save sets its timeouts and takes its lock before its first read; had either taken the snapshot, its count would miss a row committed after it |
| PostgreSQL | `LOCK … IN ROW EXCLUSIVE MODE` is refused, 42501, to an account granted UPDATE on a column alone, which may make that update; UPDATE on the table is enough | Under any isolation but READ COMMITTED a save locks every table it writes, the record's among them, so a column grant alone does not let it save, as [0041](../decisions/0041-the-runtime-refuses-what-drift-blocks.md) records for every read and write on that path ([11.2](11-risks-and-debt.md#112-known-limitations-by-area)) |
| PostgreSQL | Under REPEATABLE READ a `FOR NO KEY UPDATE` that waited on a holder that only locked the row is let through when the holder commits, and its count misses the holder's committed rows | Serialising saves of a record's rows by locking the record's row, its version kept, would let two saves pass a bound together |
| PostgreSQL | Two transactions each moving the record's version, then counting: the second waits on the first, then finds no row to move under READ COMMITTED and is refused 40001 under REPEATABLE READ | Moving the version is what keeps the second save's rows out, under either isolation |
| SQL Server | A rowversion table's `set c = c` moves the rowversion, for a value and for NULL, and keeps the value | It is how a save of rows alone would move a rowversion record's version |
| SQL Server | That touch fires the table's AFTER UPDATE trigger once for the row, and in it `UPDATE()` is true for the column set and false for one not set | A record's own triggers fire on a save of its rows alone, and one that refuses a change to a column would refuse every touch of that column |
| SQL Server | `SET LOCK_TIMEOUT` sent inside `sp_executesql` bounds a lock wait after it in that request, 1222, and ends with the request; sent as a batch of its own, it outlives the request on the pooled session | A save's lock timeout bounds the save, and not the next request on its connection |
| SQL Server | The race of the fourth row, under locking READ COMMITTED and under READ_COMMITTED_SNAPSHOT: the second waits, then finds no row to move | As the fourth row; and an UPDATE under row versioning still waits for the row it updates |
| SQL Server | A transaction that wrote a table, or reached it by a cascade that removed no row there, keeps an ALTER of it, a unique index, a trigger created or enabled on it and a foreign key onto it waiting to its end, 1222; a DENY DELETE there does not wait. Measured once the save was built, on 2026-11-16 | A save's batch checks a table's definition, its INSTEAD OF triggers and a delete's reach after the first step on each alone, which holds for the catalog and not for a permission ([11.2](11-risks-and-debt.md#112-known-limitations-by-area)) |
| SQL Server | Under locking READ COMMITTED a count of one parent's rows waits on another transaction's uncommitted row of another parent where the foreign key has no index, and not where it has one; two such transactions deadlock, 1205. Measured on 2026-11-16 | Saves of different records can wait on each other at the count, and one be answered `unavailable` ([11.2](11-risks-and-debt.md#112-known-limitations-by-area)) |

There is no mocked driver, no `--skip-db` flag and no environment variable
that turns a suite into a no-op. That no mock exists is **not mechanically
enforced**: nothing fails if somebody adds one, and 0003 says it is held by
review and by `CLAUDE.md`.

In the packages a file that starts containers is named
`*.integration.test.ts`. `@formancy/data-client` and `apps/host` start both
databases once per run in a vitest `globalSetup`
(`packages/data-client/src/test-databases.ts`,
`apps/host/src/test-databases.ts`), so every file there needs Docker;
`data-core`, `data-identity`, `apps/examples` and `apps/studio` need none.
A host file fails when a connection it opened is still open or connecting
after its own `afterAll`, naming the test that opened it
(`apps/host/src/test-connections.ts`, over Node's `net.client.socket`
channel); one opened after that, by a request the file left being
answered, it does not see. `@formancy/data-client`'s suite has no such
check.
The whole product runs over HTTP into the real server and through the real
drivers on both engines in `packages/data-server/src/e2e.integration.test.ts`
([0025](../decisions/0025-each-adapter-owns-its-driver.md)).

A SQL Server container that never says it is ready fails its start with
testcontainers' sentence and, after it, how Docker says the container
ended -- running or not, its exit code, whether the OOM killer stopped it
-- and 40 of the lines it wrote, from its fatal error where it wrote one,
asked before testcontainers removes it;
every container a starter starts is labelled with the file that asked for
it. `packages/data-fixtures/src/unready.integration.test.ts` kills one with
SIGKILL while it starts and holds the report to what Docker and the
container said. Two starts of SQL Server 2025 on CI stopped before they
were ready, on 2026-10-17, and said nothing more; memory, measured, does
not explain them, and their cause is not established
([0082](../decisions/0082-a-sql-server-container-that-never-becomes-ready-says-how-it-ended-and-is-given-no-memory-bound.md)).
Three more, on 22 and 23 December 2026, crashed by themselves with exit code
1. A container that does is started once more, a second crash fails, and the
release report's *Tested on* names every server started so; the same file
crashes one with SIGABRT and holds the start after it and its record
([0202](../decisions/0202-a-sql-server-container-that-crashes-before-it-is-ready-is-started-once-more-and-the-report-says-so.md)).

What it costs: a developer without Docker cannot run the adapter suites, and
the first run pulls SQL Server's image, which is large. Only the adapter
suites and data-fixtures run per image: the server's, the client's, the
host page's and the studio's suites, the browser gates and the composed
stack run the defaults alone, so what they do on another version is not
seen (0067). The images are moving tags, so two runs of one commit can test
different builds; the release report names the version and digest each
server answered, which reports the difference and does not prevent it.

## 10.2 One model, one expectation

`@formancy/data-fixtures` is private test support and never published
([0005](../decisions/0005-one-fixture-written-twice.md)):

- **One business model in two dialects**,
  `packages/data-fixtures/fixtures/postgres.sql` and
  `packages/data-fixtures/fixtures/sqlserver.sql`, with identically named
  constraints, beside a restricted reader and the order form's own account.
  `packages/data-fixtures/src/load.test.ts` holds the two files to the same
  constraint names, and to the routines the model gives each engine, and
  every PostgreSQL file to closing each dollar quote it opens, since
  PostgreSQL parses a file sent as one query before it runs any of it.
- **The neutral truth and one comparator.** `FIXTURE_MODEL` says what
  discovery must report, per engine where the engines genuinely differ, and
  `packages/data-fixtures/src/conformance.ts` reports every disagreement as a
  sentence. `FIXTURE_ROUTINES` says the same of the fixture's routines when
  a scope asks for them, and who of the owner, the reader and the writer
  may execute each, and `routineDisagreements` holds an account that is not
  the owner to each routine, or to a `routines` gap that covers one it may
  not execute
  ([0158](../decisions/0158-a-snapshot-records-the-routines-in-scope-when-asked-and-only-then.md)).
  Each adapter's discovery suites assert the lists are empty;
  `packages/data-fixtures/src/conformance.test.ts` holds the comparators
  themselves. PostgreSQL's alone, `STATES_MODEL` says what discovery of
  the `states` schema of enums and domains must report, which
  `packages/data-postgres/src/states.integration.test.ts` holds through
  the same comparator and `packages/data-fixtures/src/states.test.ts` holds
  the comparator to -- an enum's labels in order, a column's domains and
  what data-core reads of their checks, and none on a column of none
  ([0170](../decisions/0170-an-enum-is-a-select-of-its-labels-and-a-domain-whose-check-lists-its-values-a-select-of-them.md)). No SQL Server suite runs it, and it is no shared case:
  SQL Server has no enum. Its operations, against a real server, are
  `states-records.integration.test.ts` and `states-drift.integration.test.ts`
  beside it, written without one and run first in CI.
- **One expectation per shared case**: filters, labels and refusals in
  `packages/data-fixtures/src/parity.ts`
  ([0028](../decisions/0028-filters-labels-and-refusals-mean-the-same-on-both-engines.md)),
  changes to a form's own table in
  `packages/data-fixtures/src/drifting.ts`
  ([0041](../decisions/0041-the-runtime-refuses-what-drift-blocks.md)),
  lists, deletes, cascades, uuid keys and a column's constant default --
  each engine's spelling, one starting answer, what the database stores
  (`defaults.ts`, 0149, whose spellings `defaults.test.ts` beside it also
  holds to data-core's reading without a server) -- what the server
  stamps, against each engine's own clock read before and after the
  write, per engine where the
  clocks differ (`stamps.ts`, [0153](../decisions/0153-the-server-stamps-who-wrote-a-record-and-when.md)) --
  and a check that lists a column's values --
  each engine's spelling read alike, one form, a listed value stored and
  read back, a value gone from the list refused by the database
  (`check-lists.ts`, [0152](../decisions/0152-a-column-whose-values-a-check-lists-is-a-select-of-them.md)) --
  and a write a trigger refuses in words for the person -- each write
  declined with its reason exactly, and a reason without the prefix, with
  a line break or past what SQL Server's THROW carries whole refused, the
  bound measured on SQL Server by THROWing each length through the write
  batch's shape
  (`declines.ts`, [0156](../decisions/0156-a-trigger-can-refuse-a-write-in-words-the-person-reads.md)) -- beside them, and a file of
  records in `packages/data-fixtures/src/exports.ts`: `export: shipments`,
  the bytes both adapters' lists must make through data-core's export, a
  double, a real and a zoneless timestamp's fraction where the engines
  spell a value their own way
  ([0079](../decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md)) -- and that file read back in
  `packages/data-fixtures/src/lines.ts`: `lines: shipments`, the
  shipments' file read by data-core into a twin of their table each
  adapter's `lines.integration.test.ts` creates, planned line by line by
  `planCreate`, inserted through the adapter and exported again to the
  same bytes but the key's column and the zoneless timestamp's, which the
  reading says it does not write
  ([0182](../decisions/0182-a-file-of-records-reads-back-to-the-answers-it-was-made-from-and-a-map-gives-any-csv-files-columns-their-fields.md)),
  and the options a file's label names in
  `packages/data-fixtures/src/labels.ts`: `labels: …`, over firms each adapter's
  `lookups-labels.integration.test.ts` creates under a collation blind
  to case and accents -- case and accents, whitespace a label cleans, a
  tab and a wide space inside a value, the separator inside a value, a
  missing value and a key's label, another tenant's firm, and the bound
  a page of options for each label sets -- each answered by `byLabel`
  ([0184](../decisions/0184-a-files-column-of-labels-fills-its-lookup-where-exactly-one-option-bears-the-label.md)).

A save of a record with its rows
([0155](../decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md))
has its shared cases in `packages/data-fixtures/src/saves.ts`,
`SAVE_PARITY`, over the parity schema's orders, lines, marks, accounts
and entries: each case's answer written once, as `saveAnswer` renders an
outcome -- `saved`, or the step it stopped at and why -- and asserted
through each adapter's `save.integration.test.ts` and
`save-lost-answer.integration.test.ts`, every request the planner's,
planned as the route plans it (`plannedSave`). They hold every change
committed, on a new record whose key the database numbers, on one whose key
is typed and on a saved one; a refusal at the record, at `within`, at the
first, middle and last row and at a count rolling everything back; a stale
record and a stale row; another record's row `not-found`, by the step and
by the read that explains it; a unique violation at its step with its
constraint; a delete and a create of one key; the bounds at and past them;
a moved definition of a child's table; the record read back as a row's
trigger left it; a lock not waited for past the deadline, and a save
stopped between statements once it passed it; two saves at once, one
stored and one `stale`; a lost answer `unknown-outcome`, sent once; and a
save sent again `stale`. Beside them, what one engine alone does:
PostgreSQL's REPEATABLE READ snapshot taken after the save's LOCK and its
deferred COMMIT refused as that refusal; SQL Server's race under
READ_COMMITTED_SNAPSHOT, a text not stored as sent, a trigger that commits
in a step, every batch within `saveParameters`' prediction, a batch past
2,100 parameters refused unsent, and a rowversion record's touch. Each case
was watched failing with its rule taken out, on the default images, and its
comment quotes the run. `save-sized.integration.test.ts` counts a save's
round trips without a clock and reports its timings, from which
`SAVE_MAX_ROWS` and `DEFAULT_SAVE_DEADLINE_MS` were set
(`packages/data-core/src/records/save-limits.ts`); the plan alone is held
by `packages/data-core/src/records/save.test.ts`, `together.test.ts` and
`menu.test.ts`, with no database, and what the generator writes for it by
`packages/data-core/src/generate/together.test.ts`. The route is held over
fake ports by `packages/data-server/src/routes/runtime-save.test.ts` -- each
of its rules alone, a policy refusal before any read, a new record's save
refused before any read where the person could not make it, one adapter
call per write id, every refusal at its part, the 502, the audit's count
and no value, the 403s of a together child's create or delete alone and of
a plain create of a record whose rows are required, and a store that
cannot list its forms refusing every create and save -- and against both
engines by `e2e-lost-answer.integration.test.ts`, a save whose answer the
TCP hop dropped sent once; the bundle check by `bundle.test.ts`,
`routes/admin.test.ts` and `generation.test.ts`; the setting by
`save-deadline.test.ts`; and the client by
`packages/data-client/src/transport.test.ts`, `reconcile.test.ts` and
`saves.integration.test.ts`, the last on both engines. None of these is a
shared case: the route and the client sit above the port, where one server
answers for both engines.

What data-core decides of an action is held with no database: the binding and its every refusal by
`packages/data-core/src/generate/actions.test.ts`, who may run one by
`policy/actions.test.ts`, a run's plan by `actions/plan.test.ts`, its words
by `presentation/actions.test.ts` and drift against it by
`drift/routines.test.ts`, each case watched failing with its rule taken
out ([0159](../decisions/0159-a-form-binds-a-database-routine-as-an-action-over-the-open-record.md)). What a run does on
either engine is held by the shared cases in
`packages/data-fixtures/src/actions.ts`, `ACTION_PARITY`, over the
actions schema each fixture container loads
(`packages/data-fixtures/fixtures/*.actions.sql`), which each adapter's
`actions.integration.test.ts` and `actions-lost-answer.integration.test.ts`
assert through `covers()`: a run committed, run twice from one read,
another tenant's, a parent moved under it, an ended version, the
deployment's refusal in words and not, a broken body, a routine made
again or made to reach as its owner, EXECUTE taken away, a lock held and
a routine past the deadline, and a lost answer. Whether a routine was
called is counted by a sequence each fixture routine draws from as it
begins, which no rollback gives back. Each suite measures, too, the engine
facts a run rests on -- lock order, where an error arose and an EXEC
failed to resolve, a locking clause in EXISTS, a procedure out of an
account's sight, SET LOCK_TIMEOUT after an attention, a large result set,
a pool's reported size, a run's round trips on both of PostgreSQL's paths
-- each watched failing with the opposite asserted on the default image,
on 2026-11-16, and `packages/data-server/src/drivers.integration.test.ts`
holds the actions' own client on each engine
([0160](../decisions/0160-an-action-runs-in-one-transaction-that-locks-the-record-moves-its-version-and-calls-the-routine-guarded-and-never-retried.md)).
Whether the engine calls a routine given a NULL is held without a
database by `packages/data-core/src/routines.test.ts` -- a snapshot that
does not say hashes to the literal data-core at 7343512 gave it -- the
generator's refusal of a STRICT routine, and an unknown one bound as
before, by `generate/actions.test.ts`, drift by `drift/routines.test.ts`,
a SQL Server procedure become a function among it, every report the
drift suites build against a base that never read the fact by
`drift/fixture.ts`, held to the one without it, and a bundle published
before by `packages/data-server/src/bundle.test.ts`
against `fixtures/bundle-before-0167.json`, each watched failing; and on
both engines, first in CI, by `ACTION_ON_NULL`, which each adapter's
`actions.integration.test.ts` asserts through `covers()`, PostgreSQL's
beside a case that holds the run's description and the generator to one
answer for every routine of the actions schema, and by each discovery
suite beside the server's own answer to a NULL
([0167](../decisions/0167-a-snapshot-says-whether-the-engine-calls-a-routine-given-a-null-and-the-generator-refuses-a-strict-one-before-publication.md)).
The route that runs one is held over fake ports by
`packages/data-server/src/routes/runtime-actions.test.ts` -- 403 before
the connection is opened and before any statement, an action drift
stops neither offered nor run, one whose routine changed offered and
refused at its run, each answer's error by its dialog field, one run per
write id and its second sending answered as it ran after the form is
published again, a full pool refused with nothing sent, every code's
answer, the trail and the log with no value, what the server publishes
of an action, in whatever order its request names the parameters, and
asks for its routines, and the deadline's setting -- and, through
0031's TCP hop on both engines, by `e2e-lost-answer.integration.test.ts`, a lost run sent
once; the client by `packages/data-client/src/transport.test.ts` and,
across real HTTP on both engines, `actions.integration.test.ts`; and the
built server's start by `scripts/server-start.test.mjs`, each watched
failing with its rule taken out on 2026-11-17
([0161](../decisions/0161-the-runtime-plane-runs-an-action-once-per-write-id-under-a-deadline-and-never-queues-it.md)).
None of these is a shared case: the route and the client sit above the
port.

A run over a selection
([0165](../decisions/0165-an-action-runs-over-a-selection-of-up-to-a-page-of-records-in-one-transaction-locked-in-key-order-all-or-nothing.md))
is held on both engines by the shared cases `selection-done`,
`selection-crossed`, `selection-stale`, `selection-declined`,
`selection-page` and `selection-as-locked`, which each adapter's
`actions-selection.integration.test.ts` asserts through `covers()`, with
SQL Server's two keys of one row, a call that deletes a later record and
a record a trigger removed beside them, and by the host page's header
that offers no selection (`apps/host/src/actions.test.tsx`) -- written on
2026-11-17 without a database, so CI is their first run and none has
been watched failing yet. What needs no database ran and was watched failing with its
rule taken out on 2026-11-17: the planner's bound, scope and duplicate
tokens (`packages/data-core/src/actions/plan.test.ts`), the one reading
of a selection's unmoved records (`failure.test.ts`), the generator's
binding of the scope (`generate/actions.test.ts`), SQL Server's lock
order, its arguments read before the first call and its own numbers (`packages/data-sqlserver/src/actions/statements.test.ts`,
`errors.test.ts`, `records/batch-steps.test.ts`), the route and the trail over fake ports
(`packages/data-server/src/routes/runtime-actions-selection.test.ts`), and
the client's reading (`packages/data-client/src/transport.test.ts`, run
with a configuration of its own that starts no database).

A delete of chosen records ([0173](../decisions/0173-chosen-records-are-deleted-each-on-its-own-with-one-answer-per-record.md)) is held on both engines by
`packages/data-fixtures/src/bulk.ts`, `BULK_PARITY`: one expectation per
case for both, which `packages/data-server/src/e2e-bulk.integration.test.ts`
asserts through the real server, and the lost answer
`e2e-lost-answer.integration.test.ts` cuts at its TCP hop. It is no
family of shared cases and no test declares it with `covers()`: the
server's suites run on the default images alone, and the report holds a
shared case on every image of the matrix, where these would be missing;
each record's delete is held on every image by `DELETE_PARITY` and
`CASCADE_PARITY`, and `packages/data-fixtures/src/cases.test.ts` holds
the export to its reason. Written on 2026-11-22 without a database, so CI
is their first run; what needs none ran and was watched failing with its
rule taken out: the grant and the body
(`packages/data-core/src/policy/validate.test.ts`, `records/bulk.test.ts`),
the route, its deadline and the trail over fake ports
(`packages/data-server/src/routes/runtime-bulk.test.ts`,
`bulk-deadline.test.ts`), the built server's start
(`scripts/server-start.test.mjs`), the doors (`scripts/cloudflare/doors.test.mjs`)
and the form's `bulk` as the client takes it
(`packages/data-client/src/transport.test.ts`, run alone without the
package's database setup, which it does not use).
`bulk-sized.integration.test.ts` measures a page on the default images,
prints its timings to the log, which is what a CI run keeps of them, and
holds a page done within the default deadline; its first run on
2026-11-22 deleted 50 records in at most 1,088 ms on PostgreSQL and
296 ms on SQL Server.

A change of chosen records ([0175](../decisions/0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md)) is held the same way: `BULK_PARITY`'s
change cases over the shared fixture's orders in
`e2e-bulk.integration.test.ts` -- changed, stale, a move refused from the
record's own state, a trigger's words, a stored spelling read back, not
found, and a selection refusing the request, another tenant's customer
against the pinned tenant before any statement and a customer that names
no row by the one membership check --
the lost answer in `e2e-lost-answer.integration.test.ts`, its marker the
note every record takes, counted afresh before the request that sends it
again, and a page timed in `bulk-sized.integration.test.ts`, all written
on 2026-11-22 without a database, so CI is their first run. What needs
none ran and was watched failing with its rule taken out: the grant, the
fields a rule reads together and the answers read once
(`packages/data-core/src/policy/validate.test.ts`,
`policy/read-together.test.ts`, `records/bulk-change.test.ts`), the
route, its deadline and the trail over fake ports
(`packages/data-server/src/routes/runtime-bulk-update.test.ts`,
`bulk-deadline.test.ts`), the single update's trail of a statement that
throws (`runtime-transitions.test.ts`), the studio's keeping of a grant
written by hand and its account to a draft's reviewer
(`apps/studio/src/policy-bulk.test.tsx`), and the client's reading
(`packages/data-client/src/chosen.test.ts`, `transport.test.ts`, run
alone without the package's database setup).

A file's lines created each on its own ([0183](../decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md)) are held on both
engines through the real server by `e2e-lines.integration.test.ts` --
tenant 1's shipments exported, read back by `readCsv`, checked and
created by tenant 2's clerk, each column said as `LINES_PARITY` says it,
the first line created in tenant 2 and the second refused by
`ck_shipment_carrier`, the same file again `unique-violation`; and a file
of orders whose lines are created, refused `not-an-option` as decoded and
by the page's one membership check, `transition-denied`, and `declined` in
a trigger's words -- by the lost answer in
`e2e-lost-answer.integration.test.ts`, read back through
`create-lines-answer` with nothing crossing the hop and `not-kept` from a
second process, and by a page timed in `lines-sized.integration.test.ts`.
Not declared with `covers()`: the server's suites run on the default
images alone, and each line's insert is held on every image by the
adapters' create cases and `LINES_PARITY`. All of them, and the route over
fake ports (`packages/data-server/src/routes/runtime-lines.test.ts`), the
grant and the body (`packages/data-core/src/policy/validate.test.ts`,
`records/bulk.test.ts`, `records/lines-body.test.ts`) and the deadline's
rule (`bulk-deadline.test.ts`), were written on 2026-12-12 on a machine
with Docker, run there one file at a time, and watched failing with a
rule taken out. `lines-sized`'s first run was that machine's, under other
work, and is no measurement of CI's runner: a page of 50 lines created in
at most 1,060 ms on PostgreSQL and 3,359 ms on SQL Server.
The client's half is held without a database by
`packages/data-client/src/lines.test.ts` -- a file the export wrote read
back to its cells, bytes that are not UTF-8 and a file past
`EXPORT_MAX_BYTES` refused, pages bounded by `LIST_PAGE_SIZE` and by the
UTF-8 bytes they are sent as with the map in each, each request exactly a
page's keys, each line's answer read by its line, a lost page an
`UnknownLines`, and `reconcileLines` asking the kept answer first --
every line `kept` where it refused the page whole -- and reading by the
check's tokens after -- and `transport.test.ts` for
`bulk.create`; and on both engines through the real server by
`lines.integration.test.ts`: the export's file checked, a page checked and
created with a line refused by its line, a manager chosen through the
lookup onto the employees' own table that an earlier line of the page
created, a page's answer lost after the
server and before it each settled, and a page as full as the reader cuts
it answered. Written on 2026-12-12 on the same machine, run one file at a
time, and each case watched failing with its rule taken out, as 0183's
Verified by lists.

A lookup filled from a file's labels ([0184](../decisions/0184-a-files-column-of-labels-fills-its-lookup-where-exactly-one-option-bears-the-label.md)) is held without a
database by `packages/data-core/src/lookup/labels.test.ts` -- the label
compared code point for code point, the skeletons a page asks for, the
characters a skeleton leaves out against every code point JavaScript's
`\s` and `\p{Cc}` match, and `too-many` past the bound -- and
`records/lines-labels.test.ts`, a line's label its token or its field
error; over fake ports by `runtime-lines.test.ts`, one statement per
field and page under the create's filter, the tokens it finds vouched
for, none, another tenant's and several refused, 503 where it cannot
answer, and a lookup the policy cannot scope refusing the request once;
by the shared `LABEL_PARITY` cases on both engines, and on PostgreSQL
alone by a date spelled with its era, a page of as many parameters as
postgres.js sends, an operator planted on the search path, and a LATIN1
and a SQL_ASCII database; and through
the real server by `e2e-lines.integration.test.ts`'s file of orders
naming each customer by its label alone. Written on 2026-12-12 on the
same machine, one file at a time, each case watched failing with its
rule taken out, as 0184's Verified by lists; what the statement costs on
100,000 rows was measured there by a file not kept, and 0184 gives the
figures. Nothing here holds that a label statement under way stops in the
database when its deadline passes: it runs through the path 0061's suite
holds for a search.

A lookup that offers only the rows its condition admits ([0189](../decisions/0189-a-lookup-offers-a-person-only-the-rows-its-condition-admits-and-a-value-already-chosen-stays-and-shows-its-label.md)) is
held without a database by `packages/data-core/src/generate/only-where.test.ts`,
what a condition may be and every refusal in its words;
`lookup/filters.test.ts` and `lookup/pick.test.ts`, the yes/no and the
empty term and a condition that only appends;
`records/selections.test.ts`, each selection a pick or not -- a create's,
an update's changed and unchanged, one the planner cannot compare, a
change of chosen records' and a change from a date's against the version
it ends; `drift/relationships.test.ts`, a condition's column gone or
retyped and an empty one's made NOT NULL; `drift/privileges.test.ts`, a
condition's column the account may no longer read; over fake ports by `packages/data-server/src/routes/runtime-picks.test.ts`,
which filters each path hands the port, `resolve` and a read's search
never the condition; and by `generation.test.ts` and
`bundle-picks.test.ts`, the request read and compared with the bindings
on every read; and through the studio by
`apps/studio/src/choose-conditions.test.tsx`, a condition a regeneration
taken up carries asked for again by every proposal after it. Written on
2026-12-16 on a machine without Docker, each
watched failing before its code or with its rule taken out, as 0189's
Verified by lists. On both engines, by each adapter's
`lookups-picks.integration.test.ts` -- the shared `PICK_PARITY` cases, a
yes/no each way, an empty column and both, each declared with `covers()`
-- by `packages/data-client/src/lookups.integration.test.ts` and through
the page by `apps/host/src/picks.test.tsx`: these were written to
compile on that machine and have run only in CI, which is where the
release report says whether they passed.

A lookup narrowed by another field of its record ([0191](../decisions/0191-a-lookup-may-be-narrowed-by-another-field-of-its-record-and-a-save-checks-the-value-the-record-will-hold.md))
is held without a database by
`packages/data-core/src/generate/narrowed-by.test.ts`, what a narrowing
may be and every refusal in its words; `records/narrowing.test.ts`, the
value a create, an update and a change from a date are checked against,
which selection is narrowed and when `record-not-read` is answered;
`policy/narrowed-fit.test.ts`, the grants refused, the fields no
change of chosen records sets and a copy's; `drift/narrowing.test.ts`; over
fake ports by `packages/data-server/src/routes/runtime-narrowed.test.ts`,
which answer a search reads, that a save never reads one, and that a
file's town found by its label is checked under its line's region; by
`generation.test.ts`, `bundle-narrowed.test.ts` and
`routes/admin-evolution.test.ts`; and through the studio by
`apps/studio/src/choose-narrowings.test.tsx`. Written on 2026-12-16 on a
machine without Docker, each watched failing as 0191's Verified by lists.
On both engines, by each adapter's `lookups-narrowed.integration.test.ts`
-- the shared `NARROW_PARITY` cases, each declared with `covers()` -- and
by `packages/data-server/src/e2e-narrowed.integration.test.ts`: written
to compile on that machine, they have run only in CI.

The browser half ([0193](../decisions/0193-a-form-that-narrows-a-lookup-is-generated-in-spec-7-and-the-host-page-forwards-its-answers.md)) is held without a database by
`packages/data-core/src/generate/reads.test.ts` -- a narrowing form in
spec 7, each narrowed lookup told the fields that narrow it, once each,
every other form and every action's dialog in spec 5, each accepted by
formancy's validator, and the reads kept through every presentation -- and
by `packages/data-server/src/bundle-narrowed.test.ts` and
`routes/runtime-actions.test.ts`, a stored version or dialog whose
version or reads its bindings do not say refused on read; and by
`apps/host/src/narrowed-writes.test.ts`, over real sessions and a fake
`fetch` -- an update sending the town a change of the region cleared as
null and a create sending none, a save's answer set back keeping the
pair whatever order it lists them in, and a together row's two forms
left one draft when the region changes in either. Written on
2026-12-20 on a machine without Docker, each watched failing as 0193's
Verified by lists. By `packages/data-client/src/lookups.integration.test.ts`,
a search sending its answers and a label request none, on both engines;
by `packages/data-server/src/e2e-narrowed.integration.test.ts`, the form
published and served in spec 7; and through the page by
`apps/host/src/narrowed.test.tsx` -- the pair a visit holds kept when it
opens and when a save of its note is answered, a change of the region
clearing the town in either renderer's form and the town then offering
the new region's, a visit moved to another region saved with no town, a
town moved to another region before the save refused, and the grid's cell
searching with its row's region -- and `apps/host/src/lookup-editor.test.tsx`: these
were written to compile on that machine and have run only in CI.

The host page's Import CSV ([0185](../decisions/0185-the-host-page-creates-records-from-a-csv-file-after-the-person-maps-its-columns-and-sees-what-each-line-will-do.md)) is held on both engines,
through the real server behind a fake `fetch`, by
`apps/host/src/lines.test.tsx` -- a file Download CSV made read back
with no mapping step and the grid read again once, a file of unknown
headers mapped by keyboard with a field chosen twice refused at its
select, a refused line in the server's words, Download the refused lines
read back by the reader, Stop then Continue in the check and the
creates, a lost page settled through the kept answer, a 403 stopping the
run, a file the reader refuses, and the records shown as a tree drawing
no Import CSV but read again under a run begun in the grid -- by
`page.test.tsx`, axe and a name
on every control in every state of the region and its live region
speaking only at start, stop and end, by `plane.test.tsx`, the three
lines routes sent with the token in the header alone, and by
`in-flight.test.tsx`, Create them pressed twice sending once. Written on
2026-12-12 on a Windows machine with Docker, run one file at a time, and
each case watched failing with one rule of the page taken out, as 0185's
Verified by lists. The browser gate's journey
(`apps/host/scripts/browser/lines.mjs`), and its check that Import CSV
stays where it was when Download CSV's line speaks
(`apps/host/scripts/browser/exporting.mjs`), did not run there: the
gate's two local runs stopped at its own probe of a select's text,
before the plane started (11). The two rules those checks hold were
measured outside the gate instead, as 0185's Verified by says.

The studio's grant of a create from a file ([0186](../decisions/0186-the-studio-grants-who-may-create-records-from-a-file-a-box-for-each-role-given-create.md)) is held without a
database, through the real server behind a fake `fetch`, by
`apps/studio/src/policy-bulk.test.tsx` -- nobody by default, a box for
each role given create, the policy published with exactly
`bulk.create { roles }` added and accepted by `validatePolicy`, a role
that may no longer create kept until unticked, when Space takes its box
away and the keyboard goes to the box drawn in its place, else to the one
before, else to the policy check, nothing offered on a form
that offers no create nor on a together child, a grant there listed with
a Remove that takes it alone and puts the keyboard on the policy check,
and the deletion's and the change's grants kept through its edits, axe
and a name on every control in each state. Written on 2026-12-13 on a
Windows machine, run there, and each case watched failing with its rule
taken out, as 0186's Verified by lists; the deletion's cases pass over
the boxes and the notice the two grants now share, its refused box's
case asking where the keyboard goes too. The studio's browser
gate, which draws the Policy step with the new group in every browser,
runs it first in CI.

Where the keyboard goes when an untick on the grant of a change of chosen
records takes a box away or stops offering it ([0187](../decisions/0187-a-box-the-studios-change-grant-takes-away-or-stops-offering-leaves-the-keyboard-on-the-box-beside-it.md)) is held by the
same file, without a database: a refused role's box unticked away leaves
it on the box drawn in its place, else on the one before, else on the
policy check; a field's box the form does not bind, on the box drawn in
its place, else on the last one offered before it; and the record's key,
ticked by hand and unticked, on the next box offered after it, past those
nobody given update writes. Written on 2026-12-13 on a Windows machine,
run there, and each rule watched failing with it taken out, as 0187's
Verified by lists. jsdom keeps the focus on a box turned disabled, so the
last case fails by the box it lands on, not by the page; the studio's
browser gate presses no box of a grant, and no browser has measured it.

The studio's offer of the scope and the host page's choice of rows
([0166](../decisions/0166-a-person-chooses-a-pages-records-by-a-column-of-boxes-and-runs-an-action-over-them-from-a-bar-above-the-grid.md)) were
written on 2026-11-18 without a database. What needs none ran and was
watched failing with its rule taken out: the Choose step's radio group,
the generator's note it is described by and said in a live region as a
radio changes it, the request's scope and what the Policy and
Presentation steps say (`apps/studio/src/choose-actions.test.tsx`), and
an action's note never a field's of the same name
(`apps/studio/src/actions.test.ts`); a run's states over the records
chosen (`apps/host/src/running.test.ts`); the choice of a page, cleared
by another and kept by its own at the versions read, hearing only a
version a form did not hold before, and counting each saying
(`chosen-rows.test.ts`); and the grid's boxes -- named, out of the Tab
order, reached by the arrow keys, their Space and their click their
own, said by the page's live region as what Space does there, a row with
no box leaving Space to the row and `=` asking nothing of a box or a
Delete -- over fake rows without a server (`choose-column.test.tsx`, run
with a configuration of its own that starts no database). The run
against the real server on both engines -- two orders closed together,
axe over the boxes ticked, the dialog, the confirmation and done; one
stale order refused by name, its region described by what it says; the
column only where an action over a selection is offered, neither listed
nor moved by the Columns panel; an action with nothing chosen saying so
at each press; paging clearing the choice and closing the confirmation
over it, and a box ticked or unticked closing a question, nothing run; a
second press sending nothing (`actions.test.tsx`) -- and the browser
gate's step (`apps/host/scripts/browser/choosing.mjs`) run first in CI.

The host page's deletion of the records chosen and the studio's grant of
it ([0174](../decisions/0174-the-host-page-deletes-the-chosen-records-of-a-page-and-the-studio-grants-who-may.md)) were written on 2026-11-22 without a database. What needs none
ran and was watched failing with its rule taken out: what the
confirmation says from the form's `deleting`, each record's fate in the
order sent, said, marked and counted, a refusal of the whole request and
a lost one checked record by record, none deleted said as none, and the
open record a check found gone left open until Close the record
(`apps/host/src/chosen-deletion.test.ts`), the one rule the three
confirmations ask of the forms they drop (`leave.test.ts`), the choice a
deletion's answer settles and the question that holds only while the
same records are chosen (`chosen-rows.test.ts`), and a box described by
why its record is still chosen (`choose-column.test.tsx`), each run with
a configuration of its own that starts no database; and the Policy
step's boxes, nobody by default, publishing exactly the roles ticked,
offering nothing where no delete of one record is and listing a grant
there to remove, and a draft's policy naming the grant
(`apps/studio/src/policy-bulk.test.tsx`). The deletion against the real
server on both engines -- each outcome, done, changed since, not found,
referred to, a cascade, a lost answer and Check them; the open record
closed, or left open by a check while its forms hold work, its Save held
while the deletion is out and Delete them waiting for a save of it; a
question closed by Escape, Keep them and a change of the choice; a second
press sending nothing; the guard (`bulk-delete.test.tsx`), axe in each
state (`page.test.tsx`), the route sent on the page's own origin
(`plane.test.tsx`) -- and the browser gate's two states run first in CI.
No test holds the Drill down levels that hold a chosen record other than
the open one: the fixture has no form that is its own child and may be
deleted.

A save taken back ([0217](../decisions/0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md))
was written on 2026-12-25 without a database. What needs none ran and was
watched failing, each rule broken on its own: what goes back and what cannot,
and every sentence of the line (`apps/host/src/take-back.test.ts`); what is
sent, what its answer does to the forms and the lists that hold the record,
when the offer ends and when it waits, and a lost answer
(`last-save.test.ts`, over real sessions); that every write of the client is
heard (`hear-writes.test.ts`); and the page itself over records from memory,
on both pages and under both renderers (`last-save-line.test.tsx`). What the
engines store of an Undo (`take-back-page.test.tsx`) and the browser's walk
over one had their first run in CI.

A step taken at once ([0220](../decisions/0220-a-step-with-a-way-back-is-taken-at-once-and-the-form-follows-its-records-state.md))
was written on 2026-12-25 without a database. What needs none ran and was
watched failing, each rule broken on its own: which step is taken by one press
and which asks, what a second press does, where the keyboard is and what is said
after each answer, under both renderers
(`apps/host/src/step-region.test.tsx`), and a step and its Undo on the page
itself over records from memory (`last-save-line.test.tsx`). So was the form
that follows its record's state: after which saves and which not, and that it is
the same engine to whoever holds it (`drawn-form.test.ts`), and that both
renderers offer the state's moves on the elements they had and ask for nothing
(`step-region.test.tsx`), from its row in the grid too. The step, its way back
and the step after it on both engines (`next-step.test.tsx`, `moves.test.tsx`)
and the browser's walk over them had their first run in CI.

What a request does while a save is out
([0223](../decisions/0223-a-request-made-while-a-save-is-out-waits-for-its-answer-and-is-asked-about-only-where-something-would-be-lost.md))
is held without a database, each rule broken on its own and watched failing on
2026-12-25: by the guard's own cases over real sessions
(`apps/host/src/guard.test.tsx`) and by the page over records from memory
(`leaving-while-saving.test.tsx`). The same on both engines (`in-flight.test.tsx`,
`grid-editing.test.tsx`) had its first run in CI.

What the page calls a record
([0218](../decisions/0218-the-host-page-calls-a-record-what-the-list-calls-it.md))
was changed on 2026-12-25 without a database. What needs none ran and was
watched failing, each rule broken on its own: the key read out of a token
(`packages/data-client/src/record-key.test.ts`), a sentence that names a
record, and text that only looks like a token (`apps/host/src/words.test.tsx`),
each name built outside a sentence, and a lookup's record with no label, in
the files that build them. The suites over both engines and the browser gate
find every record by such a name; they were rewritten for it and first run
in CI.

The open record edited in its row of the Records grid
([0179](../decisions/0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md)) was written on 2026-11-27 without a database. What needs none ran
and was watched failing with its rule taken out: which cells are edited
where, read from the copy a pane draws the record with, the row's states
and its mark, when leaving it saves, where Tab goes and the line's words
(`apps/host/src/grid-edit.test.ts`); and AG Grid's editing as the page
configures it, over a real session and engine with no server -- F2's
editor, named and passing axe, Tab and Shift+Tab, Escape, no other key
starting an edit, F2's why, the row's words, a lost save said on the row,
an invalid one back in its editor, the keyboard kept in an editor when
the form's error summary appears, Escape giving the row's state back, a
double click editing as F2 does, and Drill down's cells the form's
(`cell-editors.test.tsx`), each run
with a configuration of its own that starts no database. On both engines
-- F2, Tab, Shift+Tab, Enter and Escape in each renderer, a row saved in
place, stale, invalid, declined, refused and lost each said on the row, a
save out holding F2 and another row, Space on another row saving first,
the keyboard kept in a cell retyped after a save in each renderer, the
form's Save holding another row, a cell given up leaving the form's own
typing to the guard, a row not stored left only through it, a double
click on another row, the React form's draft under Both, a lookup's
label after a save, and -- added after review, each watched failing
before its fix -- a row asked for while a save is out going with the
form New record replaces, and React's save out holding nothing once
Angular is shown with React's draft discarded
(`grid-editing.test.tsx`), the form's Save busy while a grid save is out
(`in-flight.test.tsx`), F2 by the form's copy (`grid-keys.test.tsx`), axe
in each state (`page.test.tsx`) -- and the browser gate's three states,
axe run over the editor while it is open and over the row's Not saved
mark while it is drawn
(`apps/host/scripts/browser/editing.mjs`), run first in CI. That first run
failed three, each mended since: a page turned back to listed while AG
Grid still drew the page left, the row's words having asked the row model
for the focused row of a page no longer shown (`actions.test.tsx`'s
paging); Drill down's row words, which had not been told of F2
(`drill.test.tsx`); and the live demo's gate, which took the grid showing
a note typed in the form as its save stored -- the open row draws the
draft -- and pressed New record while the save was out
(`apps/host/scripts/browser/demo.mjs`, which waits for the form's line
now). That wait is run by CI's live-demo job alone and has not run yet;
`grid-editing.test.tsx` holds the page it rests on, not the wait itself:
the form's own Save holding New record only until its answer, and one
status in the record's region then reading Saved., as the gate's strict
wait needs. On 2026-11-28 the database files among them ran on a machine
with Docker, one at a time, and passed, and `grid-editing.test.tsx`,
`cell-editors.test.tsx`, `in-flight.test.tsx`, `grid-keys.test.tsx` and
`page.test.tsx` passed again after the review's fixes; the browser gates
ran in CI alone.

The new record as a row pinned under the page
([0180](../decisions/0180-a-new-record-is-a-row-pinned-under-the-page-and-tab-past-its-last-cell-creates-it-and-opens-the-next.md)) was written on 2026-11-28 and 2026-11-29 on a machine with
Docker, one host file at a time. Without a database, each watched failing
against rules not yet written: the new row's cells read from the create's
copy, its mark, where Tab goes past a row, when the grid offers a new row,
which rows are pinned where the well has no room, the line's words for a
create, and a new record's form keeping what was set before it had a token
(`apps/host/src/grid-edit.test.ts`); a well's height with pinned rows
(`grid-sizing.test.ts`); and a lost create holding the form
(`session-work.test.ts`). On both engines: New record drawing the row in
each renderer, a field written on create only edited there, a required
field the grid does not show named on the line, entry row after row from
the page's last row through two creates, a lost create held, the arrows
reaching the row, and no row where a together child requires rows
(`grid-new-row.test.tsx`, whose first run failed fourteen of sixteen, the
row never drawn); axe and a name in each of the row's states
(`page.test.tsx`); and 0179's `grid-editing.test.tsx`, `in-flight.test.tsx`
and `grid-keys.test.tsx` again, with `duplicate.test.tsx`, `defaults.test.tsx`
and `journey.test.tsx`, each passing. What AG Grid does with a pinned row of the
infinite model was measured first, on 2026-11-28, in jsdom and in Chromium,
with harnesses since deleted. The browser gate's state of the row ran on
2026-11-29 in Chromium alone, at every width, the whole gate passing;
Firefox and WebKit run it first in CI. A review's cases followed the same
day in `grid-new-row.test.tsx` on both engines, each watched failing with
its rule taken out: Duplicate record's copy drawn in the row, a create
from Tab or Enter where the form and not the grid typed its answers, a
created row with no box, no Delete and no value for `=`, a lost create's
Tab asking nothing further, a click and Space on the row going down in
Drill down -- the click a defect the case found -- and the together case
read again once AG Grid's frames have run; and in `grid-edit.test.ts` a
field the row does not write said in the create's words. CI's first run
failed 26 tests in 11 host files, pages and saves not answered within
fifteen seconds. The cause, measured on 2026-11-30 over databases holding
more than a page of orders: with PinnedRowModule every grid asked for a
read of its viewport after every drawing, and jsdom's viewport height,
read as NaN, never matched the last, so every grid mounted drew its rows
at every frame in the thread the file's server answers in. The host's
`test-setup.ts` now says that height as 0px, and
`apps/host/src/grid-at-rest.test.tsx` -- a grid at rest asks for no frame
and changes nothing -- was watched failing without it; the 11 files then
passed in one sequence over those databases. A review of that correction
found the same loop in a browser for a grid under a hidden element,
measured on 2026-12-01 in Chromium and Firefox against AG Grid's own
build, and mended by a rule of the grid's theme that says that viewport's
height as 0px: the browser gate's Drill down journey checks that a grid
drawn in a hidden tab asks for no frame once drawn, watched failing in
Chromium against the built page without the rule. jsdom has none of AG
Grid's theme CSS, so no host suite holds it. And past page 1, AG Grid
looked a pinned row up by its index as a row of page 1 on every focus of
it, asking the server for page 1, which the grid took for its page read
again: `grid-new-row.test.tsx`'s cases on a later page, on both engines,
were watched failing with each of the three rules that mend it taken out
in turn -- such a block asked of the server, a page AG Grid already holds
drawn without asking for it, after a page turn and after a list starts
again, and Page Down left to AG Grid -- and `grid-datasource.test.ts`'s
own case with the first; fourteen host files touched or reached by the
change then ran in one sequence, one at a time, each passing.

A lookup edited in its cell
([0181](../decisions/0181-a-lookup-is-edited-in-its-cell-by-a-combobox-over-the-forms-lookup-source.md)) was written on 2026-12-11 on a machine with Docker,
one host file at a time, over databases holding more than a page of
tenant 1's orders, after AG Grid's popup editor was measured on 2026-12-11
in jsdom and in Chromium with harnesses since deleted. Without a database,
each watched failing first: what each key does in the combobox, what
leaving the cell writes and what is said (`apps/host/src/lookup-cell.test.ts`);
which lookups are edited in their cells (`grid-edit.test.ts`); the
combobox over AG Grid and a real engine, with a client whose lookups a
fake `fetch` answers -- its name, axe with its list closed and open, its
keys, its debounced searches, each aborted by the typing after it and by
the editor closing, what the line says, and F2 on a lookup the form lists
going to the form with the line's reason (`lookup-editor.test.tsx`, its
abort cases watched failing with the abort taken out, and the reason with
its sentence taken out); and the grid at rest after it opened and closed,
AG Grid's interval gone (`grid-at-rest.test.tsx`). Without the suites'
setup saying a cell under a popup editor has a one-pixel box, every case
of `lookup-editor.test.tsx` failed on 2026-12-11 but the lookup the form
lists, which opens no combobox, and text naming no option, AG Grid's
tracker ending the edit when jsdom gives the cell none. On both engines,
`grid-lookup-cell.test.tsx` -- a pick in the cell being the form's and
saved, a page that goes on said, Tab and Escape, text naming no customer
and a lost search each kept out, a search aborted when the cell is left,
the new record's row under the create's filter, a customer picked there
before its name has come drawn by its name once created, and Both --
failed in every case with the cell's editor withdrawn, and the customer
picked before its name in its own with the key the cell listed taken for
the name; and `page.test.tsx`'s floor with the combobox open in a cell,
watched failing with its name taken out. `grid-new-row.test.tsx`'s required field the grid
does not show now finds Customer the cell to fix, its combobox taking the
keyboard, and Order date alone the form's. The browser gate's states of
the combobox, in the open row and the new record's, ran in Chromium alone
on 2026-12-11 at every width, the whole gate passing on its second run
once the list's contrast was decided over the popup rather than over the
page, whose filter boxes under the open list were left undecided. Its
Enter and Escape checks took the customer the cell held, and so passed
whatever either key did; they move to another customer since, and were
watched failing in Chromium in a run cut to the gate's sign-in and
editing states, Enter's with its pick taken out and Escape's with its
putting back taken out, and the whole gate then passed again in
Chromium. What a cell scrolled out of view does -- its edit kept, the
combobox held at the well's edge -- was measured once, in Chromium by a
state added to a run of the gate and since deleted, and nothing checks
it. None of its other new checks was watched failing with a rule taken
out, and Firefox and WebKit run them first in CI.

The host page's change of the records chosen and the studio's grant of it
([0176](../decisions/0176-the-host-page-changes-the-chosen-records-of-a-page-and-the-studio-grants-who-may-and-in-which-fields.md)) were written on 2026-11-22 without a database. What needs
none ran and was watched failing with its rule taken out: the fields
offered, the paper narrowed to those ticked with no default, the state
field's states from those the page read, what is sent and how the
confirmation says each value, a deletion and a change never out at once,
and each record's fate in a change's words, a lost answer checked as an
update's -- and, after review, the state field required and its box
refused where no chosen record may move, a checkbox at no, a record a
check cannot find counted as known, and a read again refused said in the
region (`apps/host/src/chosen-change.test.ts`); the deletion's own table,
its assertions as 0174 wrote them, run against the rule the two now share
(`chosen-deletion.test.ts`); the answers the choice keeps
(`chosen-rows.test.ts`) and the open record read again after a change
(`leave.test.ts`), each run with a configuration of its own that starts no
database; the reasons the studio shows, one function with the server's
checks (`packages/data-core/src/policy/validate.test.ts`,
`policy/read-together.test.ts`); and the Policy step's boxes, nobody by
default, each refused field said why, publishing exactly what is ticked,
a field offered only where every role ticked may write it, one the form
no longer binds kept ticked until unticked, and nothing granted yet said
in a live region (`apps/studio/src/policy-bulk.test.tsx`). The change
against the real server on both engines -- changed, stale, a move refused from its own
state, a field cleared, the paper under React and under Angular with a
lookup's typeahead, the open record read again, and said where that read
is refused, the state field's box refused over shipped orders, a lost
answer and Check them, a question closed by a change of the choice, a
second press sending nothing and the open record's Save held
(`bulk-update.test.tsx`), axe in each state (`page.test.tsx`), the route
sent on the page's own origin (`plane.test.tsx`) -- and the browser
gate's three states run first in CI. No test holds a lookup's label that
cannot be read.

`sharedCases()` derives every case id, and a test declares the ones it
asserts with `covers()`. The release report keeps a matrix of every case on
each engine and fails a run in which one is missing or failed on either. What
nothing holds is that a test declaring a case asserts it: `covers()` is the
test author's claim, held by review, and 0035 records one declaration that
did not.

The cost, from 0005: every change to the model is made in three places, two
of them in different SQL dialects, by somebody who knows both.

## 10.3 The gates

| Job | Runs | What it proves |
|---|---|---|
| `verify` | `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm check:pkg`, `node scripts/verify-licenses.mjs`, `pnpm test:repo` | The tree builds and type-checks, the vitest, Vite and tsdown configs with it through `tsconfig.tools.json`; every TypeScript and JavaScript file git does not ignore holds to the shared lint rules -- `@eslint/js`'s recommended set and typescript-eslint's type-aware one, every rule at error, a disable comment only with its reason -- and is as Prettier writes it, which the check reads and never writes; each was watched failing on 30 October 2026, on a floating promise and a double-quoted string planted in `packages/data-core/src/records/heading.ts`, the file put back byte for byte ([0116](../decisions/0116-every-typescript-and-javascript-file-is-linted-and-formatted-by-the-rules-the-four-repositories-share.md)); each published package passes `publint` and `attw`; every tarball declares the source-available licence and carries `LICENSE.md` and `NOTICE` ([0001](../decisions/0001-a-paid-module-in-its-own-repository.md)); the repository's own guards (§10.4) |
| `test`, one per package, or one per shard of a suite in shards | `turbo run test:coverage --force --summarize`, a shard's after `vitest list --filesOnly` and with `-- --shard=<index>/<count>` | Each package's suite, its databases included, on a runner of its own, the host's in two shards, each on its own ([0164](../decisions/0164-a-suite-that-outgrows-every-other-job-runs-in-shards-and-the-report-holds-them-to-every-file-once.md)); `--force` so a cached result is never reported as this run's |
| `test-images`, one per image of the matrix but the defaults | the `test` job's command, `FORMANCY_IMAGES` set to the leg's image | data-fixtures and that engine's adapter suite on that image (0067); no coverage is uploaded |
| `browser`, one per browser | `pnpm test:browser` | §10.5 |
| `pictures` | `pnpm test:pictures` | §10.6 |
| `install` | `scripts/install-test.mjs` | §10.7 |
| `container` | the server image, built and started | It refuses to start unconfigured, naming the setting; serves health; refuses an unauthenticated request; and holds the rate limit, the lookup deadline, `path-not-plain`, `Cache-Control: no-store`, a key set read again on SIGHUP, listed origins and trusted proxies as the server's settings say |
| `getting-started`, twice | `scripts/getting-started.mjs` | §10.8 |
| `cloudflare`, twice | `pnpm test:cloudflare` | §10.8 |
| `report` | `scripts/release-report/report.mjs` | §10.9 |

Each package's suite runs on a runner of its own because, as the workflow's
own comment records with the run that showed it, the suites sharing one
runner timed out a test that takes seconds alone.
`scripts/ci-test-jobs.test.mjs` fails when the matrix and the workspace's
packages with a suite disagree, so a new package cannot go untested in CI by
being left off it, and when the `test-images` legs and `MATRIX_IMAGES`
disagree. The host's suite, which on main's run 44027383496 (2026-11-17)
ran sixteen minutes past every other job, runs in two shards, which vitest
divides by a hash of each file's path: `scripts/ci-test-jobs.test.mjs`
fails when a package's shards are other than 1/N to N/N, each once, and
the report when a shard left no results, a file of the suite ran in no
shard or in two, or the shards' lists of the suite's files leave out a file
a shard ran, name none, or differ (0164).

Outside the gates: `.github/workflows/cla.yml` fails a pull request naming
any commit author with no signature in `.github/cla/signatories.json`;
`.github/workflows/security.yml` runs CodeQL over the code and the
workflows; and the release's `check` and `check-sbom` jobs, before anything
is published, verify the report, the tarballs and the body, and the SBOM
(`scripts/release-report/verify-publish.mjs`). It does not ask whether the
published performance figures describe the product: `RELEASING.md` asks
that, with `scripts/performance-stale.mjs`, and nothing refuses a release
for the answer
([0084](../decisions/0084-a-release-does-not-wait-for-the-performance-figures-to-be-measured-again.md)).
`RELEASING.md` says the rest of a release.

## 10.4 The repository's own guards

`pnpm test:repo` runs every `scripts/**/*.test.mjs`
(`vitest.repo.config.mts`). It needs `pnpm build` first, because some guards
run the built server's own code. **A guard that is not a gate is a comment**,
and each of these fails on the change that breaks what it holds:

- **Upstream and licence.** `scripts/upstream-deps.test.mjs`: every
  `@formancy/*` dependency an exact release, and the release-age exemption
  naming upstream alone
  ([0002](../decisions/0002-depend-on-upstream-never-copy-it.md),
  [0055](../decisions/0055-an-upstream-release-is-adopted-the-day-it-is-published.md)).
  `scripts/licence-status.test.mjs`: every licence block is what
  `LICENSE.md` says, `README.md` names no address but its, and gate 10
  has no evidence while no lawyer has reviewed it
  ([0048](../decisions/0048-the-licence-is-in-force-before-a-lawyer-has-read-it.md),
  [0054](../decisions/0054-version-1-1-names-the-address-for-a-redistribution-agreement-too.md),
  [0194](../decisions/0194-the-readme-says-who-the-module-is-for-and-where-a-production-licence-is-asked-for-before-how-it-works.md)).
  `scripts/third-party-notices.test.mjs`: a built app carries the licence
  and notice texts of what it bundles
  ([0046](../decisions/0046-a-built-app-carries-the-licence-and-notice-texts-of-everything-it-bundles.md)).
  `scripts/check-cla.test.mjs`: a change to `CLA.md` under a signature.
- **Node.** `scripts/node-floor.test.mjs`: every release the workspace's
  Node floor admits one every package the lockfile installs accepts, and
  the server image's runtime Node one every package of the server's
  production deploy accepts, each read from the `engines` the package
  declares
  ([0148](../decisions/0148-the-workspaces-node-is-one-every-package-it-installs-accepts-and-so-is-the-server-images.md));
  and every Node stage of every image on one exact release at its digest,
  inside that floor
  ([0188](../decisions/0188-every-image-runs-one-exact-node-22-at-its-digest-the-newest-when-it-was-pinned.md)),
  of the major the jobs that keep a package's suite set up, and an
  image's pnpm at the root's pin
  ([0190](../decisions/0190-every-image-runs-an-exact-node-26-the-active-lts-and-the-packages-suites-run-on-it.md)).
  Every job sets up `.github/node-version`, a 26 and none with a known
  critical flaw
  ([0204](../decisions/0204-ci-names-the-lowest-node-26-it-may-run-and-not-the-major-alone.md)),
  and installs pnpm with npm at the root's pin; the install gate alone sets up `.node-version`, the
  lowest major the floor admits, which Workers Builds builds the demos on
  ([0200](../decisions/0200-ci-and-the-release-run-node-26-and-the-install-gate-the-lowest-major-the-workspaces-floor-admits.md)).
- **Size and look.** `scripts/source-size.test.mjs`: no source file past
  the budget `CLAUDE.md` sets. `scripts/palette.test.mjs`: every app that
  draws with the admin's palette imports `@formancy/themes/room.css`, no
  stylesheet declares one of its variables again or writes a colour of its
  own off the paper, and each page's browser bar is the palette's ground.
  `scripts/no-other-host.test.mjs`: no app's `index.html`, built page or
  linked stylesheet names an address on another host, every family the
  room and Blueprint draw with has a face in the build, and the apps import
  the same faces; it reads no JavaScript
  ([0072](../decisions/0072-the-apps-serve-their-own-fonts-and-no-page-asks-another-host-for-anything.md)).
- **What the host page says.** `scripts/host-texts.test.mjs` parses the
  page's sources: no words in them go round `say.ts`, and each text of
  `src/german/` is there once, with the gaps of its English, and is still
  said. That each text has German is the type check's. What neither sees, a
  constant drawn as it is written, is `apps/host/src/spoken.test.tsx`'s,
  which walks the page in a language nobody speaks
  ([0241](../decisions/0241-the-host-page-speaks-the-persons-language-and-a-text-is-its-own-key.md)).
- **What a person is refused with.** `scripts/server-texts.test.mjs`
  follows the modules the runtime plane's routes and data-client load, and
  reads out of them every sentence a person can be told: each has German in
  `apps/host/src/german/server.ts` or is left with a reason, is one text
  with its gaps named, and is handed on with what it is made of; and the
  German is of sentences still said. That every function of the client asks
  for the page's words is `packages/data-client/src/words.test.ts`'s
  ([0243](../decisions/0243-a-refusal-is-said-in-the-pages-language-found-by-its-english-and-a-sentence-with-a-gap-says-what-it-is-made-of.md)).
- **This documentation.** `scripts/architecture.test.mjs`: `docs/README.md`
  and these twelve sections exist; the building blocks name every workspace
  package and app; every decision record is linked from a section; every
  relative link reaches a file and every fragment a heading, in every
  Markdown file git holds but the decision records and the changelog,
  which say what was true when they were written, a link to the licence
  the build copies into a package read as one to the root's; and every
  repository path written in
  backticks here names something git would commit
  ([0076](../decisions/0076-the-architecture-is-documented-as-arc42-and-every-change-updates-the-section-it-touches.md),
  [0154](../decisions/0154-the-readme-speaks-to-a-buyer-first-and-the-detail-lives-in-the-guide.md)).
  A path given from inside a package, or whose first directory is
  misspelled, is not read as one, a package named that the workspace does
  not have passes, and whether a sentence is still true is review's.
- **The lint rules and the format.** `@formancy/code-style`, the rules the
  four repositories share, is held by its own suite in formancy.ai
  (formancy.ai 0225, the package's `code-style.test.mjs`): each at error on the
  kind of file it is for and each path a repository passes doing what it
  says, on a repository of real files it writes.
  `scripts/lint.test.mjs`: this repository's wiring -- every TypeScript and
  JavaScript file git holds linted by the rules its kind is held to and
  none at `warn`, `require-await` off in every file and a test's seven
  relaxations in tests alone, in a program lint types it with unless it
  is an install fixture, and in the shared style, and the format check
  naming a misformatted file of every extension git holds.
  `scripts/prettier-merge.test.mjs`: a merge across the format through
  `scripts/prettier-merge.mjs` takes a change against main's format of the
  same lines without a conflict, still conflicts where both sides changed
  what a line says, and merges a side Prettier cannot parse unformatted,
  as a conflict that keeps both sides
  ([0116](../decisions/0116-every-typescript-and-javascript-file-is-linted-and-formatted-by-the-rules-the-four-repositories-share.md)).
  What a rule reports is no defect until somebody reads it, and a disable
  comment's reason is review's.
- **Derived files.** `scripts/codecov-config.test.mjs`: `codecov.yml` is
  what its generator makes of the workspace.
  `scripts/generated-block.test.mjs`: every generated region of the
  Markdown keeps its marker and grammar. `scripts/performance-doc.test.mjs`:
  `docs/performance.md` is what its committed results render.
- **The workflows.** `scripts/ci-test-jobs.test.mjs`, above, and
  `scripts/release-report/workflows.test.mjs`, which holds
  `.github/workflows/ci.yml`, `.github/workflows/gates.yml` and
  `.github/workflows/release.yml` to the shape a release depends on: every job
  collects and uploads, `report` needs them all, every action of CI, the
  gates, the security workflow, the CLA check and the release pinned to a
  commit
  ([0226](../decisions/0226-a-release-runs-actions-pinned-to-commits-from-a-commit-main-has-and-no-checkout-keeps-its-token.md),
  [0259](../decisions/0259-ci-the-security-workflow-and-the-cla-check-run-actions-pinned-to-commits.md)), no token
  left behind a checkout, no secret passed to the gates, nothing but GitHub's own
  actions and one script in a job whose identity npm takes
  ([0230](../decisions/0230-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md)),
  and `verify`'s lint and
  format check after the typecheck and before the guards
  ([0035](../decisions/0035-a-release-report-is-derived-from-the-run-that-gated-it.md)).
  `scripts/release-report/trust.test.mjs` holds what the release asks of npm and
  what it says of each answer, on answers made up: npm's own are a tag's run's.
- **What a gate measures without a browser or Docker.**
  `scripts/browsers.test.mjs` and `scripts/browser-gate.test.mjs` for the
  browser gates
  ([0058](../decisions/0058-the-browser-gates-run-in-chromium-firefox-and-webkit-and-each-fact-the-browsers-disagree-on-is-named-and-held.md)),
  and `scripts/gate-origin.test.mjs` for the origin the studio's and the
  host page's gates serve from, against the plane's own Fastify (10.5);
  `scripts/pictures/*.test.mjs` for the pictures
  ([0038](../decisions/0038-readme-pictures-are-taken-by-a-script-and-held-to-the-text-they-show.md));
  `scripts/getting-started/*.test.mjs` for the guide's tables, control names
  and Compose pin, and `scripts/mint-token.test.mjs` for the composed
  stack's token minter
  ([0032](../decisions/0032-a-clean-install-is-the-composed-stack-and-ci-runs-its-guide.md));
  `scripts/cloudflare/*.test.mjs` for the overlay and its doors
  ([0037](../decisions/0037-cloudflare-is-the-edge-not-the-runtime.md));
  `scripts/demo.test.mjs` for the examples demo's Worker, deploy and
  headers
  ([0069](../decisions/0069-the-examples-page-is-served-at-formancy-ai-data-examples.md));
  `scripts/live-demo.test.mjs` for the live demo's Worker config, deploy
  and headers, `scripts/live-demo-docs.test.mjs` for what the README and
  the guide's pages say of it, and `scripts/live-demo-gate/*.test.mjs` for
  its gate's pure parts
  ([0070](../decisions/0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md));
  `scripts/indexed-page.test.mjs` for what each page tells a search
  engine: every app's source and the composed stack's builds ask to be
  left out, and each deploy stages its page asking to be indexed at its
  own address, nothing else of it changed
  ([0177](../decisions/0177-the-examples-page-and-the-live-demo-ask-to-be-indexed-each-at-its-own-address-and-only-the-deploy-that-puts-it-there-says-so.md));
  `scripts/server-start.test.mjs` for what the built server says and
  refuses at start about the Entra connections in its allowlist
  ([0074](../decisions/0074-a-sql-server-connection-may-log-in-as-an-entra-principal-and-no-test-logs-in-as-one.md));
  `scripts/web-policies.test.mjs` for the studio's and the host page's
  Content-Security-Policies: each is 0069's, with nothing more, and
  holds exactly what its built page loads, `deploy/web/nginx.conf`'s map is
  what the module writes, every location that serves files has a policy
  and every other answers with no page, and nothing in the file keeps the
  header from a page in the ways it names -- a location's own
  `add_header`, the header sent without `always`, a request moved out of
  the page -- read as nginx reads it, not run in nginx
  ([0083](../decisions/0083-the-studio-and-the-host-page-are-served-under-a-content-security-policy-each.md)).
- **The release.** `scripts/release-report/*.test.mjs`: the report, the
  registers and what a publish refuses;
  `scripts/release-notes.test.mjs`: each changelog section a release could
  be cut with fits the release body
  ([0064](../decisions/0064-the-first-releases-notes-summarise-the-development-before-it.md)),
  and every entry under Unreleased is at most 500 characters, every run
  of white space counted as one
  ([0171](../decisions/0171-every-releases-notes-are-a-summary-and-an-unreleased-entry-is-a-sentence-or-two.md));
  `scripts/performance-stale.test.mjs`: no workflow runs the staleness
  check ([0084](../decisions/0084-a-release-does-not-wait-for-the-performance-figures-to-be-measured-again.md)), and every file the measured
  product leaves out, the default deadline's among them, holds one exported
  integer and nothing else
  ([0063](../decisions/0063-the-default-lookup-deadline-is-outside-the-measured-product.md)).

One guard of the composed stack's configuration runs in a package's suite
instead, beside the number it holds:
`packages/data-server/src/export-limits.test.ts` reads
`deploy/web/nginx.conf` and fails when an export's deadline, with a
statement still running after it, is not below every forwarding location's
`proxy_read_timeout` -- its own, its server's, or the http block's, set
outside every block of the file -- or nginx's default where none is set
([0079](../decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md)).

**What Dependabot is asked for.** `scripts/dependabot.test.mjs` holds that
one of its pull requests can be green here, the bot exempt from the CLA by
its own address alone; that no security fix is ignored; that every image
is among what it keeps up
([0197](../decisions/0197-dependabot-opens-the-pull-request-for-a-dependencys-advisory-and-merges-nothing.md));
and that at most three stand open at a time for each ecosystem
([0203](../decisions/0203-dependabot-is-asked-for-at-most-three-open-pull-requests-an-ecosystem.md)).

## 10.5 The browser gates

jsdom applies no CSS and performs no layout, so what a page looks like to a
keyboard and to the eye was a hand check until these gates. Each app has
one, `apps/examples/scripts/browser-test.mjs`,
`apps/studio/scripts/browser-test.mjs` and
`apps/host/scripts/browser-test.mjs`, over a shared harness,
`scripts/browser-gate.mjs`. In every state a person reaches -- the examples
clean and after a failed submit
([0021](../decisions/0021-generated-forms-preview-in-both-frameworks.md)),
the studio at every step of its journey against the real server
([0024](../decisions/0024-the-studio-speaks-only-the-admin-plane.md)), the
host page at every state of a load, a save, a stale save, a lost answer, a
refused selection, a delete and a download, and of an action its dialog,
confirmation, done and declined run, and the records chosen with an
action run over them from the bar above the grid, though not its run
out, a stale run or "It may have run", which the jsdom suites alone hold
([0047](../decisions/0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md),
[0053](../decisions/0053-a-host-deletes-a-record-from-its-detail-or-its-row-after-a-confirmation-in-place.md),
[0080](../decisions/0080-a-host-downloads-the-records-its-grid-lists-and-the-browser-saves-the-servers-file.md),
[0162](../decisions/0162-the-host-page-runs-an-action-from-the-open-records-header-after-its-dialog-and-a-confirmation-in-place-and-reads-the-record-again.md),
[0166](../decisions/0166-a-person-chooses-a-pages-records-by-a-column-of-boxes-and-runs-an-action-over-them-from-a-bar-above-the-grid.md))
-- and, in one pass of the host's that has touch, a funnel, a row and the
way back pressed by a finger, and Space on a row
([0216](../decisions/0216-in-separate-views-a-press-on-a-row-shows-its-record.md))
-- they check that nothing scrolls sideways down to 320 CSS pixels, WCAG's
reflow width; that the first Tab lands on the skip link and the next in the
content; axe's colour-contrast and target-size rules, with every text's
contrast decided, what axe cannot decide measured by a rule of the gate's
own or failed -- inside the host page's grids on the pixels painted
([0047](../decisions/0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md)),
and, in all three gates, a select's or a text box's text behind the arrow Blueprint draws,
asked of axe again with the arrow set aside where every layer of it lies
clear of the control's content box, by `scripts/gradient-contrast.mjs`,
whose probe checks in every browser, before the first pass and before the
rule decides anything there, that a select of the appearance `none` and a
text box draw their text inside that box, and which fails a control it
measures below AA by a check of its own
([0178](../decisions/0178-the-browser-gates-decide-a-selects-text-behind-its-drawn-arrow-with-the-arrow-set-aside.md),
[0214](../decisions/0214-the-apps-are-light-as-formancys-room-is-and-no-stylesheet-writes-a-colour-of-its-own.md));
and that no rule of
the app's own stylesheet reaches the form's paper. The host page's gate also
fails when Enter on the skip link leaves the keyboard anywhere but `<main>`,
and when a file Download CSV saves, through Playwright's download event, is
not `<form id>.csv`, does not start with the byte-order mark, or differs by
a byte from what the server answers for the request the page sent -- the
browser's save of an object URL, which jsdom cannot make, so the host's
`export.test.tsx` takes the file where the page hands it over and
`save-file.test.ts` holds the anchor and the revoke (0080). It fails too
when a header pressed with its list held leaves the grid without the rows
it showed, its well not dimmed while it waits or still dimmed once it
answers, a text in the dimmed well below 4.5:1 -- axe's audit of the well,
and a header's and a cell's text the well shows, each found again where
the press moved it, composed at its opacity from the pixels painted in it
before and during the dim -- or AG Grid not busy while it waits; when the line that says
the answer is not the room's teal as it is said, which axe measures there
since the gate waits for every animation to end before its own audit, or
has not faded from where it began three fifths through its moment, or has
under reduced motion; and when the demo's controls are not one closed
disclosure where a person arrives, which Enter changes with the keyboard
staying on it
(`apps/host/scripts/browser/waiting.mjs`,
[0146](../decisions/0146-the-page-says-what-the-server-did.md)). It
fails when a click or a double click on a grid header's edge keeps a
width; when a pointer's drag on it does not widen its column by as much
as the pointer moved, or a reload does not open it at that width once its
first page is sized; when a header of several words dragged far does not
stop at a floor where each of its words is drawn whole on one line, read
by a Range over each word; and when Wider in Columns, from the keyboard,
does not grow the column a step a press, saying how wide, or Fit does not
give it back to its content, or does not size a column nobody set to a
longer value a search listed -- AG Grid reads a drag from where
things are drawn, which jsdom draws nowhere, so the host's
`grid-widths.test.tsx` holds what AG Grid draws and tells without one
(`apps/host/scripts/browser/widths.mjs`,
[0151](../decisions/0151-a-person-sets-a-grid-columns-width-and-the-browser-keeps-it.md)).
It fails when an order's lines saved with it are not measured clean in
their tab at every width; when Add from the keyboard does not put it in
the new line's first field, Done does not give it back to the new line's
own row, or Go to Save does not put it on the order's Save; when a rule of
host.css selects anything on a line's paper in either renderer; and when
a new order saved with its line whose answer the hop drops after the
server stored it is not stored once with its one line, or the page does
not say what is true -- created where the browser sent it again, may
have been saved, with the keyboard there, where it did not -- each as
0058's table says of a lost POST on the connection it took
(`apps/host/scripts/browser/together.mjs`,
[0155](../decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md)).
It fails when an Open beside a lookup's box, in any state, is one axe's
target-size rule did not measure and pass -- the gate's own audit fails a
violation, and passes one the rule left undecided -- or, while available,
draws its glyph below 3:1 against what is behind it, read from the
computed colours, since axe's contrast rule reads text and the button has
none; when a width's pass draws none available or none unavailable, the
short window's pass, which opens no record, drawing none and not tallied;
and when Tab from an order's Customer does not land on its Open in either
renderer, unavailable on a new order and available on a loaded one
(`apps/host/scripts/browser/beside.mjs`,
[0157](../decisions/0157-a-lookups-first-open-sits-beside-its-field.md)).
A step of the host's gate that waits for something that never comes is told
with its state, the requests the page had sent and not heard of again, and what
the page's status lines said (`scripts/browser-walk.mjs`), since a timeout names
only what was waited for.
It fails when a double press on a step under a record's state takes it,
when the step's question does not take the keyboard or its next Tab is not
Keep it, when a rule of `host.css` reaches a paper with a step on it, or with
what is said of one, and when a step taken with a note typed does not leave both in the database and
the keyboard on what is said where it was; and, of a step with a way back, when
a double press does not take it, takes it and the step back too, or leaves the
keyboard elsewhere, and when Ctrl+Z there does not take it back in the database
and leave the keyboard on the step; and, of an order moved by Save in the Angular
paper, when its form does not offer what the state it is in does, draws another
Save than the one that has the keyboard or is shorter meanwhile, or when the step
after it cannot be taken there (`apps/host/scripts/browser/stepping.mjs`,
[0213](../decisions/0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md),
[0220](../decisions/0220-a-step-with-a-way-back-is-taken-at-once-and-the-form-follows-its-records-state.md)).
It fails when the line that says what was saved is not in the window, or moves
Save as it arrives but clear of itself, when a double press on Save, or the
second of one on Undo, takes the save back, when one Tab from Save or from the
list does not reach Undo, when Undo does not leave the order as it was in the
database and the keyboard on the line, and when Ctrl+Z on Save does not take
the save back
(`apps/host/scripts/browser/taking-back.mjs`,
[0217](../decisions/0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md)).
It fails when the first record of the everyday page begins further than 260
pixels down a phone's window (`apps/host/scripts/browser/everyday.mjs`,
[0238](../decisions/0238-on-a-phone-the-everyday-page-gives-the-window-to-the-list-and-its-pages-are-in-sight.md)),
or when anything stands over the row of an open record's tabs there, or between
it and the record's form
([0239](../decisions/0239-the-everyday-page-says-each-thing-once-a-record-by-its-tab-and-a-form-by-its-title.md)).
It fails when the pages of a list of three do not stand on one row, when the
page's number is not chosen whole as its page comes, so that the next one
typed would stand beside it, and when they move as a page comes
(`apps/host/scripts/browser/paging.mjs`,
[0237](../decisions/0237-a-list-says-of-how-many-rows-its-page-is-and-any-page-is-a-number-away.md)).
The studio's fails when the Choose step is not measured clean at every
width with a rowversion order's touch column chosen, an order's lines
saved with it and a delivery's pin refused under the box; when a touch
column is chosen before anybody chose one; when Space on the box does not
tick it and keep the keyboard on it, or the next Tab does not reach At
least; and when At most does not start at data-core's
`TOGETHER_MAX_ROWS` (`apps/studio/scripts/browser/together.mjs`, 0155).
It fails too when the Choose step with an action's parameters given, the
Policy step with its grant and notice, or the Presentation step with its
words is not measured clean at every width; when Space on a routine's box
does not tick it and keep the keyboard on it, or the next Tab does not
reach the action's name; and when the action as mapped is still refused
(`apps/studio/scripts/browser/actions.mjs`, 0163).
`guardRequests` in the harness refuses and names every request to an origin
the gate does not serve, and the pass that measures the fallback stack
refuses every font file; on the examples page the demo's policy refuses
such an address before any request exists, and its check names it
([0072](../decisions/0072-the-apps-serve-their-own-fonts-and-no-page-asks-another-host-for-anything.md)).
A request only an interaction the gates do not perform makes is seen by
nothing.
Each page is served with the Content-Security-Policy it is sent in
production -- the examples page with the demo's headers, the studio and
the host page with the policy `deploy/web/nginx.conf` sends them -- and the
studio's and the host page's gates fail every state in which the browser
refused anything under it, an event the document heard or a console line
about the policy, and fail on what it refused after a document's last
state; each gate ends a pass with an inline script put in the page, which
must be refused and heard with nothing heard before it that no check
read, so a page served under no policy, or a listener that hears nothing,
fails; a refusal whose report is still on its way when a document's last
read is made is heard by nothing
([0083](../decisions/0083-the-studio-and-the-host-page-are-served-under-a-content-security-policy-each.md),
[0258](../decisions/0258-the-host-page-and-the-live-demo-keep-style-src-self-because-ag-grid-loads-static-css.md)).
The host gate's picture of a grid is Playwright's screenshot, without the
style WebKit injects to sync animations, which `style-src 'self'` refuses
([0261](../decisions/0261-the-host-gate-reads-grid-pixels-without-the-style-webkit-injects-for-a-screenshot.md)).
The host page's gate starts PostgreSQL alone, because layout, focus and
colour do not depend on the engine.

The studio's and the host page's gates serve the built page and the plane
from one origin, `scripts/gate-origin.mjs`, which hands each request under
`/v1/` to the plane's Fastify through `inject`. Fastify's own close waits
for no injected request and refuses one handed to it after, so the origin
closes first: it stops taking connections, drops every one the browser
holds, kept alive or partway through a request, and closes the plane only
once the plane has answered every request it was handed; a request the
plane refuses is answered 503. The host page's gate closes its browser and
its TCP hop before its origin. Before this order WebKit's leg failed after
its last check had passed, as an unhandled rejection: a request refused by
a plane that had closed, and postgres.js's fetch of array types, which it
does not await, on a connection the database's stop reset -- one only a
request still being answered after the plane's server had closed could
have opened, since the connection registry opens a pool again when asked
after it has closed, and nothing ends that one.
`scripts/gate-origin.test.mjs` fails when a refusal goes unanswered, when
a connection outlives the origin's close, and when the plane closes with a
request still being answered. That each gate calls the origin's close
after its browser or its page, and the host's after its hop, is held by
review.

Every check runs in Chromium, Firefox and WebKit, headless, in Playwright's
builds, none skipped or loosened for a browser
([0058](../decisions/0058-the-browser-gates-run-in-chromium-firefox-and-webkit-and-each-fact-the-browsers-disagree-on-is-named-and-held.md)).
Where the browsers genuinely differ -- Firefox's Tab after a click, whether a
lost save is sent again, what AG Grid takes WebKit for -- the difference is
a row of `FACTS` in `scripts/browsers.mjs`, held by a check with one name in
every browser. The report fails a run in which a gate made another list of
checks in one browser than in another, or did not make a check a fact
names. On a machine `FORMANCY_BROWSERS` chooses, Chromium alone by default;
CI runs one leg per browser, on a pinned runner image because WebKit's
networking and every leg's fallback fonts are the image's.

What it does not prove, from 0058's costs: these are not the browsers people
install, nor any browser on macOS, Windows or a phone; Playwright's WebKit is
not Safari; and no scrollbar took width in any of them.

## 10.6 The README's pictures

Every screenshot in `README.md` and on the guide's pages is taken by
`pnpm pictures` from a state the product reaches, the built page against
the real server, and never retouched
([0038](../decisions/0038-readme-pictures-are-taken-by-a-script-and-held-to-the-text-they-show.md)).
`scripts/pictures/readme.test.mjs` holds the picture regions -- the hero's
and *How it works*' in the README, each app's on its page of the guide,
each on its own page and on no other, its links aimed from there
([0154](../decisions/0154-the-readme-speaks-to-a-buyer-first-and-the-detail-lives-in-the-guide.md)) -- to
`scripts/pictures/scenes.json` and what was captured, and *How it works*'
pictures to its list, one scene per step, each under its step's item
([0168](../decisions/0168-the-readme-pictures-the-workspace-a-buyer-meets-and-each-step-of-how-it-works.md)).
The hero's orders are invented, inserted and deleted again by the host
page's walk through the owner's connection, never added to the shared
fixture model, and so are the parcels the host page's guide pictures in
Drill down; the camera waits two animation frames after each shot, since
a shot begun sooner saw the window 1×1 px
([0169](../decisions/0169-the-guides-pages-picture-drill-down-a-persons-own-view-columns-and-a-starting-value-and-the-camera-waits-two-frames-between-shots.md)). Each app's
`pictures.mjs --check`, run by `pnpm test:pictures` in Chromium in the
`pictures` job, walks the same states and fails when a pictured element no
longer says what the caption quotes. What a picture looks like is held by
review alone; `docs/images/README.md` lists what else nothing checks.

The README's one drawing, the sketch of the architecture that opens its
*How it works*, `docs/images/architecture.svg`, is drawn by hand.
`scripts/architecture-sketch.test.mjs` fails when it names a package or an
app the workspace does not have, when a published package is drawn by no
box, when its `<desc>` or the README's alt leaves out a name it draws, when
it would load anything, and when it draws with a colour room.css does not
declare. That its arrows and layout are true of the code is review's
([0172](../decisions/0172-the-readme-is-a-short-pitch-page-and-how-it-works-opens-with-a-sketch-drawn-by-hand.md)).
That each example under its *Who it is for* is something `main` does, and
says what the product page on formancy.ai says of the same reader, is
review's too
([0194](../decisions/0194-the-readme-says-who-the-module-is-for-and-where-a-production-licence-is-asked-for-before-how-it-works.md)).

## 10.7 The install gate

Every other gate resolves a workspace package through a symlink to its
source, so an `exports` map that is wrong for a consumer can be right for
the whole suite. `scripts/install-test.mjs` packs each published package,
installs the tarballs into a plain npm project, type-checks
`scripts/install-fixture/consume.ts` with `skipLibCheck` off and runs it
under Node. The tarballs it packed are kept as the run's `release-tarballs`,
and a release publishes exactly those bytes. It does not talk to npm and
connects to no database.

## 10.8 The guide and the edge, run

**Getting started.** `scripts/getting-started.mjs` runs
`docs/getting-started.md` as written, from a clean checkout with Node and
Docker and nothing installed, then the journey over HTTP through the
composed stack's one origin on both engines: propose, publish, lookup,
create, a create sent again, update, a stale update, another tenant's
refusal, a file of the orders downloaded as each tenant, tenant 2's
without the order tenant 1 created
([0079](../decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md)),
and the fixture's order deleted with what it reaches (0051). It fails if
a secret or a token reaches a log, compose's configuration or a
container's inspect, and it runs twice, with the
runner's Compose and with the oldest release the guide names, so the
guide's claim about that release fails here the day `compose.yaml` needs a
newer one
([0032](../decisions/0032-a-clean-install-is-the-composed-stack-and-ci-runs-its-guide.md)).
Its page check fails when nginx sends the studio or the host page another
Content-Security-Policy than `scripts/web-policies.mjs` gives it, or none
([0083](../decisions/0083-the-studio-and-the-host-page-are-served-under-a-content-security-policy-each.md)).
`scripts/getting-started/steps.test.mjs` holds the guide's generated tables
and Compose pin without Docker, and `apps/studio/src/guide.test.tsx` and
`apps/host/src/guide.test.tsx` hold the controls it names. Not covered:
Docker Desktop, Windows and macOS, and nothing clicks through the composed
stack in a browser.

**Cloudflare.** `pnpm test:cloudflare` holds `deploy/cloudflare/` to
`docs/deploy/cloudflare.md` offline: it resolves both Compose files, runs
the guide's configure step with a fake tunnel, asks the pinned cloudflared
what the configuration means, and sends a corpus of paths cloudflared, the
router and nginx could read differently through to the built server, which
must refuse each. The tunnel's doors, `deploy/cloudflare/doors.json`, are
generated from the routes the built server registers, and
`scripts/cloudflare/doors.test.mjs` fails when they differ. No Cloudflare
account is reached, and nothing of the deployment has been measured through
a real tunnel
([0037](../decisions/0037-cloudflare-is-the-edge-not-the-runtime.md)).

**The examples demo.** The page at formancy.ai/data/examples/ is deployed
by Cloudflare from `main`, not by a workflow here. `scripts/demo.test.mjs`
holds its configuration and headers; what Cloudflare actually serves was
read by hand once, and nothing here reads it again
([0069](../decisions/0069-the-examples-page-is-served-at-formancy-ai-data-examples.md)).

**The live demo.** `pnpm test:live-demo` (`scripts/live-demo-gate.mjs`), the
`live-demo` job, builds the host page's demo build and the image of
`deploy/demo/Dockerfile`, and runs the Worker's own module in front of it
over a stand-in for Cloudflare's runtime, `scripts/live-demo-gate/cloudflare.mjs`:
one Durable Object per name with its storage and alarm, and containers that
are `docker run`s of the image at the instance type's share of a CPU and
its memory. It walks a visitor's journey over HTTP -- each person's menu,
paging, a search, the typeahead and the inactive customer it does not
offer an order
([0192](../decisions/0192-the-live-demos-order-offers-only-active-customers.md)),
writes and refusals, a second visitor's
own data, neither secret in what the container wrote, the reset -- and
then the page in Chromium under the live headers, with axe, at 320 pixels
and by keyboard, its orders opening on those to ship
([0212](../decisions/0212-the-live-demos-orders-open-on-those-to-ship.md)),
and once more in a Swiss German browser, in German and turned to English
([0244](../decisions/0244-the-live-demo-is-in-german-too-its-forms-by-their-presentation-and-its-people-from-the-grants.md)). It is not workerd and not Cloudflare: it does not take a
container's network away, stop it when idle or cap how many run, and
`wrangler dev` was measured not to run a container here, so the Durable
Object's code is held by review until the first deploy is read by hand.
`apps/live-demo`'s own suite holds the data, the image's forms, that every
word of them has German, and the
Worker's pure parts, those named `*.integration.test.ts` against PostgreSQL 17
([0070](../decisions/0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md)).

## 10.9 The release report and its registers

The last job builds a report from what every other job found: what the run
was tested on, as each server and browser answered; every package's
results; every shared case on both engines and on every image of the
matrix (0067); the build identity of what a
release publishes; the release gates; and the known limitations
([0035](../decisions/0035-a-release-report-is-derived-from-the-run-that-gated-it.md)).
It is a build output of the run, never a committed document, and it fails
the run on anything in its problems: a job that ended other than success, a
test skipped or failed -- skipped is not passed -- a shard of a suite that
left no results, a file of it that no shard ran or two did, shards' lists
of its files that leave out a file a shard ran, name none or differ, a
shared case on one engine only or missing on an image of the matrix, an
image of the matrix that answered no test, a browser gate missing in a
browser, two builds of one package that differ. `docs/release/README.md` lists every rule, and
how to build a report on one machine.

Two registers live in `docs/release/` and are held by `pnpm test:repo`:

- **`docs/release/gates.json`** names, for each of the plan's release gates
  by number, the evidence a run must pass, or why it has none
  (`scripts/release-report/gates.test.mjs`). A document as evidence is shown
  as stated, never as passed in the run. The open gates are in
  [§11.4](11-risks-and-debt.md#114-the-release-gates-still-open).
- **`docs/release/limitations.json`** has an entry for every decision
  record: the costs a user, integrator or operator meets, or why it has
  none. Each entry carries the hash of its record as it was read, so any
  edit to a record fails `scripts/release-report/limitations.test.mjs` until
  somebody reads it again and stamps it. Where a test shows a line still
  holds, `heldBy` names it, and the report fails a run in which it did not
  pass. The fence detects change, not meaning: a stamp without a reading
  passes, and a line can outlive its truth until its record changes.

## 10.10 Coverage is reported, not gated

`vitest.coverage.ts` is one coverage policy for every package, with its
exclusions argued: barrels, the composition root and declaration files. The
report shows each package's totals, but none for a suite run in shards,
whose shards each count only the lines their own files reached
([0164](../decisions/0164-a-suite-that-outgrows-every-other-job-runs-in-shards-and-the-report-holds-them-to-every-file-once.md));
Codecov receives them when the repository has a token, and never during a
release. There is no threshold, and none is wanted. The bar instead is that new behaviour arrives with a
test that fails without it, and that each case says in a comment which
failure it prevents -- both held by review, not by a tool.

There is no count of tests in this document. Each run's report has them,
and a number typed here would drift from the next run.

## 10.11 The honest limits

- **Automated accessibility checking is a floor.** axe in jsdom and in
  three browsers finds what a rule can find; nothing here records a run of
  the apps with assistive technology.
- **Not mechanically enforced, and said:** that no mocked driver exists
  ([0003](../decisions/0003-real-databases-in-every-test-run.md)); that a
  test declaring a shared case asserts it, and that a register line is a
  fair summary of its record
  ([0035](../decisions/0035-a-release-report-is-derived-from-the-run-that-gated-it.md));
  what a picture looks like
  ([0038](../decisions/0038-readme-pictures-are-taken-by-a-script-and-held-to-the-text-they-show.md));
  that a merged branch is deleted, which a repository setting does
  ([0036](../decisions/0036-a-merged-branch-is-deleted-by-the-merge.md));
  and that the pull request bringing the format merges with a merge commit,
  so that `.git-blame-ignore-revs` names commits on `main`
  ([0116](../decisions/0116-every-typescript-and-javascript-file-is-linted-and-formatted-by-the-rules-the-four-repositories-share.md)).
- **"Tested on" is not "accepted by".** Nothing in the product refuses a
  server version no test ran but SQL Server discovery before 2019; a
  snapshot records the server it was read from, and the studio and drift
  review tell an administrator when this release was not tested on it
  ([0068](../decisions/0068-a-snapshot-records-the-server-it-was-read-from-and-nothing-refuses-a-server-discovery-can-read.md)). The report says what the run met, and an installation may meet
  another.
- **No test logs in as an Entra principal.** A SQL Server connection may
  log in as an Entra managed identity or service principal, and the tests
  show only that a SQL Server 2025 container started with a certificate
  refuses one over TDS 8.0, that the run's image of the matrix resets the
  connection before any login, that nothing is tried again as a SQL login
  and that nothing of the principal is written; what the driver sends
  first is shown by a listener that answers nothing, and the token's path
  is reached by a unit test alone. Nothing verifies that an Entra login
  succeeds
  ([0074](../decisions/0074-a-sql-server-connection-may-log-in-as-an-entra-principal-and-no-test-logs-in-as-one.md)).
- **A declined TLS is shown against a stand-in.** No real server answers
  a client asking for TLS that it will not encrypt, so what the real
  driver sends then -- its PRELOGIN and nothing after it -- is shown by
  data-fixtures' stand-in, which answers that one message in the server's
  place; that every server of the matrix encrypts, and its TLS passes the
  adapter's guard, is shown on each image
  ([0081](../decisions/0081-a-sql-login-that-asks-for-tls-is-refused-when-the-server-answers-that-it-will-not-encrypt.md)).
- **A save's limits are measured on one workstation.** `SAVE_MAX_ROWS`
  and `DEFAULT_SAVE_DEADLINE_MS` were set from the sized suites' runs on
  a Windows 11 workstation's Docker Desktop, on the default images, and
  not on the CI runner nor on the oldest images of the matrix, PostgreSQL
  15 and SQL Server 2019: CI runs the sized suites and holds only that a
  save of `SAVE_MAX_ROWS` lines is stored within the default deadline,
  not the timings themselves. What was measured is one child's creates,
  of one shape; how long a save holds its record's row was not measured
  apart from the save's whole time. The cases of a save were watched
  failing on the default images alone; the other images run them on
  their legs. Two paths of each adapter's save are reached by no test:
  the record not found by its key once every step ran, and a version
  that is no number, answered without anything sent. The route's
  answers to each outcome are held over fake ports, and against both
  engines only for a save stored, past its bound, stale and lost. What
  every plain create's read of the store costs, about 2 ms a published
  form, and how large a save's answer kept for a resend is, 7,508 bytes
  on PostgreSQL and 9,758 on SQL Server for the fixture's order with 49
  lines, were measured once by hand on one workstation, and no suite
  holds either
  ([0155](../decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md)).
- **No gate is required before a merge.** Every gate reports on every pull
  request and fails a release; what stops a red one from being merged is
  the maintainer reading it (`GOVERNANCE.md`, [§11.6](11-risks-and-debt.md#116-people-and-process)).
