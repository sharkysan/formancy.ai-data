# 11. Risks and technical debt

Written so that a reader can tell what is known and accepted from what is
merely not done yet. The costs below come from the decision records' cost
paragraphs. Their complete list is the register
`docs/release/limitations.json`, an entry for every record, which every
release report prints in full
([0035](../decisions/0035-a-release-report-is-derived-from-the-run-that-gated-it.md));
this section summarises it by area, and where the two differ the register
and its records are right.

## 11.1 The riskiest pieces

Formancy Data connects to a customer's existing database and writes to it.
The first three areas below are among those `SECURITY.md` names as highest
risk; the two others it names, secret exposure and metadata disclosure, are
[8.4](08-crosscutting-concepts.md#84-secrets-handled-once) and
[8.8](08-crosscutting-concepts.md#88-errors-are-fixed-sentences); the last
two are this design's own. Each has a mitigation already applied and a
residual that is not closed.

### Identifiers and values reaching SQL

*Mitigation, already applied:* every identifier comes from approved
metadata -- a snapshot discovered inside the schemas the operator approved
-- and is quoted by the adapter; every value is bound as a parameter; and a
row filter is equality with a trusted value and nothing more expressive, so
it can never become SQL somebody wrote
([0011](../decisions/0011-every-operation-carries-a-trusted-policy-context.md),
[0016](../decisions/0016-postgres-operations.md),
[0017](../decisions/0017-sqlserver-operations.md)). The fixture's own
`sales.order` is a reserved word on both engines, so every suite that reads
it reads a name that only quoting makes work.

*Residual:* no guard searches the code for a statement built from a string
an outsider can influence. That rule is `CLAUDE.md`'s, and review holds it.

### Authorisation and tenancy

*Mitigation, already applied:* every runtime request asks the policy, deny
by default ([0022](../decisions/0022-the-runtime-plane-asks-the-policy-every-time.md));
a lookup token is a reference whose membership the database checks again on
every use ([0012](../decisions/0012-a-lookup-token-is-a-reference-not-a-permission.md));
a child's rows are reached only through a parent its policy admits
([0043](../decisions/0043-a-child-forms-rows-are-reached-only-through-a-parent-its-policy-admits.md)).

*Residual:* the trusted context is only as trustworthy as the host that
builds it, and a host that builds it from a request body defeats every
check (0011). Equality is all a row filter can say: an actor in two tenants
at once is not expressible, nor a rule two foreign-key hops away. A child's
tenant rule restates its parent's, and nothing checks that the two agree.
A refusal by the database's own constraint names the field it is about, so
where a unique key leaves the tenant out, somebody who may write learns that
a value is taken, though not where: a key over a tenant's rows holds the
tenant's column.
On PostgreSQL an update or a delete that waits for its row while another
transaction moves the row's parent out of scope is carried out, where SQL
Server answers not found. The locating WHERE already has an EXISTS for the
parent; the parent is read from the statement's snapshot, and EvalPlanQual
does not re-check it after the wait. `for share of "p"` would close the race
and needs UPDATE on the parent, which 0043 declined
([0253](../decisions/0253-the-postgresql-through-parent-race-stays-because-locking-the-parent-needs-update.md),
0043,
[0050](../decisions/0050-a-record-is-deleted-one-at-a-time-by-its-token-and-the-version-its-person-read.md)).
A cascade deletes the rows it reaches whatever the account's row security
says of them. A grant of delete is refused when the snapshot already says
that security applies or cannot be established on a table past the root;
a form already stored with that grant stays served, and only delete is
refused. Row security turned on after the snapshot still lets the database
cascade until drift is reviewed
([0051](../decisions/0051-a-delete-reaches-other-tables-only-through-foreign-keys-the-policy-names.md),
[0254](../decisions/0254-a-delete-is-refused-when-a-table-it-reaches-has-row-security-the-snapshot-records.md),
[0256](../decisions/0256-a-stored-form-whose-delete-row-security-refuses-stays-served-and-a-stale-key-set-does-not-take-health-down.md)).
One download reads every row a list would show the person
([0079](../decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md)): nothing they could not have, since a script holding their
token can page the list, but a stolen token reads a tenant's rows in one
request rather than fifty a request, and no policy lets a person browse
and not download -- only a proxy can drop the route, for everybody.
A state field's moves hold the runtime plane's writes and nothing else: a
create that leaves the field to its default, and a write by another
application or by SQL, move it unchecked, and a move is a pair of values
with no condition on anything else
([0112](../decisions/0112-a-policy-holds-a-state-field-to-the-moves-it-lists.md)).
An action's routine is opaque: it may write fields no grant lets its
person write, move a state field outside the listed moves, delete through
keys the policy does not name, and with `reach: 'owner'` act beyond the
account's own grants; the module holds only what it hands the routine and
which row it runs over
([0159](../decisions/0159-a-form-binds-a-database-routine-as-an-action-over-the-open-record.md)).

**A run over a selection, accepted rather than fixed**
([0165](../decisions/0165-an-action-runs-over-a-selection-of-up-to-a-page-of-records-in-one-transaction-locked-in-key-order-all-or-nothing.md)).
Every record of a selection is held until the last routine call returns,
so one slow call holds a page of records and a save of any of them waits;
the routine is called once per record and never for the set; and a
selection is one page. On SQL Server the lock order is the adapter's --
a whole number by its value, any other key by its canonical text -- and
not the index's, so two runs that each name one row by another spelling
a case-insensitive collation equates can deadlock, `unavailable`, rolled
back; the procedure is called in the order sent, so one refused leaves
the later ones uncalled, where PostgreSQL promises no order; and a
procedure that ends the transaction commits every record's version and
the calls so far, `unknown-outcome`. A through onto the form's own table
can still deadlock two overlapping selections, its parents locked as
each record is located, reasoned and not run. On PostgreSQL two
spellings a nondeterministic collation makes one key are
`duplicate-record` by reasoning alone, reached by no case; and a record a
trigger of the lock removes is `schema-changed` there and `refused` on
SQL Server. A refused selection is explained by one read per record it
did not lock. The container suites that hold it were written without a
database, and their first run is CI's.

**An action's run, accepted rather than fixed** ([0160](../decisions/0160-an-action-runs-in-one-transaction-that-locks-the-record-moves-its-version-and-calls-the-routine-guarded-and-never-retried.md)). On
PostgreSQL a run locks a through's parent `FOR SHARE`, which asks UPDATE on
the parent's table, and the generator does not yet refuse an action whose
account lacks it: every run of such a form is `permission-denied`, found
only when one is run. On SQL Server the procedure's definition and EXECUTE
are checked in the statements just before the EXEC, and a procedure
dropped and created again between them is called as created; a run past
its deadline, or whose procedure ended the transaction, is
`unknown-outcome` even where it rolled back, and on PostgreSQL so is a run
whose answer was lost before its COMMIT was sent. Half the deadline for
SQL Server's lock wait is chosen, not measured. On PostgreSQL a STRICT
routine is refused by the run's description, and since
[0167](../decisions/0167-a-snapshot-says-whether-the-engine-calls-a-routine-given-a-null-and-the-generator-refuses-a-strict-one-before-publication.md) by the generator before
publication too, by the same rule -- but a form published from a
snapshot taken before 0167, which did not read STRICT, keeps offering an
action over one, every run refused, until it is generated again, and
review does not stop it, since the routine did not change; and every
drift review of a form published from such a snapshot compares in full,
finding no change, until the form is published again. That an
account that may only EXECUTE a SQL Server function reads whether it is
called given a NULL is Microsoft's documentation, measured first in CI.
And a routine with no
parameter, replaced by an IMMUTABLE one between the description and the
call, is evaluated while the call is planned, before its guard refuses
it. On SQL Server, EXECUTE revoked from an account that held no other
permission on the procedure is answered as the procedure gone,
`schema-changed`, where PostgreSQL answers `permission-denied`: the
procedure is out of the account's sight, and nothing it can ask tells
that from a procedure dropped.

**A lookup's condition, accepted rather than fixed** ([0189](../decisions/0189-a-lookup-offers-a-person-only-the-rows-its-condition-admits-and-a-value-already-chosen-stays-and-shows-its-label.md)).
A value already chosen outside the condition is shown and kept as
stored, and nothing says it is no longer offered: `resolve` would have
to answer whether each row meets the condition, a change to the port.
Every create picks every value it holds, so a duplicate of an order whose
customer is now inactive, or a file's line naming one, is refused on its
field; an update over a record that moved since it was read is answered
stale before any selection is asked about. The condition is the same for every person, and only an
equality, a yes/no or an empty column. A regeneration that finds a
condition's column gone drops the whole lookup, which fails closed and
loses the lookup until the draft is fixed. Nothing in the studio declares
a condition yet: one a regeneration carries is asked for again but not
shown in the Choose step. The tests that prove it on both engines and through
the page were written on a machine without Docker and have run only in
CI.

**A lookup narrowed by its record, accepted rather than fixed** ([0191](../decisions/0191-a-lookup-may-be-narrowed-by-another-field-of-its-record-and-a-save-checks-the-value-the-record-will-hold.md)).
A form with one is spec 7, its narrowed lookup told the fields narrowing
it, so a renderer older than `@formancy/*` 0.15.0 refuses the whole form
([0193](../decisions/0193-a-form-that-narrows-a-lookup-is-generated-in-spec-7-and-the-host-page-forwards-its-answers.md)). While the field narrowing it is empty the lookup offers
nothing, and the host page says only that nothing matches: no words beside
the field ask for the narrowing field first, since a renderer's place
beside a field is drawn on that field's own changes and not on another's
(0193). An update that changes that field and is planned
without the record as read, or by a role the record as read does not show
the lookup to, is refused `record-not-read`; the policy check refuses the
grant that would make that a misconfiguration. A change of chosen records
sets neither half of a narrowed pair. A pair already in disagreement is
shown as stored and nothing flags it. A regeneration that finds a
narrowing's column gone keeps the lookup without it, which widens what the
draft offers and is listed, not refused. Only one value equal to one
column: no ranges, no "any of", no child row narrowed by its parent, and
never a column a row filter pins or the server stamps, which a new
record's form never holds -- a pinned one is the policy's lookup filter
by its attribute instead. The
tests that prove it on both engines and through the host page were written
on a machine without Docker and have run only in CI.

**An action's route, accepted rather than fixed** ([0161](../decisions/0161-the-runtime-plane-runs-an-action-once-per-write-id-under-a-deadline-and-never-queues-it.md)).
`GET /v1/forms/:id` decides what it offers over the root alone, so a
routine changed since publication is offered and its run refused 409:
`schema-changed` where the bound routine no longer resolves, `drift`
where it resolves to another description. A run the actions' pool
cannot take at once is refused 503, however soon one in flight would
answer, and each replica counts only its own runs, so the database may
hold the bound times the replicas.
`FORMANCY_DATA_ACTION_DEADLINE_MS`'s 15 s is chosen, not measured, and on
SQL Server a deadline above 15,000 ms lets a save waiting on a run time out
first, unknown. Nothing in this repository offers a person an action yet:
the host page has no control. The studio binds one, as a generation
request an administrator writes does
([0163](../decisions/0163-the-studio-binds-a-routine-as-an-action-offering-each-parameter-only-what-the-generator-binds-and-says-what-it-does-before-it-is-granted.md)).

### Lost updates and ambiguous writes

*Mitigation, already applied:* a record operation is one guarded statement
that checks the version its person read and is never retried
([0015](../decisions/0015-a-record-operation-is-one-guarded-statement.md));
an answer lost after a write reaches the host as unknown, which one read
can reconcile with what the database now shows, and a copy the browser
sends again is answered rather than applied
([0031](../decisions/0031-an-answer-lost-after-a-write-is-unknown.md)).

*Residual:* the write id holds in one process, so a resend that reaches
another replica, or this one after a restart, is applied again. "It may
have been saved" is also said where nothing was. A create whose key the
database numbers cannot be reconciled, so a person who confirms "Enter it
again anyway" may make a duplicate. A chain of versions is kept whole only by
the runtime plane's writes: on PostgreSQL two creates of one chain at once
can both start it, two open versions, unless the table's own unique index
over the chain's key where the end is NULL refuses the second, and a write
by another application can leave a gap or an overlap
([0113](../decisions/0113-a-form-over-versions-changes-the-open-one-from-a-date.md)).
A delete of chosen records can leave a set half deleted, by design, each
record named in the answer, and stops at the first record whose answer
was lost, the rest not sent; `FORMANCY_DATA_BULK_DEADLINE_MS`'s 14 s is
chosen by the proxy in front, not set from the timings
`bulk-sized.integration.test.ts` prints (at most 1,088 ms for 50 records
on CI's runner, 2026-11-22), and bounds nothing inside one
record -- on PostgreSQL a record's wait for another's lock is unbounded,
as a delete alone's is, so the proxy in front can cut that answer; a
first record refused `schema-changed` or `permission-denied` refuses the
request, though a trigger can meet either for some rows alone
([0173](../decisions/0173-chosen-records-are-deleted-each-on-its-own-with-one-answer-per-record.md)).
The host page asks it from Delete the chosen… and the studio grants it,
and the confirmation can say only what deleting them may do, never which
record will be refused; a record not found leaves the page and closes
the open record, though it may be one the person may no longer see, while
the open record a check finds gone stays open, on a record that is not
there, until Close the record where its forms hold work; why a
record is still chosen is its box's title, which a person who neither
points nor uses a screen reader does not see once the outcome is closed;
and the live demo grants none, so its page never offers it
([0174](../decisions/0174-the-host-page-deletes-the-chosen-records-of-a-page-and-the-studio-grants-who-may.md)).
A change of chosen records can leave a set half changed the same way, sets
one value for every record, and refuses to grant a field any rule of the
form reads together with another -- which fields a rule reads is
formancy's own parser's answer, every field for an expression it
refuses, so data-core moves with upstream's `@formancy/expressions`; the
request's checks are counted in its deadline and not cut by it; and on
SQL Server a
record whose read failed is four statements, which no deadline keeps
inside the proxy's 60 s ([0175](../decisions/0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md)).
The host page asks it from Change the chosen… and the studio grants it;
the confirmation says each value and that each record moves from its own
state, never which record will be refused, and its state field offers
every state some chosen record may reach, moves others cannot make among
them; a field left empty is cleared in every record, and one on a column
that may not be NULL which the paper does not require -- `PublishedForm`
carries no nullability -- is refused for the whole request; a deletion
and a change of one choice are never out at once; a request refused
whole keeps nothing of the values typed; the open record changed is read
again, its forms' unsaved changes dropped where the confirmation listed
them, and where that read is refused its forms are left at the version
from before, with no Load of the saved record in the region; a studio box
ticked alone is the step's own and not in the policy; and the live demo
grants none ([0176](../decisions/0176-the-host-page-changes-the-chosen-records-of-a-page-and-the-studio-grants-who-may-and-in-which-fields.md)).
A file's lines can leave a file half created the same way, each line named,
and a file sent twice creates its records twice where no unique constraint
refuses them. A check of a page sees no trigger, unique key or check
constraint, and refuses no selection of the form's own table on a line
after one it would send, since an earlier line may create that row; a
check made before an earlier page is created refuses a selection of a
row that page creates. A page's selections are checked once, before its
first line,
and its table described once, so a lookup row deleted before a later
line's insert is the foreign key's refusal and a table changed meanwhile
refuses the lines after it `schema-changed`. The description and the checks
are counted in the deadline and not cut by it: a form with more lookup
fields than the defaults leave room for could have a page's answer cut by
nginx's 60 s on SQL Server, which `bulk-deadline.test.ts` holds only for
up to `LINES_LOOKUP_FIELDS`, a bound chosen, not measured. A first line
refused `permission-denied` is that line's, where a chosen record's
refuses the request (0173): on a create it is as often row security
refusing the line's own row, so a grant revoked after the page's one
description is refused line by line. A page whose answer was lost is read back, never
sent, only from the process that answered it and only for ten minutes
while write-once's cache keeps it: after a restart, from another replica,
or once a long run filled the cap, a line whose key the database numbers
is `unverifiable` and only a search settles it. data-client reads a file
whole in the page, up to `EXPORT_MAX_BYTES`, holding its bytes, its text
and its cells at once, a budget no browser has been measured at, and UTF-8
alone, so a file saved in a code page or as UTF-16 is saved again before
it is read
([0183](../decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md)).
The studio grants `bulk.create` only to roles already given create, and
names no fields: a role given it may set from a file every field its
create may write. A `bulk` that names no operation is still refused on a
form that offers a create alone, which the studio lists to remove and
never writes
([0186](../decisions/0186-the-studio-grants-who-may-create-records-from-a-file-a-box-for-each-role-given-create.md)).
A box of the three grants that an untick takes away or stops offering
leaves the keyboard on the next box offered, the one before or the policy
check: after a refused field of a change of chosen records it can land
several boxes on, past those not offered, and that field's box, unticked,
is not reached by Tab again; no browser has measured where it goes
([0187](../decisions/0187-a-box-the-studios-change-grant-takes-away-or-stops-offering-leaves-the-keyboard-on-the-box-beside-it.md)).
The host page's Import CSV keeps a run in the browser alone: a request
the guard hears -- another form, Back or Forward, Sign out, a step of
Drill down -- closes its region and forgets a file being mapped, checked
or previewed, and a reload forgets the lines not yet sent; after a lost
answer a line whose key the database numbers is one only a search
settles, and choosing the file of lines not created again may create it
twice. Its browser gate's journey, `apps/host/scripts/browser/lines.mjs`,
and the check in `exporting.mjs` that Import CSV stays where it was, have
run in no browser where they were written: the gate's two local runs, in
Chromium on 2026-12-12 and 2026-12-13, stopped at its own probe of a
select's text before the plane started, so CI's run in every browser is
their first
([0185](../decisions/0185-the-host-page-creates-records-from-a-csv-file-after-the-person-maps-its-columns-and-sees-what-each-line-will-do.md)).
A lookup filled from a file's labels names an option only exactly, code
point for code point: `Muller AG` names nothing where the option is
`Müller AG`, a cell with an end space or two spaces in a row nothing,
though the column's collation and a search would find them; a label two
options bear refuses every line naming it, and only the key's column
tells them apart. Its one statement per field and page reads at most a
page of options for each label, so a label many rows share, or any label
of a lookup showing a boolean, a float, a time or a timestamp over a
larger table, answers `too-many-options` for its field's every label on
the page, one exactly one option bears among them; on a PostgreSQL
database that is not UTF8 nothing narrows, so any lookup over a larger
table does. It is bounded by the lookup deadline: on 100,000 rows it took up
to about 600 ms on SQL Server against the default 808 ms (0184 says how
that was measured), so a larger table on a server no faster answers every
page 503 until the deadline is raised or the file holds the key. A row
of the form's own table an earlier line of the page creates is found by
no label, since a page's labels are looked up before its first line.
Nothing holds that a label statement under way stops in the database at
its deadline, but the search's path it runs through
([0184](../decisions/0184-a-files-column-of-labels-fills-its-lookup-where-exactly-one-option-bears-the-label.md)).

### Two engines that mean different things

*Mitigation, already applied:* every column fact the engines disagree on is
named in the contract
([0026](../decisions/0026-name-every-column-fact-the-engines-disagree-on.md)),
and filters, labels and refusals are one expectation both adapters run
([0028](../decisions/0028-filters-labels-and-refusals-mean-the-same-on-both-engines.md)).

*Residual, by design and said:* text order and search folding are each
engine's, so a lookup or a list of non-ASCII names can come in another
order, and a search can match other rows, on each engine
([0044](../decisions/0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md));
a uuid key is ordered as each engine orders it
([0056](../decisions/0056-a-key-the-database-fills-is-never-written-and-a-uuid-is-ordered-as-each-engine-orders-it.md)).
A filter matches the same rows on both; a search does not.

### Drift between a published form and its database

*Mitigation, already applied:* drift is classified against the form's
bindings ([0010](../decisions/0010-drift-is-classified-against-the-bindings.md)),
and the runtime refuses what drift blocks in the form's own table, decided
over a description read in each request
([0041](../decisions/0041-the-runtime-refuses-what-drift-blocks.md)).

*Residual:* the runtime compares only the form's own table. What drift
blocks for a lookup's table, a privilege, row security or the account is
stopped at review alone, the database still enforcing its own grants. A
column dropped and added again under the same definition is seen by
neither. On SQL Server a column given dynamic data masking after
publication is read as its mask by an account without UNMASK, and a save
that sends every field writes the mask over the stored value.

## 11.2 Known limitations, by area

**Databases.** A snapshot describes the database as one account sees it, so
discovery runs as the account the forms will run as
([0006](../decisions/0006-postgres-discovery-reads-pg-catalog.md),
[0027](../decisions/0027-a-snapshot-says-what-its-account-may-do.md)).
SQL Server discovery is several queries side by side, which a concurrent
`ALTER` can tear
([0007](../decisions/0007-sqlserver-discovery-and-what-it-hides.md)), and
refuses a catalog without `sys.edge_constraints`, every release before
2019, naming its release
([0068](../decisions/0068-a-snapshot-records-the-server-it-was-read-from-and-nothing-refuses-a-server-discovery-can-read.md)).
Nothing else refuses a server this release was not tested on: the runtime
never discovers again, so a server upgraded in place is seen only by the
next discovery, drift review lists `server-untested` until it changes, and
a managed PostgreSQL whose `version()` begins "PostgreSQL " reads as tested
(0068). No test runs on Azure SQL Database or Azure SQL Managed
Instance, which a snapshot names and calls not tested, and every boxed SQL
Server edition is called tested on the strength of the Developer edition
on Linux in a container
([0073](../decisions/0073-azure-sql-is-not-tested-and-the-release-says-so.md)).
A SQL Server connection may log in as an Entra managed identity or
service principal, and no test logs in as either: a partner makes the
first successful login, and nothing shows a token refreshed, a pool
outliving its token or Azure SQL's resource passing the guard. Only the
public cloud is reached, only over TDS 8.0, which SQL Server 2019 and 2022
on Linux do not take, an Entra entry refuses a certificate the operator
must trust, a managed identity cannot log in where AKS workload identity
is turned on, a login refused after its pool opened is `unavailable` with
no reason in discovery's log line, and what @azure/identity reads from the
environment -- the region, the proxy, the log level, a managed identity's
platform -- is outside the reviewed allowlist
([0074](../decisions/0074-a-sql-server-connection-may-log-in-as-an-entra-principal-and-no-test-logs-in-as-one.md)).
A SQL login still goes over TDS 7. One that asks for TLS is refused before
its login is sent when the server's first answer says it will not
encrypt, by a stream of the adapter's own in front of tedious, written
against what tedious 20.3.3 uses of its socket: a tedious release could
break it, which the suites through it would show, and nothing would show
tedious fixing the downgrade itself. With the server's certificate
trusted, whoever answers can still complete TLS with a certificate of
its own, and a connection with TLS off sends its login unencrypted, by
the operator's choice
([0081](../decisions/0081-a-sql-login-that-asks-for-tls-is-refused-when-the-server-answers-that-it-will-not-encrypt.md)).
PostgreSQL 14 and older and SQL Server 2017 and older are not
images of the matrix, and on PostgreSQL 18 a cascaded table's AFTER DELETE
trigger runs with its owner's grants, so it does a delete 15 to 17 refuse
([0067](../decisions/0067-the-adapter-suites-run-on-every-image-of-a-per-engine-matrix.md)).
A NOT NULL that PostgreSQL 18 added NOT VALID is read as a nullable column
until it is validated, so a form generated over it may offer a create every
insert then refuses, and one published before the reading changed has its
page refused when its unique key covers such a column, and its update and
delete when its version column is one, until review
([0077](../decisions/0077-a-not-null-added-not-valid-is-read-as-the-unvalidated-check-it-is.md)).
Every lookup search reads every row its form's row filter admits: no
trigram index, prefix mode or minimum length ships, and the lookup deadline
caps how long a search runs, not how much it reads
([0034](../decisions/0034-performance-is-measured-through-the-shipped-server-and-held-without-a-clock.md),
[0061](../decisions/0061-a-lookup-statement-stops-when-its-request-is-abandoned-or-its-deadline-passes.md)).
The PostgreSQL adapter cancels a lookup and a list through private
properties of its driver, so a driver upgrade that changes them fails its
suite (0061, 0198).
postgres.js 3.4.9 places a statement's rows after empty slots when the one
before it on the connection ended part-way; the adapter collects its own
rows, and its catalog reads still take the driver's array
([0078](../decisions/0078-a-postgresql-statements-rows-are-collected-as-the-driver-reads-them.md)).
Triggers that run on a delete are not seen, shown or governed (0050), and
on PostgreSQL a cascaded table's BEFORE DELETE triggers and rules run with
that table's owner's grants (0051). A table outside the approved schemas
that refers to one in scope is named, and a reference the account cannot
see is a gap
([0049](../decisions/0049-a-snapshot-says-whether-its-account-may-delete-and-what-refers-to-each-table.md)).
That `gen_random_uuid()` and `newsequentialid()` never repeat is their
design, not something measured here
([0057](../decisions/0057-a-key-of-one-column-filled-by-a-never-repeating-default-counts-as-numbered.md)).
Routines are read only when a scope asks, and a server older than that
record refuses every snapshot that carries them, and every form published
from one, on every read, until it is upgraded again or the form is
published from a discovery that did not ask; a form discovered without
routines is discovered again before it could offer one. pg_proc keeps no
length, precision or scale for a parameter, so a PostgreSQL routine's
varchar(20) is unbounded; whether a STABLE function can write through a
VOLATILE one it calls is not checked; a SQL Server CLR or
replication-filter routine is not read, and only a gap on it says it is
there; a SQL Server parameter's default is not in its catalog, and is
recorded as unknown; and every SQL Server routine is read as reaching
past its caller's grants, by ownership chaining, whether or not it says
EXECUTE AS
([0158](../decisions/0158-a-snapshot-records-the-routines-in-scope-when-asked-and-only-then.md)).
A routine is bound as an action, and nothing runs or shows one yet. An
action is offered only where a version proves the record, as a delete is;
on SQL Server's rowversion forms only with a confirmed touch column, which
the generator writes only where the request confirms one; a PostgreSQL
parameter is compared by its kind, range and zone alone; on SQL Server a
datetime or smalldatetime column passes only to a parameter of its own
type, and a varchar parameter
under a collation that is not UTF-8 takes no nvarchar column, though which
code page a column's own collation has is the run's to check, a later
record's; drift review of a form with actions needs a
discovery that records routines, which nothing in the server asks for; and
a routine's body is never compared, so one whose body changed still runs
([0159](../decisions/0159-a-form-binds-a-database-routine-as-an-action-over-the-open-record.md)).

**Forms.** Decimal fields are text inputs, totals over money are not
offered, a table with a version-looking column is create-only until
somebody confirms it, and generated labels are de-snaked column names
([0009](../decisions/0009-generation-is-deterministic-and-says-what-it-chose.md)).
A fraction in a whole-number field is refused with formancy's words for
any step, "Enter a value in steps of 1."
([0120](../decisions/0120-a-whole-number-field-refuses-a-fraction-in-the-browser.md)). A field's help text is its column's comment, which drift
review does not compare, until the studio's Presentation step replaces or
removes it ([0119](../decisions/0119-a-fields-help-text-is-presentation-the-studio-edits.md)).
A new record starts at a column's constant default only for text, a whole
or exact number and yes or no, read in the spellings the record names: a
function, a date, an instant, a float, a uuid, a lookup's default, a
PostgreSQL literal with a backslash and a SQL Server one past ASCII but an
N literal on an nvarchar start empty, left to the database. A SQL Server
default spelled as text on a whole-number column, `('5')`, is not read,
though the database stores 5; what PostgreSQL's catalog writes for the
same DDL is not measured, so one DDL may start differently on the two
engines. A default changed in the database after publication is still
the old one on the form, and sent, until it is generated again, drift
review naming it; a form published before gains its defaults only then;
and a field that started at its default and was cleared is sent empty
([0149](../decisions/0149-a-new-record-starts-with-its-columns-constant-default.md)).
The studio's Presentation step gives a field another starting value for
text, a whole or exact number and yes or no only: a date, a time, an
instant, a float, a uuid and a lookup take none, since no case here stores
a starting answer of them and reads it back, and a column's default is
never taken away, since a field left empty is left out of a create, which
stores the default unseen. A starting value is a constant in one language,
sent as the person's answer and spelled as a record holding it reads back
(`9.5000` for 9.5); the database is not asked, so a CHECK constraint or a
SQL Server code page meets it at the save; on the state field it must be a
state a create starts in, or the publish is refused; one the regenerated
field refuses is dropped and said; its fit is asked on every read, so a
release whose codec refuses more stops serving a stored version holding
it until it is published again; and a server of an earlier release
refuses a version that sets one
([0150](../decisions/0150-an-administrator-gives-a-field-another-starting-value.md)).
A column is a select of the values a check lists only for one enforced,
validated check over a text or whole-number column, read in the spellings
the record names: a function, a range, NOT IN, LIKE, a COLLATE, an array
literal, a list holding NULL, a decimal, a date or a uuid list, a
PostgreSQL value with a backslash and a SQL Server one past ASCII in any
but an N literal on an nvarchar leave the box. Each value is labelled as
the column holds it, in a stated order, not the one it was written in.
What a check admits is the database's comparison, not its text: under a
case-insensitive SQL Server collation, which pads trailing blanks too, a
row may hold a value the select does not list, and is refused on Save
until a listed one is chosen -- read from the engines' comparison rules,
not measured. No other check is consulted, so one that refuses a listed
value leaves the select offering it; a published list replaced by an
expression the reader does not take is for review only, even where it
refuses an offered value. The server does not check an answer against
the list, the database does; a state field's moves are not held to it;
and a form published before keeps its box until it is generated again
([0152](../decisions/0152-a-column-whose-values-a-check-lists-is-a-select-of-them.md)).
A PostgreSQL enum is a select of its labels and a domain over a list one
of its values, but a domain over any type besides text and a whole number
is still unsupported; a domain's NOT NULL is read as the column's though
PostgreSQL lets such a column hold a NULL it never coerced; an enum's
filter offers equality alone; a label added under a published form is
refused by it until it is generated again, and one renamed stops its
writes; an enum in a schema the account may not use is unsupported for it
and left out, and a GRANT or a REVOKE of that USAGE blocks a form over it
until it is generated again; a check that leaves out some of an enum's
labels is not read, so the select offers them and the database refuses
them; a domain in a key, a lookup or a row filter is offered as its base
type and no suite runs one; and on SQL Server a bound rule is not read. The PostgreSQL suites that
prove the operations were written without a server and run first in CI
([0170](../decisions/0170-an-enum-is-a-select-of-its-labels-and-a-domain-whose-check-lists-its-values-a-select-of-them.md)).
A client sends exact decimals as strings, and a value comes back
canonicalised to its column's scale
([0008](../decisions/0008-exact-values-travel-as-strings.md)). An instant
is shown to the second and a time to the minute on both engines
([0040](../decisions/0040-instants-and-times-are-read-to-the-shape-and-an-unedited-one-is-never-written.md)).
Lookup labels are not unique and not localised, and a key too long for a
token, or a boolean, time or timestamp key, cannot be offered as a lookup
(0012, 0028). A list is counted to ten thousand rows and no further, and a
page is asked for by its place within them and not past them, where a row
stored or deleted before it since moves what it holds
([0236](../decisions/0236-a-list-is-counted-up-to-ten-thousand-apart-from-its-pages-and-a-page-may-be-asked-for-by-its-place.md));
A page continues
after where its row is now, so that row edited
between two pages in a sorted column moves the next page with it; that row
deleted, the host page asks for the page by its place and says that its rows
moved up, one of them onto the page before
([0237](../decisions/0237-a-list-says-of-how-many-rows-its-page-is-and-any-page-is-a-number-away.md)),
and past ten thousand rows starts again at its first page
([0108](../decisions/0108-a-forms-list-pages-after-the-last-row-it-showed-found-again-by-its-key.md)).
A browse still pages by offset, and a row inserted before its offset between
two pages shows one row twice or skips one (0044, 0099). A form published
at 0.1.0 draws its lookups as plain selects until it is regenerated and
published again
([0066](../decisions/0066-a-lookup-a-person-can-search-is-generated-as-a-typeahead.md)).
A file of records is not the table at one moment: the row a page continues
after, deleted meanwhile, refuses the file, and so does a record whose
sorted column moved it past that row (0108).
A text cell that starts as a formula, or with an apostrophe, carries one
apostrophe the database does not hold; on SQL Server text UTF-8 cannot
carry refuses the whole file, and so, on either engine, does a lookup
whose key is too long for a token, a row the grid shows; a header can
repeat a label; and what a
spreadsheet shows of the file -- its byte-order mark, a `;` locale, 17
digits -- was not tried ([0079](../decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md)).
Such a file read back by data-core, which the host page's Import CSV
sends ([0185](../decisions/0185-the-host-page-creates-records-from-a-csv-file-after-the-person-maps-its-columns-and-sees-what-each-line-will-do.md)) and
the runtime plane's routes read a page at a time
([0183](../decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md)),
creates records and never finds one: the key the
database numbers and a zoneless timestamp are never written from it; a
time is created to the minute and an instant to the second, as a read
cuts them and the file holds them, so a source's seconds and fraction
are not carried over; a lookup's label column beside its key's writes
nothing, and one alone names an option only exactly (11.1); a boolean
reads `true` or `false` alone and a float only as the export spells a
number, so a decimal comma is refused; its text is the caller's to
decode as UTF-8, its separator a
comma or a semicolon, one apostrophe comes off every cell, and a quote out
of place refuses the whole file ([0182](../decisions/0182-a-file-of-records-reads-back-to-the-answers-it-was-made-from-and-a-map-gives-any-csv-files-columns-their-fields.md)).
A filter's conditions are joined by AND, one per field, with no OR between
two fields, no "not equal", no "starts with" and no range over text; a
float and a time are filtered by NULL alone, a timestamp by whole days,
and a lookup field by its records and what it shows. One condition may
hold several values of its field, at most 100 in a whole filter, a bound
worked out from the parameters SQL Server takes and not measured; "one of
these or empty" cannot be said; and a data client of an earlier release
takes no form that offers it, so clients are upgraded before their server
([0206](../decisions/0206-a-filters-condition-may-hold-several-values-of-a-field.md)).
Equality on text is exact on both engines, so `muster ag` does not find
`Muster AG` under a case-insensitive collation, where `contains` does. An
instant's range is whole days of UTC, which is shifted for a person in
another zone; a range to 9999-12-31 has no upper end, and on PostgreSQL
holds a timestamp after that year, while one after 9999-12-31 is refused
on a timestamp and planned on a date, and one before 0001-01-01 finds
PostgreSQL's days before the common era, which SQL Server has none of
([0130](../decisions/0130-a-filters-range-may-leave-out-either-bounds-own-value.md)); a decimal with more fraction digits
than its column holds is refused, not rounded; and what a filter costs on
a large table is not measured
([0104](../decisions/0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md)).
A list view an administrator named is only what a person could have built,
its days counted from the server's UTC date when a person opens the form,
so a page left open past midnight keeps yesterday's views, and its
attribute a name nothing checks against the host's token
([0125](../decisions/0125-a-list-view-may-count-days-from-today-and-compare-with-the-signed-in-persons-attribute.md)); the host keeps a picked one in the viewer's browser alone
(0106). A person who may not read a field a view
names is not offered it; a stored view a later release no longer runs is
not offered either, and nothing says so until a publish refuses it
([0105](../decisions/0105-a-forms-list-offers-views-its-administrator-named.md)).
A grid's columns, sort and view are kept by the viewer's browser, not the
person: they follow nobody to another device, everybody signed in on one
browser shares them, every child section of one form under one field
shares one arrangement, and a person's own filter conditions are never kept; a
hidden column is still read
([0106](../decisions/0106-a-hosts-grid-keeps-its-columns-sort-and-view-in-the-viewers-browser.md)).
A column's width a person sets is the browser's too, and in no view of
theirs; a release before it reads a value holding one as nothing kept;
Alt and an arrow on a header move a column two pixels a press and say
nothing; and the resize handle AG Grid draws between the headers is not
measured for contrast
([0151](../decisions/0151-a-person-sets-a-grid-columns-width-and-the-browser-keeps-it.md)).
A person's own views are kept by the server, in the configuration store,
so a backup of it holds them and nothing removes them but the person, one
the host no longer knows included; under a hash of the token's subject,
which is no secret, and lost to a host that changes how it names a person;
and twenty a form
([0126](../decisions/0126-a-person-keeps-their-own-list-views-on-the-server-for-themselves-alone.md));
one saved or removed in another page reaches this one once the form is
opened again here ([0128](../decisions/0128-the-grids-of-an-open-form-share-a-persons-own-views.md)).
A grid's views are a row of buttons: a press on another view replaces a
person's own filter and sort at once, with no second press, a view of
theirs is removed only while it is shown, many views wrap onto lines that
push the grid down with nothing folding them away, and a view of theirs
differs from the form's to the eye by its italics alone
([0196](../decisions/0196-a-grids-views-are-a-row-of-buttons-and-a-press-shows-one.md)).
A search is applied when the typing stops for a quarter of a second, so a
slow typist lists each part of a word they pause at, each a statement on
the application's database until the next replaces it, and one letter
clears a choice of records; how many lists a real search takes was not
measured
([0199](../decisions/0199-a-search-is-applied-when-the-typing-stops-and-has-no-button.md)).
Duplicate record copies a record alone, never its child rows, and is
offered on the record and not on a child row or a level below it; every
column of a key is left out of a copy, a part a person would keep
included; and a copy holds what a read returns, an instant to the second
and a time to the minute
([0107](../decisions/0107-a-record-is-duplicated-into-a-new-one-of-the-fields-the-server-names.md)).

**Writes.** On SQL Server, a table with an enabled INSTEAD OF trigger cannot
be written that way through the adapter, `returning` is the row before an
AFTER trigger changed it, and a trigger's `RAISERROR` refuses a write the
customer's own application lets commit (0017). A trigger's reason for the
person is shown as written and checked for nothing but its shape: it can
say a value the person's policy hides, or something untrue, and a whole
one of 2,047 code units is refused with the cut ones, which arrive at that
length on SQL Server; and a trigger runs as the connection's account, so
its reason cannot depend on who saved
([0156](../decisions/0156-a-trigger-can-refuse-a-write-in-words-the-person-reads.md)). An update trusts that the
identity is a key (0016), and every update reads the record first, one
extra query (0022). A delete cannot be undone here, and one refused because
other rows refer to the record names none of them (0050). A reference a
delete clears does not move the referring row's version column (0051).
A form whose lookup is saved with its record offers no create or delete of
its rows alone, and a save of a record's rows alone stamps nothing (0155).
Only writes through the module are stamped; a stamped wall clock and day
are UTC's, whatever the business's zone; an id a SQL Server code page
cannot hold is the database's 422 on a field the person cannot write,
not `unstampable`, and nothing tests it; and the parity suites that hold
what each engine stores for a stamp were run for it on each engine's
default image alone
([0153](../decisions/0153-the-server-stamps-who-wrote-a-record-and-when.md)).
On PostgreSQL under any isolation but READ COMMITTED every read and write
takes its table's lock first, and an account granted columns of the table
and nothing on the table cannot take it and is refused `permission-denied`:
that is [0041](../decisions/0041-the-runtime-refuses-what-drift-blocks.md)'s
recorded cost, in `docs/release/limitations.json`, held through the adapter
for a read by `packages/data-postgres/src/records-definition.integration.test.ts`.
`packages/data-postgres/src/save-facts.integration.test.ts` adds the case a
save would meet: `LOCK … IN ROW EXCLUSIVE MODE` is refused, 42501, to an
account granted UPDATE on the version column alone, which may still make
the touch itself, and taken once it holds UPDATE on the table -- any grant
to write the table will do, as
[0051](../decisions/0051-a-delete-reaches-other-tables-only-through-foreign-keys-the-policy-names.md)
measured. A save of a
record with its rows
([0155](../decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md))
on that path takes the same lock on every table it writes, the record's
among them, and is refused the same way; the adapters' save suites run
under READ COMMITTED but for one PostgreSQL case under REPEATABLE READ,
as an owner, so nothing runs that refusal through the save itself
([§10.1](10-verification.md#101-real-servers-both-engines-every-run)).
A save on SQL Server is one batch whose text follows what the save
changes -- how many deletes, updates and creates of each child, which
columns each update sets -- and SQL Server compiles a text the first time
it sees it: measured on a Windows 11 workstation on 2026-11-16, a batch's
first save took seconds where its plan's reuse took a few hundred
milliseconds, and a batch of 500 lines did not answer within mssql's
request timeout of 15 s, which is `unknown-outcome`; `SAVE_MAX_ROWS` is
set below it (`packages/data-core/src/records/save-limits.ts`), and the
compile is bounded by that timeout alone, not by the save's deadline.
People who change different things send different texts, so many saves
pay the compile and each leaves a plan in SQL Server's cache: the reused
plans' timings are a lower bound, and only one child's creates, of one
shape, were measured. Under locking READ COMMITTED a save's count reads
under shared locks, and where the child's foreign key onto the record has
no index it scans the table and waits on another save's uncommitted rows,
another record's too; two such saves deadlock, and one is `unavailable`,
measured with plain statements by
`packages/data-sqlserver/src/save-facts.integration.test.ts`, which also
shows an index on the foreign key avoids it. And a save's batch checks a
delete's reach -- DELETE past its root, and the VIEW DEFINITION its keys
are read with -- after the first delete of each reach alone: a DENY
DELETE does not wait for the save, measured there too, so one made
between two deletes of one save is not seen by the second.

**Access.** Roles and attributes are only as fine-grained as the host's
token ([0014](../decisions/0014-host-identity-is-verified-offline.md)).
Administration is one list of roles and, under review, a second for
publishers: everyone who may propose may also see every connection's
metadata ([0020](../decisions/0020-administration-is-a-separate-plane.md)).
A snapshot's capabilities are what was true at discovery, and a view is not
followed to its tables (0027). A record token tells anyone who may read the
record its key, whatever the policy says of the key's field
([0018](../decisions/0018-one-planner-turns-answers-into-requests.md)), and
so does the host page, which names the record by that key
([0218](../decisions/0218-the-host-page-calls-a-record-what-the-list-calls-it.md)).
The reassigned-key check compares a publish with the version it replaces and
no other, and a key by the name of what it stands for, not its table
([0039](../decisions/0039-a-publish-says-what-happens-to-the-grants-of-reassigned-keys.md)).
Publication is reviewed only when `FORMANCY_DATA_PUBLISHER_ROLES` is set,
and a publisher restores any version alone
([0065](../decisions/0065-with-publisher-roles-set-a-draft-is-published-only-when-a-publisher-who-did-not-submit-it-approves-it.md)).
A holder of a role `FORMANCY_DATA_BROWSE_ROLES` names reads every row the
connection's account can read, with no form or policy between; each page
discovers the scope again, unmeasured, and a view's rows equal in every
shown column may trade places between pages
([0099](../decisions/0099-a-browse-role-reads-any-table-or-views-rows-as-the-connections-account-does.md)).
A role that may run an action must read every field the action passes,
and an attribute it passes must be one a row filter or a through compares
with (0159).
A client is its address, so people behind one NAT share a rate-limit
bucket, and nothing reports a trusted-proxy list too wide or too narrow
([0071](../decisions/0071-the-server-believes-the-forwarded-address-only-from-the-proxies-an-operator-names.md)).

**The room is light, and only light**
([0214](../decisions/0214-the-apps-are-light-as-formancys-room-is-and-no-stylesheet-writes-a-colour-of-its-own.md)).
Somebody who works in the dark, or whose system asks for dark, gets the
light room on every page here: the palette is upstream's, which has one. In
it the rows kept on screen while the next are asked for are dimmed by a
tenth, which is faint; the line above them says so in words.

**The host page.** Its own words are English and German. Another language draws the workspace
anew, which closes the open record, and whether the German is good German
is held by review alone
([0241](../decisions/0241-the-host-page-speaks-the-persons-language-and-a-text-is-its-own-key.md)).
What it is refused with is in its language, with a field called by its key
and what several fields are refused for at once in English, and in English
wherever a server of an earlier release says something with a gap; the check
that finds the sentences reads sources, and would miss one put together from
parts that are none
([0243](../decisions/0243-a-refusal-is-said-in-the-pages-language-found-by-its-english-and-a-sentence-with-a-gap-says-what-it-is-made-of.md)).
A list writes a day and an amount as the browser's region does, so two people
may read one list differently, 05/06/2026 is two days, and a lookup's label that
holds a day keeps the server's writing
([0245](../decisions/0245-a-list-writes-days-times-and-amounts-as-the-persons-region-does-and-never-another-value.md)).
A form's words are in German where its administrator gave them, which only
an import or a program does until the studio has a step for it; nothing
says that a translation is older than the word it translates, and what is
shown in German is searched for as it is stored
([0242](../decisions/0242-a-forms-words-in-further-languages-are-part-of-its-presentation-and-a-request-says-which-it-is-answered-in.md)).
"Load the
saved record" discards the draft
([0029](../decisions/0029-a-host-renders-a-published-form-through-one-client.md)).
A lookup's list says that more rows match, never how many, and in a
typeahead it says so only while the list is open, on a line every
reference theme of formancy 0.6.0 to 0.21.0 draws the open list over: a screen
reader hears it, the eye does not
([0085](../decisions/0085-a-lookup-says-when-its-list-goes-on-never-how-long-it-is.md)).
The host page says a record's key and shows its token nowhere, so whoever
needs a token types it from the key by an example; two composite keys that
hold commas can read the same, and what a sentence written later calls a
record is held by review
([0218](../decisions/0218-the-host-page-calls-a-record-what-the-list-calls-it.md)).
A form over a record shows its lookups' tokens for the one frame before its
renderer asks for their names, and a record somebody else renamed keeps the
name the list shows until that is read again
([0232](../decisions/0232-a-record-opens-with-its-lookups-names-from-the-list-that-said-them-or-asked-for-before-it-is-drawn.md)).
The form the page opens is the browser's to remember and not the person's,
so on a shared computer the next person arrives on the last one's list,
where they may read it
([0234](../decisions/0234-a-person-arrives-on-the-list-they-used-last-and-with-none-on-their-forms-as-the-page.md)).
A record is never in the page's address, and a reload or a closed tab does
not ask before leaving unsaved work
([0047](../decisions/0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md)).
Only the last save can be taken back, until the next thing is done: not a
record created or deleted, an action or a change of chosen records, nor a
save any of whose changes cannot go back -- a field written and not read, a
state with no move back, a row added or deleted with the record. An Undo is
offered that the server may refuse, since the page cannot know that a lookup's
old choice is no longer offered; it runs the triggers again and stamps the
record anew; and where the list is not beside the record its line lies over the
window's foot until the next thing is done
([0217](../decisions/0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md)).
A delete has no undo
([0053](../decisions/0053-a-host-deletes-a-record-from-its-detail-or-its-row-after-a-confirmation-in-place.md)),
and the chosen records of a page are deleted a page at a time, from the
Records grid alone
([0174](../decisions/0174-the-host-page-deletes-the-chosen-records-of-a-page-and-the-studio-grants-who-may.md)),
and changed the same way, one value for every record
([0176](../decisions/0176-the-host-page-changes-the-chosen-records-of-a-page-and-the-studio-grants-who-may-and-in-which-fields.md)).
Only the open record's row of the Records grid is edited in its cells:
F2 on another row reads that record before its editor opens; a row saved
from its cells keeps its place until the page is read again, so a list
sorted by the field just changed is out of order until then; one draft at
a time, a row whose save did not store left only by mending it, Discard,
Load the saved record or the unsaved-changes question; a textarea, a
time, a timestamp and a lookup whose source cannot be searched
([0181](../decisions/0181-a-lookup-is-edited-in-its-cell-by-a-combobox-over-the-forms-lookup-source.md))
edited in the record's form, a date typed
as text, and a lookup changed there shown by its key in the row until
the row's save asks for its label; under Both the React form's draft
alone, in Drill down every cell the form's, no child section's grid,
Drill down level or together tab edited in cells, and, while a cell is in
edit, the form's error summary holding the keyboard for a moment only,
which a screen reader may begin to say before the editor again
([0179](../decisions/0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md)).
A new record's row pinned under the page is of no page: no box, no
Delete, no value `=` keeps, never selected, so `aria-selected` says
nothing of it, and, with more rows after the page, its `aria-rowindex`
one past the infinite model's overflow row while `aria-rowcount` is -1;
the records created there stay pinned only until the page is read again,
the oldest leaving where the well cannot hold them above two of the
page's rows; Home, End, Page Up and Page Down on it go to the page's
rows, Page Up and Page Down by the page's own move, since AG Grid works
their target out from page 1; a create from it sends no rows, so a form a
together child requires rows of has none; a lost create stops the
entry until its notice checks it; past page 1, AG Grid makes a block of
page 1 whenever the keyboard reaches a pinned row, looking the row up by
its index as the page's, which the datasource answers as failed and a
page turn onto page 1 asks for again -- a workaround of AG Grid's code,
read again at 37.0.0 and to be read at its next release
([0180](../decisions/0180-a-new-record-is-a-row-pinned-under-the-page-and-tab-past-its-last-cell-creates-it-and-opens-the-next.md)).
AG Grid 37 made the workspace's chunk an eighth larger, and what a row's
keys do, said by the page beside the grid since AG Grid no longer says it,
was not listened to with a screen reader
([0201](../decisions/0201-ag-grid-37-draws-the-host-pages-grids-and-the-page-says-itself-what-a-rows-keys-do.md)).
A lookup's cell follows the form's typeahead by a copy of its behaviour
-- its 250 ms wait for the typing to stop, its stored answer listed
first -- since the renderer's hook is not exported, and nothing fails
when the renderers change theirs; its words and the rules for a search's
answer are the renderers' own. AG Grid keeps its popup on the cell by
reading the cell's box every 200 ms, so the combobox follows the grid's
scroll a moment late, and while its cell is scrolled out of view the
edit stays open, the combobox held at the well's edge -- over the grid's
header where the cell went up -- and its list placed by a cell the page
does not show; the host's suites rest on their setup saying a cell under
a popup editor has a one-pixel box, without which AG Grid ends every edit
in jsdom at once, so where the list sits is the browser gate's alone; and
a lookup whose source cannot be searched is still the form's
([0181](../decisions/0181-a-lookup-is-edited-in-its-cell-by-a-combobox-over-the-forms-lookup-source.md)).
An action over the open record is offered in its detail alone, never a
child row's or a Drill down level's; every run asks a
confirmation, after its dialog where it has one, even where its
administrator wrote no sentence; under Both its dialog is React's; a
dialog's answers are dropped without asking by any other request;
reading the record again after a run drops what its forms held, without
asking again where the confirmation listed them, and a person who keeps
editing when it asks about a form typed into since saves stale; and
`refresh: children`, which lists the record's sections' grids again
after a run, is held by no test, since no form of the actions schema
has a child section
([0162](../decisions/0162-the-host-page-runs-an-action-from-the-open-records-header-after-its-dialog-and-a-confirmation-in-place-and-reads-the-record-again.md)).
An action over a selection is offered over the Records grid's page
alone: a choice is of the page shown, which another page, a search, a
filter, a sort or a view clears, so more than a page is run a page at a
time; the choice is kept nowhere but the page; a question asked over
it closes when it changes, its dialog's answers with it; the boxes are
one more column, first, which the Columns panel neither hides nor
moves; a lost run over them is one read per record to check; and none
of it was run against a database or a browser before CI
([0166](../decisions/0166-a-person-chooses-a-pages-records-by-a-column-of-boxes-and-runs-an-action-over-them-from-a-bar-above-the-grid.md)).
A lookup's first Open, beside its box, shows a glyph and no words, its
name said to assistive technology and shown as a pointer's hint alone;
beside an empty lookup it is drawn unavailable, one more Tab stop that
does nothing and says nothing; a lookup whose record opens in more than
one form keeps the others under the field, in words, the one beside being
the server's first by form id; its glyph's contrast is measured in
Blueprint alone; and neither the journeys through it on both engines nor
the browser gate's checks of it ran against a database or a browser
before CI
([0157](../decisions/0157-a-lookups-first-open-sits-beside-its-field.md)).
A record's child forms are tabs beside it, so a child's rows are a press
away from the record's form, and another record, a record its first save
created included, opens on its own tab; a Drill down level's section
heading, where the keyboard goes once a row the level below held is
deleted, is hidden when another tab of that level was shown and the person
came back down by Back or Forward, and the keyboard is then left on nothing;
and a save's "Saved." or a delete's "Deleted" line said in a tab another
hides is not heard, only what asks something showing its tab
([0142](../decisions/0142-a-records-child-forms-are-tabs-beside-it.md)).
The list of forms keeps a letter's marks in Find a form, "zurich" finding
no "Zürich", and matches an id too; its search narrows the groups and not
the forms linked to the open one, so a form can be listed twice, and stays
as typed after a form is chosen; a linked form's name says the open
form's title with ’s whatever it ends in; Down and Up move along it, Home,
End and a letter do not; and on a window narrower than 80rem the box and
the headings take room in the band above the form
([0144](../decisions/0144-the-host-lists-its-forms-by-group.md)).
In Stacked the Records panel is as tall as its line's share of the
window's height however few rows its page holds, and scrolls inside itself
where that is shorter than its toolbar; a window about 30.5rem tall or
less has no line and cannot share its height; the line's limits and default are
worked out from the stylesheets' heights, not measured; a scroll begun
with a finger on the line moves it; and the layout a person chose is kept
in their browser, the last viewer's on a shared machine
([0145](../decisions/0145-the-layout-is-the-persons.md)).
So is the density, which no administrator can set: it does not reach the
record's form, whose size is its theme's, nor a header whose label wraps;
in dense the boxes of two rows are 2 pixels apart; and a row's height is
said in the page and again in the browser gate, and a control's in the
stylesheet; and the page moves AG Grid's own horizontal scrollbar under the
rows where a browser would draw it over them, by two styles set on AG
Grid's elements, to be read again at its next release
([0209](../decisions/0209-a-person-chooses-how-close-together-the-host-page-draws-its-records.md)).
The workspace has two frames, so a control added to a list is placed twice;
the everyday one shows neither the hints nor what a person may do with the
form, and is laid out by CSS subgrid, untried in a browser without it
([0210](../decisions/0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md)).
It has no form's id where one title is one form's, and no way from a form to
the forms linked to it but through a record
([0239](../decisions/0239-the-everyday-page-says-each-thing-once-a-record-by-its-tab-and-a-form-by-its-title.md)).
A step under a record's state with no way back asks every time; its
question is dressed by the theme alone, with no frame and two answers that
look alike; it stands directly above Save where the state is the form's last
field; and neither its suite on both engines nor the browser gate's journey over it ran
before CI
([0213](../decisions/0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md)).
One with a way back is taken by one press, and nothing on the button says which
of two will ask; the page goes by the person's own moves alone, so what a
trigger did with a step stays done once its save is taken back, and a line added
with the step leaves its save without an Undo. The next step stands where the
last one was pressed, so a second deliberate press takes it. A form keeps the
choice of the state its record has left while something typed since is not saved,
in the renderer that did not save, on a next version, and for a person who
created a record they may not update; and it follows through a stand-in for
formancy's engine that hands on each of its calls by hand
([0220](../decisions/0220-a-step-with-a-way-back-is-taken-at-once-and-the-form-follows-its-records-state.md)).
What is pressed while a save is out waits for its answer, and nothing says so but
the form's own "Saving…", out of sight on a phone's list; pressed again a second
later, a time chosen and not measured, it is asked about
([0223](../decisions/0223-a-request-made-while-a-save-is-out-waits-for-its-answer-and-is-asked-about-only-where-something-would-be-lost.md)).
While a sort or a new list is asked for, a grid shows the last list's
rows, dimmed, under headers and a line that already say the new one, and
after a new list is refused those rows stay while their pages
wait for it and a save or a delete lists it again; a page asked for
again after a save or a delete with no other list asked for, Ask again after a form's
first page was refused, and a list started again still blank while they
are asked, and AG Grid may draw a page it is handed empty for one task,
read from its source and not measured; the dim takes the whole well, its
headers' boxes too; an answer is muted once said where it stayed teal,
and reduced motion is read through `matchMedia`; and the demo's controls
are one press further away, kept per viewer
([0146](../decisions/0146-the-page-says-what-the-server-did.md)).
Download CSV drops a file in the making when the person leaves the form or
signs out, and a child section's when they open another record, says
nothing about it, names no count of records, and says the page handed the
file over, not that the browser kept it; its save is
measured in Playwright's three browsers and nowhere else
([0080](../decisions/0080-a-host-downloads-the-records-its-grid-lists-and-the-browser-saves-the-servers-file.md)).
A page on another origin is answered only when its origin is listed
exactly, and a refused preflight reads to the page as an unreachable server
([0060](../decisions/0060-the-runtime-plane-answers-the-origins-an-operator-lists-and-the-administrators-plane-none.md)).
In Playwright's WebKit a pointer press on Save once sent nothing for a
reason not established, and since then no gate presses Save with a pointer
in any browser
([0058](../decisions/0058-the-browser-gates-run-in-chromium-firefox-and-webkit-and-each-fact-the-browsers-disagree-on-is-named-and-held.md)).

**The studio.** It has no list of published forms, its preview shows no
lookup options, and reloading it signs the administrator out
([0024](../decisions/0024-the-studio-speaks-only-the-admin-plane.md)).
A column rename loses its presentation overrides, a publish conflict is a
rebase rather than a merge, and anything outside the presentation edits is
refused at publish
([0030](../decisions/0030-presentation-is-a-patch-over-the-generated-base.md)).
A field moved to another section lands last in it, a section keeps one
field, a move a regeneration cannot carry is dropped and said, and a 0.1.0
server refuses a version holding a move
([0075](../decisions/0075-a-field-may-move-to-another-generated-section.md)).
A form's group is its root schema's name in words until an administrator
types another, and none over the engine's own default schema, `public` or
`dbo`, where most tables are; worded at every read, so a release that
words a schema otherwise moves the forms that name none, and worded as a
label is, so an acronym reads as a word, `HR` "Hr" and `HRData` "Hrdata",
and a letter outside A-Z splits its word, `Verkäufe` "Verk ufe" --
generation's own behaviour for labels, not fixed here, so the
administrator types the group. A group is each form's own, renamed one
form at a time; and the studio's Undo does not undo No group
([0143](../decisions/0143-a-form-is-listed-in-a-group.md)).
What a delete also does is listed by foreign key only, never by trigger or
rule ([0052](../decisions/0052-the-studio-says-before-publication-who-may-delete-and-what-a-delete-also-does.md)),
and the Review step does not show what a draft changes from the version it
replaces (0065). The Browse step follows a row only through foreign keys
over key kinds -- not a timestamp, a boolean or binary -- whose columns the
account may read at both ends, both in the approved schemas, and onto a
table it can see; the rest are named, a key with a NULL in it follows
nothing, and a relationship the catalog does not declare is not offered. A
follow compares with the database's equality, as the key does, so under a
case-insensitive collation it finds what the key matches. Following what
refers to a row may read the whole referring table, since neither engine
indexes those columns by itself, unmeasured; the step offers what its own
discovery holds, which the server plans again and may refuse; the trail is
lost on a reload; and the audit names the object followed to, never the
values
([0103](../decisions/0103-a-browsed-row-follows-its-foreign-keys-either-way.md)).
On the host page a column is filtered by the values ticked of its list, or
by a from and a to that hold their own values: a bound without its value, a
number exactly or one of several, a hidden column
and a condition through a lookup are the typed line's, behind As text. All
values ticked is not no filter: it leaves out the rows with no value and
any whose value the list does not name, and only the chip shows it
([0208](../decisions/0208-a-columns-panel-ticks-several-of-its-values.md)). The
funnel is drawn inside AG Grid's header and Alt+Down taken from it, both to
be read again at AG Grid's next release
([0205](../decisions/0205-a-column-is-filtered-from-a-funnel-in-its-header-and-the-typed-line-is-behind-as-text.md)).
A browsed column is named in the filter line by its name lower-cased,
every run of anything not a letter or a digit one `_`; where two names
give one, each is named by its own name instead, and one whose own name is
not one word -- `Order Date` beside `order_date` -- has no name and no box,
nor have two names that differ only in case, so such a column is browsed
and sorted but not filtered; a press while a page is on its way is sent
after it, and one made on a page a move is leaving is dropped; a box's
refusal is said in the step's alert in the line's or the server's words,
which do not always name its column; a header box applies what was
typed when it is left; a boolean's box says true and false where the line
says yes and no; and a browse is filtered by the columns it shows alone,
with no condition through a foreign key, no saved view and none taken from
a cell
([0147](../decisions/0147-the-studio-browses-with-the-filter-line-its-chips-and-a-box-under-each-header.md)).
That the studio's line keeps the host's keys is held by its suite asserting
the host's cases one for one; a key the host's line gains and the studio's
lacks fails nothing, and review holds it.
The Choose step offers a form's rows saved with their record under every
lookup whose key is NOT NULL onto another table, an order's customer
among them, and asks the generator what it refuses of them in the
browser, against the snapshot the step discovered -- a database changed
since is said by Generate, from the server's own discovery -- running it
once more for each lookup that could be ticked on every change to the
choice, unmeasured; the bundle check and SQL Server's batch are asked there
against the policy as it stands, and again by the Policy and Publish
steps. A save holds one level and each bundle is read alone, so nothing
refuses publishing a form saved with its record beside a form saved with
its own records: the second then saves none, its rows read-only, and
where it requires a row, the first form's records cannot be created at
all; the box says so once it is ticked, and nothing on the administrator's
plane warns of such a pair. A touch column is offered from what the
catalog says of keys alone: a column a check constraint names is offered,
a check's expression being unread, and whether SQL Server evaluates the
check again when the column is set to itself is not checked
([0155](../decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md)).
An action is offered only from a discovery made with Include routines
ticked, which it is not when the Connect step opens; the Choose step then
lists every routine in scope, the ones no run could call too, however
many, and runs the generator again on every change to the choice,
unmeasured. A dialog question is keyed by formancy's field key for its
parameter's name, unchosen, so two parameters whose names give one key
cannot both be asked; an action renamed is another action, its words dropped and its
grant left to remove; and the note of what an action does is drawn beside
its grant and asks for no acknowledgement. The studio's suite discovers
routines made from the shared model, not captured, held by the
comparator both adapters answer to for every fact it reads
([0163](../decisions/0163-the-studio-binds-a-routine-as-an-action-offering-each-parameter-only-what-the-generator-binds-and-says-what-it-does-before-it-is-granted.md)).

**The server.** Each request for the menu of forms reads and validates every
published form, with nothing cached
([0045](../decisions/0045-the-runtime-plane-lists-the-forms-a-person-may-read-and-nothing-about-the-others.md)).
The connection registry holds one pool per connection for the server's
lifetime, and adding a database is a reviewed file and a restart
([0019](../decisions/0019-a-published-form-is-checked-every-time-it-is-read.md)).
That every audited request writes exactly one event rests on Fastify's and
Node's behaviour as measured on one release of each
([0033](../decisions/0033-the-administrator-plane-is-audited.md)). Nothing
proves where a version file came from
([0062](../decisions/0062-a-published-version-moves-between-deployments-as-its-version-file.md)).
Nothing deletes a draft, and an approval and a rejection of one draft at
the same moment can both succeed (0065). A page of records stops when its
request is abandoned and has no deadline while somebody waits for it, and
PostgreSQL's lists have a client of their own, the fourth pool per
allowlisted database
([0198](../decisions/0198-a-page-of-records-nobody-waits-for-stops-in-the-database.md)).
A count of a list runs on that client too, so many slow ones make pages
wait, for the lookups' deadline at most (0236). A file of records is refused past
16 MiB or 30 s, a budget and a derivation from nginx's default read
timeout, and one is made at a time per allowlisted connection in each
process; on PostgreSQL a page past nginx's 60 s gets the person a 504
while the server makes the file for nobody, and a page still running after
its export was refused keeps that connection's gate, every other
export through it refused `export-busy` until the statement returns
(0079).

**Operations.** An upstream fix reaches an installation only in a release
of this module ([0002](../decisions/0002-depend-on-upstream-never-copy-it.md)),
and an image built within a day of an adopted upstream release skips
pnpm's release age for it
([0055](../decisions/0055-an-upstream-release-is-adopted-the-day-it-is-published.md)).
The file store serves one instance, and finding a form's newest version is
linear in its versions
([0013](../decisions/0013-published-configuration-is-files-with-link-based-swap.md)).
The composed stack is not a production deployment, and `down -v` destroys
its secrets with every token signed by the old key
([0032](../decisions/0032-a-clean-install-is-the-composed-stack-and-ci-runs-its-guide.md)).
Behind Cloudflare, the price of a tunnel with no inbound port, the edge
decrypts every request and answer, host tokens and record values included,
and the tunnel's login token is the operator's to revoke by hand
([0037](../decisions/0037-cloudflare-is-the-edge-not-the-runtime.md)).
Origins and trusted proxies are read at start, and a key set is read again
only on SIGHUP, which Windows cannot send
([0059](../decisions/0059-the-host-identity-key-is-a-set-selected-by-kid-and-read-again-on-sighup.md)).
A change to the default lookup deadline alone does not mark the published
figures stale
([0063](../decisions/0063-the-default-lookup-deadline-is-outside-the-measured-product.md)).
Nothing refuses a release whose figures were measured on an earlier
product: the performance page names the commit it measured, the version's
changelog section says so by review alone, and the default lookup deadline
stays what the older figures derived until somebody measures again
([0084](../decisions/0084-a-release-does-not-wait-for-the-performance-figures-to-be-measured-again.md)).
The studio's and the host page's Content-Security-Policies are sent by the
composed stack's nginx; a deployment's own proxy sends them only if it
copies them, nothing reads what it sends, and a host page on an origin of
its own needs a `connect-src` the composed policy refuses. A script element
an extension or a proxy writes into either page is refused, which only the
console says
([0083](../decisions/0083-the-studio-and-the-host-page-are-served-under-a-content-security-policy-each.md),
[0258](../decisions/0258-the-host-page-and-the-live-demo-keep-style-src-self-because-ag-grid-loads-static-css.md)).

**Building and testing.** The workspace needs Node 22.22.3 or a later 22,
24.15 or a later 24, or 26 or later, the releases every package it
installs accepts, and that floor moves when any of them moves its own; it
and the server image's runtime Node are held to what each package
declares, never to what it needs. Every image runs one exact Node 26 at
its digest, inside the floor, which nothing moves when Node publishes a
security release
([0188](../decisions/0188-every-image-runs-one-exact-node-22-at-its-digest-the-newest-when-it-was-pinned.md));
the packages' suites run on 26 and on no other Node the floor admits
([0190](../decisions/0190-every-image-runs-an-exact-node-26-the-active-lts-and-the-packages-suites-run-on-it.md)),
and so does every other job but the install gate, which runs the packed
packages on 22, by Node's release schedule until 2027-04-30; nothing
runs on 24
([0200](../decisions/0200-ci-and-the-release-run-node-26-and-the-install-gate-the-lowest-major-the-workspaces-floor-admits.md)). Two security
advisories stay open under development tools alone, glob 10 beneath
testcontainers' archiver and minimatch 9 and 10 beneath it and ESLint,
with no fix in their major lines, and `oxc-parser`'s WebAssembly binding,
installed everywhere and loaded nowhere a native one exists, pins an
`@emnapi/core` its own runtime does not accept
([0148](../decisions/0148-the-workspaces-node-is-one-every-package-it-installs-accepts-and-so-is-the-server-images.md)).

**What the tests do not reach.** The published figures describe one
machine, with no TLS and warm caches, and leave out tails under an arrival
rate, a page of records, the menu of forms and a delete (0034). The browser
gates run Playwright's builds headless on Linux, and WebKit there is not
Safari (0058). Docker Desktop, Windows and macOS are run by no gate (0032),
and nothing of the Cloudflare deployment has been measured through a real
tunnel (0037). That a host on `@formancy/*` 0.3.0 reads the generated forms
was measured by hand (0042). Most transient error codes are allowlisted from
documentation and provoked by no test (0028). The arrow formancy's
Blueprint draws in a select, and from 0.17.0 in a typeahead, is measured for
contrast by no gate, and the gates' rule that decides the text behind it rests
on how a control of the probe's own clips its text in each browser, not on each
control it decides
([0178](../decisions/0178-the-browser-gates-decide-a-selects-text-behind-its-drawn-arrow-with-the-arrow-set-aside.md)).
The images are moving tags
(0035), and only the adapter suites and data-fixtures run on every image of
the matrix; every other suite runs the defaults alone (0067). Why five
SQL Server 2025 containers stopped before they were ready on CI, two on
2026-10-17 and three on 22 and 23 December 2026, is not known. The last three
crashed by themselves; no container's memory is bounded
([0082](../decisions/0082-a-sql-server-container-that-never-becomes-ready-says-how-it-ended-and-is-given-no-memory-bound.md)).
One that crashes so is started once more, so a green run may hold a crash,
which its release report names and nothing fails on
([0202](../decisions/0202-a-sql-server-container-that-crashes-before-it-is-ready-is-started-once-more-and-the-report-says-so.md)).

**Licence and notices.** See [§11.4](#114-the-release-gates-still-open) for
the licence itself. The `@formancy` scope mixes upstream's Apache-2.0
packages with this module's, so an audit reads each package's licence
([0001](../decisions/0001-a-paid-module-in-its-own-repository.md)). A
built app's notices are the texts each bundled package ships, and miss what
Vite folds in as text
([0046](../decisions/0046-a-built-app-carries-the-licence-and-notice-texts-of-everything-it-bundles.md)).
The apps bundle their fonts under the SIL Open Font License 1.1, and a
font fix reaches them only when the catalog's pins move
([0072](../decisions/0072-the-apps-serve-their-own-fonts-and-no-page-asks-another-host-for-anything.md)).
A release's SBOM is the inventory of a consumer's install of its tarballs
on the day: a runtime dependency may be newer than the suites ran, which
the release body says, and packages of types alone and the peers are not
in it
([0092](../decisions/0092-the-sbom-describes-what-a-consumer-installs-and-is-held-to-that-install.md)).
What it says of a package beyond its name, version and dependencies is
cdxgen's word
([0211](../decisions/0211-the-sbom-is-judged-in-another-job-than-the-one-that-makes-it.md)). The
examples demo is the page as `main` holds it, deployed without waiting for
that commit's CI, and what it serves was read by hand once
([0069](../decisions/0069-the-examples-page-is-served-at-formancy-ai-data-examples.md)).
It and the live demo ask to be indexed, and what a search engine reads of
a page drawn by script without running it is its title and description;
what any search engine indexed or shows of either was not read, no
sitemap lists them until formancy.ai's site does, and the live demo keeps
the host page's title. An operator's studio and host page ask to be left
out by a meta in each page and no header
([0177](../decisions/0177-the-examples-page-and-the-live-demo-ask-to-be-indexed-each-at-its-own-address-and-only-the-deploy-that-puts-it-there-says-so.md)).

**The live demo.** Accepted rather than fixed, for a demo that is not a
deployment of the product: it costs the rightsholder money while anybody
uses it, bounded only by its cap; one internet connection can take three of the ten
places, for an hour at a time
([0225](../decisions/0225-a-live-demo-server-ends-an-hour-after-it-started-in-use-or-not.md),
[0227](../decisions/0227-one-internet-connection-holds-three-of-the-live-demos-places-known-by-a-mark-and-not-by-its-address.md)),
so that somebody with several can still take them all, and the fourth person of an
office cannot sign in;
every change goes when a visitor's container sleeps, at the end of that hour or
when a deploy changes the image; it shows PostgreSQL alone; Cloudflare runs its code on formancy.ai's
zone and holds what a visitor types until their container stops; the
cookie is the container's credential; with observability off a failed start
leaves no kept log, only a line in the Worker's live log for whoever tails
it then
([0086](../decisions/0086-a-failed-start-of-the-live-demo-says-why-in-the-workers-live-log.md));
a sign-in without `Sec-Fetch-Site` is refused
([0260](../decisions/0260-a-live-demo-sign-in-without-sec-fetch-site-is-refused.md));
and its lookup
deadline is four times the product's default, for a quarter of a CPU. In German its
sample data stays as it is, the Worker answers a request that says no language in
English, and a German word that is wrong is found by a reader alone
([0244](../decisions/0244-the-live-demo-is-in-german-too-its-forms-by-their-presentation-and-its-people-from-the-grants.md)).
The demo's count of who holds a place is its own and not Cloudflare's, so that
after a deploy it says for a few minutes that places are held whose servers are
gone
([0221](../decisions/0221-the-live-demo-counts-its-places-says-when-none-is-free-and-keeps-an-idle-server-five-minutes.md)).
What no gate reaches: the Durable Objects' code on Cloudflare, what the cap
answers, how long a container outlives its visitor, a start's time there,
and the page in Firefox and WebKit
([0070](../decisions/0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md)).

## 11.3 Filed defects, and what is not done yet

Filed in `docs/images/README.md`, because a picture is the product as it
is: fields read-only on update are drawn editable on a loaded record on the
host page, which the server refuses on save and which the runtime plane
gives the page no way to know; a restore's help line already names the
version after the one it made; a moved key's two column names are told
apart by a space set in proportional type; the studio's preview loses a
field's required marker where the renderer cannot fill its options, which
is upstream's renderer and themes; a starting value's note and its button
spell the column's apostrophe two ways, straight and curly; a form that
grants no write still draws Save under its disabled fields; and a disabled
field with a limit still counts the characters left, which is upstream's
`countSentence` and `CharacterCount`. Accepted for the README's *How it
works*: its pictures are drawn at 0.7 of the size they were taken at,
which was read at that scale but not at GitHub's width, which nothing
measures; a reader opens one whole. Its Publish step pictures a
publish, not 0065's review, which the studio's pictures plane does not run
([0168](../decisions/0168-the-readme-pictures-the-workspace-a-buyer-meets-and-each-step-of-how-it-works.md)).
Accepted for the guide's pages: three features they describe are said in
words and not pictured -- a form shown as a tree, which would need a grant
the pictures' account lacks; a state's moves, a select's options, which a
picture draws closed; and the studio's Browse, which would need a
database, a browse role and Docker in the studio's walk
([0169](../decisions/0169-the-guides-pages-picture-drill-down-a-persons-own-view-columns-and-a-starting-value-and-the-camera-waits-two-frames-between-shots.md)).
Accepted for the README's sketch of the architecture: it is drawn by hand,
so its arrows and layout are true only while review keeps them so -- its
guard holds the names it writes, its colours and its alt, not where an
arrow goes -- and it is a third drawing of the architecture beside the
building blocks' and the context's, which nothing compares; in a column
narrower than its 600 CSS px it is scaled down, to two thirds at 400
([0172](../decisions/0172-the-readme-is-a-short-pitch-page-and-how-it-works-opens-with-a-sketch-drawn-by-hand.md)).
Accepted for who the module is for: the README's *Who it is for* and the
product page on formancy.ai say it in two repositories, and nothing
compares them, so a job the module stops doing is taken out of both by
hand; and the hero's caption calls its rows sample data, leaving which of
them the capture script invented to `docs/images/README.md`
([0194](../decisions/0194-the-readme-says-who-the-module-is-for-and-where-a-production-licence-is-asked-for-before-how-it-works.md)).

[The status page](../guide/status.md) names what is not there yet, and the
README's *What it does not do yet* most of it: figures for a page of
records, a file of them, the menu of forms and a delete; a host page on
another origin run in a browser; a run through a real Cloudflare tunnel;
anything that reads what Cloudflare serves at the examples page's address
or the live demo on Cloudflare, each read by hand once; a test that logs in
as an Entra principal; and a licence a lawyer has reviewed. The README says
it shortly and the guide at length, and nothing holds the two to each
other
([0154](../decisions/0154-the-readme-speaks-to-a-buyer-first-and-the-detail-lives-in-the-guide.md)).

## 11.4 The release gates still open

`docs/release/gates.json` names each of the delivery plan's release gates
by number with its evidence, or the reason it has none, and every report
prints it ([0035](../decisions/0035-a-release-report-is-derived-from-the-run-that-gated-it.md)).
These have none:

- **Gate 8, an AI proposal workflow.** None is built; nothing exists to test.
- **Gate 10, legal review.** It needs people: a legal review of
  `LICENSE.md`, the dependency inventory and customer terms. The licence is
  in force without one, by decision, and says so at its top
  ([0048](../decisions/0048-the-licence-is-in-force-before-a-lawyer-has-read-it.md),
  [0054](../decisions/0054-version-1-1-names-the-address-for-a-redistribution-agreement-too.md)):
  where the free rights end and Production Use begins, what Redistribution
  covers and termination rest on terms no lawyer has read, which court the
  licence names is an open question, and no price is published.
  `scripts/licence-status.test.mjs` fails if the gate is given evidence
  while the licence says no lawyer has reviewed it.
- **Gate 12, design partners.** No design-partner acceptance has been run.

Gate 11 is stated by `docs/performance.md`, a document, and is shown as
stated, never as passed in a run.

## 11.5 Accepted architectural risks

Not debt: consequences of decisions made with the downside understood.

**Two adapters written by hand, forever.** Each engine's operations are its
own record, [0016](../decisions/0016-postgres-operations.md) and
[0017](../decisions/0017-sqlserver-operations.md), and `CLAUDE.md` prefers
that duplication to an abstraction over both: every operation is
implemented twice. The business model is written in two dialects
([0005](../decisions/0005-one-fixture-written-twice.md)), and every change
to it is made in both. Paid down by the shared cases, which make a
divergence a failed run rather than a discovery.

**Real databases in every run.** The cost of
[0003](../decisions/0003-real-databases-in-every-test-run.md): a cold run
takes minutes, a developer without Docker cannot run the adapter suites,
and a fast database-free suite is foreclosed.

**A paid module on upstream's releases.** The cost of 0001 and 0002: nothing
here may patch formancy, so a generic improvement the module needs waits
for upstream's contribution rules and its next release.

**Forms on spec 5, and on spec 7 where a lookup is narrowed by its
record.** The cost of
[0118](../decisions/0118-generated-forms-move-to-spec-5-for-help-text-from-column-comments.md),
bought for a field's help text from
its column's comment: a host whose renderer is older than `@formancy/*`
0.8.0 refuses every form published since, and a deployment rolled back
before 0118 refuses them too until an earlier version is restored. A
renderer that does not read spec 5's `default` refuses a form that carries
one, which every form over a column with a constant default does from
[0149](../decisions/0149-a-new-record-starts-with-its-columns-constant-default.md) on.
And `@formancy/data-client`'s types are those of the `@formancy/spec` it
pins exactly (0002), whose `specVersion` admits `"6"` from 0.14.0 on,
though every generated form says `"5"`: a TypeScript host whose renderer
is at 0.8.0 to 0.13.0, which draws every such form, fails to compile with
TS2322 on `specVersion` at `createFormEngine` until it casts the published
form to its own `FormSchema` or moves its renderer, measured against
`@formancy/core` 0.13.0 with TypeScript 6.0.3 and `skipLibCheck` off on
2026-11-27. From 0.15.0 on it admits `"7"` too, and a form that narrows
a lookup by its record says it ([0193](../decisions/0193-a-form-that-narrows-a-lookup-is-generated-in-spec-7-and-the-host-page-forwards-its-answers.md)): a renderer older than
0.15.0 refuses that form outright, and still draws every other, which
stays on spec 5, as does every action's dialog.

**Published configuration is files.** The cost of 0013 and 0062, bought
for no lock, no daemon and no second database: one instance, and a version
moves between deployments as a file whose keeping is the team's to secure.

**The audit trail is not evidence.** The cost of
[0023](../decisions/0023-the-audit-trail-is-operational-not-evidence.md)
and 0033: an event is written after the database or the store commits, by
another system, so a crash between the two loses it, and nothing stops a
privileged operator editing the log.

**A file of records read a page at a time, not in one snapshot.** The cost of
[0079](../decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md), bought to keep every statement a guarded list page (0015) and
no transaction across pages, which would hold a connection and VACUUM's
horizon on PostgreSQL, and needs a database setting or blocks writers on
SQL Server. Since
[0108](../decisions/0108-a-forms-list-pages-after-the-last-row-it-showed-found-again-by-its-key.md)
each page continues after the last row of the one before, so a page in key
order reads from that row and a row inserted or deleted before it moves
nothing; a row whose sorted column moves it past that row between two
pages is shown twice, which refuses the file `moved`, or skipped unseen,
and an order no index serves still reads every admitted row for each
page.

**A record's rows saved with it, for two forms' writes alone.** The cost
of [0155](../decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md), bought so
that an order holds its lines within bounds and is stored with them or not
at all. The record's version moves on every save of its rows, so two people
saving different lines of one order at once are one saved and one `stale`;
the bound holds for the writes of the parent's form and the together
child's, not for another form over the child's table, another form's
delete that reaches it, a trigger or another application; on SQL Server a
trigger that ends the transaction can store a save in part, answered
`unknown-outcome` -- held by `packages/data-sqlserver/src/save.integration.test.ts`,
which stores two of three marks that way; a save is held to one batch
there, by a prediction of its parameters that the batch of every save the
suite plans stays within; and a record holds at most `TOGETHER_MAX_ROWS`
rows of a together child: one row less than a list's page, since a save
is planned from one page of its rows, and within `SAVE_MAX_ROWS`,
measured with one child's creates -- a save over several together
children, or a child's deletes and creates together, is not measured,
and nothing bounds its steps across children. A save's deadline bounds
each lock wait and when a step may start; on PostgreSQL each statement
too, and on SQL Server a statement slow for another reason, and a
batch's compile, are bounded only by mssql's request timeout, holding
their locks the while. The plan, both adapters' save, the generator's
and the bundle check's part, the route, the client, the host page and the
studio are built. On the host page a
together child's tab is drawn with the record's tabs, so it lists the
record's rows as the record opens rather than when first shown -- one
list more for every record of such a form a person opens, the price of a
Save that can show the tab it refuses at; a row's form in each renderer
is its own engine, each answer typed into one copied into the other, and
a field a rule computes is each form's own; Keep my line changes keeps
none of the record's own typing -- the guard asks first, and nothing
merges -- and Load the saved record after a stale save of rows drops
every row's draft with the record's once the guard has asked; a row in
the save still out cannot be removed until it is answered; and Remove is
absent at the fewest rows for a new row too, as a repeater's is, so a new
record at its fewest adds a row before it drops one. Untested there: a
refusal naming a row's field put on that field, which neither engine
answers for a check or a unique key, and the tab in Stacked and Separate
views and on a Drill down level below the record. A record whose rows are required is
never created alone, so every plain create of every form, and every
save, reads every published form from the store first, and is refused
503 when the store cannot list them -- about 2 ms a published form,
measured once, the menu's own cost; a person may create such a record
only where the menu offers them its create. A save's answer is kept for
a resend under the same 32 MiB as any write's, which holds about 4,400
saves of 49 lines on PostgreSQL's fixture and 3,400 on SQL Server's,
measured once; past that the oldest are dropped, and a resend of one is
applied again. The save's deadline is
one setting for the server, held below half of mssql's request timeout
wherever a SQL Server connection is allowed. An older server reading the
same store serves no together child -- its reading of the request leaves
`together` out, and the bundle is not in its normalised form, held by
`packages/data-server/src/generation.test.ts` -- but still creates its
parent alone.

**One verifier, two products, two installs.** The cost of
[0091](../decisions/0091-the-host-identity-verifier-is-a-package-of-its-own-which-the-server-re-exports.md),
bought so that a product verifying the server's tokens runs the server's
code without the server: the two share the code, not the release. Each
verifies under the `@formancy/data-identity` it installed, a fix reaches
the other only when it moves to that release, and nothing here can see
the other product's. Two import paths name the one verifier, and the
server's stays while anything imports it from there.

## 11.6 People and process

**One maintainer.** `GOVERNANCE.md` says plainly that Formancy Data has a
single maintainer, who is the final decision-maker on direction, releases,
licensing and roadmap and the rightsholder `LICENSE.md` names. Everything a
second person would otherwise carry in their head is meant to be in the
decision records, the register and this documentation; nothing makes that
true but the habit of writing them, and the architecture's guard holds its
names, links and paths, not its sentences
([0076](../decisions/0076-the-architecture-is-documented-as-arc42-and-every-change-updates-the-section-it-touches.md)).

**No check is mechanically required.** Every gate runs on every pull request
and fails a release, but `main` requires no status check, so what stops a
red pull request from being merged is the maintainer reading it
(`GOVERNANCE.md`; 0058 names `report` as the check to require if that ever
changes). That is repository configuration, and no file here can assert it.

**The host page's suite is the longest a pull request waits for.** Each of
its page tests mounts both renderers against the real server on both
engines, so the suite grows by minutes with a feature: 1292 s under
coverage on 2026-10-28, its job 22 minutes, when the job's limit was raised
from 25 to 40; 2331 s on 2026-11-17, its job 39 minutes, sixteen past the
next longest; and past 40 the same day with the host page's actions,
when #202 raised the limit to 60
([0162](../decisions/0162-the-host-page-runs-an-action-from-the-open-records-header-after-its-dialog-and-a-confirmation-in-place-and-reads-the-record-again.md)).
It now runs in two shards, each a job on a runner of its own
(`.github/workflows/gates.yml`;
[0164](../decisions/0164-a-suite-that-outgrows-every-other-job-runs-in-shards-and-the-report-holds-them-to-every-file-once.md)),
predicted near 21 and 18 minutes from the 2026-11-17 run's file times and
measured the same day at 23 min 30 s and 13 min 16 s in one run and
14 min 4 s and 10 min 55 s in the next: the same files, on runners of
different speed. Accepted with it: two runners pulling SQL Server's image and
starting both databases where one did; a split vitest makes by a hash of
each path, not by time, which puts both of that run's longest files in one
shard and moves when a file is added; and no coverage figure for the
suite in the release report, since each shard's counts only its own files'
lines. A third shard is the next step when one nears the limit. The
browser legs grow the same way, every journey walked in every window:
WebKit's took up to 1553 s on main by 2026-11-12 and 1753 s with 0151's
widths journey, past the thirty minutes the legs had, so their limit is
now that slowest green time tripled rather than the host's gate split
across runners.

**A host run once failed after every test passed, and nothing said
where.** On CI run 43421963967 a SQL Server connection's connect failed
after Vitest had torn its file down, as an unhandled
`ReferenceError: process is not defined` from tedious; a rerun passed.
Its cause is not known. A host file now fails when a connection it opened
outlives it, naming the test (`apps/host/src/test-connections.ts`), which
names this one if it opened before the check; one opened after, by a
request a file left being answered, it still cannot name.

**A merged branch is deleted by a repository setting** that nothing here
reads ([0036](../decisions/0036-a-merged-branch-is-deleted-by-the-merge.md)).

**What keeps a hosted reviewer out is a GitHub setting** that nothing here
reads. CodeRabbit was installed here and reviewed only when asked; on
2026-12-22 the repository was taken out of its GitHub App, and the settings
that kept it to comments went with it. Put back, it would run on its
defaults, which write into a pull request's description and offer commits to
its branch
([0195](../decisions/0195-coderabbit-reviews-a-pull-request-and-decides-nothing.md)).

**The format is remembered by commit.** `.git-blame-ignore-revs` names the
commits that formatted the code by their SHAs, so the pull request that
brings them merges with a merge commit, which the repository allows
beside a squash and a rebase and nothing makes it choose. A branch begun
before the format conflicts with it;
`node "$MAIN/scripts/prettier-merge.mjs" origin/main`, in the branch's
worktree, `$MAIN` a checkout of main at least as new as the `origin/main`
it merges with `pnpm install` run there, merges main into it with each
side formatted first. What both sides changed, and code main moved to
another file, are still the branch's to carry across by hand
([0116](../decisions/0116-every-typescript-and-javascript-file-is-linted-and-formatted-by-the-rules-the-four-repositories-share.md)).

**The 0.1.0 release notes are a summary written by hand**; why each change
before it was made is in `CHANGELOG.md`, and nothing checks that the summary
says what those entries say
([0064](../decisions/0064-the-first-releases-notes-summarise-the-development-before-it.md)).
So are 0.4.0's and every release's after it, the entries since the release
before kept under a heading of their own below each summary; and an entry
under Unreleased is held to 500 characters, not to two sentences, so a long
sentence passes and the detail is the record's to keep
([0171](../decisions/0171-every-releases-notes-are-a-summary-and-an-unreleased-entry-is-a-sentence-or-two.md)).

## 11.7 Work in progress, not on main

On 2026-10-17 nothing this documentation describes was on an open branch:
the live master-detail demo and Microsoft Entra authentication to SQL
Server, which this section named, have merged and are described where
they belong, and the decision index skips no number. Work on an open
branch is named here while it is open, and taken out when it merges.
