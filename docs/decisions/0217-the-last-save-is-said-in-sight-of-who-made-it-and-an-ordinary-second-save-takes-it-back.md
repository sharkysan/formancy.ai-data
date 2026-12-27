# 0217 — The last save is said in sight of who made it, and an ordinary second save takes it back

- **Status:** accepted; amends [0210](0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md): a save has an undo, on both pages; amends [0213](0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md): a step's question says that there is no way back only where there is none; amends [0179](0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md): a row saved is said on this line, not on the grid's own; extends [0155](0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md): the rows a save changed go back with it, in one save; amended by [0218](0218-the-host-page-calls-a-record-what-the-list-calls-it.md): the line names the record by its key, "Saved Order 63 (Order date)."; amended by [0235](0235-the-everyday-list-has-the-windows-width-until-a-record-is-open-and-a-record-can-be-closed.md): under the list of the everyday page the line has its height from the first save on
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** the first five files need no database: each rule in brackets
  below was broken on its own on 2026-12-25, its case watched failing and the
  file put back byte for byte. The last two ran first in CI.
  - `apps/host/src/take-back.test.ts` -- what goes back is each answer the save
    changed, as it was, null for none (with an emptied note left out), without a
    stamp or a total nobody writes (with them counted); and nothing does where a
    field is written and not read, where the state has no move back for this
    person, where the save ended a version, or where a row saved with it cannot
    go back (each with its rule taken out), each with the sentence that says
    why; and every sentence the line says, what a save changed by name (with
    none named, with the rows left out, and with every field named however
    many), a stale answer in the page's own words and a refusal at the field it
    names (with the server's for the first, and with the field left out).
  - `apps/host/src/last-save.test.ts`, over real sessions and records from
    memory -- the second save carries what goes back and nothing typed since
    (with the form's answers sent), at the version the save left; it is the save
    of every form that holds the record until it is answered (with no form
    told), and its answer reaches each of them (with none reached), what was
    typed since staying (with it overwritten); no longer open, or stale, the
    record's lists are read again (with none read); the offer ends with the next
    thing done (with nothing ending it) and never by itself (with a timer of ten
    seconds), and stays through a refusal (with one ending it) and through a
    second press on Save (with it ending there, and with the offer kept over
    somebody else's change read since); it waits for any write out (with it
    pressed all the same); an answer lost is not sent again (with it sent) and
    is said until it is checked (with the next save taking its place), the guard
    asking about it (with the guard not told); and lines saved with an order go
    back in the same one save, typing in them kept, at the version the Undo left
    (with the typing dropped, and with the version not moved), one listed again
    since left as it was listed (with it taken in), and nothing offered where a
    line was added or deleted (with the rest offered without it) or typed into
    while the save was out (with it offered).
  - `apps/host/src/hear-writes.test.ts` -- every call of the client that writes
    a record is heard as it goes and as it is answered, a refusal as nothing
    done (with it counted), and the test fails when the client gains a call it
    does not name.
  - `apps/host/src/last-save-line.test.tsx`, the page itself over records from
    memory, on both pages and under both renderers -- the line is there before
    it speaks (with it made anew as it does), Undo is the first control after
    the list where the two are beside each other and after Save where they are
    not, in Separate views and Drill down too (with the line always under the
    list, and never under it alone in the window), a stale Undo offers the
    record as it is now (with it not offered), which says that changes were
    discarded only where there were some (with it always said), Ctrl+Z is the
    line's Undo from Save and from a cell (with the browser's own left to it),
    and the browser's in a text field, with Shift, over typing not saved and before
    anything was saved (each with its rule taken out), and nothing's once there is
    nothing to take back (with it left to the browser), it says why it waits (with it not said) and is
    another button for another save (with one for both), a double press on Save
    or on Undo takes nothing back twice (with the browser's count of a press
    ignored, and with its second press moving the keyboard), the keyboard is on
    the line once the button has gone (with it left nowhere), a row saved in the
    grid is said once (with the grid saying it too), the pane no longer says
    "Saved." (with it left), and the line stays through another record, a page,
    a sort, a layout and the other page, and goes with a record made and with
    another form.
  - `apps/host/src/state-step.test.ts` -- the step's question says that it
    cannot be moved straight back only where it cannot (with it always said).
  - `apps/host/src/take-back-page.test.tsx`, against the real server on both
    engines -- a customer, an exact amount and a note put back as they were
    read; a stale Undo leaving somebody else's change; an order no longer open;
    a customer no longer offered refused on its field; none offered for an order
    shipped; an order and its line in one save; and a lost answer checked and
    sent once.
  - `apps/host/scripts/browser/taking-back.mjs`, the host gate's journey over a
    save taken back, in each browser at every width: the line is in the window
    once a save is answered, its arrival moves Save nowhere but clear of itself,
    one Tab reaches Undo, a second press on it takes nothing back, Ctrl+Z on
    Save takes the save back, and the order is as it was in the database.

## Context

A save on the host page was for good. Somebody who works through a list and
saves a wrong amount had to remember the old one, find the record again and type
it back; the everyday page
([0210](0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md))
named it among its costs, and a step of a record's state asks before every one
of forty because nothing takes it back
([0213](0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md)).

The page holds what it needs. When a save is answered it has the answers the
form was opened with, the answers the record holds now, and the new version; it
threw the first away. What it lacks is the right to be sure: an update is
stored at most once and only over the version it names
([0015](0015-a-record-operation-is-one-guarded-statement.md)), somebody else may
have changed the record since, and some of what a save does has no way back.

## Decision

**A line says what was saved last, and offers Undo**: "Saved Order `k1:63`
(Order date)." It names the fields the save changed by their headings, two of
them and how many more there are, since two saves of one record in a row read
the same without them; and what is taken back is named so too, "Taken back:
Order `k1:63` (Order date).", since another record may be open by then.

**It stands in sight of who saves.** Beside the record, or alone in the window,
the list has it right under its grid, one Tab from it: on the everyday page that
is the head of the list's foot. Everywhere else -- the record under the list, in
its place in Separate views and Drill down, and in any window of 56rem or less
-- it stands at the window's foot, over whatever is there, after the record, so
that the next Tab from Save is Undo -- from the second form's, where both
renderers are shown. A line under the list would be off the
window there, or hidden with the list: a person who has just saved would never
learn that it can be taken back. Under the list its height is kept free, so that
no row moves; at the window's foot what holds the keyboard is scrolled clear of
it (WCAG 2.4.11), and its place at the page's end is kept once it has spoken.

**Until the next thing is done, and never on a timer** (WCAG 2.2.1). The next
save, create, delete, action or line of a file ends it, and so do another form
and Sign out. Opening another record, paging, sorting, filtering, and changing
the layout or the page do not. A refusal did nothing, so it ends nothing; nor
does the second of two presses on Save, which stores the same again. The page
does not trust each part to say that it did something: the client the form's
parts are given tells of every write that goes through it
(`apps/host/src/hear-writes.ts`).

**Undo is an ordinary second save.** The answers the save changed, as they were,
at the version it left, through `records/update` -- or `records/save` where rows
went with it -- with the policy, the lookups' checks, the triggers and the audit
of any other. No route is new, no value is kept in the browser's storage, and
the audit has an update's own event. It is not a submit of the form: what has
been typed since stays in the form, unsaved, and the line says so. While it is
out it is the save of every form that holds the record; what it stored goes into
each by the rule a save's answer has. Where no form holds the record, the lists
of its form are read again.

**All or nothing, and why not.** The button is there only where everything the
save changed can go back: each field read and written by this person, a state
only where they may move it straight back
([0112](0112-a-policy-holds-a-state-field-to-the-moves-it-lists.md)), no version
ended ([0113](0113-a-form-over-versions-changes-the-open-one-from-a-date.md)),
and no row added or deleted with it. Otherwise the line says what was saved and
why it cannot be put back: "You cannot move it back from shipped." Every other
save teaches a person to look for the button, and its absence alone reads as a
fault. A field nobody here writes -- who changed it, when, a total -- is made
anew by the second save and stands in nobody's way.

**Ctrl+Z is that Undo**, Cmd+Z on a Mac, wherever the keyboard is but in a text
field: on Save, which has just been pressed, on a choice or a date, or on a
cell. Left to the browser there, it puts back the text last typed into some
field and the record stays saved: the page would show an undo that never
happened. So once something was saved, the key is the page's outside a text
field, and does nothing where the line offers no Undo. In a text field it is the
browser's, for the typing in it, and so it is anywhere while something typed is
not saved, which is then the last thing done.

**What only the server knows, it says.** A stale answer is "Not taken back: this
record has changed since.", with nothing overwritten, the lists read again, and Load the saved record beside it where a form
still holds the record as it was, with what that press drops said before it. A
customer no longer offered is refused as it is on any save
([0189](0189-a-lookup-offers-a-person-only-the-rows-its-condition-admits-and-a-value-already-chosen-stays-and-shows-its-label.md)),
said with its field. An answer that was lost is not sent again
([0031](0031-an-answer-lost-after-a-write-is-unknown.md)): the line says that it
may have been taken back and offers one read that says what the record shows,
stays until then, and the unsaved-changes question asks about it.

**What was taken back offers nothing further.** It is itself something done.

**One press.** Undo does nothing while anything the page sent is unanswered, its
own request included, and says that it waits; and it takes no press the browser
counts as the second of a double press, since the line may arrive under the
pointer that has just pressed Save
([0213](0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md)).

**The grid no longer says that a row was saved**
([0179](0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md)).
The same sentence would stand twice, one row apart, and be heard twice. What did
not store is still said there.

## Consequences

**What it buys.** A wrong save costs one press, on either page and under either
renderer, for a record, a row edited in the grid and a record under another.

**What it costs.**
- One save back, and only the last. There is no list of what was done, and no
  redo.
- A record created or deleted, an action, and a change or a deletion of chosen
  records have no Undo, and end the one offered.
- Undo is offered where the server will refuse it: the page cannot know that a
  lookup's old choice is no longer offered.
- Who changed the record and when are the Undo's, and triggers run again: the
  record is as the person typed it, not as the database had it. An instant goes
  back to the second and a time to the minute, which is all a form ever read of
  them
  ([0040](0040-instants-and-times-are-read-to-the-shape-and-an-unedited-one-is-never-written.md)).
- At the window's foot the line lies over the page's last 3rem until the next
  thing is done, and nothing takes it away before; the page can be scrolled
  clear of it.
- The line is heard after the form's own "Saved.", which is one sentence more.
- Beside the record the list gives up one row for it, whether it says anything
  or not.
- Changing between a layout that has it under the list and one that has it at
  the window's foot draws it anew, and it is not heard again.
- With the keyboard in a text field, Ctrl+Z puts back that field's typing and not
  the save, as in any page; and nothing on the page says that the key is there.
- A row saved with its record, and typed into while that save was out, takes the
  Undo of the whole save with it; and a record saved while an Undo is out is
  offered none.
- With both renderers shown, the form that did not save stays at the version it
  read, as after any save.
- A save whose answer came after its form was replaced, by New record or another
  row, is said where it was and offers no Undo.

**What it forecloses.** A second line that says what was saved, a write that the
page does not hear, and another use of Ctrl+Z
outside a text field.

## Alternatives considered

- **The grid's own line.** The next page read replaces it, and an offer must
  outlive that.
- **A message over the page that goes by itself.** It covers what is under it,
  and leaves before a slow reader has read it (0146 turned it down for a save's
  words).
- **Under the list in every layout**, as this was first built. A reviewer who
  had not built it saved in each: with the record under the list Undo stood 305
  pixels above the window at 1440 by 900 and 485 at 1280 by 720, and in Separate
  views, Drill down and on a phone it was hidden with the list.
- **In the form, beside Save.** It goes with the record, and the mistake is
  often seen once the next one is open.
- **No word where there is no Undo**, as this was first built. The same reviewer
  shipped an order, saw no button, and was told nothing.
- **Submitting the form with the old answers in it.** It would store what the
  person has typed since, or refuse the Undo for it.
- **Asking the server whether each old choice is still offered** before the
  button is drawn. A request with every save, whose answer may be wrong by the
  time of the press.
- **A history kept by the server.** It keeps no values today; it is a decision
  of its own.
- **"Created" and "Deleted" on the same line.** Each says itself where it was
  done, and neither has an Undo to go with it.
