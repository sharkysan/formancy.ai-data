# 0182 — A file of records reads back to the answers it was made from, and a map gives any CSV file's columns their fields

- **Status:** accepted; extended by [0183](0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md): the reading reaches a person's file through the runtime plane -- `check-lines` and `create-lines` read a page of its lines with the map the request carries or the headers' default -- so its cost that nothing reads a file for a person holds no longer but for the host page, which sends none yet; narrowed by [0184](0184-a-files-column-of-labels-fills-its-lookup-where-exactly-one-option-bears-the-label.md): a lookup's label column is written where no column of the file holds that lookup's key, filled where exactly one option of the person's create filter bears the label code point for code point, and refused on its line where none or several do; `label-without-key` is no longer a reason a column is not written, and a label beside a key column is not written, reason `label`, as before; extended by [0185](0185-the-host-page-creates-records-from-a-csv-file-after-the-person-maps-its-columns-and-sees-what-each-line-will-do.md): the host page reads a person's file and sends it, so the cost that nothing reads a file for a person holds no longer; its map is the server's default for the file's headers, asked with the file's first line, unless the person gives a column another field; extended by [0242](0242-a-forms-words-in-further-languages-are-part-of-its-presentation-and-a-request-says-which-it-is-answered-in.md): the default map reads a header in whichever of the form's languages names the most of its columns
- **Date:** 2026-12-12
- **Deciders:** Daniel Bacher
- **Verified by:** written on 2026-12-12, each test before the code it
  holds and watched failing first: every case below failed on its module
  not being there, and the ones named here were then watched failing again
  with one rule of the code taken out, the source put back after each.
  Ran without a database:
  `packages/data-core/src/records/csv-read.test.ts` -- the cells
  `EXPORT_ROWS`' names make read back exactly (watched failing with the
  apostrophe left on, the header coming back `'=SUM(A1)`; with `""` read
  as NULL; and with a line break inside quotes taken for the line's end,
  "Line 4 has 1 cell where the header has 3."); NULL and `""` told apart
  (watched failing with an unquoted empty cell read as `''` and with `""`
  read as NULL); the separator decided by the header (watched failing with
  it taken from the first line below, both ways), a quote inside an
  unquoted header cell a character there as in the cells (watched failing
  with every quote opening a quoted stretch: a two-column semicolon file
  read as one column of commas), and a file of one column whose header
  holds a semicolon read back as one column, in `csv.test.ts` too (watched
  failing with the semicolon left unquoted: separator `;`, headers
  `Price` and ` net`); a line a cell short or long refused alone (watched
  failing with the count unchecked: both lines read); a CR outside quotes refusing its line and a header holding one
  refusing the file (watched failing with a lone CR read as a character);
  a quote that never closes, a quote mid-cell, a NUL and an unpaired
  surrogate each refused as the record's Decision says.
  `packages/data-core/src/records/lines.test.ts` -- the export's own
  header row matched column by column though two labels repeat (watched
  failing with headers matched by name alone: "“Group” is the heading of
  two fields"); a heading ranked before a key (watched failing with keys
  ranked with headings); every column not written said with its reason,
  the stamp's and the context's before the generator's and the policy's
  (watched failing with the reasons ranked otherwise: the pinned tenant
  said never written); a header naming a field the person neither reads
  nor writes read as no field's (watched failing with every field known);
  a field every create needs and no column writes refusing the file once
  (watched failing with the check left out: `ok: true`); a caller's map
  that renames and leaves out columns read whatever the headers say
  (watched failing with the headers matched when a map is given); a map
  naming a field twice refused (watched failing with that check taken
  out: no problem said), and one naming what the form does not have, a
  value for a lookup or a key for a column, refused; an entry neither
  null nor a field held as a value, a key or a label refused (watched
  failing with `labels` written as the lookup's token and `undefined` a
  TypeError); a form that offers no create and a person who may not
  create refused before the map is read (watched failing with each check
  left out: the short map's `file-columns`); a boolean's `TRUE`
  and `False` read in any case (watched failing with them taken only as
  written), and `1`, `yes` and `WAHR` refused by the codec (watched
  failing with `1` and `yes` taken as true); a float's cell a number only
  by csv.ts's `NUMBER` (watched failing through `parseFloat`, `12.5kg`
  taken as 12.5, and through `Number` alone, `0x10` taken as 16); a
  time's seconds and an instant's fraction refused by the codec (watched
  failing with them cut in silence); and every kind the export writes
  -- 2^53 + 1, the largest `numeric(18,4)`, a double's 17 digits, a
  real, an instant, a time, a uuid, an enum, `''` beside NULL, a formula,
  a line break and a surrogate pair -- written by `exportText` and
  csv.ts, read back and planned by `planCreate` to the value stored
  (watched failing with the apostrophe left on, with `""` read as NULL and
  with a float's cell handed on as text).
  `packages/data-fixtures/src/lines.test.ts` -- `LINES_PARITY`'s second
  file is `EXPORT_PARITY`'s but the key's and the dispatch time's columns
  (watched failing with the twin keeping the dispatch time and with its
  weight left empty), its written columns the policy's (watched failing
  with the reference granted to nobody), and `EXPORT_ROWS`' cells read by
  `readCsv` to their names (watched failing with data-core built to read
  `""` as NULL); `cases.test.ts` failed with the family left out of
  `sharedCases()`.
  Ran on both engines, `postgres:17-alpine` and
  `mcr.microsoft.com/mssql/server:2022-latest`, one file at a time:
  `packages/data-postgres/src/lines.integration.test.ts` and
  `packages/data-sqlserver/src/lines.integration.test.ts`, the shared case
  `lines: shipments` -- tenant 1's shipments listed through the adapter
  and exported, the file read back into a twin of `sales.shipment` the
  suite creates, each line planned by `planCreate` and inserted through
  the adapter, and the twin exported again: `LINES_PARITY`'s bytes. Both
  watched failing with data-core built to read an unquoted empty cell as
  the empty text, as most readers do: line 3 refused, "Expected a finite
  number", for the second shipment's NULL weight and temperature.
  `records.integration.test.ts` on both engines and PostgreSQL's
  `parity.integration.test.ts` ran again over the refactored `planCreate`
  and pass, as does data-core's whole suite.

