# 0213 — A record's next step is a button under its state, and asks before it is taken

- **Status:** accepted; extends [0127](0127-a-host-page-draws-a-state-field-as-the-moves-its-person-may-make.md): one or two moves from where a record is are buttons too, under the state's choice; extends [0157](0157-a-lookups-first-open-sits-beside-its-field.md): what a host draws under a field may be drawn by the page, in an element the renderer keeps for it; extends [0210](0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md): the step beside the state that it left out is on both pages; amended by [0217](0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md): a step's question says "You cannot move it straight back." where there is no way back, and nothing of an undo; one with a way back may be taken back once it is saved; amended by [0220](0220-a-step-with-a-way-back-is-taken-at-once-and-the-form-follows-its-records-state.md): one with a way back is taken at once and only one without asks first, once a step is stored the keyboard is on what is said under its button, not on the state, and the next step is offered without opening the record again
- **Date:** 2026-12-24
- **Deciders:** Daniel Bacher
- **Verified by:** the first two files need no database: each rule in brackets
  below was broken on its own on 2026-12-24, its case watched failing and the
  file put back byte for byte. The others need one, and ran first in CI.
  - `apps/host/src/state-step.test.ts` -- which steps a record offers and
    what each says (watched failing with three steps offered, with a state
    the drawn choice does not hold offered, with a move to the state it is
    in kept, with a whole number answered as text, and with an
    abbreviation's first letter made small).
  - `apps/host/src/step-region.test.tsx`, on the pane around each renderer
    with a client of its own -- the button is under the state's control
    (watched failing in each with no place kept for it); there is none for
    a new record, the next version of one, a reader or a form without moves
    (with a disabled state offered, and with a record not stored offered);
    a press asks and sends nothing, the first Tab on Keep it, Keep it and
    Escape giving the keyboard back (with the step taken unasked, and with
    the keyboard not given back); a double press takes nothing (with a press
    the browser counts as a second one taken), and its second press does
    nothing on Save either and leaves the keyboard on the question, while a
    later double press is any form's (watched failing before
    `second-press.ts`); the request is the one
    choosing the state and pressing Save sends, compared whole, and the
    keyboard is then on the state (with it left nowhere); typed work and
    rows saved with the record are said on the button (with neither said,
    and with the rows not counted); an answer pressed twice sends once (with
    the question gone as the save goes); a stale answer opens Save's notice
    (not watched failing: no code of the step's own does it); a step that sent nothing leaves the state where the record is (with it
    left moved); another save out is waited for (with it not); and a state
    chosen in the select takes the step and its question away (with either
    left).
  - `apps/host/src/next-step.test.tsx`, against the real server on both
    engines -- an order shipped with a note typed into it in one update, in
    each renderer; a stale step ships nothing; none on a new order; and the
    step taken on the everyday page.
  - The live demo's order: `apps/live-demo/src/image/forms.test.ts`, "hold an
    order's status to a clerk's moves, with none from shipped" (watched failing
    without them); `publish.integration.test.ts`, beside it, that a clerk is
    offered them, an auditor none, and a move back from shipped is refused; and
    the demo's gate, `apps/host/scripts/browser/demo.mjs`, that the first order
    to ship offers Mark as shipped, which asks and is kept as it is.
  - `apps/host/scripts/browser/stepping.mjs`, the host gate's journey over a
    step, in each browser at every width: no rule of `host.css` reaches
    either paper with a step on it, a double press takes nothing, the
    keyboard's way through the question, and the step and a note in the
    database after one save.

## Context

The host page draws a state field as the moves its person may make
([0127](0127-a-host-page-draws-a-state-field-as-the-moves-its-person-may-make.md)):
a choice of where the record is and where it may go. Somebody who ships forty
orders opens that choice, chooses, goes down to Save and presses it, forty
times.

A button for the move is the obvious help, and a dangerous one. An early
prototype put it in Save's place while nothing was typed: a double press on
Save shipped the order, the first press saving and the second taking the step
that had just appeared under the pointer. And nothing on the page can be
undone, so a step taken by accident stays taken.

## Decision

**A button for each move, under the state's control, in the form's paper.**
"Mark as shipped", the state by its label
([0129](0129-an-administrator-labels-a-state-fields-states.md)), where the
person may move the record from the state it is stored in to one or two others;
to more, the select alone. It is on a saved record the person may update, in
the detail, a child row's form and a Drill down level alike, on both pages and
under both renderers, never on a new record. Once the person chooses a state in
the select themselves the button goes: that move is Save's. Save keeps its
place, and nothing else is ever in it.

