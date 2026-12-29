<!-- Part of Formancy Data: https://github.com/sharkysan/formancy.ai-data -->

# @formancy/data-client

The browser's side of Formancy Data's runtime plane: one function per route
for the forms a person may read, a published form's definition, records and
lookups, option sources that
every formancy renderer takes, what a write takes of a form, and a refusal's
field problems in the shape a form engine applies them
([0029](../../docs/decisions/0029-a-host-renders-a-published-form-through-one-client.md)).

Framework-neutral and fetch-based. It uses no Node API — the package's own
type check has no Node types, so a `node:` import does not compile — and runs
wherever `fetch` and `AbortSignal` exist.

**Licence.** Source-available under the Formancy Data licence in
[`LICENSE.md`](LICENSE.md), like every package in this repository; see the
licence table in the [repository README](../../README.md). It depends on the
Apache-2.0 `@formancy/spec` for types only.

## What it exports

```ts
createDataClient({ token, base?, fetch?, language?, say? }) // → { forms, form, read, list, exportRecords, create, update, supersede, delete, deleteChosen, updateChosen, save, runAction, checkLines, createLines, linesAnswer, reconcile, reconcileChosen, reconcileLines, query, resolve, saveView, removeView }
isUnknownWrite(outcome) // → whether a create, update or delete's outcome is an UnknownWrite
isUnknownAction(outcome) // → whether a run's outcome is an UnknownAction
isUnknownLines(outcome) // → whether a page of a file's lines is an UnknownLines
readLinesFile(file, map?) // → a CSV file a person chose, read and cut into pages, or why it cannot be (0183)
linesPages(headers, lines, map?) // → the lines read, cut into pages again, with a map in each
csvHeader(headers), csvRecord(headers, cells) // → the export's own CSV writing, which readLinesFile reads back (0185)
lookupSources(client, formId, form, operation | () => operation) // → { [source]: { resolve, maxRows } }
sourceNames(form)       // → every optionsSource the document names, once each, in document order
fieldProblems(refusal)  // → { [field]: [sentence, …] }, for engine.applyServerErrors
formToWrite(published, operation) // → the form with every field this write does not take disabled (0246)
answersToWrite(published, submitted, held?) // → what to send of what the form handed back: a create's, or an update's over the record as read (0246)
disableFields(form, keys), clearedSince(held, now, writes) // → the two decisions under them, for a page that asks more
recordKey(token)        // → the key a record's token names, as a list shows it: 'k1:38' → '38', 'k1:1,2' → '1, 2' (0218)
```

Every client function resolves to an `Outcome`: `{ ok: true, value }` or a
`Refusal` — `{ ok: false, status, code, message, fieldErrors? }`. It rejects
only for an abort the caller asked for, with the AbortError it raised.
`create`, `update` and `supersede` resolve to a `WriteOutcome`, which is that or an
`UnknownWrite` — see below; `delete` to a `DeleteOutcome`, the server's
`{ record, deleted: true }` or a refusal, or an `UnknownWrite`.

| Function | Route |
|---|---|
| `forms(signal?)` | `GET /v1/forms` → `{ forms: [{ id, title, group, operations, children }] }` |
| `form(formId)` | `GET /v1/forms/:id` → `{ form, operations, readable, list, deleting, copied, versions, writable, moves, opens, together, actions, bulk }` |
| `read(formId, record)` | `POST /v1/forms/:id/records/read` |
| `list(formId, query?, signal?)` | `POST /v1/forms/:id/records/list` → `{ rows, hasMore, next }` |
| `count(formId, query?, signal?)` | `POST /v1/forms/:id/records/count` → `{ count, more }`: how many records `list` pages through, exact up to `COUNT_BOUND` (0236) |
| `exportRecords(formId, query?, signal?)` | `POST /v1/forms/:id/records/export` → `{ file, name }`, a `Blob` of CSV and `<form id>.csv` |
| `create(formId, answers)` | `POST /v1/forms/:id/records/create` |
| `update(formId, { record, version, answers })` | `POST /v1/forms/:id/records/update` |
| `supersede(formId, { record, version, answers })` | `POST /v1/forms/:id/records/supersede` → the next version (0113) |
| `delete(formId, { record, version })` | `POST /v1/forms/:id/records/delete` → `{ record, deleted: true }` |
| `deleteChosen(formId, { records })` | `POST /v1/forms/:id/records/delete-chosen` → each record's outcome in the order sent, as `delete` would resolve to it, or `not-sent` (0173) |
| `updateChosen(formId, { records, answers })` | `POST /v1/forms/:id/records/update-chosen` → each record's outcome in the order sent, as `update` would resolve to it, or `not-sent` (0175) |
| `checkLines(formId, page)` | `POST /v1/forms/:id/records/check-lines` → `{ columns, lines }`: each column's field or why not, and each line's check, nothing written (0183) |
| `createLines(formId, page)` | `POST /v1/forms/:id/records/create-lines` → each line's outcome in the order sent, named by its line, as `create` would resolve to it, or `not-sent` (0183) |
| `linesAnswer(formId, unknown)` | `POST /v1/forms/:id/records/create-lines-answer` → what `createLines` would have resolved to from the answer the server kept for a page whose answer was lost, or `not-kept` (0183) |
| `save(formId, { record, rows })` | `POST /v1/forms/:id/records/save` → `{ record, rows }`, the record and each change as stored (0155) |
| `runAction(formId, name, { records, answers })` | `POST /v1/forms/:id/actions/:action/run` → `{ records }`, each record's token (0161) |
| `reconcile(formId, unknown)` | `POST /v1/forms/:id/records/read`, or nothing when there is no token |
| `reconcileChosen(formId, unknown)` | `POST /v1/forms/:id/records/read` for each record an `UnknownChosen` names, one at a time, each read as a lost delete or a lost update of it alone (0173, 0175) |
| `reconcileLines(formId, unknown, checks?)` | `…/create-lines-answer`, then `POST /v1/forms/:id/records/read` for each line it does not settle whose key the check named, one at a time (0183) |
| `query(formId, source, { operation, search, offset?, limit?, answers? }, signal?)` | `POST /v1/forms/:id/lookups/:source/query`, `answers` the form's answers a lookup narrowed by its record is narrowed by (0191, 0193) |
| `resolve(formId, source, { operation, tokens }, signal?)` | `POST /v1/forms/:id/lookups/:source/resolve` |
| `saveView(formId, { name, filter, sort })` | `POST /v1/forms/:id/views/save` → `{ own }`, the person's views (0126) |
| `removeView(formId, name)` | `POST /v1/forms/:id/views/remove` → `{ own }` |