## Context

A person downloads the records a list shows them as one CSV file (0079),
and keeps them in a spreadsheet, or carries them to another installation.
The other way round, creating a form's records from a file, needs a
reader, and the file it reads first is the export's own. That file was
written by rules other readers do not undo: an unquoted empty cell is NULL
and `""` the empty text, PostgreSQL COPY's convention, where most readers
and every spreadsheet read both as empty; one apostrophe goes in front of a
cell a spreadsheet would run as a formula and in front of one starting with
an apostrophe, so it can be taken off exactly; a value holds its canonical
text digit for digit, 2^53 + 1 and the largest `numeric(18,4)` included
(0008), and a double its 17 digits.

A file not made by the export is just as likely: columns in another order,
headed in another language, some the form has no field for. Those columns
need a field each, which a person chooses, with the export's own headers
matched before they are asked. A lookup's column may one day hold its
label rather than its key; what a column holds has to be part of the
answer from the start, or that day changes the shape every caller
depends on.

The word "import" names a published version moved between deployments
(0062). Here the code, the files and the records say "lines" and "a file
of records".

## Decision

data-core reads a file of records back into the answers each of its lines'
creates takes, and nothing here reaches a database or a person yet: no
route, no grant, no page.

- **`readCsv`** (`records/csv-read.ts`) is csv.ts's exact inverse, over
  text the caller decoded as UTF-8: the byte-order mark dropped, CRLF or LF
  ending a line outside quotes, `""` one quote inside a quoted cell and a
  line break there the value's, an unquoted empty cell NULL and `""` the
  empty text, and one leading apostrophe taken off every cell that has one,
  headers included. The separator is a comma unless the header holds no
  comma outside quotes and holds a semicolon, a quote opening a quoted
  cell there, as in every line, only at a cell's start. csv.ts quotes a
  cell holding a semicolon as well as 0079's characters, so a file of one
  column the export heads `Price; net` is not read as two. A line is
  refused alone, named by the number a spreadsheet gives its row, the
  header's 1, where
  its own end is certain: a cell more or fewer than the header, a CR
  outside quotes, a NUL or an unpaired surrogate, which the writer refuses
  to write. The whole file is refused at a quote that never closes or one
  in the middle of a cell, after which no line's end can be told, and at a
  header that cannot be read.
