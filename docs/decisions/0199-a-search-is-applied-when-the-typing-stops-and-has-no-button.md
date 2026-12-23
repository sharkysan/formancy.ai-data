# 0199 — A search is applied when the typing stops, and has no button

- **Status:** accepted; amends [0047](0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md): the Records panel's search is applied once the typing stops for a quarter of a second, or at once by Enter, where it was submitted with Search or Enter; the Search button is gone, and the hint names the fields alone
- **Date:** 2026-12-23
- **Deciders:** Daniel Bacher
- **Verified by:**
  - `apps/host/src/use-typed-search.test.tsx`, under a clock the test
    moves: four edits, each a millisecond short of the pause after the
    one before, apply nothing, and the last is applied once when the pause
    has passed; Enter applies at once and the pause after it applies
    nothing more; words that name the list already shown, a space more or
    a letter typed and taken back, apply nothing, and the box keeps its
    spaces; Clear search drops what was typed and lists every record at
    once; and the panel leaving the page drops it. Watched failing on
    2026-12-23 with each of these put in: every key applied, the pause
    not started again by the next key, Enter left to the pause, the same
    words applied again, the spaces kept, and the box not emptied.
  - `apps/host/src/workspace.test.tsx`, on both engines against the real
    server: words put into Search, with no Enter and no button there to
    press, are listed by one request, the keyboard still in the box; the
    hint is the searchable fields and nothing of a button; and words typed
    on while their search is out abort its request, whose answer, come
    late, is not listed.
  - `apps/host/src/export.test.tsx`, on both engines: the file is of the
    words applied, not of the box's text.
  - The browser gate's `apps/host/scripts/browser/filtering.mjs`, in
    Chromium, Firefox and WebKit at every width the gate measures: "a
    search typed" is one list with no Enter, and the keyboard stays in its
    box. Its other searches, and the host suites', press Enter.

## Context

The Records panel's search had a button, and listed only when it was
pressed or on Enter (0047). A person who typed and waited saw nothing
happen, while every other box on the page that looks something up answers
as they type: Find a form ([0144](0144-the-host-lists-its-forms-by-group.md)),
a lookup in the form and in its cell
([0181](0181-a-lookup-is-edited-in-its-cell-by-a-combobox-over-the-forms-lookup-source.md)),
and a lookup's box under a header
([0135](0135-a-lookup-field-filters-by-the-record-it-refers-to.md)).

The button was there because a list was not cheap to give up. A page
nobody waited for any more ran to its end in the database and held a
pooled connection meanwhile, so a request a word was the careful number.
[0198](0198-a-page-of-records-nobody-waits-for-stops-in-the-database.md)
ended that: a list whose request is abandoned stops in the database, on
both engines. This record rests on it, and was not built before it.

## Decision

**What is typed into Search is the search once the typing has stopped for
250 milliseconds** (`apps/host/src/use-typed-search.ts`). Each edit starts
the pause again. The grid then lists it as it lists any new search: from
its first page, the rows on screen dimmed until it has answered
([0146](0146-the-page-says-what-the-server-did.md)), the keyboard left
where it is.

**Enter applies it at once,** and the pause it cut short applies nothing
more. The box is still a search form with a search key on a phone's
keyboard.

**There is no Search button.** It would do what the pause has done by the
time a hand reaches it. The hint under the box is the fields it looks in.

**Words that name the list already shown ask nothing**: the spaces around
them are no part of the search, so a space typed before the next word, or
a letter typed and taken back, neither dims the rows nor clears a choice
of records.

**More typing abandons the search that is out.** A search applied is a new
list, whose request replaces the one before; the browser aborts that one
and the server stops its statement (0198).

**The pause is the one a lookup's cell waits** (`src/typing-pause.ts`),
which is the form's own typeahead's in `@formancy/react` and
`@formancy/angular`. It is chosen there and was not measured here. Two
boxes on one page that waited differently would each feel wrong beside the
other.

What does not change: which fields are searched and how (0044), one request
at a time from a grid, a file being of the search the grid lists and never
of the box's text
([0080](0080-a-host-downloads-the-records-its-grid-lists-and-the-browser-saves-the-servers-file.md)),
and "No records match" with Clear search. The runtime plane,
`@formancy/data-client` and every request are as they were.

## Consequences

**What it buys.** A person types and sees the records. The panel has one
control and one Tab stop fewer.

**What it costs.**

- **More lists.** Someone who types slowly, or stops to think, lists each
  part of the word they paused at. Each is a statement on the
  application's database, stopped only once the next replaces it, a
  request toward the server's rate limit, and a line in the audit log. How
  many a real person's search takes was not measured.
- **The rows change while a person is still typing**, if they pause, and
  the grid's line is read out after each list that answers.
- **A pause clears a choice of records.** A search clears the choice made
  on the page
  ([0166](0166-a-person-chooses-a-pages-records-by-a-column-of-boxes-and-runs-an-action-over-them-from-a-bar-above-the-grid.md)),
  and says so; it now takes one letter and a quarter of a second, where it
  took a press.
- **For a quarter of a second the box and the grid differ.** Download CSV
  pressed within it makes the file of the list on screen.

**What it forecloses.** Nothing. A host page of the deployment's own
searches when it likes.

## Alternatives considered

- **The button kept beside the pause.** Nothing is lost by a person who
  looks for it. It is a Tab stop on the way to the views and the grid, and
  the words beside it would have to say that it need not be pressed.
- **A list per key, as a lookup's box under a header asks** (0135). It is
  quicker by the pause. A lookup's search reads a few labels, where a list
  reads the records and then the labels of every lookup column on the
  page, and it redraws the grid each time.
- **A longer pause, 300 or 500 milliseconds.** Fewer lists for a slow
  typist, by a number nobody has measured, and a second pause on the page
  beside the lookups'.
- **A search only from two or three letters on.** It would spare the
  widest searches. A record's number may be one digit, and a box that
  answers only sometimes has to say when.