The reply types — `FormMenu`, `FormMenuEntry`, `FormMenuChild`,
`PublishedForm`, `FormRecord`, `RecordList`, `RecordListQuery`,
`RecordExportQuery`, `ListSortTerm`, `ListFilterTerm`, `FilterCondition`,
`FilterOp`, `RangeExclusive`, `FilterOffer`, `FilterInput`, `FilterableField`, `ListColumns`, `ListView`, `OwnViews`, `StateMoves`,
`LookupResult`, `LookupRow`, `FieldError`, and the filter line's
`LineField`, `FilterLineRead`, `LineRefusal`, `LineCompletion` and
`LineOption` — and `LIST_PAGE_SIZE`, `EXPORT_MAX_BYTES`, `exportFileName`,
`fieldHeading`, `ANY_OF_MAX_VALUES`, `conditionText`, a condition as one
text, the same for two that ask the same, and `parseFilterLine`, `printFilterLine`,
`completeFilterLine` and `lineNames`, which read a grid's filter typed as a
line into its terms in the browser and write it back, and `headerCondition`
and `headerText`, a column header's box read and written the same way
without the field's name, are re-exported from
`@formancy/data-core`, where the server's handlers are checked against the
same declarations. A form's `list`
is `null` when the server would refuse this person a page, and otherwise
says which fields a page may be searched, sorted and filtered by
([0044](../../docs/decisions/0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md),
[0104](../../docs/decisions/0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md)): `filterable` is one `{ field, offered, operators, input, days }` per field a
condition may name, the operators among `equals`, `range`, `contains`,
`null` and `not-null`, and `input` what a value is typed as -- `text`,
`integer`, `decimal`, `date`, `uuid` or `boolean`, a timestamp's range
being days, or `lookup`, a record's token the lookup's own search finds
([0135](../../docs/decisions/0135-a-lookup-field-filters-by-the-record-it-refers-to.md))
-- or `null` where only `null` and `not-null` are offered, and
`days` whose clock a timestamp's days are on, `utc` for an instant and
`wall` for one in no zone, `null` for any other field; `offered` is
whether the form's Filter panel offers it, false where its administrator
left it out, though a condition on it is still answered
([0123](../../docs/decisions/0123-an-administrator-chooses-the-fields-a-forms-filter-panel-offers.md)), and a list whose field says nothing of
it is `unexpected`. A field through a lookup, `customer.name` on a column
the lookup shows, also has `related: { lookup, column }`, the lookup's key
and what its column is called, and an offer whose `related` is not both
as text is `unexpected`
([0139](../../docs/decisions/0139-a-lookups-shown-columns-filter-its-records.md)).
`views` is the
published views this person could have built from the rest
([0105](../../docs/decisions/0105-a-forms-list-offers-views-its-administrator-named.md)),
each `{ name, filter, sort }` and `default: true` on the one a grid opens
on, every term one `list` sends as it is.
A `form` reply without `list` is `unexpected`, as from a server older than
lists, and so is a list without `filterable`, as from a server older than
filters, or with an offer a panel could not draw: no operator, one or an
`input` this package's data-core does not name, an `input` that does
not fit the operators, or a `days` data-core does not name or on anything
but a date. So is a list without `views`, as from a server older than
views, or with a view a page could not send: no name, a condition with no
field or an operator data-core does not name, a direction other than `asc`
or `desc`, or a `default` other than `true`. `list` sends exactly `search`, `sort`, `parent`,
`filter`, `after`, `skip` and `limit` in a POST body, each left out the server's
default, so the search and a filter's values are in no URL. A page
answers `next`, the cursor of its last row when more follow, which the
page after it is asked for as `after` (0108); a page without one, from a
server older than that, is `unexpected`, and a page after a row that is
gone is refused `cursor-gone`: ask for it by its place, or start again at
the first page. `skip` is that place, how many rows come before the page,
up to `COUNT_BOUND` and never beside `after`
([0236](../../docs/decisions/0236-a-list-is-counted-up-to-ten-thousand-apart-from-its-pages-and-a-page-may-be-asked-for-by-its-place.md)).
`count` sends `search`, `parent` and `filter` alone and answers how many
records the pages hold; ask it once for a list whose first page has more,
and leave the page as it is where the count is refused `count-timeout`. `filter` is a
list of `{ field, op, … }`, each field once, every condition holding:
`{ op: 'equals', value }`, `{ op: 'any-of', values }` for one of several
(0206), at most `ANY_OF_MAX_VALUES` in the whole filter,
`{ op: 'range', from, to, exclusive? }` with
either bound `null`, each inclusive unless `exclusive` -- `from`, `to` or
`both` -- leaves it out (0130), `{ op: 'contains', text }`, `{ op: 'null' }` or
`{ op: 'not-null' }`, every value as the text a person typed. The server
spells it as the column holds it, and refuses a condition `filterable`
does not offer, or a value its column cannot hold, 400 `not-filterable`
in a sentence that names the field and never the value; a filter
narrows, and the policy still decides which records exist. A form's
`deleting` says what a delete also does -- whether it
cascades, clears references, or may be refused while other rows refer to
the record -- for a page to word its confirmation by, and is `null`
exactly when `operations` holds no `delete`; a reply that breaks that is
`unexpected`, as is one without `deleting` from a server older than
deletes, so a host upgrades its server first
([0050](../../docs/decisions/0050-a-record-is-deleted-one-at-a-time-by-its-token-and-the-version-its-person-read.md)).
A form's `copied` names the fields a copy of one of its records carries
into a new one -- what this person may read and give on create, less every
column of a key -- for a page to open a new record holding those answers,
as read, and send them to `create`; it is `null` exactly when `operations`
holds no `create`, and a reply that breaks that, or one from a server older
than copies, which sends none, is `unexpected`
([0107](../../docs/decisions/0107-a-record-is-duplicated-into-a-new-one-of-the-fields-the-server-names.md)).
A form's `writable` names, for `create` and for `update`, the fields that
write accepts from this person -- by the check that refuses the rest, so
never a pinned tenant -- or `null` for a write `operations` does not hold;
a page leaves a field in neither out of what it draws writable and what it
sends, and a reply that breaks that, or one from a server older than it,
is `unexpected`
([0117](../../docs/decisions/0117-a-form-names-what-each-write-accepts-and-a-host-page-sends-nothing-none-accepts.md)).
A form's `form` carries a field's `default` -- its column's constant one,
which a new record starts at -- only where this person's create takes it:
on a field `writable.create` names and, on the state field `moves` holds,
at a state one of their moves from `null` starts a record in. A page that
opens a new record over the form as served, with no answers, starts there
and sends nothing the create refuses; one that opens a record read or a
copy with its answers starts at none, and a choice it draws for a saved
record's state leaves the default out, or the engine refuses to open it
([0149](../../docs/decisions/0149-a-new-record-starts-with-its-columns-constant-default.md)).
A form's `moves` is the state field its policy holds to moves and those
this person may make, each `{ from, to }` with `from` `null` for a
create, or `null` where it holds none or the person writes neither; a
reply without it is `unexpected`
([0127](../../docs/decisions/0127-a-host-page-draws-a-state-field-as-the-moves-its-person-may-make.md)).
A form's `opens` is each lookup field this person may read with the forms
they may read its record in, `{ field, forms: [{ id, title }] }`, the
lookup's value a record token of each; a reply without it is
`unexpected`
([0140](../../docs/decisions/0140-a-form-names-the-forms-each-lookups-record-opens-in.md)).
`delete` sends exactly `record` and `version`, with a write id of its own,
and is done only on the server's `{ record, deleted: true }`, whose token
is the row the statement deleted.