- **A map gives each column its field** (`records/lines.ts`): one entry
  per column, `null` or a field and what the column holds of it, `value`
  for a column field and `key` or `label` for a lookup. `linesMap`'s
  default is the export's: where the headers are exactly what the export
  heads this person's file with, column by column, a lookup's label then
  its key; otherwise each header by a field's heading, `<heading> (key)`
  for a lookup's key, or else by its key. A header two fields answer
  refuses the file, naming both keys. Only the fields the person may read
  or may write on create are matched, so a header says nothing of the
  others. A caller's map replaces the default whole, and is refused once
  where it has another number of entries than the file has columns, names
  a field the form does not have, holds a value for a lookup or a key for
  a column, has an entry that is neither null nor a field held as a value,
  a key or a label, or names one field and holding twice. A form that
  offers no create, or a person who may not create, is refused as a
  create is before any of this.
- **Every column not written is said, with why** (`linesColumns`): no
  field heads it, the map leaves it out, the form never writes it on
  create -- the codec's reason, the account's insert privilege or a key
  the database fills --, the context pins it, the server stamps it, the
  policy does not let this person write it, or it is a lookup's label,
  which writes nothing in this version: a lookup is read from its key
  column. Whether a column writes is the over-posting check's own answer
  for a create, `writableFields` (0022, 0117). A single create refuses a
  value in a field it may not write; a file the export made holds every
  field its person reads, the key and the pinned tenant among them, so
  here that column is not written, and named.
- **A field every create needs and no column writes refuses the file
  once**, each named, rather than each line alike: `requiredOnCreate` in
  `records/plan.ts` is `decodeAnswers`' own rule over the givens
  `planCreate` assembles, the one `createGivens` both call.
- **Each line's cells become the create's answers** (`lineAnswers`)
  through the create's own codecs, as a form's answers do (0018): NULL as
  null; a boolean's `true` or `false`, in any case, as its control holds
  it; a float's cell a number only where csv.ts's `NUMBER` -- the pattern
  the writer leaves alone -- matches it, never `parseFloat`'s; any other
  cell as its text, which the codec takes or refuses; a lookup's key cell
  as its token. `planCreate` then plans each line alone, as a single
  create.
- **The shared case `lines: shipments`** holds both engines to one
  answer (0035): tenant 1's shipments exported, read back into a twin of
  `sales.shipment` each suite creates, and exported again give
  `LINES_PARITY`'s bytes -- `EXPORT_PARITY`'s file but the key's column,
  numbered by the twin from 101, and the dispatch time's, empty.

## Consequences

- **A file the export made is the file read back.** Every value a create
  writes is the value the export read, digit for digit: 2^53 + 1, the
  largest `numeric(18,4)`, a double's 17 digits, a real's shortest
  spelling, `''` apart from NULL, a formula behind its apostrophe, a line
  break, a surrogate pair; on both engines, through one reader and one set
  of codecs in data-core.
