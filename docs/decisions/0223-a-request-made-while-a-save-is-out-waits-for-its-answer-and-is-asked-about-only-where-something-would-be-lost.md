# 0223 — A request made while a save is out waits for its answer, and is asked about only where something would be lost

- **Status:** accepted; amends [0047](0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md): a request that would drop nothing but saves the server has not answered yet asks nothing, is held until they are answered and is carried out then, and is asked about where something would still be lost by then, or where the person makes it again a second later; amends [0179](0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md): a row that waits in the grid for its save goes with whatever the person asks for after it
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** the first two files need no database: each rule in brackets
  below was broken on its own on 2026-12-25 and its case watched failing.
  - `apps/host/src/guard.test.tsx`, over real sessions whose updates the case
    answers -- a row asked for while a save is out asks nothing and is carried
    out once it is stored (with nothing held); it is asked about once the save
    is refused, or stored with something typed since, and at once where another
    pane holds changes no save has sent (with the other pane's work not looked
    at); a double press asks nothing and a press a second later does (with the
    second never running out, and with it starting again at each press); the
    question then stays until it is answered, and says nothing was dropped where
    nothing was (with it said); the next request takes the held one's place, and
    the held one is given up as a replaced question is (with it not told); a save
    sent since is waited for too (with it not heard); what the save's own answer
    opens comes first and takes nobody's place (with it taking it, and with the
    request carried out as the answer is heard); Forward after Back gives the
    held one up, and what waited for it runs (with it kept, with the queue run at
    once, and with nobody told that something waits); and a workspace that has
    gone carries nothing out (with it left listening).
  - `apps/host/src/leaving-while-saving.test.tsx`, the page itself over records
    from memory, under both renderers -- a row, New record and Sign out pressed
    while a save is out, a row whose save is refused, and the record a create
    made said first by the line of what was opened after it (with it not said);
    and of a row waiting in the grid and New record, whichever was asked for last
    (with the grid's row not counting the requests made since).
  - `apps/host/src/in-flight.test.tsx` and `grid-editing.test.tsx`, against the
    real server on both engines -- New record pressed while a create is out opens
    once it is stored, and pressed again a second later is asked about; the grid's
    rows and the renderer switch behind a save out. They run first in CI.

## Context

The page asks before anything drops a form that holds work, and a save the server
has not answered yet is work ([0047](0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md)):
nobody can say yet whether it was stored, and the form may be the only place the
words are. So a person who saves an order and presses the next row in one go was
asked "Unsaved changes ... a save the server has not answered yet." A review of
the page by somebody who had not built it, on 2026-12-25 over the live demo's
server, saw the saves answered after 315 to 435 milliseconds, and the question
still there after them, about nothing.

The grid does not ask it: a row edited there waits for its save, and the next one
opens after it ([0179](0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md)).

## Decision

**A request that would drop nothing but saves that are out is held.** Another
row, New record, Load, Duplicate record, another form, Back, Sign out, a child row, the renderer
switch: the page notes what was asked for and does it once every one of those
saves is answered. It asks nothing meanwhile, and the form's own line says
"Saving…", as it does anyway.

**It is asked about where something would be lost after all.** A save that was
refused leaves the words in the form alone, one whose answer was lost may have
been stored or not ([0031](0031-an-answer-lost-after-a-write-is-unknown.md)),
and what was typed after Save was pressed is in no save. Then the question comes,
over what is at stake by then. Where another form on the page holds changes that
no save has sent, it comes at once, as before: waiting would not store them.

**What is asked for last counts.** A second row pressed takes the first one's
place, and New record that of a row, whether it is the guard that holds it or the
grid. Pressing the same thing twice is one request.

**A second press a second later is asked about.** By then the person has seen that
nothing happened. A server that does not answer must not hold them where they
are, and the question is the way out: Discard and continue leaves without the
answer, as it always did. It comes from their press and never by itself, and stays
until they answer it, so that nothing appears under a pointer or goes from under
one.

**The save's own answer comes first.** A record that was just created is the
page's record before the next one opens, and since the line that said "Created
record 4." has gone with its form by then, the next line begins with it: "Created
record 4. The form is empty, for a new record." Its key is all the person has of
it, and without it they may enter the order again.

## Consequences

**What it buys.** Save and the next row are two presses, at the speed of whoever
presses them. The question is about something each time it comes, so it is read.

**What it costs.**
- Between the press and the answer nothing says that the row will open. The
  form's line says "Saving…", which in Separate views or on a phone may be out of
  sight; on a slow line the page looks as though it had not heard, until the
  press is made again.
- The page decides for the person that they meant to wait. Who wants to leave
  without knowing whether the save was stored presses twice, a second apart, and
  answers a question.
- A second is a choice and was not measured on people: longer than a double
  press, shorter than most would wait before they press again.
- Whoever opens another form, or signs out, hears of the save only by the page
  having gone on: the line it was said on has gone with the form.
- Only a form's save is waited for. A deletion, an action, a change of chosen
  records, a page of a file's lines and an Undo that no form on the page holds are
  asked about at once, as before.
- A question that is up when the save is answered stays, and names a save that is
  no longer out.

## Alternatives considered

- **The question withdrawn once the save is stored.** It would still come up at
  every record, and go again while somebody reaches for a button of it.
- **The question by itself after a second.** Nobody asked for it, and it takes the
  keyboard from whoever is typing. The press of somebody who is waiting is a better
  sign than a clock.
- **Going on at once, and saying later what the save came to.** It is what every
  save that is stored would allow; the first that is refused would have dropped
  the words it was refused over.
- **The next row's record read meanwhile**, so that it is there with the answer.
  It saves one read's time, and a record read before the save is older than what
  the save's triggers did to it.