`save` sends a record -- `{ create: { answers } }` or `{ update: { record,
version, answers } }` -- and `rows`, each together child's `{ form, field,
changes }`, its two keys alone, with a write id of its own, and resolves
to a `SaveOutcome`: done only on the server's `SavedRecord`, the record
read back and each change as stored in the order sent, a new row with
the `ref` the page minted for it; a refusal, a `SaveRefused`, that carries
`at`, the part of the save it is about, `parts`, every part's field
errors, and `rows`, a child's bound and what the save would leave it,
where the server says them; or an `UnknownWrite` with `operation: 'save'`,
which `reconcile` reads by the record alone, as an update where it
carries the version sent and as a create where it does not
([0155](../../docs/decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md)).
A form's `together` is the lookup its rows are saved with their record
through and its bounds, or `null`, and a menu's child carries `together`
-- its bounds and what this person may do with its rows in a save --
where it is saved with its record; a form reply without `together` is
`unexpected`.

`runAction` runs an action a form offers in `actions` over the records
its `scope` names: `records`, each `{ record, version }` at the version
its person read -- exactly one, the open record, for `record`; one to
`LIST_PAGE_SIZE` of a page, all or nothing, for `selection`
([0165](../../docs/decisions/0165-an-action-runs-over-a-selection-of-up-to-a-page-of-records-in-one-transaction-locked-in-key-order-all-or-nothing.md)) -- and `answers`, the action's dialog
by field key, its two keys alone, with a write id of its own. It resolves to an `ActionOutcome`:
done only on a token for every record it addressed -- never a version,
since the run moved it and the routine may have moved it again, so a page
reads the record again; a refusal, the server's code and sentence --
`declined` in the deployment's own words, `stale` from a read the run
or anybody moved, `unavailable` when the server's actions' pool is busy,
`action-timeout` when PostgreSQL stopped it at its deadline, nothing done
by any -- and, where the server named which records it is about,
`records`, each a token the call addressed (`ActionRefusal`); or an
`UnknownAction` -- `ok: false`, `operation: 'action'`, the
action and each record with the version sent, from the call's own
arguments -- whenever what answered was not the data server saying what
happened. Running it again from those versions is refused `stale` if the
first ran; `isUnknownAction` tells one apart, and nothing here sends it
again
([0161](../../docs/decisions/0161-the-runtime-plane-runs-an-action-once-per-write-id-under-a-deadline-and-never-queues-it.md)).
A form's `actions` is each action this person may run, its words, its
dialog or `null`, and what to read again after it; a form reply without
`actions` is `unexpected`.

`exportRecords` is the file of every record `list` would page through for
the same `search`, `sort`, `parent` and `filter`, the four keys it sends,
in a POST body
([0079](../../docs/decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md),
0104), refused `not-filterable` as `list` would be.
It resolves to a `RecordFile`, `{ file, name }`: the server's bytes as a
`Blob`, byte-order mark included, and `<form id>.csv`, taken from the form's
id and not from `content-disposition`, which a page on another origin cannot
read (0060); `exportFileName(formId)` is that name, for a page that says it
before the file arrives, as the host page's Download CSV does
([0080](../../docs/decisions/0080-a-host-downloads-the-records-its-grid-lists-and-the-browser-saves-the-servers-file.md)).
The server makes the file whole or refuses it with its own
code -- `export-too-large` past `EXPORT_MAX_BYTES`, `export-timeout`,
`export-busy`, `moved`, `unencodable` among them -- and the client adds two
of its own: a 200 that is not `text/csv` is `unexpected`, and a body that
did not arrive whole -- the connection cut, fewer bytes than the server
announced, which `fetch` refuses -- is `incomplete`, never a shorter file.
It asks for `text/csv, application/json`, an `accept` value CORS counts as
safelisted, so the preflight a cross-origin export sends anyway -- for its
`authorization` and its JSON `content-type` -- need not grant it, and the
server's allowed request headers are unchanged. An abort rejects with the
AbortError.
Saving the `Blob` is the host's: an object URL and an `<a download>`.

`readLinesFile(file, map?)` reads a CSV file a person chose -- a `File`
is a `Blob` -- in the page: the server is never sent a file, only its
lines
([0183](../../docs/decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md)).
One past `EXPORT_MAX_BYTES` is refused `too-large` by the size it says it
is, before a byte is read, so every file the export makes reads back and
none larger; its bytes are decoded as UTF-8 and nothing else, `not-utf-8`
otherwise, no code page guessed; and data-core's `readCsv` reads the text,
the export's own writing undone
([0182](../../docs/decisions/0182-a-file-of-records-reads-back-to-the-answers-it-was-made-from-and-a-map-gives-any-csv-files-columns-their-fields.md)),
`empty` or `malformed` by the line it stopped at, and `no-lines` for a
header alone. It resolves to the separator, the headers, every line read
or refused, and `pages`, each a request's whole body,
`{ headers, map?, lines: [{ line, cells }] }`: at most `LIST_PAGE_SIZE`
lines and `REQUEST_BODY_MAX_BYTES` bytes as sent, counted in UTF-8 with
the map in each. A line the reader refused, or one no request can carry,
is in `refused` with why, and never sent. `linesPages(headers, lines,
map)` cuts the same lines again once a person has given the columns their
fields. Reading a file holds its bytes, its text and its cells in the
page at once, a budget nothing here has measured in a browser.
`csvHeader(headers)` and `csvRecord(headers, cells)` are data-core's own
writing of the export, re-exported so a page writes a file of lines --
the host page's of the lines it did not create -- that the reader gives
back cell for cell, NULL apart from the empty text
([0185](../../docs/decisions/0185-the-host-page-creates-records-from-a-csv-file-after-the-person-maps-its-columns-and-sees-what-each-line-will-do.md)).

`checkLines(formId, page)` writes nothing and sends no write id: it
resolves to `{ columns, lines }`, each column written to its field or
why not, and each line `{ line, status: 200, record }` -- the token its
create would make, `null` where the database numbers its key -- or
`{ line, status, body }`, as a create of it alone would be refused.
`createLines(formId, page)` sends the page with a write id of its own,
and the server creates each line on its own in the order sent; it
resolves to each line's `{ line, outcome }`, the outcome what `create`
would resolve to for that line alone -- the record as stored, a refusal
in its words, or an `UnknownWrite` -- or `not-sent`, a line no statement
was sent for. Each sends exactly a page's keys. A refusal of the page is
nothing written, and `file-columns` carries every problem of the file's
columns in `problems` (`LinesRefused`). A page whose own answer was lost
is an `UnknownLines` -- `ok: false`, `operation: 'create-lines'`, the
page as sent and its `writeId` -- which `isUnknownLines` tells apart, and
`reconcileLines(formId, unknown, checks?)` settles without sending it
again: from the answer the server kept for that sending, asked by
`linesAnswer` with the same body and write id and read as `createLines`
would have read it, each line it knows `kept` with its outcome -- every
line, where it refused the page whole, nothing created; else -- ten
minutes on, after a restart, or on
another replica, where `not-kept` answers -- each line read by the token
the server or its check named, `present` or `absent`; else
`unverifiable`, with no request, since a key the database numbers is
found only by a person's search. A form's `bulk.create` says whether this
person may: a yes or no, and a yes only where `operations` holds
`create`. A reply without it, from a server older than 0183, is
`unexpected`, so a host upgrades its server before its client.

`forms` is the menu
([0045](../../docs/decisions/0045-the-runtime-plane-lists-the-forms-a-person-may-read-and-nothing-about-the-others.md)):
the forms the server says this person may read, each with its title, the
group it is listed under -- text, or `null` for none
([0143](../../docs/decisions/0143-a-form-is-listed-in-a-group.md)) -- the
operations its policy grants them as published, and its children -- a
child form and the lookup field its rows name this form's records by, so a
host lists one record's children with
`list(child.form, { parent: { field: child.field, record } })` -- and,
with `record: null`, the rows whose field references none: a tree's roots
(0110). The server
asks no database for it: `form(formId)` says what the database allows now,
and can still refuse a form the menu named. A child that is `one` is a
section of the record (0109): at most one of its rows references it, a page
shows that row in a form under the record, and `when`, when it is not
`null`, is the field whose answer shows it and the answer, compared as the
record holds it. An answer whose entries lack a title, operations or
children, or a child without `one`, or a section whose `when` is not a
field and a text, a number or a yes/no, is `unexpected`; so is an entry
without a group, as a server older than 0143 answers, or with one that is
neither text nor `null`: upgrade the server before the client.

`language`, a function as `token` is and asked as often, says which language
the page is in, as a language tag
([0242](../../docs/decisions/0242-a-forms-words-in-further-languages-are-part-of-its-presentation-and-a-request-says-which-it-is-answered-in.md)):
`createDataClient({ token, language: () => 'de-CH' })`. `forms`, `form` and
`exportRecords` are then answered in the form's own words in that language
where it has them, each as published where not. A page that changes its
language asks for them again. A view named in another language than the
published has the published name as `published`: keep a person's choice of
a view by that. Without `language` nothing is sent, and nothing is read of
the browser's. A server older than 0242 answers the first two as published
and refuses the file, so upgrade the server before the client.

`say`, a function from a sentence to the page's words, puts every sentence
of a refusal into the page's language as the client hands it on, the
server's and its own, on the refusal, on a field and on each record or line
of a request over many
([0243](../../docs/decisions/0243-a-refusal-is-said-in-the-pages-language-found-by-its-english-and-a-sentence-with-a-gap-says-what-it-is-made-of.md)):

```ts
createDataClient({
  token,
  say: ({ message, said }) => (said === undefined ? words[message] : fill(words[said.text], said.values)) ?? message,
})
```

A sentence is found by its English: `message`, or, where it has a gap,
`said.text`, `No form is called {id}.`, with `{ id: 'order' }` in
`said.values`. Answer a sentence you have no words for with its `message`.
`say` is not asked of a `declined` write, whose reason is your deployment's
own, worded in the database. Left out, every sentence is the server's
English. What is refused outside a client -- by `readLinesFile`,
`linesPages`, `csvRecord`, `parseFilterLine`, `headerCondition` -- carries
`said` itself, and so does a hint of `completeFilterLine` in the line's own
words: say them by the same function. A server older than 0243 sends no
`said`, and its sentences with a gap stay English.

## The rules it keeps for a host

- **The token is the host's, per request.** `token()` is called once for every
  request and its answer goes in `Authorization: Bearer …` and nowhere else —
  not a URL, not a body, not storage. A host whose session renews the token is
  never answered for the old one.
- **Same origin, or a listed one.** `base` defaults to `''`, the page's own
  origin: served from the server's origin, or through a proxy on the page's
  own ([0024](../../docs/decisions/0024-the-studio-speaks-only-the-admin-plane.md)).
  A page on another origin sets `base` to the server's, and is answered only
  when the server's operator lists the page's origin exactly in
  `FORMANCY_DATA_CORS_ORIGINS`
  ([0060](../../docs/decisions/0060-the-runtime-plane-answers-the-origins-an-operator-lists-and-the-administrators-plane-none.md));
  otherwise every call is a refused preflight, a read `unreachable` and a
  write unknown though nothing was sent, and only the server's log says why.
  Across origins the client sends only headers the server grants --
  `authorization`, `content-type` and `formancy-write-id`, and `accept`,
  which a browser sends without asking -- and asks for no credentials: a
  `fetch` the host passes must not add a header or set `credentials:
  'include'`, which the server never allows.
- **A name is one path segment.** A form id or a source name is
  `encodeURIComponent`'d into one segment under the form's routes. Empty, `.`
  and `..` cannot be one — `fetch` would resolve them to another route — and
  are refused as `invalid-name` before any request or token is made. A
  document decides which names exist, and never a URL, a header, a token, a
  tenant or an operation (formancy.ai 0077,
  [0012](../../docs/decisions/0012-a-lookup-token-is-a-reference-not-a-permission.md)).
- **A token is sent, and its key is said.** `recordKey(token)` is the key a
  record's token names, as a list shows it -- `38` for `k1:38`, `1, 2` for a
  composite key -- for a heading, a button's name or a sentence. It is read by
  data-core's own decoder, and what does not decode is returned as it is. Two
  keys may read the same, `['1, 2']` and `['1', '2']`, so a page keeps,
  compares and sends the token
  ([0218](../../docs/decisions/0218-the-host-page-calls-a-record-what-the-list-calls-it.md)).
- **Refusals are the server's, verbatim.** The client adds words only when
  the server said none: `unreachable` (status 0) when nothing answered,
  `unexpected` when what answered was not the data server's shape — a proxy's
  HTML page, a redirect, a captive portal's `200`. A refusal with a sentence
  and no code is `http-<status>`.
- **An abort stops the lookup in the database.** The signal a renderer
  passes a source, or a host passes `query` and `resolve`, aborts the
  request; the server notices its client left and stops the statement it
  started, on both engines, and the call rejects with the AbortError
  ([0061](../../docs/decisions/0061-a-lookup-statement-stops-when-its-request-is-abandoned-or-its-deadline-passes.md)).
  A search that runs past the server's deadline is refused 503
  `lookup-timeout`, whose sentence says the same search will take as long
  again, where `unavailable` invites another try; a resolve past it is
  `unavailable`, since trying again helps a read by key. A source rejects
  with either, and a renderer shows "could not be loaded". The 499 `abandoned` the server
  answers an abandoned lookup reaches nobody: it is the audit trail's.
- **A search says whether its list goes on, never how long it is**
  ([0085](../../docs/decisions/0085-a-lookup-says-when-its-list-goes-on-never-how-long-it-is.md)).
  A source answers a search with one page, `{ options, more, withheld }`:
  `more` exactly when the server read a row past the page, `withheld` the
  matching rows whose key does not fit a token, which the server counts as
  `omitted` and cannot offer
  ([0012](../../docs/decisions/0012-a-lookup-token-is-a-reference-not-a-permission.md)).
  A label request answers the rows it names, as a list. A search sends
  the answers the renderer tells its source, which a spec 7 form's
  `optionsReads` names and a lookup narrowed by its record is narrowed
  by, `{}` for a field that reads none; a label request sends none,
  since a stored value is named whatever the form holds now
  ([0193](../../docs/decisions/0193-a-form-that-narrows-a-lookup-is-generated-in-spec-7-and-the-host-page-forwards-its-answers.md)). Each source's
  `maxRows` is `DEFAULT_MAX_PAGE_SIZE`, the largest page the runtime plane
  answers a lookup, so a renderer asks for and shows exactly that page.
  What a control says of it is the renderer's own (formancy.ai 0177): in
  an open typeahead "Showing the first 50; there are more — keep typing to
  narrow.", under a plain select "Showing the first 50; there are more
  than this list can show.", how many matches cannot be chosen here only
  when the list is complete, and nothing under a closed typeahead or a
  field a rule disables. The Blueprint theme of formancy 0.6.0 to 0.15.0 draws a
  typeahead's open list over the line its sentence is on, as the other
  three reference themes' stylesheets place it too, so a sighted person
  does not read the sentence while the list is open; a screen reader hears
  it from the line's live region (measured in Chromium and Firefox on
  2026-10-18).
- **A write is known only when the data server says what happened**
  ([0031](../../docs/decisions/0031-an-answer-lost-after-a-write-is-unknown.md)).
  A record, the server's 502 `unknown-outcome`, a 4xx with a sentence, or a
  503 `unavailable`. Anything else — a rejected `fetch`, a body that cannot be
  read or is not JSON, a proxy's 502 or 504, a 500, a 2xx that is not a
  record — may have reached the database, so it is an `UnknownWrite`:
  `{ ok: false, status, code: 'unknown-outcome', message, operation, record,
  version, origin }`, `origin` being `database` (the server's 502, whose
  `record` and `version` it carries) or `transport` (the update's or the
  delete's own, or `null` for a create). `ok` is false, so a host that
  checks only `ok` fails closed. Nothing is ever sent again.
  `reconcile(formId, unknown)` reads what it addressed and says `unchanged`
  (an update's or a deletion's record still at the version sent: saving or
  deleting again with it is done at most once), `changed`, `present`,
  `absent` (the read's 404, through this person's read filter: not proof the
  row is not stored, but creating again is safe, because the key stops a
  second row; for a deletion, the record is gone, by it or another) or
  `unverifiable` (no token, and no request) — or passes on the read's own
  refusal. On a read, 0029's rules stand: a proxy's page is
  `unexpected`.
- **Every write carries a write id of its own**, in the `formancy-write-id`
  header: 128 random bits from `crypto.getRandomValues`, new for every
  `create`, `update` and `delete` call. Over HTTP/1.1, when a connection the
  browser reused closes after the server read a write and before any byte of
  an answer, Chromium and Firefox send it again on their own, below the page;
  one server process answers that copy with the first one's answer instead of
  applying it twice (0031). WebKit on Linux sends every write on a new
  connection and never sends one twice, so there the write is unknown
  ([0058](../../docs/decisions/0058-the-browser-gates-run-in-chromium-firefox-and-webkit-and-each-fact-the-browsers-disagree-on-is-named-and-held.md)). The client itself still never sends anything again.
- **Field problems are sentences.** The renderers print an error entry as
  it is, beside the field and in the error summary, as observed at 0.3.0 on
  2026-10-09, at 0.4.0 on 2026-10-10 and at 0.5.0 on 2026-10-11, and read
  in 0.6.0's code on 2026-10-18, 0.7.0's on 2026-10-22, 0.11.0's on
  2026-10-30, 0.13.0's on 2026-11-05, 0.14.0's on 2026-11-27, 0.15.0's on 2026-12-20 and 0.21.0's on 2026-12-29, where
  an entry passes through
  `errorSentence`, which words
  the engine's own codes and says any other entry as it is, so
  `fieldProblems` hands them the server's
  sentence, which never echoes a value. The code stays on the
  refusal for a program.

## In React

```tsx
import { createFormEngine } from '@formancy/core'
import { ErrorSummary, FormancyForm, FormancyProvider, OptionsSourcesProvider } from '@formancy/react'
import { answersToWrite, createDataClient, fieldProblems, formToWrite, isUnknownWrite, lookupSources } from '@formancy/data-client'