- **What it costs.** What the export read is what a read returns, so a
  time is read back to the minute and an instant to the second, as a read
  cuts them (0040): a record created from the file holds no seconds of a
  time and no fraction of an instant its source held, and a cell that
  holds them, typed by hand, is refused on its line by the codec, as a
  form's answer is. A zoneless timestamp is never written from a file:
  no codec writes one, since converting it to formancy's instant would
  guess a zone (0040), so a file's `Dispatched at` column is said as not
  written and the record created holds NULL there, and the shared case's
  second file differs from the first in that column as in the key's. A
  file creates new records and never finds an existing one: a key the
  database numbers is said as not written, so a file read back twice
  creates its records twice, as far as the table's own unique constraints
  allow. A label column writes nothing yet: a lookup whose file holds only
  its label is unwritten, and refuses the file where the lookup is
  required. A cell that starts with an apostrophe loses one, whoever typed
  it, since the export's rule is undone on every cell; a file typed by
  hand whose text starts with one, meant, keeps it only when typed twice.
  A boolean reads `true` and `false` alone, so `1`, `yes` or a
  spreadsheet's `WAHR` is text its codec refuses; a float reads by
  `NUMBER` alone, so a decimal comma -- `1,5` from a spreadsheet in a
  locale that writes one -- a space, `.5`, `NaN` or `Infinity` is refused
  on its line. The text is the caller's to decode as UTF-8: a file saved
  in another code page, as a spreadsheet's plain "CSV" can be, is read
  only once its bytes are UTF-8, and data-core cannot tell. A separator
  other than a comma or a semicolon is not recognised, and a comma file
  typed by hand whose one header holds a semicolon outside quotes and no
  comma is read as semicolons; the export quotes one. A quote out of
  place refuses the whole file, not its line, since no line after it has
  a certain end. The default map matches headings as
  the export writes them: a label changed since the file was made, or a
  header retyped, is matched by name or not at all, and a repeated label
  is then a header two fields answer.
- **The export quotes one character more.** A cell holding a semicolon
  is quoted, which it was not before; every CSV reader reads the cell as
  it did, and the bytes of a file holding one differ.
- **Nothing a person can do yet.** No route, grant or page reaches the
  reading in this change; the costs above are met when one does, and the
  capabilities page says nothing until then.
- **What it forecloses.** Matching a file's lines to existing records by
  their key, so a file updates rather than creates, would be another
  decision; and a lookup filled by its label is one this map's `label`
  already names, without a change of shape.

## Alternatives considered

- **A CSV library.** None was tried. Whichever it were, the export's
  apostrophe would be undone after it, and NULL told from `""` by its
  options or not at all; data-core depends on nothing but formancy's own
  packages, and a reader of its own is held to csv.ts's writer by the
  tests above, rule for rule.
- **The separator sniffed from the first lines**, the most frequent
  character winning, as spreadsheets do. A guess where the header can
  decide; a comma file whose first line holds a semicolon in a value is
  read as one column.
- **The export's semicolon left unquoted.** A file of one column whose
  header holds one would read as two columns, and no rule over the header
  alone tells it from a semicolon file typed by hand.
- **A quote out of place refused on its line alone.** The line's end
  would be a guess, and every line's after it.
- **Headers matched by name alone.** A form whose labels repeat could
  never read back its own file; the export's header row is matched column
  by column first.
- **Headers matched loosely**, without case or spaces. Two headings that
  differ by case would answer one header, and the export's header is the
  exact text it wrote.
- **A column the person may read but not write refused**, as a single
  create refuses over-posting. Every file the export makes holds the key
  and the pinned tenant, so no file it made would read back.
- **Such a column dropped in silence.** The person would not know why a
  value never arrived.
- **A float read through `parseFloat` or `Number`.** `12.5kg` would be
  12.5, `0x10` 16, an empty text 0.
- **A zoneless timestamp written as the file spells it.** It has no
  formancy field, and a create that wrote one would be the only write of
  it anywhere (0040).
