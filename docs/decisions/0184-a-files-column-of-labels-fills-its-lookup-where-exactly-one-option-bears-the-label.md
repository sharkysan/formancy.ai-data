# 0184 — A file's column of labels fills its lookup where exactly one option bears the label

- **Status:** accepted; extended by [0185](0185-the-host-page-creates-records-from-a-csv-file-after-the-person-maps-its-columns-and-sees-what-each-line-will-do.md): the host page offers a lookup's label and its key as two choices for a file's column; extended by [0189](0189-a-lookup-offers-a-person-only-the-rows-its-condition-admits-and-a-value-already-chosen-stays-and-shows-its-label.md): a file's labels are looked up under the lookup's condition too, as a create's selection is checked
- **Date:** 2026-12-12
- **Deciders:** Daniel Bacher
- **Verified by:** written on 2026-12-12 on a Windows machine with
  Docker, each test before the code it holds, and each case named here
  watched failing with one rule taken out and the file put back byte for
  byte.
  Ran without a database:
  `packages/data-core/src/lookup/labels.test.ts` -- a cell compared code
  point for code point with the label a page of options shows, case,
  accents and runs of spaces included; a cell no label can be, empty, a
  space at an end or a tab, never asked; a value holding the separator, a
  NULL or blank value skipped, and a firm with nothing shown labelled by
  its key; one option `one`, two `several` and a row no token can hold
  counted as none; every label `too-many` once the statement read past
  its bound; `LABEL_IGNORED` holding every code point JavaScript's `\s`
  and `\p{Cc}` match, from U+0000 to U+10FFFF, and the separator's dot
  (watched failing with the C1 controls and U+3000 left out: U+0080 named
  first; and with the dot left out: four cases); a row's display or key
  skeleton among its label's skeletons for values holding every one of
  them; the skeletons of a page's labels, `—` read as itself and as
  nothing, and none past the engine's budget (watched failing with the
  budget unread); and nothing narrowing for a boolean shown (watched
  failing with every display kind narrowed).
  `packages/data-core/src/records/lines-labels.test.ts` and
  `lines.test.ts` -- a label column written where no key column fills its
  lookup and said as not written, reason `label`, beside one (watched
  failing with every label column left unwritten, 0182's rule); a page's
  labels gathered once each, NULL left out (watched failing with NULL
  gathered); a line's label answered as the token it names (watched
  failing with the label handed on as the token); a label naming none
  refused `not-an-option` in the form's words, several `several-options`
  and too many `too-many-options`, each naming the key's column (watched
  failing with every miss said as `not-an-option`); and the label's
  error in the place of the `required` its absence made, the plan's other
  errors kept, in the bindings' order (watched failing with the label's
  errors placed first, and again with the plan's dropped).
  `packages/data-fixtures/src/cases.test.ts` -- `LABEL_PARITY` a family
  of shared cases, every case named once.
  `packages/data-server/src/routes/runtime-lines.test.ts`, over fake
  ports -- a page's labels asked once for the field, and no membership
  check asking again for a token a label found (watched failing without
  the vouching: a check before the first insert); a label naming no
  assignee, another tenant's or two refused on its line in a create's
  words, the rest created, and `check-lines` saying the same (watched
  failing with the filters left out of the lookup: another tenant's
  assignee found and that line checked 200); a key column read and its
  label beside it never asked (watched failing with the key's rule taken
  out of `linesColumns`: the labels asked, and the key never checked);
  a lookup that throws or passes its deadline answered 503, nothing
  written, the log naming the field and never a label (watched failing
  with a failure read as no label found: 200, every line refused 422);
  and a lookup the policy cannot scope for a create, its filter naming
  an attribute the token lacks, refusing the request once, 403, the line
  that leaves it empty among them, nothing asked (watched failing with
  the refusal read as no label found: 200, the label's line 422 and the
  empty one created).
  Ran on both engines, `postgres:17-alpine` and
  `mcr.microsoft.com/mssql/server:2022-latest`, one file at a time:
  `packages/data-postgres/src/lookups-labels.integration.test.ts` and
  `packages/data-sqlserver/src/lookups-labels.integration.test.ts` -- the
  shared `LABEL_PARITY` cases, each declared with `covers()`, over a firm
  table whose name column's collation holds `Müller AG`, `Muller AG` and
  `MÜLLER AG` one -- ICU's `und-u-ks-level1`, nondeterministic, on
  PostgreSQL and `Latin1_General_100_CI_AI` on SQL Server, the suite
  first asserting that it does -- each found as itself alone; whitespace,
  a tab and an ideographic space inside a value; the separator inside a
  value; a missing value and a firm labelled by its key; another
  tenant's firm none; and the bound, counted against the rows the
  skeletons read (watched failing on PostgreSQL with the rarer
  characters' branch left out: the tab and the wide space none; and with
  `"C"` left out: "nondeterministic collations are not supported for
  regular expressions"; on SQL Server with the binary collation left
  out: every case; with a shorter set of characters to translate, and
  with the quick branch always taken: the tab, the wide space and the
  NUL none); on SQL Server a page of as many skeletons as it binds
  answered, and one more answered by reading the rows under the filters
  (watched failing with the budget one too generous: 8003, too many
  parameters), and the same pages answered in one statement on
  PostgreSQL, far inside its limit; an empty page asking nothing; a signal already aborted
  refused before any statement; and on SQL Server alone a name holding
  U+0000 found by the label a space makes of it. A statement under way
  is stopped by its signal through the path a search's is, `runLookup`
  and `runUntil`, which 0061's suite holds for a search; nothing here
  holds it for this statement.
  On PostgreSQL alone, in the same file: a date outside years 1 to 9999
  found by its label, era and all (watched failing with the date among
  the kinds whose values are only run together: 44 BC and 10000 AD
  none); beside a text key and a text shown, a page of as many skeletons
  as postgres.js sends answered in one statement of `PARAMETER_LIMIT`
  parameters, one more by reading the rows under the filters, and one
  parameter past the limit refused by the driver (watched failing with
  the limit at 65,535: `MAX_PARAMETERS_EXCEEDED`); the labels answered
  alike over a `~` planted in `public`, whether the search path names
  pg_catalog first or last (watched failing with the operator
  unqualified: with pg_catalog last, the tab's and the wide space's
  firms none); and in a LATIN1 and a SQL_ASCII database, each made for
  the test, each name found as itself, and a label holding an emoji none
  (watched failing with every database narrowed: LATIN1's statement
  refused, 22P05, and SQL_ASCII's two names none).
  `packages/data-server/src/e2e-lines.integration.test.ts` through the
  real server -- a file of orders naming each customer by its label
  alone created on both engines, a label of another tenant's customer
  and one in capitals refused `not-an-option`, and one two customers
  share `several-options` (watched failing with every label column left
  unwritten: the file refused `file-columns` for want of a customer).

## Context

0182 reads a file's column back into the answers a create takes, and a
lookup's label column writes nothing there: a file that names a
customer by name rather than by `k1:1,1001` leaves the lookup unwritten,
and refuses the whole file where the lookup is required. 0183 sends a
file's lines, a page at a time. A file a person types names a customer
as a person does, by the label the lookup shows them.

What the owner asked for on 2026-12-12: a lookup column holding labels
is filled where exactly one option bears that label exactly, under the
person's create filter, and refused line by line where none or several
do. A lookup's key column, where the file has one, still wins.

A label is not a column. `formatLabel` makes it from the display
values -- each cleaned, `\p{Cc}` to a space and a run of `\s` to one
space, trimmed, NULL and blank ones skipped, joined by ` · ` -- or from
the key where nothing is shown. Neither engine cleans text as JavaScript's
`\s` and `\p{Cc}` do, and both compare text under the column's collation,
which may hold `Müller` and `MULLER` one. So no statement can ask "whose
label is this" and be right on both engines.

## Decision

1. **What a label column does.** `linesColumns` writes a column held as
   `label` where no column of the file holds the same lookup's key;
   beside one it is said as not written, reason `label`, as before.
   `label-without-key` is no longer a reason a column is not written.
2. **Exactly, by data-core.** A cell names the options whose
   `formatLabel` label equals it code point for code point -- no folding
   of case, accents or width, no trimming of the cell. A cell no label
   could be (empty, an end space, a run of spaces, a control) names
   nothing and is never asked. The database only narrows: it reads a
   superset of the rows that could bear a label, and data-core's
   `labelMatches` decides with `labelOf`, the label a page of options
   shows, so what a person was offered and what their label names cannot
   disagree.
3. **How the database narrows.** `labelQuery` gives a label's
   *skeleton*: the label with every character of `LABEL_IGNORED` taken
   out -- every code point `formatLabel` replaces, collapses or trims, and
   the separator's dot. Cleaning changes no character outside that set,
   so a row bearing a label has, as its display values run together or
   as its key's values run together, each as its canonical text, NULL as
   nothing, the label's skeleton. Each adapter's one statement reads the
   rows under the filters, keys present, whose display skeleton or key
   skeleton is one asked, compared in code points: PostgreSQL under
   `collate "C"`, SQL Server under `Latin1_General_100_BIN2`. Nothing
   narrows -- the statement reads the rows under the filters -- where a
   display column is a boolean, a float, a time or a timestamp, whose
   label is not its canonical text, where a page's skeletons are more
   than the engine may bind beside the filters (`PARAMETER_LIMIT`: on
   PostgreSQL 65,533, the most postgres.js sends, and on SQL Server
   2,098), or on a PostgreSQL database whose encoding is not UTF8.
4. **One statement per field per page.** `LookupAdapter.byLabel(config,
   labels, filters, signal)` answers each distinct label once, `one`
   with its token, `none`, `several` or `too-many`. The statement reads at
   most a page of options for each label asked, `maxPageSize` each, and
   one row more: past that, every label it asked is `too-many`, since a
   row it did not read could bear any of them. The server's
   `pageLabelled` (`routes/lines-labels.ts`) asks it once per lookup field
   a label column fills, after the drift check and before any line is
   planned, under `selectionScope(…, 'create', field)` -- the filters a
   create's membership check of that field is asked under, the tenant's
   among them -- with the lookup deadline's signal (0061) alone: a file's
   lines are a write, which goes on after its client leaves (0031), so
   abandonment stops nothing, as for a write's membership check.
5. **What a line is answered.** One option: its token is the line's
   answer, vouched for as a membership check would vouch for it, and no
   check asks again. None, another tenant's included: `not-an-option`, in
   the form's words. Several: `several-options`, "More than one option is
   labelled so: a “Customer (key)” column says which one is meant."
   `too-many`: `too-many-options`, likewise naming the key's column. Each
   is a field error of that line's 422, beside the line's other errors.
   `check-lines` answers the same.
6. **When it cannot answer.** A label lookup that fails or passes its
   deadline answers the request 503 `unavailable`, "A label could not be
   looked up. Nothing was saved.", nothing written, as a failed
   membership check does. The log names the field and never a label.
   A lookup the policy refuses to scope for a create refuses the request
   once, in a create's words: every line alike, one that leaves the
   lookup empty among them.

The engines differ in how they make a skeleton, each written down in
its adapter. PostgreSQL removes characters with `translate()`, and asks
for the space and the dot alone unless the values match a regular
expression of the rarer characters; its text cannot hold U+0000, so it
binds the set without it. SQL Server 2019 and 2022 have no regular
expressions: it asks LIKE for a bracket of code point ranges, its
`TRANSLATE` replaces and never drops, so the rarer characters become
spaces and the spaces are then removed, and its values are cast to
`nvarchar(4000)` where their widths allow, `nvarchar(max)` otherwise. It
makes each row's two skeletons once with `CROSS APPLY` and joins them to
the asked skeletons, `DISTINCT`; its text may hold U+0000, which the
skeleton drops and `formatLabel` makes a space.

PostgreSQL differs three ways more. It names `~` in pg_catalog, as every
operator of the adapter (0016), so an operator planted on the search path
decides nothing. It counts a date among the kinds whose values are
cleaned, since one outside years 1 to 9999 is spelled with its era after
a space (`0044-03-15 BC`), which SQL Server's dates never are. And it
narrows in a UTF8 database alone (0026): LATIN1 and every other encoding
refuse a parameter holding a character they have no byte for (22P05),
and SQL_ASCII reads each byte as a character, so translate() and the
bracket would take bytes out of one. The adapter reads the database's
encoding once for its client, before its first statement that would
narrow and under that statement's signal; in a database that is not
UTF8 its statement reads the rows under the filters, as where nothing
narrows.

## Consequences

- **A person's file can name a lookup's option as the person sees it.**
  A typed file names a customer by its name, and the one customer the
  person may choose for a new record that bears it is the one its line
  is created with.
- **What it costs.** A label is exact: `Muller AG` names nothing where
  the option is `Müller AG`, `muller ag` nothing where it is `Muller AG`,
  and a cell with an end space or two spaces in a row nothing, though
  the database's collation holds them equal and a search would find
  them; a person copies the label a page shows, or the export's. A
  label two options bear refuses every line naming it, and only a key
  column tells them apart. A label lookup reads at most a page of
  options for each label of the page: a label shared by more rows than
  that, `—` on a table whose rows show nothing, or any label of a lookup
  showing a boolean, a float, a time or a timestamp over more rows than
  that, answers `too-many` for every label of its field on the page, and
  the key column is the only way to fill it. One statement per labelled
  field per page, bounded by the lookup deadline: on 100,000 rows it
  took about 165 ms on PostgreSQL and up to 600 ms on SQL Server (below)
  against the default deadline of 892 ms, so a table several times larger
  on a server no faster passes it on SQL Server first, and every page of
  such a file is answered 503 until the deadline is raised or the file
  holds the key. `FORMANCY_DATA_BULK_DEADLINE_MS` and
  `LINES_LOOKUP_FIELDS` hold as 0183 set them: a labelled field asks
  this statement in place of its membership check, never both. A lookup
  onto the form's own table finds by label only the rows that existed
  before the page: a row an earlier line of the same page creates is
  named by its key, or on a later page. On a PostgreSQL database whose
  encoding is not UTF8 nothing narrows, so a lookup with more rows
  under the person's filter than the page's bound answers `too-many`
  for every label, and only the key column fills it; and the first
  label statement on a client reads the encoding first, one statement
  more, once. A label is a cell, and nothing logs it; the trail counts
  lines as before.
- **What it does not do.** No page reads a file yet (0183's host page),
  so no person meets this until one does; the capabilities page says so.
  It never updates the option, creates a missing one, or picks one of
  several.
- **What it forecloses.** Nothing: a looser match -- case-blind, by a
  prefix -- would be another decision, with a refusal of its own, and
  could reuse the same narrowing.

Measured on 2026-12-12 on a Windows 11 workstation, Docker Desktop
29.9.3, `postgres:17-alpine` and
`mcr.microsoft.com/mssql/server:2022-latest`, each over a table of
100,000 rows of one tenant, named `Firma n AG` in five cities, shown by
name and city, each statement run seven times through the adapter and
its median taken, by a test file written for it and not kept. PostgreSQL:
162 to 168 ms for 1, 10 or 50 labels, present or absent; a search no row
matches, 82 ms. SQL Server: 395 and 367 ms for one label present and
absent, 568 and 599 ms for ten, 131 and 126 ms for fifty -- faster than
ten for a reason its plan was not read for; a search no row matches,
34 ms. The
choices among the shapes below were made by the same file: on
PostgreSQL, `translate()` of every ignored character over the display
alone 813 ms and over display and key 1,077 ms, `regexp_replace` 225 ms,
the space and the dot alone 94 ms, the two stages 141 ms and with the
key's skeleton 166 ms; on SQL Server, the skeletons compared with an IN
list of fifty 25 to 44 s, joined with `TRANSLATE` over `nvarchar(4000)`
617 to 624 ms and over `nvarchar(max)` 913 ms, LIKE over the rarer
characters one by one 516 ms and over ranges 126 ms, and the two stages
over ranges 286 ms; `maxdop 1` changed nothing. Every figure was taken
before the PostgreSQL adapter read the database's encoding, which it
does once for its client and not for each page.

## Alternatives considered

- **Each label's words, LIKE `%word%` for every word.** The first shape
  tried. On the 100,000 rows a common word -- `AG`, a city, a number --
  matched most of the table, so nearly every label answered `too-many`,
  though PostgreSQL's statement took 248 ms.
- **Each display column compared alone, the label split on its
  separator.** Wrong: a value holding ` · ` splits into two, and a NULL
  or blank value leaves no place in the label, so `A · B` and `C` and
  `A` and `B · C` are both `A · B · C`.
- **The database's own equality on a column, under its collation.** Not
  exact: a collation blind to case or accents holds `Müller` and
  `MULLER` one, and what it holds differs between engines and between
  columns.
- **Every row under the filters read and labelled in the server.**
  Exact and simple, and a table of 100,000 options read for every page.
  It is what happens where nothing narrows, bounded by the page's limit.
- **One statement per label**, or a UNION ALL of one per label. Fifty
  round trips or fifty scans a page, where one statement reads each row
  once; on SQL Server, the display's and the key's skeletons joined in a
  union of two rather than by `CROSS APPLY` already took 2,081 ms.
- **The skeleton made by a regular expression on both engines.** SQL
  Server 2019 and 2022 have none; 2025's `REGEXP_REPLACE` would split the
  matrix.
- **An IN list of skeletons on SQL Server**, as PostgreSQL's `= any`.
  SQL Server made each row's skeleton again for every item of the list:
  25 s and more for fifty.
- **A bound for each skeleton rather than for the page.** The statement
  reads at most `maxPageSize` rows and one more for each label asked,
  counted over the page, so rows many share push it past, and every
  label of the field on the page is `too-many`, one that exactly one
  option bears among them. A bound per skeleton -- `row_number()` over
  the skeleton each row was read for, at most `maxPageSize` and one more
  of each -- would refuse only the labels of the skeleton past it. Not
  taken: it is another statement on each engine, a window over every row
  the skeletons read, whose cost on the 100,000 rows nobody measured; and
  it moves a refusal without changing the remedy, since the lines naming
  the label many options share are refused either way and the key
  column fills every line. It forecloses nothing.
- **Narrowing a database that is not UTF8 by the characters it holds.**
  LATIN1 holds U+0000 to U+00FF alone, so its part of `LABEL_IGNORED`
  would narrow it exactly; but each other encoding needs its own table,
  SQL_ASCII needs whole UTF-8 sequences replaced rather than characters,
  and a cell holding a character the database lacks could not be bound
  at all. One rule per encoding, each needing a test, for databases the
  suites here meet only in 0026's two.
- **The encoding read from the snapshot's text units** (0026's
  `code-page-bytes` and `utf8-bytes`) rather than asked. A lookup shown
  by a date or an enum and keyed by an integer has no text column to
  say it, and binds the characters all the same.
- **A label matched loosely**, case and accents folded or the cell
  trimmed, as a search is. A file would fill a lookup with an option the
  person never saw, by a rule the two engines would each spell
  differently; the owner asked for exactly.
- **A label naming several options taken as the first.** Silently
  wrong, and a file sent twice could fill a lookup differently.