**It asks first, where it stands.** The question opens under the button: what
moves from where to where, that it is saved at once, that there is no undo. It
takes the keyboard, the next Tab is Keep it and only the one after that the
answer, and Escape is Keep it, as a delete's question does
([0053](0053-a-host-deletes-a-record-from-its-detail-or-its-row-after-a-confirmation-in-place.md)).
The button does not move, but the browser scrolls the question into view as it
takes the keyboard, and the second press of a double press then lands on
whatever is under the pointer: another field, bare paper, Save. So that one
press does nothing wherever it lands, and leaves the keyboard on the question
(`apps/host/src/second-press.ts`); the browser's own count of a press (`detail`)
tells it from the next, and nothing is timed. The first version only kept it off
the answer. The host's gate found the keyboard on the page's `main` in one pass
of seven in Chromium, and on the live demo's page, given moves, on 2026-12-24 the
second press took it from the question at all eight window heights tried, four
times into another field, where now it does at none.

**It says when it saves more than the state.** With an answer typed, or a row
saved with the record changed
([0155](0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md)),
it is "Save and mark as shipped", and one save carries both.

**It is Save.** The state is set in the form and the form submitted: the
request is the one choosing the state and pressing Save sends, and its answers
are Save's, in Save's words and notices. No route and no client call is new. A
step that **sent nothing** -- the form refused an answer, a row's did, or Save
is held -- puts the state back to where the record is. Left moved, the next
Save, pressed to store a corrected amount, would ship the order.

**The page draws it once.** Each renderer keeps an empty element under the
field, through its field addition, and hands it to the page, which draws the
buttons and the question into it (`apps/host/src/step-region.tsx`). Which steps
there are and every word are `apps/host/src/state-step.ts`'s.

**The live demo has it.** Its order's status was a choice of every value the
column's check lists, so a visitor would have met no step. A clerk now places a
draft, ships a placed order or takes it back to a draft, and starts a new one as
either; from shipped there is no move, since a delivery left the house.

## Consequences

**What it buys.** A state is moved in two deliberate presses where the state
is, without opening a list or going to Save, and a double press on anything
does not do it.

**What it costs.**
- Every step asks, the fortieth like the first. Nothing turns the question off
  while there is no undo.
- The theme alone dresses it, since the page may style nothing on the paper: the
  question has no frame, its two answers look alike, and an answer that waits
  for another save looks as ready as one that does not, though it says so.
- It stands under the state wherever the administrator put the field. In a form
  whose last field is the state, it is the line above Save.
- After a step the form keeps the choice it was opened with (0127), so the next
  step is offered once the record is opened again.
- A step the server refused leaves the state moved in the form, as a refused
  Save does: the next Save sends it again.
- With both renderers shown, a step saves what was typed into its own form, and
  says nothing of the other's.
- A label is written inside a sentence, its first letter small: a name loses
  its capital there, "Mark as zurich desk".
- The question makes the form longer while it is open, and the form is shorter
  again once its save is answered: a press just then lands on what moved up.
- In the live demo an order shipped by mistake stays shipped until the visitor's
  server stops, where its status could be chosen freely before.

**What it forecloses.** A second control in Save's place.

## Alternatives considered

- **On the box's own line**, where a lookup's first Open is. That place is one
  glyph wide (formancy.ai 0237); "Save and mark as shipped" there would squeeze
  the select, and change its width as somebody types.
- **In the record's header**, beside Delete record. It would not belong to the
  state, and with both renderers shown would not say whose typing it saves. It
  was the way out had the renderers had no place for it.
- **The question above the paper**, framed, where Save's notices open. It pushes
  the form down, or scrolls it, under a pointer about to press a second time.
- **The buttons and the question drawn by each renderer**, as the Opens are. The
  same decisions twice, in a component and in a template, for a question with a
  keyboard of its own.
- **A dialog over the page.** The page asks everything else in place.
- **No question, and an Undo after.** Better for forty orders, once there is an
  undo; it is a decision of its own.
- **The state left moved when nothing was sent**, as a state chosen in the
  select is. The person chose that one and sees it; this one they were told was
  not saved.
