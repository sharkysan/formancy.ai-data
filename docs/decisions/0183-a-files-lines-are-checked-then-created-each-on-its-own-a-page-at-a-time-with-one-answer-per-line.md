# 0183 — A file's lines are checked, then created each on its own, a page at a time, with one answer per line

- **Status:** accepted; extended by [0184](0184-a-files-column-of-labels-fills-its-lookup-where-exactly-one-option-bears-the-label.md): a page's labels are looked up before its membership check, one statement for each lookup a label column fills, under the create's lookup filter and bounded by the lookup deadline, each token found vouched for and asked no check; a label lookup that fails or passes its deadline answers 503, nothing written; extended by [0185](0185-the-host-page-creates-records-from-a-csv-file-after-the-person-maps-its-columns-and-sees-what-each-line-will-do.md): the host page sends a file's lines -- the check, then the creates, one request at a time, each page a call and a write id of its own -- and settles a lost page through `reconcileLines` and a line answered unknown through `reconcile`, so its cost that nothing on the host page sends them holds no longer; extended by [0186](0186-the-studio-grants-who-may-create-records-from-a-file-a-box-for-each-role-given-create.md): the studio's Policy step grants `bulk.create`, a box for each role given create, nothing offered where `createFit` refuses a grant and one there listed with a Remove that takes the create grant alone, so its cost that the studio offers no box for the grant, an administrator writing it by hand, holds no longer
- **Date:** 2026-12-12
- **Deciders:** Daniel Bacher
- **Verified by:** creating a form's records from a file, the server's
  half -- the policy's grant, data-core's reading of a request, the three
  routes, the loop they share with a deletion and a change of chosen
  records, the deadline, the write ids and the audit, and the studio's
  keeping of a grant written by hand -- and the client's: data-client's
  reading of a file, its pages, its three requests and its settling of a
  page whose answer was lost. The page that reads a file and the studio's
  box for the grant are later changes. Written on 2026-12-12 on a Windows
  machine with Docker, each
  test before the code it holds where the code was new, and each case
  named here watched failing with one rule taken out and the file put
  back byte for byte.
  Ran without a database:
  `packages/data-core/src/policy/validate.test.ts` -- a `bulk.create` role
  `operations.create` does not name, a grant on a form that offers no
  create and one on a together child each refused, and the grant's own
  properties held (watched failing first with the grant unread, "bulk.create
  is not something this release reads", and then with `createFit` left
  out of `bulkFitProblems`: every grant accepted).
  `packages/data-core/src/records/bulk.test.ts` -- `authorizeBulk` lets
  through `bulk.create`'s roles and no other grant's, and `bulkOffered`
  says `create` (watched failing with `bulk.delete`'s roles asked for a
  create: the clerk refused and the deleting role let through).
  `packages/data-core/src/records/lines-body.test.ts` -- `readLinesBody`
  takes one to a page of lines (watched failing with the bound taken out:
  51 lines read), each cell text or NULL (watched failing with a cell's
  type unchecked: `["a", 7]` read), one cell per header (watched failing
  with the count unchecked), no line number twice (watched failing with
  the check left out), and a map kept as sent (watched failing with the
  map dropped).
  `packages/data-server/src/routes/runtime-lines.test.ts`, over fake ports
  -- the table described once for the request (watched failing with each
  line described before its create: four describes); each lookup field of
  the page checked in one statement and no line's create asking again
  (watched failing without the vouching: a check before every insert);
  a selection of the form's own table that an earlier line of the page
  creates left to its line's create, asked just before its insert, every
  line of such a page answered as a create of it alone after the lines
  before it, and the check refusing none of them but the first line's
  (watched failing with every rejected token refused by the page's check:
  the line naming the task the line before it created refused
  `invalid-values`);
  each line answered exactly as `POST …/records/create` answers it, both
  routes asked and compared over ten lines -- created, a value no codec
  takes, a stored key, a check, a foreign key, a trigger's `declined`, a
  connection that may not insert, a move a new record may not make, a
  selection the lookup rejects and a required field left empty (watched
  failing with a rejected selection worded by the route rather than as
  the create words it); the lines after a refusal sent (watched failing
  with the loop stopping at every refusal: the last line not sent); the
  stop at the first `unknown-outcome` or `unavailable` (watched failing
  with the stop rule left out: the next line sent); the deadline (watched
  failing unread: every line sent); 403 before any statement for a person
  the grant does not name, one who may not create and any person on a
  form with no grant (watched failing with the grant unasked: the check
  answered 200); 400 for a body, a page and one more, a write id and a
  line named twice, nothing sent; 422 `file-columns` for a file whose
  columns cannot be given to the fields, a map among them (watched failing
  with the map left out of the reading: the bad map ignored); a file read
  through the map the request carries (watched failing likewise: refused
  for want of a status column); a form drift stops answered once and a
  first line refused `schema-changed` answered once (watched failing with
  the first line's rule left out: 200, the rest sent), and a first line
  refused `permission-denied` answered as that line's, the rest sent
  (watched failing with a deletion's first-record rule kept for lines:
  403 once, nothing after it sent); 503 where a lookup
  cannot vouch for the page (watched failing with a failed check passed
  over: 200); a line whose create throws answered in the server's words;
  a write id answered once and refused with another body (watched failing
  with the route outside `sendOnce`: the lines inserted again); a lost
  answer read back from this process and `not-kept` from another, nothing
  ever inserted (watched failing with `once` in place of `kept`: the
  second process created the lines), and a page refused whole read back
  as 200 with the status and body kept (watched failing with the kept
  answer sent as it was: 409); a check answering each column and
  each line and inserting nothing (watched failing with the page's lookup
  check left out); the trail's events, never a cell, a header or a line's
  number, and none of a repeat's records (watched failing with the trail
  filled on a repeat: the records named again); and `GET /v1/forms/:id`'s
  `bulk.create` (watched failing with it left out of the answer).
  `packages/data-server/src/bulk-deadline.test.ts` -- a page of lines on
  a form of `LINES_LOOKUP_FIELDS` lookup fields answering before nginx's
  60 s on the defaults (watched failing with 34 lookup fields on
  2026-12-12's defaults: 60,328 ms).
  `runtime-bulk.test.ts`, `runtime-bulk-update.test.ts`, `runtime.test.ts`,
  `runtime-transitions.test.ts`, `runtime-save.test.ts`,
  `runtime-menu.test.ts` and `admin-audit.test.ts` pass unchanged over the
  loop taken out of `runtime-bulk.ts` and the create taken out of
  `runtime-writes.ts`; `scripts/cloudflare/doors.test.mjs` and
  `scripts/live-demo.test.mjs` pass over the doors regenerated and the
  live demo's Worker forwarding the three routes.
  `packages/data-client/src/lines.test.ts`, run alone without the
  package's database setup -- a file the export wrote read back to its
  cells, the byte-order mark taken off once (watched failing with the
  decoder left to take it off too: a second mark lost); bytes that are
  not UTF-8 refused, a Windows-1252 `ü` and a UTF-16 mark (watched failing
  with the decoder not fatal: both read); a file past `EXPORT_MAX_BYTES`
  refused by its size before it is read (watched failing unchecked: the
  file was read); a header with no line under it refused (watched failing
  with it left to `readCsv`: read as a file of no pages); a line the
  reader refuses named (watched failing with it dropped unnamed); pages of
  at most `LIST_PAGE_SIZE` lines (watched failing unbounded: one page of
  120 lines) and of at most `REQUEST_BODY_MAX_BYTES` counted as the UTF-8
  they are sent as (watched failing with the JSON's length counted: pages
  past the limit), the map counted in each (watched failing without it: a
  page of 1,200,309 bytes), and a line no request carries named, never
  paged (watched failing with it paged alone); each request exactly a
  page's keys, `create-lines` with a write id new for every call (watched
  failing with one id for every call); a column's `problems` kept on a
  refusal (watched failing with them dropped); a check counted only with
  one entry per line sent, each naming its line (watched failing with the
  numbers unread: line 5's check taken for line 4's); each line read as a
  create of it alone, and a page lost an `UnknownLines` with its write id
  (watched failing with the id left out); the kept answer asked by that
  id and body (watched failing with a new id), first (watched failing
  unasked: each line read by its key), and a line it does not settle read
  by the token its check named (watched failing with the check's tokens
  unread: every line `unverifiable`); and a page the kept answer refused
  whole, 409 or 503, every line `kept` with that refusal and nothing read
  (watched failing with the kept refusal read as no answer kept: the line
  no check named `unverifiable`, the others read by their keys).
  `packages/data-client/src/transport.test.ts` -- a form's `bulk.create`
  a yes or no, and a yes only where it offers create (watched failing
  before `isBulk` read it: every malformed reply taken), and the four new
  functions among those whose every request carries only the headers the
  server grants across origins.
  `apps/studio/src/policy-bulk.test.tsx` -- a `bulk.create` written by
  hand kept through a tick and an untick of a delete box and a change set
  and cleared, and published (watched failing with `withBulkDeleteRoles`
  leaving `bulk` out where it names no delete and no change: the untick
  erased the create); no stray grant listed on an order that offers a
  create alone (watched failing with the stray rule reading such a `bulk`
  as naming no operation); and a draft's reviewer reading who may create
  records from a file (watched failing with the line left out).
  Ran on both engines, `postgres:17-alpine` and
  `mcr.microsoft.com/mssql/server:2022-latest`, one file at a time:
  `packages/data-server/src/e2e-lines.integration.test.ts` through the
  real server -- tenant 1's shipments exported, read back by `readCsv` and
  checked by tenant 2's clerk, each column said as `LINES_PARITY` says
  it; created, the first line in tenant 2 whatever the file's tenant
  column says and the second refused `check-violation` by the database;
  the same file again, the first now `unique-violation`; and a file of
  orders whose lines are created, refused `not-an-option` as decoded and
  by the page's one membership check, refused `transition-denied`,
  refused `declined` by a trigger in its words, and created after them
  all (both watched failing with the loop stopping at every refusal: the
  last line not sent). `packages/data-server/src/e2e-lost-answer.integration.test.ts`
  through its TCP hop -- the second line's answer swallowed after the
  database stored it: the first 201, the second 502 `unknown-outcome`
  with no record, the third `{ sent: false }`; read back through
  `create-lines-answer`, 200 with that status and body, with nothing
  crossing the hop, the lost line's
  marker sent once and the third's never; and a second process on the
  same database and store answering `not-kept` (watched failing with
  `once` in place of `kept`: the second process created the three lines
  again, each 201). `packages/data-server/src/lines-sized.integration.test.ts`
  on the default images -- every line of every run checked and created,
  timed, printed and a page created within the default deadline.
  `e2e-bulk.integration.test.ts`, `bulk-sized.integration.test.ts` and
  `e2e.integration.test.ts` pass again over the shared loop and the
  create taken out. `packages/data-client/src/lines.integration.test.ts`
  through the real server, the file read by `readLinesFile` -- the
  employees' file the export made checked with every column written; a
  page checked, then created, a line no codec takes and a stored key each
  refused by its line, and a later line naming as its manager the
  employee an earlier line created; the same through the lookup onto the
  employees' own table, created, and a manager no line creates refused
  by its line, the check refusing neither (watched failing with every
  token the page's check rejects refused there: the line naming the
  employee the line before it created refused by the check and by the
  create); a page's answer lost after the server
  created it, settled from the answer the server kept with nothing sent
  again (watched failing with the kept answer asked by a new write id: no
  line settled as kept), and read `present` by each line's key where no
  answer is kept; a page lost before the server, its employee read
  `absent` and its order `unverifiable` with no request; and a page as
  full as the reader cuts it answered (watched failing with the page
  bound 64 KiB past the server's: 413). `apps/host/src/plane.test.tsx`,
  on both engines and every door, fails the moment the host page sends
  one of the three routes (watched failing with `create` named among
  them).

## Context

0182 reads a file of records back into the answers each line's create
takes, in data-core, and nothing reaches a database or a person: no route,
no grant, no page. A person with a spreadsheet of a hundred orders, or the
file another installation exported, creates each one by hand.

How a file is created was decided on 2026-12-12: create only -- every
line a new record, never an update of one found by its key; each line on
its own, so a file can end half created, every line named, and all or
nothing is a later record if it is asked for; a grant naming who may,
`bulk.create: { roles }`, as `bulk.delete` names who may delete a page
together (0173); and any CSV file, its columns given their fields by the
map 0182's reading takes, the export's own headers the default. A lookup
filled from its label is a later record: a label column stays one that
writes nothing, as 0182 reads it.

A file's lines differ from a page's chosen records (0173, 0175) in two
ways that matter here. There can be thousands of them, so a request is a
page and a run of pages is the client's; and most keys are numbered by
the database, so a create whose answer was lost cannot be found again by
a read: 0031 calls it `unverifiable`, and a page of them is fifty lines
only a person's search can settle.

The word "import" names a published version moved between deployments
(0062). Here the routes, the code and the trail say "lines".

## Decision

1. **A grant.** `FormPolicy.bulk.create: { roles }`, optional, absent
   nobody's. `validatePolicy` (`policy/bulk-fit.ts`) refuses a role
   `operations.create` does not grant, a grant on a form that offers no
   create, and one on a together child, whose rows are created only in a
   save of their record (0155). It names no fields: each line is a create
   of its own under the create's own field policy, and a column the
   person may not write is said as not written (0182). `readBulk` reads
   `create`, so a server older than this record refuses a policy naming
   it. A `bulk` that names no operation still fits only a form that offers
   an update or a delete alone, 0175's rule: the studio mirrors it, and
   grants `bulk.create` in a later change.
2. **What a form says.** `PublishedForm.bulk.create`, required: true
   where `operations` holds `create` -- which a form a together child
   requires rows of never does (0155) -- and `authorizeBulk(…, 'create')`
   lets the person through (`bulkOffered`, `bulkServed`).
3. **Three routes**, each `POST`, each body
   `{ headers, map?, lines: [{ line, cells }] }` (`LinesBody`,
   `records/lines-body.ts`): the file's headers, a page of its lines --
   `line` the client's number for each, echoed in its answer and trusted
   for nothing else, `cells` one per header, text or NULL, as the reader
   made them -- and `map`, one entry per header, where the person gave the
   columns their fields; left out, `linesMap`'s default. The page sends
   cells and never answers: the one reading of a line into answers is the
   server's, through the create's own codecs.
   - `POST /v1/forms/:id/records/check-lines` writes nothing and takes no
     write id. 200 `{ columns, lines }`: each column written to its field
     or the reason it is not (0182), and each line
     `{ line, status: 200, record }` -- the token its insert would make
     where the file gives the key, `null` where the database numbers it
     -- or `{ line, status, body }`, as a create of it alone would be
     refused before any insert.
   - `POST /v1/forms/:id/records/create-lines` creates each line, with a
     write id. 200 `{ lines }`, each `{ line, sent: true, status, body }`
     -- 201 with the record as stored, or its refusal -- or
     `{ line, sent: false }`.
   - `POST /v1/forms/:id/records/create-lines-answer` takes the body and
     write id of a `create-lines` sending whose answer was lost, and
     answers what this process kept of it, `repeated`: 200
     `{ status, body }` (`LinesKept`), the status and body that sending
     was given -- each line's outcome, or the page's refusal, nothing
     created -- wrapped, so a page refused whole is never read as this
     route's own refusal; or 404 `not-kept`. It reads no form, asks no
     database and never sends the page: it asks `write-once.ts`'s `kept`
     and never `once` (6, and the alternatives below).
4. **In this order, each step answering alone** (`routes/runtime-lines.ts`):
   the body's shape, 400, before the write id (`readLinesBody`, data-core);
   the write id; the form and its connection; then, once per sending for
   a create, who may (`authorizeBulk`, which asks the create's grant too),
   403 before any statement, and a form a together child requires rows of,
   403 in a create's words, or 503 where the store cannot list the forms
   (`createdWithRows`); the columns (`linesColumns`), 422 `file-columns`
   naming every problem -- a map that cannot be read among them -- once
   for the file; the root described **once for the request**, and a form
   drift stops refused once, 409; every line's answers (`lineAnswers`) and
   plan (`plannedCreate`, the create's), a line's refusals that line's;
   then **one membership check per lookup field for the page**, every
   token of it once, under the create's lookup filter, which is the same
   for every line: a token rejected refuses the lines that named it, in a
   create's words, and every token accepted is vouched for (`vouchedAs`),
   so no line's create asks it again; a check that fails or passes the
   lookup deadline answers the request 503, nothing written. But a token
   rejected on a lookup onto the form's own table -- an employee's
   manager -- on a line after one that is sent may name the row an
   earlier line of the page creates, which the check, run before any
   line, cannot see: that line is left to its own create, its rejected
   tokens unvouched, so `createOne` asks them just before its insert,
   every field at once, as a create of it alone after the lines before it
   would be. `check-lines` answers there, such a line as one it cannot
   refuse.
5. **Each line a create of its own.** `create-lines` goes on with each
   line not refused, in the order sent, through **the one loop every
   request over many records runs** (`eachAlone`, `routes/each-alone.ts`,
   0173's loop taken out of `runtime-bulk.ts` and given lines): the
   deadline before each line; then `createOne`, the body of
   `POST …/records/create` taken out of `runtime-writes.ts` into a
   function both routes call, with the request's description and vouched
   checks handed in, so its one statement is the insert, which carries the
   description's definition and is refused `schema-changed` when the table
   no longer has it (0041). A line's outcome is that create's status and
   body. A refusal and the request goes on; a lost answer, a database out
   of reach or a create that throws, and it stops, every line after it
   `{ sent: false }`; a first line refused for what the form is -- drift,
   a configuration the server cannot apply, the table changed -- is the
   request's answer, once. Not `permission-denied`, which 0173 counts
   among them for a chosen record: on a create it is as often row
   security refusing the row the line's own values would store -- a
   PostgreSQL policy's WITH CHECK, a SQL Server block predicate -- as a
   connection that may not insert, whose revoked grant the request's one
   description finds as drift before any line; so it is that line's, and
   the lines after it are sent, as each alone would be (`aboutTheForm`).
   A line refused before anything was sent is answered with its refusal
   wherever the loop stops.
6. **A write id and a lost answer.** `create-lines` is sent once per write
   id, operation `create-lines` in `write-once.ts`, its answer each line's
   create answer -- the record as stored among them -- kept ten minutes
   in the process that answered it, as every write's (0031).
   `create-lines-answer` exists because a create whose key the database
   numbers cannot be found by a read: the kept answer is the only thing
   that can say what became of each line of a page whose answer was lost.
7. **The deadline.** `FORMANCY_DATA_BULK_DEADLINE_MS`, 14 s unset, covers
   `create-lines` too: counted from the sending's start, checked before
   each line and never during one. The description and the page's checks
   run before the first line without reading it, each bounded on its own
   -- mssql's 15 s, the lookup deadline -- so a page answers within the
   later of the deadline and those, and one insert more.
   `bulk-deadline.test.ts` holds that below nginx's default 60 s for a
   form of up to `LINES_LOOKUP_FIELDS` lookup fields, a bound chosen below
   what the defaults leave room for rather than measured, and fails when
   a default moves past it. `check-lines` has no deadline of its own: its
   statements are the description and the checks, each bounded already.
8. **The body limit** moves to data-core as `REQUEST_BODY_MAX_BYTES`,
   1 MiB, beside `EXPORT_MAX_BYTES`, so the client that cuts a file into
   pages and the server that refuses a body past it compile against one
   number. A budget, the server's guard against buffering, not a
   measurement.
9. **The audit.** `check-lines` is one event, `rows` the lines it carried,
   nothing of a record. `create-lines` is one event: `rows` the lines,
   `records` each record created by its keyed hash in the order of its
   lines, `outcomes` each line's code in the order sent -- `done`, the
   code its create was refused with, `unknown-outcome`, `not-sent` --
   `null` where the request was answered as a whole or answered again
   (0031), and `moved` null, a move being one line's. `create-lines-answer`
   is one event, `rows` the lines, `repeated` where an answer was kept and
   `not-kept` where none was. Never a cell, a header or a line's number:
   a cell is a value (0023), and a line's number says where in the file a
   value sat. A declined line is said in the log by its code once, as a
   declined create is (0156).
10. **The doors.** `deploy/cloudflare/doors.json` is regenerated: the
    runtime door forwards the three routes and the administrator's door
    holds them behind Access, as every runtime route (0037). The live
    demo's Worker forwards them (`apps/live-demo/src/worker/routes.ts`);
    its forms grant no `bulk.create`, so its visitors are refused them.
    `apps/host/src/plane.test.tsx` names the three as routes the host
    page does not send yet, on every door, failing the moment it does.
11. **The client.** `@formancy/data-client`'s `lines.ts` is the browser's
    half. `readLinesFile` refuses a file past `EXPORT_MAX_BYTES` by the
    size it says it is, before reading it, so every file the export makes
    reads back and none larger; decodes it as UTF-8 alone, guessing no
    code page; reads it with data-core's `readCsv` (0182); and cuts its
    lines into pages with `linesPages`: each at most `LIST_PAGE_SIZE`
    lines and a body of at most `REQUEST_BODY_MAX_BYTES` as sent, counted
    in UTF-8 with the map in each, a line the reader refused or no request
    can carry named and never sent. `checkLines`, `createLines` and
    `linesAnswer` send exactly a page's keys over the client's transport,
    `createLines` with a write id of its own. Each line of an answer is
    read as a create of it alone (`writeOutcome`, 0031), named by its
    line, and the page as every write is: refused, nothing written, a
    column's `problems` kept; or lost, an `UnknownLines` naming the page
    as sent and its write id. `linesAnswer` reads the status and body the
    server kept by `createLines`' own rules, as the lost answer would have
    been read. `reconcileLines` settles a lost page in this
    order, sending nothing again: the answer the server kept, asked by
    the same body and write id -- a page it refused whole settling every
    line as `kept` with that refusal; then each line it does not settle read
    as a lost create of it alone (`reconcile`), by the token the server
    or its check named; then `unverifiable`, unasked. `isBulk` reads
    `bulk.create` strictly, as 0173 read `delete`.

## Consequences

- **A file can be created from a client of the deployment's own.** Every
  value a line writes is the value its cell holds through the create's
  own codecs, on both engines, under the create's own policy, membership
  checks, moves, stamps and triggers; each line is answered exactly as a
  create of it alone, sent after the lines before it, would be.
- **What it costs.** A file can end half created, by design: each line
  is its own transaction, so a refused or unsent line leaves the others
  created, each named in the answer, and nothing is undone. A file sent
  twice creates its records twice where no unique constraint of the table
  refuses them, as 0182 says of a file read twice. A check is advice: it
  sees the policy, the codecs, the moves and the lookups, never a trigger,
  a unique key or a check constraint, which refuse a line only when it is
  created; it refuses no selection of the form's own table on a line
  after one it would send, since an earlier line may create that row, so
  a line it passes can still be refused when it is created; and a check
  of a page made before the pages ahead of it are created refuses a
  selection of a row one of them creates. A selection is checked once
  for the page, before the first line, but one left to its line's own
  create: a lookup row deleted between the check and a later line's insert
  is refused by the foreign key, where the table has one, rather than by
  the check. The description is read once for the page: a table changed
  while a page is sent refuses the lines after the change
  `schema-changed`, and the first line's refusal is the request's. A
  connection whose grant to insert is revoked after that description is
  refused line by line, `permission-denied` being a line's (5). The
  description and the checks run before the first line and do not read
  the deadline, so a form with more lookup fields than the defaults leave
  room for could have a page's answer cut by nginx's 60 s when every
  check runs to its deadline on SQL Server; on PostgreSQL nothing bounds
  a line's wait for a lock, as for a create alone. A lost answer is read back only from the
  process that answered, for ten minutes, while its cache keeps it: a
  restart, another replica behind a balancer, or a long run of pages
  that filled the 32 MiB cap answers `not-kept`, and a line whose key the
  database numbers is then `unverifiable` -- only a search settles it. A
  page answered `create-lines-answer` is answered as it was: a line
  answered 201 then may have been deleted since. A run of a file is a
  run of requests: one a page, under the server's 600 requests a minute
  per client address, which a page answering in under 100 ms could reach.
  The grant is not a security boundary: whoever may create can send a
  create per line from a script with the token the host gave their
  browser, as 0079 said of reads and 0173 of deletes. A label column
  writes nothing (0182). A server older than this record refuses a policy
  naming `bulk.create`. Behind Cloudflare the runtime door forwards the
  three routes only once tunnel-config has run again. Nothing on the host
  page sends them yet, so only a host's own code does, through
  data-client's functions or a client of its own; and the studio offers
  no box for the grant, so an administrator writes it by hand, the studio
  keeping it through every edit of the other grants and showing it to a
  draft's reviewer. The client reads a file whole in the page, up to
  `EXPORT_MAX_BYTES`, holding its bytes, its text and its cells at once,
  a budget nothing here has measured in a browser; it reads UTF-8 alone,
  so a file a spreadsheet saved in a code page or as UTF-16 is refused
  and saved again as CSV UTF-8; and a line whose cells pass the body
  limit alone is never sent. This release's client reads a form without
  `bulk.create` as `unexpected`, so a host upgrades its server before
  its client.
- **What it measured.** `lines-sized.integration.test.ts` prints one line
  per engine starting `lines-sized` in CI. Its first run was local, on a
  Windows laptop under Docker Desktop with other work running, on
  2026-12-12, and is for comparison only: a page of 50 lines checked in
  at most 45 ms on PostgreSQL and 100 ms on SQL Server, and created in at
  most 1,060 ms and 3,359 ms, 20 runs each; its answer, what write-once.ts
  keeps of a page created, was 14,343 bytes and 16,293 bytes. 0173's first
  CI run deleted 50 records in at most 1,088 ms and 296 ms.
- **0022, narrowed.** A line's column the person may not write is said as
  not written in the check and the create writes none of it, where a
  create alone refuses the answer as over-posting; the reading is 0182's,
  and the server now applies it.
- **What it forecloses.** A page is still one transaction per line, so
  all or nothing is a new port method on both engines when it is asked
  for, not a change to this loop; and a lookup by its label is a change to
  the reading and the lookup port, not to these routes' shapes.

## Alternatives considered

- **All or nothing: a page, or a file, in one transaction.** Not chosen
  on 2026-12-12. It needs a port method on both engines, a bound on what
  one transaction holds that has not been measured, and on SQL Server a
  batch whose first error dooms the transaction, so only the first
  refusal could be named. A later record, if asked for.
- **The client sends answers rather than cells.** One reading of a file
  less on the server, and a client of the deployment's own could send
  answers the reading would not make; the cells are what the file holds.
- **Each line described and checked as a create alone is.** Fifty
  descriptions and up to fifty checks per lookup field a page, where one
  of each answers the same questions: each insert still carries the
  definition it was decided over, and a line whose selection changed
  between the check and its insert is refused by the database's foreign
  key.
- **`create-lines-answer` left out**, a page whose answer was lost read
  back line by line where the file gives the key, and otherwise said as
  `unverifiable`. Chosen against, because a key the database numbers is
  the common case for a file: every line of such a page would need a
  person's search. The route costs a door's line, the live demo Worker's
  and one more meaning of a kept answer -- for a resend, and now for a
  read of what was answered -- and holds only in the process that
  answered. Its reading is `kept`, never `once`: a sending this process
  never kept must not be performed by the route that asks after it.
- **The kept answer sent as it was**, a page refused whole a 409 or a
  503 to `create-lines-answer` too. One shape fewer, and a client could
  not tell that page, nothing created, from the route's own refusal of
  the question: it would read each line again, and every line whose key
  the database numbers would be `unverifiable`, where the kept answer
  says none was created. Telling them apart by the refusal's code would
  hold only while no code means both.
- **Each selection of the form's own table checked before every line's
  insert**, or the whole page's checked again after each line that
  creates. One statement per line and lookup field onto the form's own
  table, where only a token the page's check rejected can have changed:
  a row a line creates is only ever added, so a token accepted stays
  accepted but for a delete meanwhile, which the foreign key refuses.
- **The server reads the file**, a `text/csv` body. It would buffer a
  file past the 1 MiB body limit, and the page reads the file anyway to
  show it and to cut it; the reading that must be trusted, a line's cells
  into a create's answers, is the server's either way.
- **Pages cut by a count alone**, or by an estimate under the limit. A
  page of wide lines would pass the limit and be refused 413 whole, or a
  page of narrow ones would be cut short for nothing; the client counts
  each page as the bytes it sends.
- **A deadline of its own for a file's lines.** One more setting for the
  same proxy and the same shape of request: a page of single writes.
- **A cap on the lines of a file.** Lines bound time, but the time is the
  person's, a page at a time; a cap would bound neither the server's
  memory, which a page bounds, nor what a person may need, as 0079 said
  of a file's rows.
- **The `{}` rule widened to a form that offers a create alone.** The
  studio mirrors 0175's rule and the grant it offers; widening it here
  would make the studio's refusal of `bulk: {}` on such a form untrue
  until the studio grants `bulk.create`.