const client = createDataClient({ token: () => session.token() })
const published = await client.form('order')            // check .ok
const { form } = published.value
let held: FormRecord | undefined                       // the record as last read or saved, none for a new one
const operation = () => (held === undefined ? 'create' : 'update')
const sources = lookupSources(client, 'order', form, operation)
// What this write does not take is drawn disabled. Made again after a save, over `held.answers`.
const engine = createFormEngine({ schema: formToWrite(published.value, operation()), formId: 'order-react', capabilities })

async function save(outcome) {
  if (!outcome.ok) return                              // the engine's own errors are showing
  const answers = answersToWrite(published.value, outcome.data, held)
  const saved = held === undefined
    ? await client.create('order', answers)
    : await client.update('order', { record: held.record, version: held.version, answers })
  if (isUnknownWrite(saved)) return showUnknown(saved)  // it may have been saved: client.reconcile, never a resend
  if (!saved.ok) {
    engine.applyServerErrors(fieldProblems(saved))       // {} when the refusal concerns no field
    return show(saved.message)                           // 409 stale: keep the draft and say so
  }
  held = saved.value
}

<OptionsSourcesProvider value={sources}>
  <FormancyProvider engine={engine}>
    <ErrorSummary />
    <FormancyForm submitLabel="Save" onSubmit={save} />
  </FormancyProvider>
