<!-- Part of Formancy Data: https://github.com/sharkysan/formancy.ai-data -->

# @formancy/data-sqlserver

The Microsoft SQL Server adapter for Formancy Data, behind the port
`@formancy/data-core` defines. Built on [`mssql`](https://github.com/tediousjs/node-mssql)
over the pure-JavaScript `tedious` driver, so there is no native module and no
ODBC to install.

## What is here today

An adapter that reaches a real server and says which version answered:

```ts
import { connectSqlServer, createSqlServerAdapter } from '@formancy/data-sqlserver'

const pool = await connectSqlServer({ host, port, database, user, password, encrypt: true, trustServerCertificate: false })
const adapter = createSqlServerAdapter(pool)
await adapter.ping() // { kind: 'sqlserver', version: '16.0.4205.1', product: 'sqlserver', major: 16, compatibility: 160 }
await adapter.close()
```

**A SQL login with `encrypt: true` is never sent to a server that did not
say it encrypts.** It goes over TDS 7, which every SQL Server image the
suites run takes: the client's PRELOGIN and the server's answer cross in
the clear, and tedious 20.3.3 starts TLS only when the answer says ON or
REQ, and otherwise sends the login unencrypted. So the pool is given a
connector of this package's own (`src/encryption.ts`), which opens each TCP
connection as tedious's `connectInSequence` does and puts a stream in
front of it that withholds the server's first message until it has read
the whole of it. ON or REQ: it, and everything after it, passes unchanged.
OFF or NOT_SUP: the connection ends before the login is sent, and
`connectSqlServer` rejects with "The server answered that it would not
encrypt the connection, so the login was not sent." and code `EENCRYPT`;
an answer it cannot read is refused in a sentence of its own. Neither names
the user or the password. With `encrypt: false` there is no guard: the
login crosses unencrypted, as the caller chose. With
`trustServerCertificate: true` the guard sees that TLS starts, not with
whom
([0081](../../docs/decisions/0081-a-sql-login-that-asks-for-tls-is-refused-when-the-server-answers-that-it-will-not-encrypt.md)).

Or as a Microsoft Entra principal, a managed identity or a service
principal, where the server is Azure SQL and takes Entra logins:

```ts
const pool = await connectSqlServer({ host, port, database, encrypt: true, trustServerCertificate: false, entra: { type: 'managed-identity', clientId } })
// or entra: { type: 'service-principal', tenantId, clientId, clientSecret }
```

**No test of this release logs in as either**, which `SQLSERVER_LOGINS`
says and the repository's
[tested-on table](../../docs/guide/tested-on.md) derives from it: no container takes
an Entra login, and no test asks Entra. **An Entra pool is TDS 8.0**,
`encrypt: 'strict'` whatever `encrypt: true` would otherwise mean: TLS
before the first TDS message, with the server's certificate checked, so
nothing of the login crosses before a handshake with a server the host
trusts. The server must take TDS 8.0; of the images measured on
2026-10-17, SQL Server 2025 with a certificate configured did, and 2019
and 2022 on Linux reset the connection. An Entra principal without
`encrypt`, or with `trustServerCertificate`, is refused before anything
is opened. The pool is given one credential for the `entra` object it was
opened with -- open another pool with the same object and it gets the
same credential and the token it caches -- which asks Entra for Azure
SQL's token, `https://database.windows.net/.default`, and refuses any
other resource a server names. A service principal's authority is the
public cloud's, written down, so `AZURE_AUTHORITY_HOST` is never read. A
failed login rejects with a sentence, with Entra's AADSTS code when it
gave one, that names no tenant, client or secret. The options are plain strings, so no
`@azure` type is in this package's declarations; `@azure/identity` is its
dependency at exactly 4.14.1, the copy tedious already installs
([0074](../../docs/decisions/0074-a-sql-server-connection-may-log-in-as-an-entra-principal-and-no-test-logs-in-as-one.md)).

Open the pool with `connectSqlServer`, not with an `mssql` you imported
yourself. This package binds every value with `mssql.NVarChar` and friends from
its own copy of mssql, and tedious checks those by identity: a pool from
another copy refuses every parameter with "type.validate is not a function".
pnpm produced exactly that for the server, two installs of the same mssql
version, and only the end-to-end suite saw it
([0025](../../docs/decisions/0025-each-adapter-owns-its-driver.md)).

And discovery: what a connection can see of the tables and views in an
approved scope, as a `MetadataSnapshot` built by `@formancy/data-core`'s
`createSnapshot`, with what it could not see written down as gaps
([0007](../../docs/decisions/0007-sqlserver-discovery-and-what-it-hides.md)):

```ts
import { discoverSqlServer } from '@formancy/data-sqlserver'

const snapshot = await discoverSqlServer(pool, { schemas: ['sales'] })
snapshot.objects // tables and views, columns with normalised types and access, keys, foreign keys, checks, row security
snapshot.account // { user: 'dbo', login: 'sa' }
snapshot.gaps // e.g. on sales.order: "fk_order_customer references a table this account cannot see: …"

// Asked for, the T-SQL procedures and functions in scope too, none Microsoft shipped (0158):
const withRoutines = await discoverSqlServer(pool, { schemas: ['sales'], routines: true })
withRoutines.routines // each with its parameters by user_type_id and size, what it returns and changes, and whether the account may call it
// and a `routines` gap on each schema in scope without VIEW DEFINITION, where one may be hidden, and on each
// CLR or replication-filter routine, which is not read, or routine whose parameter's type the account cannot see
```

It reads SQL Server's catalog views, one concern per file under
`src/discovery/`: objects, columns and their types, what the account may do
with each column, keys, foreign keys, checks, security policies, the account,
and what the account cannot see. Before any of them it reads the server, as
`ping` does, and refuses a server whose catalog has no `sys.edge_constraints`
-- every SQL Server before 2019 -- naming the release it answered: "SQL
Server 2017 (14) cannot be discovered: this adapter reads
sys.edge_constraints, which SQL Server has from 2019 (15)." The view decides
and not the major, because Azure SQL Database answers 12, which a boxed
server answers as 2014, and has the view. The sentence and its condition are
unit-tested; no committed test starts a server without the view
([0068](../../docs/decisions/0068-a-snapshot-records-the-server-it-was-read-from-and-nothing-refuses-a-server-discovery-can-read.md)).
The scope's schema names are bound as
parameters and matched by the database's own collation. Discovery is not one
consistent read: a concurrent `ALTER` can tear it, and `createSnapshot` then
refuses what no catalog could have produced. A column and its privileges are
read in one statement, so no column lacks an answer; but the privilege check
looks a column up by name when it runs, so a concurrent rename can answer
"not granted" for a column that is, until the next snapshot.

**An answer lost after a write.** `records-lost-answer.integration.test.ts`
puts a TCP hop in front of the server that drops its answer, so every byte is
tedious's and the server's and only the network fails (0031). What it proves
on SQL Server 2022, with the driver versions *Tests* names:

- **An insert or an update whose answer is lost after it committed** is
  `unknown-outcome`. The write crossed the hop once and is stored once; an
  update's change is stored and its rowversion has moved past the one sent,
  so saving again with that version is `stale`, not a second write.
- **A request timeout after the commit** is `unknown-outcome` too, and the
  row is stored: tedious gives up at `requestTimeout`, and again at
  `cancelTimeout` when the answer to its cancel is lost as well. The suite's
  `requestTimeout` is five seconds, against a commit whose answer reached the
  hop 40 ms after the send, because an attention that reached the server
  before the commit would cancel the batch and prove nothing. On
  PostgreSQL a server-side `statement_timeout` rolls back and is
  `unavailable`; here the timeout is the client's, and says nothing about the
  commit.
- **A socket cut while the write waits on a lock** is `unknown-outcome`,
  which over-reports: SQL Server ends a session whose client went away, the
  session is gone shortly after, and once the lock is released nothing was
  stored. PostgreSQL does the opposite, and an orphaned write there commits
  after the release.
- **What the driver rejects a lost answer with** is a `RequestError` whose
  `number` is the string `'ECONNRESET'` for a cut socket and `'ETIMEOUT'` for
  a timeout, with no `class`: mssql copies a driver error's `code` into
  `number` when it has no `info`. That every failure after a connection is
  handed out is a `RequestError` was read in mssql's source for
  [0017](../../docs/decisions/0017-sqlserver-operations.md); it is now tested,
  for a socket and a timeout. It is why `serverError` asks `typeof number ===
  'number'`: a lost answer read as the server's refusal would be `refused`.

**What an account needs.** For a snapshot with no gap, `VIEW DEFINITION` on
the database, and nothing else: no `SELECT`, no data access
([0027](../../docs/decisions/0027-a-snapshot-says-what-its-account-may-do.md)).
`VIEW DEFINITION` on each schema in scope describes every table and view the
owner sees, but not every security policy: a policy lives in a schema of its
own and can filter a table in any other, so row security is then `unknown`
except where a visible policy applies, and one scope gap says why.
`VIEW SECURITY DEFINITION` does not help; it lists no policy. Nor does a
schema grant show a foreign key on a table of another schema that refers to
one in scope, so what refers to each table is then a `referenced-by` scope
gap too, by the same rule
([0049](../../docs/decisions/0049-a-snapshot-says-whether-its-account-may-delete-and-what-refers-to-each-table.md));
whether the account may `DELETE` from a table is `HAS_PERMS_BY_NAME`'s answer
on the object, read for every object it lists. A graph node table that an
edge constraint connects carries a `referenced-by` gap under any grant, the
owner's included: an edge constraint is not a foreign key and is not
listed, yet a delete of a node removes the edges a `CASCADE` one connects,
and a `NO ACTION` one refuses it. Without either
grant, SQL Server lists only the objects the account holds a permission on and
returns `NULL` for every default and check definition, and the snapshot says so
per object and per schema rather than looking complete. A table someone has
denied `VIEW DEFINITION` or `CONTROL` on, whether to the account or to a role
it is in, vanishes even under that grant; the account can count those denials,
though not place them, and the snapshot says that too. Any such deny, on an
object or on a schema, leaves row security `unknown` even under the database
grant, because the hidden thing may be a policy. Only a deny the server
applies counts: one made to `public` binds no sysadmin and no `dbo`, so the
owner's snapshot stays complete.

**What the snapshot says the account may do.** Every column carries `access`:
whether the account may `SELECT` it, name it in an `INSERT` and in an
`UPDATE`, as `HAS_PERMS_BY_NAME` answers for the connected user, through every
role it is in. SQL Server grants `INSERT` on whole objects only, so every column
of an object the account may insert into says yes. A column denied `SELECT`
says so, where before only the first read found out. `rowSecurity` is
`applies` where an enabled security policy targets the object — SQL Server
exempts nobody, `dbo` included — `none` where the database grant establishes
that none does, and `unknown` otherwise. The snapshot names its `account`:
`USER_NAME()`, which the fingerprint carries, and `ORIGINAL_LOGIN()`, which it
does not; `sa` and any other sysadmin are `dbo`. Each is what was true at
discovery: a grant revoked afterwards still fails at runtime as
`permission-denied`.

**What a column is read as**
([0026](../../docs/decisions/0026-name-every-column-fact-the-engines-disagree-on.md)).
A text length is in the unit the column counts: UTF-16 code units for
`nchar`/`nvarchar` under every collation, a UTF-8 one included, though the
catalog reports code page 65001 for it; bytes of UTF-8 for `char`/`varchar`
under a UTF-8 collation; bytes of its code page under any other. `binary(n)`
pads and says so. `IDENTITY` is `identity-always`; a default that is exactly
`NEXT VALUE FOR` a sequence numbers a row an insert leaves out and takes a
value given by hand, as PostgreSQL's BY DEFAULT identity does, and is
`identity-by-default`, keeping its default. Without `VIEW DEFINITION` that
definition is `NULL`, the column reads as an ordinary default, and the
snapshot's `defaults` gap says so. A check is `enforced` unless it is
disabled, and `validated` unless it is untrusted — which every disabled check
also is.

Every function here takes a connected pool rather than a connection string:
opening the connection is where a secret is handled, and that happens once, in
the composition root. Nothing in this package reads configuration.
`adapter.discover(scope)` is the same discovery through the `DatabaseAdapter`
port.

`@types/mssql` is a dependency rather than a devDependency because the pool is
in every function's signature. A consumer type-checking against the published
declarations needs it, and `skipLibCheck` would not save them, since the import
is in this package's own declaration file. The install gate checks exactly this.

### Lookups

`createSqlServerLookups(pool)` answers formancy's option sources for the
foreign keys a form offers as lookups — a page of a search, labels for tokens a
form holds, and which submitted tokens are not members — under the actor's
trusted row filters, in the same statement
([0012](../../docs/decisions/0012-a-lookup-token-is-a-reference-not-a-permission.md),
[0017](../../docs/decisions/0017-sqlserver-operations.md)):

```ts
import { buildLookupConfig, findObject, scopeRowFilters } from '@formancy/data-core'
import { createSqlServerLookups } from '@formancy/data-sqlserver'

const lookups = createSqlServerLookups(pool)
const config = buildLookupConfig(bindings, 'customer', { snapshot })
const customers = findObject(snapshot, config.target)
if (customers === undefined) throw new Error('the lookup target is not in the snapshot')
const scoped = scopeRowFilters(customers, [{ column: 'tenant_id', value: '1' }], 'lookups.customer')
if (!scoped.ok) throw new Error(scoped.message) // invalid-policy or invalid-context
const tenant = scoped.filters // each term carries its column's type
await lookups.search(config, { search: 'muster', offset: 0, limit: 50 }, tenant)
// { rows: [{ token: 'k1:1,1001', label: 'Muster AG' }], hasMore: false, omitted: 0 }
await lookups.rejects(config, ['k1:1,1001', 'k1:2,1001'], tenant) // ['k1:2,1001']: another tenant's
await lookups.byLabel(config, ['Muster AG', 'muster ag'], tenant, signal)
// [{ label: 'Muster AG', found: 'one', token: 'k1:1,1001' }, { label: 'muster ag', found: 'none' }]
```

A search is a literal: `%`, `_` and `[` match themselves. How it matches case
and accents, and how text is ordered, is the column's collation — on a
case-insensitive database `muster` finds `Muster AG` and `apple` sorts before
`Banana` — which is SQL Server's rule and not code-point order. A
`uniqueidentifier` is ordered by no collation and not by its text: SQL Server
stores the text's first three groups little-endian and compares the bytes it
stores group by group from the last, so through the text it compares the last
six bytes first, then the two before them, then the first eight from the
right, where PostgreSQL compares a `uuid`'s bytes in turn. So
options tied on their label, and a list ordered by a uuid key, come in
another order on each engine, total and stable on both
([0056](../../docs/decisions/0056-a-key-the-database-fills-is-never-written-and-a-uuid-is-ordered-as-each-engine-orders-it.md)). NULLs sort
where the configuration says, though SQL Server has no `NULLS LAST`. A row
whose key holds a NULL is never offered. Membership is the re-encoded row's,
because SQL Server's `=` finds `CH` for `ch` and `A` for `A `. Tokens are
asked about in groups of 2098 parameters, which is what one statement can
bind. A database error is thrown, which formancy turns into a refused
submission.

**A row filter compares exactly**
([0028](../../docs/decisions/0028-filters-labels-and-refusals-mean-the-same-on-both-engines.md)):
the column's canonical value is the trusted value, so case, accents and
trailing spaces all count, as on PostgreSQL. SQL Server has no such operator —
every collation, BIN2 included, ignores trailing spaces — so a text filter is
three conjuncts on one parameter: `=` in the column's own collation, `=`
under `Latin1_General_100_BIN2`, and, for variable-length text, equal
`datalength`s. A non-text filter is bound as its column's type. The first
conjunct is the one an index seeks on: measured over 20,004 rows, an
`nvarchar` or `nchar` column seeks, and so does a `char` or `varchar` under a
Windows collation; a `char` or `varchar` under a `SQL_` collation still
scans, as it did when the filter was BIN2 alone, which never seeked. The
parity suite reads the plan to hold the `nvarchar` case.

**A label is the record reader's value**, decoded as a record read decodes
it and spelled by `displayText` from `@formancy/data-core`: `true` for a bit,
a lower-case uuid, `0.1` for a float or a real, an instant in UTC to the
second, a time to the minute, whatever the session's language. A `char(n)`
reads without its padding, in a label, a key and a record alike, so a
fixed-length key has the token PostgreSQL gives it. An integer search column
is matched as its canonical text; text as itself, so its collation folds case
and accents.

**A label names its option exactly**
([0184](../../docs/decisions/0184-a-files-column-of-labels-fills-its-lookup-where-exactly-one-option-bears-the-label.md)): `byLabel` finds which options a file's labels name, in
one statement for all of them, and a label names an option only where
the label a page shows of it is the label code point for code point,
whatever the column's collation holds equal -- under
`Latin1_General_100_CI_AI`, `Müller AG` and `MULLER AG` are one to
`=` and two here. The statement reads the rows under the filters whose
display values, or whose key's, run together without the characters a
label cleans, are a label's so made; data-core decides which row bears it.
Each value is cast to `nvarchar(4000)`, or `nvarchar(max)` where the
columns together may be longer, under `Latin1_General_100_BIN2`;
`TRANSLATE`, which replaces a character and never drops one, turns the
rarer of those characters into spaces where LIKE over a bracket of code
point ranges finds one, and `REPLACE` removes the spaces and the dot;
each row's two skeletons are made once by `CROSS APPLY` and joined to the
asked ones, since an IN list made them again for every item. A value
holding U+0000, which SQL Server text may and PostgreSQL's never does, is
found by the label a space makes of it. Each skeleton is a parameter, and
a page whose skeletons would pass 2,098 beside the filters reads the rows
under the filters alone, up to a page of options for each label. On
100,000 rows the statement took 126 to 599 ms (0184 says how that was
measured), against the default lookup deadline of 808 ms.

### What a lookup reads

[0034](../../docs/decisions/0034-performance-is-measured-through-the-shipped-server-and-held-without-a-clock.md)
holds this without a clock, on the sized `sales.customer` of
`@formancy/data-fixtures`: `lookups-sized.integration.test.ts` runs each
statement through `createSqlServerLookups` as the writer and reads the actual
plan of exactly that statement, `ActualRowsRead` summed over every operator
and thread on `[customer]`. The counts it pins are `sizedRowsRead()` of
`@formancy/data-fixtures`, which the PostgreSQL suite and the performance
page read too. What it pins:

- **Rows sent.** A search asks for the page and one more row, `offset …
  fetch` in SQL: the server never receives more.
- **Rows read.** With the order form's tenant row filter, a search is a
  Clustered Index Seek on the tenant and reads exactly that tenant's rows --
  every one of them, for every search and for the first page, because a
  leading-wildcard `like` and the order by name have no index to use. On a
  form with no tenant row filter it is a Clustered Index Scan of the whole
  table: the row-security predicate is not a seek. A resolve and the
  membership check read at most one row per key.
- **What the plans were** (2026-10-09, SQL Server 2022 CU27 Developer,
  SQL_Latin1_General_CP1_CI_AS, a Docker Sandbox VM on a Windows 11
  workstation): the tenant's seek runs in parallel; the generated names
  sort as the generator says they do (P1).
- **How the rows read are seen** (P2): `sys.dm_exec_query_plan_stats`
  reports `ActualRows` per thread but no `ActualRowsRead` on this build,
  so the test reads the actual plan from an Extended Events session on
  `query_post_execution_showplan`, limited to the writer's statements. Not
  `SET STATISTICS XML` over text the test builds: a limit raised in
  `lookups.ts` would never show there.
- **What an index would not change** (P5, an index on `(tenant_id, name,
  customer_no)` created and dropped by the probe, never shipped): the
  `CASE … IS NULL` before each sort column keeps it from serving the order,
  so the first page still reads and sorts the whole tenant.

Every statement is two round trips: mssql's pool checks each connection with
`SELECT 1;` before handing it out (`validateConnection`, on by default and
not set by `connectSqlServer`), then sends the statement. The measurement's
counting pass counts it through a TCP hop on every run, and
[`docs/performance.md`](../../docs/performance.md) has the figures.

A page of records deep in key order is held the same way (0108): tenant
1's page after its 50,001st customer reads 52 rows of the table, by
Clustered Index Seeks for the row it continues after and for the page and
its extra row, where the same request at an offset of 50,001 reads 50,052;
the counts `sizedListPage()` of `@formancy/data-fixtures`, which the
PostgreSQL suite pins too. Measured on 2026-10-30; a count, not a time.

### When a lookup's caller goes

Every lookup method takes the caller's `AbortSignal`, last
([0061](../../docs/decisions/0061-a-lookup-statement-stops-when-its-request-is-abandoned-or-its-deadline-passes.md)).
The server aborts it when the browser abandons the request or the lookup
deadline passes, and the adapter stops the statement in the database:

```ts
await lookups.search(config, { search: 'muster', offset: 0, limit: 50 }, tenant, signal)
```

- **Already aborted:** it rejects with `signal.reason` and sends nothing, not
  even the pool's `SELECT 1;`. A resolve checks again before each group of
  keys, so an aborted one sends no further group.
- **Aborted while the statement waits or runs:** `request.cancel()` sends a
  TDS attention on the statement's own connection, and the method rejects
  with exactly `signal.reason` at once, without waiting for the server's
  acknowledgement. An abort before mssql holds a connection sends no
  statement at all. An answer read before the abort is returned unchanged.
- **Nobody else's statement is stopped.** Attention is in-band: tedious waits
  for the server to acknowledge it before the connection takes another
  request, so the lookups share the records' pool. PostgreSQL's cancel
  request travels on a connection of its own and can land late, which is
  why that adapter needs a client of its own and SQL Server does not.
- **No `requestTimeout` is set for a lookup.** The deadline is the server's
  signal, one timer on both engines that also counts the wait for a pooled
  connection, which tedious's timer, started when the request is sent, does
  not. mssql's default request timeout of 15 seconds, which it hands tedious
  for every request (`lib/tedious/connection-pool.js` in mssql 12.7.4), still
  bounds every statement, so on SQL Server a
  `FORMANCY_DATA_LOOKUP_DEADLINE_MS` above 15000 is cut at 15 seconds, and
  the server answers that as `unavailable`, not `lookup-timeout`.

`lookups-limits.integration.test.ts` holds each of these against the real
server, with `sales.customer` behind `blockTable`'s exclusive lock: the
lookup is seen waiting in `sys.dm_exec_requests`, and after the abort seen
gone while the lock is still held; nothing crosses the TCP hop for a signal
already aborted; and the one pooled connection answers the next lookup in
the same session, with no transaction open and the same `SET` options.

`records.list` takes a signal too, and stops the same way when a page's
request is abandoned
([0198](../../docs/decisions/0198-a-page-of-records-nobody-waits-for-stops-in-the-database.md)),
on the pool the writes use, held by `list-limits.integration.test.ts`. The
server gives it no deadline, so mssql's 15 seconds are what ends a page
somebody waits for. `records.count` stops the same way: one statement,
`TOP` in a derived table, that counts the rows of a list to the number it
is given and no further, beside the table's description
([0236](../../docs/decisions/0236-a-list-is-counted-up-to-ten-thousand-apart-from-its-pages-and-a-page-may-be-asked-for-by-its-place.md)).

How long a stop takes was measured once, on 2026-10-14, not held by a
test: 30 searches waiting on that lock, after one warm-up, on an i9-10900K
Windows 11 workstation under Docker 28.3.3, the 2022 image
`sha256:5b0916c7…`, mssql 12.7.4 and tedious 20.3.3, through the built
adapter on a pool of one connection with no hop. From the abort, the method
rejected in 0.12 / 0.17 / 0.26 ms (min / median / max); the waiter was gone
from `sys.dm_exec_requests`, polled query after query, in 27.2 / 40.7 /
52.6 ms; and a request queued on the one connection at the abort was
answered in 29.0 / 40.8 / 52.4 ms. The design's probe, the same day and
machine, stopped a `WAITFOR` in 1.8 / 2.3 / 3.5 ms over 30 trials and a
running scan in 88.9 ms, once: how long a stop takes depends on what the
statement is doing, and none of these is a bound.

### Records

`createSqlServerRecords(pool)` reads, inserts, updates and deletes one
record, and lists a page of records -- one statement, an OUTER APPLY with
OFFSET and FETCH beside the table's description, a nullable column's NULLs
placed by a CASE, and for a page after a row (0108) a second OUTER APPLY
that finds the row by its key, every row compared with it column against
column, so a `varchar` under a `SQL_` collation is compared by that
collation's rules, as it is ordered
([0015](../../docs/decisions/0015-a-record-operation-is-one-guarded-statement.md),
[0017](../../docs/decisions/0017-sqlserver-operations.md),
[0044](../../docs/decisions/0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md)).
A delete runs in the write batch: `delete ... output deleted... into`, then
the batch's checks, an INSTEAD OF DELETE guard, and a reach guard that
refuses (51707, `schema-changed`) a key or an edge constraint that acts on
the delete, enabled or not, and an account that no longer holds VIEW
DEFINITION on the database or is bound by a VIEW DEFINITION or CONTROL deny,
by discovery's own conditions; more than one row rolls it back
([0050](../../docs/decisions/0050-a-record-is-deleted-one-at-a-time-by-its-token-and-the-version-its-person-read.md)):

```ts
import { createSqlServerRecords } from '@formancy/data-sqlserver'

const records = createSqlServerRecords(pool)
const read = await records.read({ target, key, columns, filters, through: [] })
// { ok: true, described: { kind, columns, keys…, definition }, record: { values: { id: '9007199254740993', … }, version: '00000000000007d1' } }
const saved = await records.update({ target, key, set, expectedVersion: read.record.version, filters, through: [], returning, definition: read.described.definition })
// or { ok: false, code: 'stale' | 'not-found' | 'schema-changed' | 'unique-violation' | …, message }
```

Past its record, the reach guard reads every table the delete removes rows
of and accepts exactly the keys its policy names in `cascades`, by the
object each is on, its name, the object it refers to and its action, and
refuses a key that follows a cleared column ON UPDATE; then 51708
(`permission-denied`) refuses a delete whose account may not DELETE from a
table it reaches, whatever other grant it holds there, which SQL Server's
own cascade never asks. Either rolls back what the cascade did
([0051](../../docs/decisions/0051-a-delete-reaches-other-tables-only-through-foreign-keys-the-policy-names.md)).

`records.save(request)` stores a record and the rows of its together
children -- a `SaveRequest` data-core's `planSave` made -- in ONE batch that
owns its transaction, sent once and never again, or stores none of it
([0155](../../docs/decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md)).
The batch sets `lock_timeout` to the save's deadline, then runs the record's
step, each child's `within`, deletes, updates and creates, every one pinned
to the record's key, each child's count and the record read back by its key,
the deadline checked before each step. Every step is followed by the text,
row-count and after-trigger version checks a write alone's batch makes,
through the same functions (`records/batch-steps.ts`); the first step on
each table, and the first delete of each reach, by the definition, INSTEAD
OF and reach checks too, which the lock that step leaves keeps true to the
end -- except a permission: a DENY DELETE made while the save runs is not waited
for, and is seen by the first delete of each reach alone. CATCH records the
step that failed with SQL Server's number, message and severity, which are
translated as a write alone's refusal is, a trigger's refusal worded for the
person (0156) included. What the deadline does not bound is a statement slow
for another reason than a lock, which runs to its end, nor the batch's
compile: SQL Server compiles a batch text the first time it sees it,
measured at seconds for a save of 100 lines or more, and the text follows
what the save changes. Both are bounded only by mssql's request timeout,
past which, as for any lost answer, the save is `unknown-outcome`. A batch
past SQL Server's 2,100 parameters is refused with nothing sent; data-core's
`saveParameters` predicts what a save binds, and the suite holds the batch
of every save it plans to it. A trigger that ends the transaction can leave
a save stored in part, `unknown-outcome`. What both engines answer is
`SAVE_PARITY`'s, held by `src/save.integration.test.ts` and
`src/save-lost-answer.integration.test.ts`; the lock facts by
`src/save-facts.integration.test.ts`.
`cascade.integration.test.ts` holds every case `CASCADE_PARITY` names but
`lost-answer`, which `records-lost-answer.integration.test.ts` holds.

- **A record is located by its key, the filters and every through**
  ([0043](../../docs/decisions/0043-a-child-forms-rows-are-reached-only-through-a-parent-its-policy-admits.md)).
  The read, the update and the query that tells `stale` from `not-found`
  name the table `[r]` -- `update [r] set … from <table> as [r]` -- and each
  through is an `exists (select 1 from <target> as [p] where [p].<key> =
  [r].<foreign key> and <filters on [p]>)`, every column qualified, so a key
  onto the same table cannot bind the record's column to the parent. A row
  another tenant's parent holds is `not-found` on read and on update,
  whatever version is sent. An update that waited for its row while another
  transaction moved the parent out of the scope is `not-found` too, with
  READ_COMMITTED_SNAPSHOT off and on, where PostgreSQL writes it (the
  shared case `through: moved-parent`). The EXISTS's plan is not measured.
- **A person's filter is spelled as a row filter and a search are**
  ([0104](../../docs/decisions/0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md)). Each condition of a list's or a browse's `filter` is one more
  predicate of the page's WHERE, beside the parent, the row filters, the
  throughs and the search (`records/filter.ts`). An equals on text, an
  integer, a decimal, a uuid or a date is a row filter's predicate above,
  so under a case-insensitive collation `ag` does not find `AG` and `AG `
  does not find `AG`, as on PostgreSQL; on a boolean it compares a `bit`
  parameter. A contains is the search's LIKE with `%`, `_` and `[`
  escaped, and so folds case and accents as the column's collation does,
  where PostgreSQL's ILIKE folds case alone: the search's difference, not a
  new one. `null` and `not-null` are `is null` and `is not null`, and a
  varchar of no characters is a value. A range's `from`, `to` and `before`
  are `>=`, `<=` and `<` against a bound converted from text as its
  column's value is: an integer, a decimal, a date and an instant as a write
  binds them, an instant's midnight a `datetimeoffset` in UTC through style
  127, which compares instants whatever offset each row was written in. A
  zoneless timestamp has no write to bind as, so its midnight is a
  `datetime2` of the column's scale through style 126 -- never the
  column's own type when that is `datetime` or `smalldatetime`, which the
  snapshot calls `datetime2(3)` and `datetime2(0)`. It needs to be neither:
  a midnight is exact at every scale and no value of either crosses a
  midnight compared as `datetime2` -- a `datetime`'s 23:59:59.997 stays
  below the next one -- while a bound of the column's own type fails the
  statement for a day before 1753, or outside 1900 to 2079 for a
  `smalldatetime`. Every bound is read through an ISO 8601 style, which neither the
  session's language nor its DATEFORMAT changes. The list suite holds a
  `datetime`, a `smalldatetime` and a `datetime2` of scale 7 and of scale 0
  at midnight exactly, and every timestamp and date case again in a German
  session with DATEFORMAT dmy. The plans are not measured; a `datetime` or
  `smalldatetime` column is converted to the bound's `datetime2` to be
  compared.
- **Every write holds the table to the definition it was decided over**
  ([0041](../../docs/decisions/0041-the-runtime-refuses-what-drift-blocks.md)).
  `describe(table)` reads the root's definition in one statement, and a read
  returns it from the statement that read the record, which holds a
  schema-stability lock on the table while it runs. The facts are one FOR
  JSON text read by discovery's own queries for the object's kind, its
  column definitions, its keys and its foreign keys, without access or
  comment; the definition is their HASHBYTES SHA-256. The write batch checks
  it after its statement, while its locks keep an ALTER out, and again in
  CATCH after the rollback, so a statement that failed against a moved table
  -- 245 for `'many'` into a column retyped to int -- is answered as the
  move: 51706, `schema-changed`, and the batch rolled the write back, its
  triggers' work included. CATCH asks only while the transaction is still
  the batch's own: one a trigger ended is `unknown-outcome` whatever the
  table did, because the trigger may have committed the write (0031). The
  facts depend on the account, which the catalog filters by permission: an
  account without VIEW DEFINITION reads a default's definition as NULL, and
  the definition suite holds that its definition moves exactly when the
  owner's does. Measured on 2026-10-10 outside the suites, on one shared
  machine: 1.4 ms of CPU for a describe, 1.7 to 2.2 ms for a read where the
  read without the description took 0.1 ms, and 2.1 to 2.6 ms for a write
  where its batch took 0.66 to 0.77 ms. Masking is not among the facts:
  a column masked after publication reads as its mask to an account
  without UNMASK, and nothing compares it. A text the client receives cut by the
  connection's TEXTSIZE is `unavailable`, never parsed; an account the
  catalog hides the table from cannot have it described, and is
  `schema-changed`.

- **Values leave as text the server produced**, exactly what
  `codecFor(column).parse` returns: decimals padded to their scale (money to
  four places), integers as decimal strings, a `real` as the shortest decimal
  naming its float (`0.1`, never `0.10000000149011612`), dates `YYYY-MM-DD`,
  times `HH:MM`, instants in UTC to the second, a zoneless timestamp with its
  fraction and no trailing zeros (`2026-10-08T12:34:56.5`), as PostgreSQL
  spells it ([0026](../../docs/decisions/0026-name-every-column-fact-the-engines-disagree-on.md)) —
  a `datetime`, which keeps 1/300 s, to the millisecond, rounded as SQL
  Server spells it —
  UUIDs in lower case. A time's seconds and an instant's fraction are cut
  off, as the PostgreSQL adapter now cuts them too, because formancy's
  shapes for a field that says no `precision` cannot hold them, and no
  generated field says one: generated forms are spec 5
  ([0118](../../docs/decisions/0118-generated-forms-move-to-spec-5-for-help-text-from-column-comments.md)),
  and spec 6's `precision`, from `@formancy/*` 0.14.0 on, which could
  hold more, is later work. `planUpdate` in `@formancy/data-core`, given the record
  as read, removes an unedited echo of either from an update and refuses to
  plan one without that read, so a save planned by it does not write the
  shorter value
  ([0040](../../docs/decisions/0040-instants-and-times-are-read-to-the-shape-and-an-unedited-one-is-never-written.md)); a caller that builds an
  update request itself, as above, must set only the fields a person
  changed.
  Text and
  decimals are read by the column's own type, not the snapshot's, so a
  column widened since discovery reads what it holds.
- **Values arrive as text the server converts**, never through the driver's
  typed parameters, whose decimal goes through a JavaScript number.
- **A write is one batch**: the guarded statement, a check that every text
  column stored exactly the text it was sent — SQL Server turns `ŁA` into
  `LA` in a single-byte varchar without an error, and a varchar created under
  `ANSI_PADDING OFF` stores `acme` for `acme `, and the adapter refuses both
  as `out-of-range` — and the commit. Any error rolls it back, a trigger's
  `RAISERROR` included, which on its own would not stop the commit. It works
  on a table with triggers: `returning` is the row as the statement wrote it,
  before an AFTER trigger, and the version is the row's after one, read back
  by its key, so a trigger that touches the row does not make the next save
  stale.
- **A trigger that decides what is stored is refused.** An INSTEAD OF
  trigger runs in place of the statement, and what SQL Server returns is the
  row as if it had not: a write to a table with an enabled one for that
  operation — a view made writable by one included — is rolled back as
  `refused`, and so is a write by an account that cannot see the table's
  triggers. A trigger that ends the write's transaction itself, by COMMIT or
  ROLLBACK, is `unknown-outcome`, because the batch cannot tell which --
  whether or not it then raises an error of its own: the batch's CATCH sees
  that its transaction is gone, so a COMMIT followed by RAISERROR is no
  longer reported as the refusal it raised over a stored row, and a ROLLBACK
  followed by one is over-reported as unknown
  ([0031](../../docs/decisions/0031-an-answer-lost-after-a-write-is-unknown.md)).
  An AFTER trigger that deletes the row it fired for still misleads;
  [0017](../../docs/decisions/0017-sqlserver-operations.md) says how.
- **An update is one statement** naming the key, the filters and the
  expected version, incrementing a version column in the same SET. A record
  outside the filters is `not-found`, like one that does not exist.
- **A refusal is a code**, by its error number, with a sentence of the
  adapter's own that never repeats a value. A constraint or column is named
  when the message is English, which it is unless `options.language` was set.
  A pool that hands out no connection — closed, or none free within
  `acquireTimeoutMillis` — is `unavailable`, because nothing was sent.
  A connection lost after a write was sent is `unknown-outcome`, and nothing
  is retried ([0031](../../docs/decisions/0031-an-answer-lost-after-a-write-is-unknown.md));
  see *An answer lost after a write* below. The numbers without a code of
  their own (0028):

  | Error | Code |
  |---|---|
  | 544, 8102 (an identity), 271 (a computed column), 273, 272 (a rowversion), 13536, 13537 (a GENERATED ALWAYS column, such as a system-versioning period's) | `schema-changed`, as PostgreSQL's 428C9 |
  | 1205, 1222, 1204, 701, 8645, 8651, 9002, 1105, 3960, 3906 (a read-only database, PostgreSQL's 25006), 976, 983 (an availability replica not accessible now) | `unavailable`: SQL Server documents each as passing |
  | 50000 and above at severity 16 — a trigger's THROW or RAISERROR — whose message starts `formancy: refused: `, on a write, under none of the numbers the adapter raises for itself | `declined`, with the rest of the message as its `reason` and the column `formancy: refused [column]: ` names; refused when the message is longer than 2,046 UTF-16 code units or holds a control character ([0156](../../docs/decisions/0156-a-trigger-can-refuse-a-write-in-words-the-person-reads.md)) |
  | 50000 and above — a trigger's THROW or RAISERROR — and any other number | `refused`: nothing was written, and the same request would be refused again; unless a trigger ended the write's transaction before it, which is `unknown-outcome` (0031) |

  Of the `unavailable` numbers 1205, a deadlock victim, and 3906, a database
  switched to read-only, are provoked by a test; the others are by
  documentation. Every `schema-changed` number is provoked, each by a column
  that became generated after discovery: 273 and 272 because the adapter
  binds no rowversion value itself, 13536 and 13537 through a column that was
  a `datetimeoffset` and became a period's `datetime2`, because a zoneless
  timestamp is never written. A number of 50000 or above is said to be a
  trigger's or a procedure's own, and the suite reads that sentence.

**What an account needs.** `SELECT` on what a form reads and a lookup offers,
and `INSERT` and `UPDATE` on what a form writes — with `SELECT` on it too: a
write reads back through `OUTPUT` the columns it returns, the text it checks
and the key it finds the row by again, and SQL Server asks `SELECT` for
every column `OUTPUT` names, refusing an INSERT-only grant with 229. A grant
it lacks is `permission-denied` for a record and a thrown error for a
lookup. A row a security policy's block predicate refuses (33504) is
`permission-denied` too, as PostgreSQL's row-level security refusal is
there. An account denied `VIEW DEFINITION` on a table is refused every
request of a form over it, reads included: the catalog does not show it the
table, so the table cannot be described, and a write decided over another
account's description finds the table's facts NULL and is refused as a
moved definition, so whether a trigger decides it never has to be seen
([0041](../../docs/decisions/0041-the-runtime-refuses-what-drift-blocks.md)).

### An action's run

`createSqlServerActions(pool)` runs actions on a pool the composition root
opens for them alone, `connectSqlServer({ …, poolMax: 10, applicationName:
'formancy-data actions' })`: mssql reports no bound for a pool, so it is
given one, and its sessions are named so in sys.dm_exec_sessions
([0160](../../docs/decisions/0160-an-action-runs-in-one-transaction-that-locks-the-record-moves-its-version-and-calls-the-routine-guarded-and-never-retried.md)).
`actions.describe(table, routine)` reads the root and the procedure in
one statement, the procedure by OBJECT_ID and discovery's own read of it,
with the digest of what a call rests on -- its object_id, name, EXECUTE
AS, and each parameter's name, type, length, precision, scale and
direction -- and never its text or its `modify_date`. EXECUTE AS is SQL
Server's SECURITY DEFINER: ownership chaining reaches the owner's tables
whatever a procedure says (0158), and stops at dynamic SQL, another
owner's objects and another database, which EXECUTE AS reaches as its
principal. `actions.run(request, deadlineMs)` is ONE batch sent once with
mssql's per-request timeout at the deadline: `SET LOCK_TIMEOUT` to half
of it, the record locked and moved in one UPDATE `WITH (UPDLOCK,
HOLDLOCK)` under its key, the person's filters and every through, each
parent read `WITH (HOLDLOCK)`, at the version read -- a version column
incremented, or a rowversion's confirmed touch column set to itself --
followed by the checks a write's step carries; the procedure's digest and
EXECUTE, asked of HAS_PERMS_BY_NAME, just before the EXEC, a window
nothing closes; each argument read into a variable of its parameter's
exact type, every argument of a varchar or char parameter read back as
nvarchar and the run refused where its code page changed a character;
`EXEC @status`, the transaction checked to be still the batch's and a
status other than 0 refused; COMMIT. CATCH records the step, SQL Server's
number and the procedure ERROR_PROCEDURE() names. An EXEC that does not
resolve -- no such procedure, or parameters it does not fit, which SQL
Server raises in the procedure's own context -- is `schema-changed`, read
by the step and the procedure named before where an error arose; any
other error inside a procedure or a trigger is the deployment's,
`declined` under the prefix and `refused` otherwise. An account that held
no permission on the procedure but EXECUTE cannot see it once EXECUTE is
revoked, and nothing it can ask tells that from a procedure dropped, so
such a run is `schema-changed`, where PostgreSQL answers
`permission-denied`; a DENY where the schema still shows the procedure is
`permission-denied`. The batch's result sets are streamed, and every row
of a procedure's dropped as it arrives (`actions/results.ts`). A lock wait
past LOCK_TIMEOUT is `unavailable`; a run past its deadline, and one whose
procedure committed or rolled back its transaction, is `unknown-outcome`.
What both engines answer is `ACTION_PARITY`'s, held by
`src/actions.integration.test.ts`, with the facts a run rests on, and
`src/actions-lost-answer.integration.test.ts`; what a run keeps of its
result sets and how it reads an EXEC that does not resolve, by
`src/actions/results.test.ts` and `src/actions/errors.test.ts`, which
need no server.

## What the spike found about the driver

`src/spike.integration.test.ts` keeps the phase-1 spike as tests, so a driver
upgrade that changes any of this fails by name:

- By default `tedious` returns `bigint` as an exact decimal string, and
  `decimal(18,4)` as a JavaScript number: the largest one, 99999999999999.9999,
  arrives as 100000000000000. Converting to text in the `SELECT` reads both
  exactly.
- A `bigint` key past 2^53 bound as a JavaScript number addresses a different
  row; bound as its decimal string it addresses the right one.
- A `date` arrives as a JavaScript `Date` at midnight UTC.
- `nvarchar(n)` holds n UTF-16 code units, and `varchar(n)` under a UTF-8
  collation holds n bytes; neither is n characters. Discovery says which, as
  each text column's `lengthUnit`, from its own collation's code page, and
  the codec counts in it (0026).
- Optimistic concurrency on `rowversion` holds between two independent
  connections: the update that names the current 8-byte token wins, and the
  stale one changes no rows.

The operations suites added more of the same, each a test that fails by name
if it changes: a `Decimal(18,4)` parameter stores `1234567890123.4567` as
`1234567890123.4568`; a request binds 2098 parameters, not the 2100 the
message names; `OUTPUT` without `INTO` is refused on a table with a trigger
(334); nvarchar into a single-byte varchar takes a "best fit" or `?` without an
error; a varchar created under `ANSI_PADDING OFF` drops a trailing space
without one; BIN2 equality ignores trailing spaces; a char(n) keeps its
padding through a conversion to nvarchar, and `rtrim` removes U+0020 alone;
a deadlock victim is 1205; and a German session gets error 547 with its `FOREIGN KEY` and `CHECK`
keywords untranslated. That all 34 languages on the 2022 image keep them was
checked once, by hand, on 2026-10-09, and is not a test.

## Tests

`pnpm test` starts SQL Server through `@formancy/data-fixtures`, once per
test file, and runs the suite against it: discovery, the spike, lookups,
what a lookup and a page of records deep in key order read on the sized
customers (0034, 0108), a lookup stopped when
its caller goes (0061), records, a page of them, a page narrowed by a
person's filter -- each case `COLUMN_FILTER_PARITY`'s, and this engine's
own `datetime`, `smalldatetime` and `datetime2` at midnight -- and a file
of the shipments written by data-core (`list.integration.test.ts`, 0044,
0079, 0104, paging after a row, 0108, and an order by a lookup's label,
its key matched exactly under this engine's case-insensitive collation,
0136),
the ways a record operation fails, a write whose answer is lost on the way back, and a
uuid key end to end (`uuid.integration.test.ts`, 0056: discovered, generated
read-only, its token in lower case, created, updated, listed in this
engine's order and offered by a lookup, tied options in that order too,
a delivery deleted by its uuid token with its parcels and then its order
with what it reaches once the policy names each key the delete acts
through (0051), each case `UUID_PARITY`'s, and which default makes a
version column prove a record over such a key (0057): `newsequentialid()`
filling the whole key,
however the DDL writes it, and not a constant, `newid()`, a function of
another schema named `newsequentialid`, or `newsequentialid()` beside a
pinned tenant or on a key that refers to another table's, each as the
catalog spells it -- with a row of the first read and deleted by its token
and answered in lower case; and, this engine's own, how it stores and orders
a uniqueidentifier, and that `newsequentialid()`'s keys rise across
tenants), and an action's run over the open record
(`actions.integration.test.ts` and `actions-lost-answer.integration.test.ts`,
0160, each case `ACTION_PARITY`'s, the shared EXECUTE revoked as an
account that held no other permission on the procedure, and this engine's
own: EXECUTE denied, a status other than 0, a procedure that commits or
rolls back the run's transaction, a rowversion form's touch, an argument
its parameter's code page cannot hold, and the facts a run rests on --
ERROR_PROCEDURE() inside a procedure and at an EXEC that does not
resolve, a procedure out of an account's sight, SET LOCK_TIMEOUT after an
attention, a large result set, and a pool's unreported bound; whether a
procedure was called is counted by a sequence each draws from as it
begins, which no rollback gives back), and over a selection
(`actions-selection.integration.test.ts`, 0165, each shared case
`ACTION_PARITY`'s, and this engine's own: two keys a case-insensitive
collation makes one row, `duplicate-record` before any call; a call that
deletes a later record of its selection, that record still called once
with its own key, since every record's arguments are read before the
first EXEC; and a record a trigger of the lock removed, `refused`,
nothing called). It
needs Docker and, the first time, a
pull of about a gigabyte and a half. `encryption.test.ts` needs none: the
real mssql and tedious against data-fixtures' PRELOGIN stand-in, which
answers in the server's place that it will not encrypt and keeps the type
of every packet the client sends after, and the guard's parser and stream
over bytes and a loopback socket (0081); that a real server's TLS passes
the guard is `adapter.integration.test.ts`'s, on each image. There is no mocked driver to fall back
to — database semantics are what this package is for (0003). No test runs
on Azure SQL Database or Azure SQL Managed Instance: neither has an image a
test can start, and that `EngineEdition` 5 and 8 are read as them is a
unit test of the values Microsoft documents, not of a server's answer.
Every suite runs the Developer edition on Linux in a container, and
another edition or platform of a release the matrix runs, SQL Server on
Azure Virtual Machines among them, is called tested on its strength
([0073](../../docs/decisions/0073-azure-sql-is-not-tested-and-the-release-says-so.md)).

<!-- generated by scripts/release-report/readme.mjs; do not edit -->

The suites start `mcr.microsoft.com/mssql/server:2022-latest`, or the image a file names for a fact of its own, through `@azure/identity` 4.14.1 (published as `4.14.1`), `@types/mssql` 12.3.0 (published as `^12.3.0`), `mssql` 12.7.4 (published as `^12.0.0`) and the `tedious` 20.6.0 under it (`^19.2.2 || ^20.0.0`, by `mssql`); CI runs them again on `mcr.microsoft.com/mssql/server:2019-latest` and `mcr.microsoft.com/mssql/server:2025-latest`, each named in `FORMANCY_IMAGES`.

<!-- end generated -->

## Licence

Source-available, not open source. See [`LICENSE.md`](./LICENSE.md).
