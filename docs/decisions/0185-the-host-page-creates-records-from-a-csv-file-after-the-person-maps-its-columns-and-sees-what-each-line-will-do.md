# 0185 — The host page creates records from a CSV file after the person maps its columns and sees what each line will do

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** Daniel Bacher
- **Verified by:** written on 2026-12-12 on a Windows machine, each test
  before the code it holds, and each case named here watched failing with
  one rule taken out and the file put back byte for byte. These ran
  locally without the databases the host's suite starts, which they ask
  nothing of; in CI they run in that suite.
  `apps/host/src/lines-mapping.test.ts` -- a column's choices Not written
  and every field the person may write on create, in the form's order, a
  lookup's label and key two choices, and Not written alone where the
  person may create nothing; each column at the server's default, Not
  written for every column where the server gave none, and Not written on
  a column whose default is a field the person may not write sending that
  field, so the server says why (watched failing with that fallback
  dropped); a column named by its header, and by its place where the
  header is empty or repeated (watched failing with repeated headers not
  told apart); a choice changing its column alone, one nobody offered
  changing nothing; a field chosen twice said at each column that chose
  it, a lookup's label and key not twice; and the step not shown where
  every column is matched, the page's own `(not created)` column aside
  (watched failing with that column not exempt).
  `apps/host/src/lines-flow.test.ts` -- a file refused at the input said
  at once, nothing sent, and one none of whose lines can be sent refused
  as a file; its columns asked with its first line alone and no map
  (watched failing with a whole page sent); a file Download CSV made
  checked at once with the server's map, and every page of a mapped
  file carrying the person's; `file-columns` the step with the server's
  problems, another refusal said whole; every line checked once, a page
  at a time, then the preview; Stop after the page out (watched failing
  with Stop unread: the next page named) and Continue the next lines; a
  check page refused whole stopping the check; the creates leaving out
  every line the check or the reader refused (watched failing with every
  line sent); Stop and Continue sending only the lines not sent (watched
  failing with a line the server did not send read as answered); a page
  refused 401, 403, 409, 429 or 503 stopping the run as Stop does, its
  lines not sent; a page none of whose lines was sent stopping the run
  (watched failing with such a page read as progress); a page lost whole and a line answered unknown each stopping
  the run, the page settled by `reconcileLines` with the tokens its check
  named (watched failing with the checks not handed on), the line by
  `reconcile`, a key the database numbers left to a search, and a read
  refused leaving its line in doubt; the guard counting a page of creates
  out and lines in doubt and nothing else; Change the columns back to
  the step as the person left it; and, added on 2026-12-13, a lost page
  the server kept refused whole, read through data-client's own
  `reconcileLines`, going back among the lines to send with the run
  stopped in the server's words (watched failing with it read as each
  line refused: the run "done"), and lines each refused by its own create
  in the same words staying refused (watched failing with a page refused
  whole told by its words: the run "stopped").
  `apps/host/src/lines-said.test.ts` -- each step's heading by the form's
  title, no plural guessed, counts grouped (watched failing with counts
  ungrouped); the input's hint giving the export's own budget; the
  preview's sentence, semicolons said; lines said as ranges; each column
  written to a field by its heading, by its key or by its label, or not
  written in the server's sentence; a refused line by its number, each
  field by its heading (watched failing with the field's key said), the
  reader's in its own words; what became of each line, a trigger's
  reason said as the database's own (watched failing with that left
  unsaid); the lines in doubt, and what Check them found; and the live
  region's text changing only when a check or the creates start, stop or
  end, through three pages each way and a stop (watched failing with the
  count of lines left said: eight changes, not six).
  `apps/host/src/lines-file.test.ts` -- the file of lines not created read
  back by data-client's reader to the header, those lines cell for cell,
  NULL apart from the empty text, a formula and a line break kept, and
  why (watched failing with NULL written as the empty text); one
  `(not created)` column when such a file is chosen and not created again
  (watched failing with the old column kept); a line the reader could not
  read left out and named (watched failing with it written as NULLs); and
  which lines it holds in the preview and after the creates (watched
  failing with the check's refusals dropped after the creates).
  `apps/host/src/lines-run.test.ts`, over a client whose every call the
  test answers when it chooses -- a run of 120 lines from the columns to
  the last create with never more than one request out, each line in one
  create call, the refused line never sent, and the grid read again once
  (watched failing with the one-at-a-time rule taken out: five cases; and
  with the grid read again after every page: three times); Stop waiting
  for the page out and Continue sending only the lines not sent; a page
  refused whole stopping the run until Continue sends its lines in a new
  call; Check them asking once however often it is pressed; a record
  found with a line's key reading the grid again, none found reading
  nothing (watched failing with a found record not counted); and an
  answer to a run closed, discarded or remapped never read, the next
  request waiting for it (watched failing with every answer read: the
  remapped check's lines kept); and, added on 2026-12-13, a file chosen
  while another is read starting again with it, the first one's answer
  never read (watched failing with the second file dropped: the run
  reading "first.csv").
  `apps/host/src/leave.test.ts` -- the guard's two sentences for a page of
  lines out and lines in doubt (watched failing without them).
  The page, against the real server on both engines behind a fake
  `fetch`, each case watched failing on both with one rule of the page
  taken out and put back: `apps/host/src/lines.test.tsx` -- a file
  Download CSV made read back with no mapping step, the check carrying
  the server's map, the preview saying what each column does, the
  creates one page, and the grid read again once (watched failing with
  the grid not read again: "expected +0 to be 1"); a file of unknown
  headers mapped by keyboard, each select reached by Tab, a field chosen
  twice said at both selects and Check the lines sending nothing, every
  request carrying the person's map, a refused line named by its number
  and its field's heading in the server's words, and Download the
  refused lines read back by data-client's reader cell for cell with why
  (watched failing with the selects not described by the sentence);
  Stop in the check and in the creates, Continue sending only the lines
  not sent (watched failing with Stop not marked while it waits); a page
  whose answer was lost settled through `create-lines-answer`, the guard
  naming the lines, nothing sent again (watched failing with the grid not
  read again); a request refused whole, 403 in the server's words, the
  columns' and a page of creates', Continue sending its lines (watched
  failing with Continue not drawn); and a file the reader refuses said at
  the input, Escape closing the region, a file being mapped forgotten
  when another form is chosen with nothing asked, and no Import CSV on a
  child section (watched failing with the input not marked invalid);
  and, added on 2026-12-13, no Import CSV on the employees shown as a
  tree, a run begun in the grid going on under the tree, the tree read
  again once it creates and the keyboard on the Records heading once it
  closes there (watched failing on both engines with Import CSV drawn in
  the tree, with the tree not read again, and with the keyboard sent
  after the button: "expected <body> … to be <h3 id="records-heading"
  …>").
  `apps/host/src/page.test.tsx` -- axe and a name on every control in
  every state of the region, from the file asked for to a page in doubt
  checked, and the live region beside Import CSV taking a new text only
  when a check or the creates start, stop or end (watched failing with
  the progress bar unnamed, which axe passes for a native `<progress>`,
  so the name check now asks a progress bar for a name too; and with the
  check's sentence counting the lines answered: fifteen texts heard, not
  fourteen). `apps/host/src/plane.test.tsx` -- the three lines routes
  sent from Import CSV on the page's own origin, each with the token in
  its header alone, the answer kept asked for after a lost page (watched
  failing with the journey left out: "expected [ 'check-lines',
  'create-lines', …(1) ] to deeply equal []"); through the demo's door
  they stay unsent, the demo granting `bulk.create` to nobody.
  `apps/host/src/in-flight.test.tsx` -- Create them pressed twice sends
  the page once, and Import CSV and Escape while it is out send nothing
  (watched failing with the preview drawn on through the creates).
  `scripts/install-fixture/consume.ts`, in `pnpm test:e2e:install` --
  `csvHeader` and `csvRecord` imported from the packed data-client, and
  what they write read back by `readLinesFile`, NULL apart from the empty
  text; packing fails on this machine, so its check ran here only against
  the built `dist/`, resolved from `apps/host`, on 2026-12-13, and CI's
  run is its first through the tarballs.
  `apps/host/scripts/browser/lines.mjs`, in the host's browser gate --
  Import CSV from the keyboard, a file given to the input with
  `setInputFiles`, the keyboard on each step's heading, a field chosen
  twice, the preview's grid, the records created and Close, each state
  measured for sideways scroll down to 320 px and by axe's colour-contrast
  and target-size rules, with a file's name and first header each one
  long word no line may break, as a person's export often is -- and
  `apps/host/scripts/browser/exporting.mjs`, Import CSV where it was when
  Download CSV's line speaks. Its two local runs, in Chromium on this
  machine on 2026-12-12 and 2026-12-13, each stopped before the plane
  started, at the gate's own probe of a select's text (`page.screenshot`:
  "Unable to capture screenshot"), so it is held by CI's run in every
  browser and by no local run. The two rules those checks were added for
  were measured outside the gate on 2026-12-13, on this Windows machine
  in Playwright's Chromium 153, headless, by a throwaway probe of the
  built stylesheet with and without each, over the head and the region
  drawn by hand: without them, Download CSV's sentence put Import CSV
  81 px lower, on a row of its own, at 320 px wide, and the region with
  that file name and header scrolled the page 137 px sideways; with them
  Import CSV did not move and nothing scrolled, at 320 and 1,280 px.

## Context

0182 reads a file of a form's records back into the answers a create
takes, and gives any CSV file's columns their fields through a map; 0183
checks a page of a file's lines and creates each on its own, a page at a
time, with one answer per line and a lost answer settled without sending
again; 0184 fills a lookup from a column of its labels. data-client
reads a file in the browser, cuts it into pages and sends them (`lines.ts`).
The server grants it, `bulk.create`, and offers it, `bulk: { create: true }`
on `GET /v1/forms/:id`. Nothing a person uses sent a file yet.

What the owner decided on 2026-12-12: a person creates a form's records
from a CSV file -- create only, each line on its own -- choosing for each
column of any CSV file the field it fills, a file Download CSV made
needing no step, and sees what each line will do before anything is
written.

## Decision

1. **Where.** The Records panel's head has **Import CSV** after Download
   CSV, drawn where the form says `bulk.create` is true, and never on a
   child section under a parent, a Drill down level, the together tab or
   a form's records shown as its record tree (0110). A run begun in the
   grid goes on when the tree is shown, its button and its live region
   with it, and the tree is drawn anew, reading its roots again, once the
   run has created a record; closed there, the region gives the keyboard
   to the Records heading. It opens a region in place under the
   head, as 0174's confirmation is drawn, its heading "Create Order
   records from a CSV file", the form's title as 0174 uses it. Only this
   button and **Do not import** say "import": everything else says lines
   and records, since importing names a published version's file here
   (0062).
2. **The file.** A native file input, "CSV file", one hint whose budget
   is the export's own (`EXPORT_MAX_BYTES`). data-client's `readLinesFile`
   reads it in the browser; a file it refuses is said at once, nothing
   sent, and a file chosen while another is read, or its columns asked,
   takes its place, the first one's answers never read. The page then asks `check-lines` what its columns fill with the
   file's first line alone and no map, so the answer is the server's
   default map for those headers (0182) -- the choices are the server's
   and the published form's, never guessed in the page.
3. **The columns.** Every column matched by its header -- a file Download
   CSV made, the page's own `(not created)` column aside -- and the check
   starts at once, the region saying the columns were matched, with
   **Change the columns**. Otherwise the mapping step: each column a
   native `<select>` named by its header (by "Column N" where it is empty,
   and "Header (column N)" where it is repeated), offering Not written and
   each field the person may write on create (`writable.create`) by its
   heading, a lookup twice, "Customer (label)" and "Customer (key)"; each
   at the server's default, or Not written for every column where the
   server refused the file's columns, its problems said. Not written on a
   column whose default is a field the person may not write sends that
   field, so the server says why it is not written and an untouched map
   is its default. A field chosen for two columns is said at each, and
   **Check the lines** sends nothing until it is not. The map the person
   leaves is the `map` every request of the run carries
   (`lines-mapping.ts`).
4. **The check.** The lines go to `check-lines` a page at a time, each
   page the next lines not checked, with a progress bar, "Checking the
   lines", and **Stop**, which stops after the page out. A page refused
   whole stops the check with the server's sentence, and Continue sends
   it again; `file-columns` is the step again, with its problems.
5. **The preview.** Its heading is the question, "Create 1,190 Order
   records?", and under it the lines read, those that can be created and
   those refused, that nothing is written yet, and that each line is
   created on its own, one the database refuses named and nothing undone.
   It says what each column does -- written to a field by its heading, by
   its key or as the one option bearing its label, or not written in the
   server's sentence -- each refused line by its number, each field by its
   heading in the server's words, and the lines in a read-only grid whose
   last column says what each will be. Its actions are **Create them**,
   **Do not import** and **Download the refused lines**.
6. **The creates.** Only the lines the check passed go to `create-lines`,
   a page at a time, each page a call of its own and so a write id of its
   own, one request out at a time; a line the server did not send, its
   deadline passed, stays to be sent. A page out, or lines that may have
   been created, are the Records grid's work to the guard (0166), in
   sentences of their own; closing the region is refused over them, and
   leaving anyway leaves a page out to finish unread. **Stop** stops after
   the page out; a page refused whole -- 401, 403, 409, 429, 503 -- stops
   the run in the same state with the server's sentence; **Continue**
   sends the lines not sent, and only those. The grid is read again once
   when the creates end, and once after Check them finds a record that
   may be a line's, never once a page.
7. **What became of each line.** "Created 1,180 of 1,190 lines.", each
   line not created by its number in the server's words, a trigger's
   reason said as the database's own (0156), and the lines not sent in one
   sentence. **Download the lines not created** writes them with why.
8. **A lost answer** stops the run with its lines in doubt, and nothing is
   sent until **Check them**: a page through `reconcileLines`, with the
   tokens its check named, a line answered `unknown-outcome` alone through
   `reconcile`. A line found created is created; one whose page was kept
   unsent goes back among the lines to send; a page the server kept
   refused whole -- every line handed the one refusal, since none was
   sent -- goes back among them too, and the run stops in the server's
   words, as that refusal heard at once stops it; a record found with its key
   is said as there; one only a search can settle is said so, finally.
   Continue is offered only once no line is in doubt.
9. **The file of lines not created**, for both downloads, is the file's
   header, those lines as the file held them, in its order, and a last
   column `(not created)` holding why, written by the export's own writer
   (`csvHeader`, `csvRecord`, now exported by data-core and data-client),
   so data-core's reader gives every cell back exactly and the person
   mends it and chooses it again; a `(not created)` column it held is
   replaced, and a line the reader could not read is left out and named.
10. **What is said.** A line is numbered as a spreadsheet numbers its rows,
    the header row 1; a count is grouped, 1,190. The keyboard is taken to
    each step's heading; the polite live region speaks only when a check
    or the creates start, stop or end, never for a page.

The run is decided framework-neutrally, beside the page that draws it:
`lines-flow.ts` its states and what each answer does to them, from which
`nextRequest` alone names what is sent; `lines-run.ts` a store that sends
it through the client's calls, injected, one at a time, and drops an
answer of a run the person left; `lines-said.ts` every sentence; and
`lines-file.ts` the file of lines not created.

## Consequences

**What it buys.** A person creates up to a file's worth of records
without leaving the page, from any CSV file, sees before anything is
written what each column and each line will do, and is told after what
became of each line, with a file of those not created to mend; an
interrupted or refused run goes on without sending a line twice.

**What it costs.**

- **A file left half created, now in front of the person.** The preview
  says each line is created on its own and nothing is undone; the
  outcome names each line not created. A file that must be created whole
  is no request here.
- **The check is advice.** The database can still refuse a line the check
  did not see refused -- a key already stored, a check constraint, a
  trigger (0156) -- and data can change between the check and the
  create; the outcome names those lines.
- **The columns are asked with a request of their own**, the file's first
  line checked and its answer discarded: one more `check-lines` per file,
  which writes nothing, so that what a column fills is the server's and
  never a guess of the page's.
- **A column's choices are the fields the person may write on create.** A
  field they may read and not write is offered only as Not written,
  through which the server says why.
- **A field two columns fill is refused in the page**, before anything is
  sent; a lookup's label and key are two choices and may both be chosen,
  the key winning on the server (0184).
- **The lines not sent stay in the browser.** Closing the region, a new
  file, another form or a reload forgets the run; a page out when the
  person leaves through the guard finishes unread, and what it created is
  found only in the grid.
- **The tree drawn anew** once a run under it created records forgets
  which of its records were expanded, as a reload does: its roots are
  read again whole, since a created line may stand under any of them.
- **One request at a time**, so a long file takes as long as its pages one
  after another; Stop takes effect when the page out is answered.
- **A key the database numbers cannot be checked** after a lost answer:
  the line is said as one only a search can settle, and the file of lines
  not created holds it with that sentence, so choosing that file again
  without the search may create it twice.
- **A line the reader could not read is not in the file of lines not
  created**: no cell of it is known; it is named for the person to mend
  in the file they chose.
- **A file of lines not created is a comma file** whatever the file chosen
  was, as every file the export writes is.
- **A request the guard hears closes the region**, as it closes a
  question over the records chosen (0166): another form, Back or
  Forward, Sign out or a step of Drill down forgets a file being mapped,
  checked or previewed, nothing asked first, and the person chooses it
  again. A page of creates out and lines in doubt are the exception: they
  are the grid's work, which the guard asks about first.
- **A native file input and native selects** are drawn as each browser
  draws them; the room outlines the selects as it outlines the View
  picker's, and the file input's button is the browser's own.

**What it forecloses.** Nothing: an update from a file, all or nothing,
and a file kept by the server stay later records'.

## Alternatives considered

**The columns matched in the page by their headers.** Lost: two readings
of one header, the page's and the server's (0182's `linesMap`), which
nobody would find disagreeing until a file was created into the wrong
fields; the server's answer is the one reading.

**A choice per field, rather than per column.** Lost: the file's columns
are what the person sees in their spreadsheet, and a column not written
must be said; a choice per column says every column's fate, and a field
twice is one check.

**No check, the creates answering each line.** Lost: the person would
learn a line is refused only after others were written; the check writes
nothing and makes the question honest.

**Every page out at once.** Lost: the server's bulk deadline and the
database's locks are each request's, and two pages out would make Stop
and a lost answer each mean several things.

**A writer of the page's own for the file of lines not created.** Lost: it
would lose what the export's keeps -- NULL apart from the empty text, a
formula's apostrophe -- and the reader would not give the cells back.

**The mapping step as a grid of the file's first lines, a column's field
picked in its header.** Lost: a header's control inside AG Grid's well
is a control the grid's keyboard model owns (0132), and the step would
need the arrow keys to reach each; a list of native selects is one Tab
each and read the same in every browser and screen reader. The values a
column holds are in the preview's grid, once the check has read them.

**A searchable combobox per column.** Lost: a form offers tens of fields,
not hundreds, and a combobox of the page's own is a control to dress,
name and hold to the keyboard in every browser; a native select needs
none of that.

**The run in a dialog over the page.** Lost: an overlay hides the grid
the records are created into, and a modal's focus trap fights the guard,
which asks about the grid's work over the whole page; drawn in place,
the region is where 0174's and 0176's questions are.

**A drop zone for the file.** Lost: every drag needs a keyboard path
(formancy.ai 0046), which a native file input already is, and a drop
zone would be a second way in to hold to the floor.