</OptionsSourcesProvider>
```

## In Angular

```ts
import { provideFormancy, provideFormancyOptionsSources } from '@formancy/angular'

const app = await createApplication({
  providers: [provideZonelessChangeDetection(), provideFormancy(engine), provideFormancyOptionsSources(sources)],
})
```

The same `sources` object serves every renderer: each declares its own
`OptionsSource` on purpose, and a `LookupSource` is assignable to each, which
a host's type check proves. Angular's providers are fixed once its injector
exists, so the operation is passed as a getter: a form that moves from create
to update asks under update's filter without a new application.

## In Vue

[The guide](https://github.com/sharkysan/formancy.ai-data/blob/main/docs/guide/vue.md) has a component that opens and saves a record, which the
tests run as it stands there. The sources are given with
`provide(optionsSourcesKey, sources)` of `@formancy/vue`.

## What it does not do

- **No cache and no retry.** The server asks the policy on every request
  ([0022](../../docs/decisions/0022-the-runtime-plane-asks-the-policy-every-time.md)),
  and a write whose outcome is unknown — `502 unknown-outcome`, "may have been
  saved" — is the host's to reconcile, never the client's to send again
  ([0015](../../docs/decisions/0015-a-record-operation-is-one-guarded-statement.md)).
  What the browser sends again on its own is answered by the server once per
  write id, in its process only: a copy that reaches another replica is
  applied again.
- **No total.** A search's page says that more rows match, never how
  many: the server reads one row past the page rather than counting
  (0012), and since formancy 0.6.0 a renderer refuses a page that names a
  total, as a source that failed. Until 0.6.0 a renderer's option contract
  was a list of `{ value, label }`, so a list of exactly one page looked
  complete. Past the page a typeahead narrows as the person types; a plain
  select cannot, and says so.
- **Its types are `@formancy/spec` 0.15.0's.** `PublishedForm.form` is the
  `FormSchema` of the `@formancy/spec` this package pins exactly (0002), and
  there `specVersion` may be `"6"`, which `@formancy/core` before 0.14.0
  does not declare, or `"7"`, which none before 0.15.0 does. A form this
  module generates says `"5"`, or `"7"` where a lookup is narrowed by
  another field of its record
  ([0193](../../docs/decisions/0193-a-form-that-narrows-a-lookup-is-generated-in-spec-7-and-the-host-page-forwards-its-answers.md)). A
  host whose engine is at 0.8.0 to 0.14.0 meets TS2322 on `specVersion` at
  `createFormEngine` in the React snippet above -- measured for `"6"`
  against `@formancy/core` 0.13.0 with TypeScript 6.0.3 and `skipLibCheck`
  off on 2026-11-27, and not measured again for `"7"` -- and casts the form
  to its own `@formancy/spec`'s `FormSchema`, since a spec 5 document is
  one such an engine reads, or moves to 0.15.0. A spec 7 form such an
  engine refuses at runtime, so a host that draws a form narrowing a
  lookup moves its renderer to 0.15.0 first. One older than 0.8.0 met the same when the types admitted `"5"`,
  and a form published since 0118 is spec 5 itself, which such a renderer
  refuses at runtime, so the host moves its renderer to 0.8.0 or later; a
  form published before is spec 3, which it may cast as well
  ([0118](../../docs/decisions/0118-generated-forms-move-to-spec-5-for-help-text-from-column-comments.md)). Nothing here type-checks a host on
  an older release.
- **Records are addressed by token only.** The definition does not name the
  identity columns, so a host keeps the tokens that create, read and lookups
  return, or encodes its own key with data-core's `encodeKeyToken`.
- **A file is UTF-8 and read whole in the page.** `readLinesFile` guesses
  no code page: a file a spreadsheet saved in one, or as UTF-16, is refused
  until it is saved again as CSV UTF-8. Its bytes, its text and its cells
  are held at once, up to `EXPORT_MAX_BYTES`, a budget no browser has been
  measured at; and a page of lines the server kept no answer for, whose
  keys the database numbers, is `unverifiable` until a person searches for
  its records
  ([0183](../../docs/decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md)).
- **It has no words of another language.** Error sentences are English until
  a host gives it `say`, and what may be said is found in the sources and not
  in a list this package exports
  ([0243](../../docs/decisions/0243-a-refusal-is-said-in-the-pages-language-found-by-its-english-and-a-sentence-with-a-gap-says-what-it-is-made-of.md)).
- **A source answers for every name the document carries.** A host with its
  own named lists merges maps; a name the server does not know fails closed,
  as "could not be loaded".
