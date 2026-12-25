# 0220 — A step with a way back is taken at once, and the form follows its record's state

- **Status:** accepted; amends [0213](0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md): only a step its person cannot move straight back asks first, once a step is stored the keyboard is on what is said under its button, no longer on the state, and the next step is offered without opening the record again; amends [0127](0127-a-host-page-draws-a-state-field-as-the-moves-its-person-may-make.md): the choice is that of the state the record is in after a save too, and a state with nowhere to go is that one state, disabled; amends [0122](0122-a-host-page-draws-a-saved-record-for-the-update-and-a-new-one-for-the-create.md): a record created in a form that holds a state to moves is drawn for the update as soon as it is stored
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** the first five files need no database: each rule in brackets
  below was broken on its own on 2026-12-25, its case watched failing and the
  file put back byte for byte. The last three run first in CI.
  - `apps/host/src/step-region.test.tsx`, on the pane around each renderer --
    a step with a way back is taken by one press, its request the one Save
    sends, compared whole, and typed work goes with it (watched failing while
    every step asked); while its save is out "Saving…" stands under it, in no
    live region (with nothing said, and with it live), its button is there and
    unavailable, and a press on it sends nothing (with nothing refusing the
    press, with the buttons drawn as the form is by then, and with them left
    available); the second press of a double press does nothing on Save, nor on
    the next step, which stands there by then (with nothing passed over), one
    whose first press was elsewhere takes nothing and asks nothing (with the
    browser's count ignored, for either kind of step), and neither does an Enter
    still held down from Keep it (with the key's repeats taken for presses);
    another save out, it asks (with it sent all the same), and it closes the
    question asked about the other step (with it left); refused as stale, by the
    form, or held, the keyboard is where it is after a Save, and nothing is said
    to be done. What was done is said under the buttons, in no live region and
    no Tab stop (with it made each of the three otherwise), the keyboard on it
    (with the keyboard sent to the state) after a press that gave its button
    none too (with the button not given it), and left where the person has gone
    on (with it moved all the same); it goes when the state is chosen anew or
    the save taken back (with it left), the keyboard then on the step (with it
    given to nothing), is never said of a record the database keeps in another
    state (with it said whatever was stored), and stays through another save and
    a step that sent nothing (with it dropped). That it is gone once the record
    is opened again was not watched failing: the form is another one by then,
    and no code of the step's own does it.
  - The same file, of the form that follows: an order placed is shipped without
    being opened again, and the select then offers shipped alone, unavailable
    (watched failing before there was anything to follow, and with a state with
    nowhere to go left a text box); after Save the very elements are
    there and the keyboard on the Save it pressed (with another engine handed
    out); a state whose moves are buttons has a place for them where the one the
    form was opened in had none (with the place decided as the form is opened,
    and with it always kept); and nothing more is asked of the server.
  - `apps/host/src/drawn-form.test.ts`, over sessions and records from memory --
    the form follows each save, an Undo and a create (with each left out), stays
    as it is with something typed since and follows once that is saved (with the
    typing not asked about, and with a row's not), after a save that was not
    stored (with it followed all the same), as a next version and for who may not
    update the record (with each followed), is the same engine to whoever holds
    it (with the listeners left where they were, and with them not told), and is
    drawn of fields of the same kinds in every state (with a state with nowhere
    to go left a text box).
  - `apps/host/src/state-step.test.ts` -- which step has a way back (with every
    one read as having it), and the sentence.
  - `apps/host/src/last-save-line.test.tsx`, the page itself over records from
    memory, under both renderers -- a step taken at once is taken back by Undo
    and by Ctrl+Z from the sentence, and offered again (with the keyboard given
    to nothing); one with no way back asks, and offers no Undo after (with it
    read as having one); an order is placed and shipped, followed from its row
    in the grid with the keyboard on its cell, and placed as soon as it is
    created (all three watched failing before there was anything to follow).
  - `apps/host/src/next-step.test.tsx` and `moves.test.tsx`, against the real
    server on both engines -- a draft placed by a double press in one update, in
    each renderer, and the move back taken by the server as it takes any; an
    order placed and shipped without being opened again, nor read; and a state
    saved by Save followed in the form that saved it alone.
  - `apps/host/scripts/browser/stepping.mjs`, the host gate's journey over both
    kinds of step and over an order held by Save and then dropped, in each
    browser at every width.

## Context

A record's next step is a button under its state, and every one of them asked
before it was taken, because nothing on the page could be undone
([0213](0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md)).
It named its price: the fortieth order asks like the first. The same record put
the other answer aside until there was an undo, as a decision of its own.

There is one now
([0217](0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md)):
the last save goes back with one press, a state among what it changed where the
policy lets this person move it straight back
([0112](0112-a-policy-holds-a-state-field-to-the-moves-it-lists.md)). A question
before such a step and an Undo after it are the same protection twice.

Two reviews of the page, each by somebody who had not built it, named one thing
more. Once a step was stored its button and its question were gone, and the
keyboard was put on the state's select. Arrow Down there chooses another state.

With steps taken by one press, a third reviewer placed an order and could not
ship it. A form drew its state as the moves from where the record was when it was
opened, and kept that choice after a save
([0127](0127-a-host-page-draws-a-state-field-as-the-moves-its-person-may-make.md)):
the placed order offered Mark as draft and nothing else, and pressing its row
again changed nothing, since it was open. An order shipped went on offering draft
and placed, each of which the server refuses. While every step asked, and one was
taken in a visit, that was a line among 0127's costs.

## Decision

**A step its person may move straight back is taken by the one press on its
button.** The moves the server names for them say which one that is, as they
said already whether the question may say "You cannot move it straight back."
"Save and mark as placed" is taken by one press too: the button says that it
saves the other changes, and Save never asked either.

**One with no way back asks first, as before**, in the same words and in the same
place. So does any step pressed while another save of the record is out: it
cannot go yet, and the question is where the page says that it waits.

**One press takes one step.** While its save is out the buttons stay where they
are, unavailable, and a press on them sends nothing. The second press of a double
press does nothing wherever it lands: once the step is stored, the next one
stands in the same place. Neither does a press the browser counts as a second one
whose first landed elsewhere, on a row that shows its record where the list was,
or on a Save that had a step drawn where it stood; nor a key held down, since
Keep it gives the keyboard back to the button with Enter perhaps still down.

**What a step does is said under the buttons**: "Saving…" while its save is out,
since the form's own line is off the screen of a phone by then, and "Marked as
placed." once it is stored. Under them, neither moves anything a pointer is on.
Both are read and in no live region: the form's line and the line of the last
save are heard already. If the keyboard was on the button that has gone, it is on
that sentence, which takes no Tab of its own and does nothing when a key is
pressed on it. A step that asked says the same, but its question says that it is
saving. The sentence is there for as long as it is true, and goes when the state
is chosen anew in the form, when the save is taken back -- the keyboard then goes
to the step, which is offered again -- and when the record is opened again. A
record that the database keeps in some other state than the one asked for is not
said to be marked.

**A step that was not stored says nothing**, and leaves the keyboard on its
button, or with the notice or the summary that took it, as after a Save.

**The form follows its record's state.** Once a save is stored that moved it --
by a step, by the select and Save, by the open row in the grid, by an Undo, or by
the create that put it in its first -- the form offers the choice and the steps
of the state the record is in: a placed order is shipped with one more button,
and a shipped one offers nothing. With something typed since, in the form or in a
row saved with it, the form stays as it is, and follows once that is saved.

**It is the same form, and nothing of it is drawn again.** The document a form's
engine is made from cannot change, so following takes another engine, over the
record as stored, which the save's answer holds; and another engine was another
form. So a session hands out one engine for as long as its form is open, which
passes each call on to the one behind it
(`apps/host/src/live-engine.ts`). Put another behind it, and each field reads
itself again and draws what differs: the state's options, and nothing else. What
the page keeps by the form -- the line that says "Saved.", the grid's row and
its keyboard, what the unsaved-changes question asks about, the last save's Undo
-- never learns of it. Nothing is asked of the server, nothing is said, the
keyboard stays on the element it is on, and Angular starts no second application.

**A state with nowhere to go is a choice of that one state**, disabled, where it
was the published field, a text box. Angular's renderer chooses a field's control
once, as it first draws it; and the state is now read there by the label its
administrator gave it
([0129](0129-an-administrator-labels-a-state-fields-states.md)).

## Consequences

**What it buys.** Forty orders are placed with forty presses, and one placed by
mistake costs one more. An order goes from draft to shipped in the form it was
opened in. Nobody who has just taken a step changes the state by a key.

**What it costs.**
- Of two buttons side by side one may ask and the other not, "Mark as shipped"
  and "Mark as draft", and nothing on either says which.
- Who lists a way back in the policy decides that the page does not ask. The
  page knows the moves and not what the database does with one: a letter a
  trigger sent for a placed order is not called back by its Undo.
- A step taken by mistake was stored. Others may have read it, and once it is
  taken back the triggers have run twice and the audit has both.
- The Undo goes with the next thing done, and may be refused where the record has
  changed since. After that the way back is the step back, or the select.
- Work saved with a step may have no way back though the state has: with a line
  added to the order the step is taken at once and its save offers no Undo, and
  says why. The state alone can still be moved back.
- A person whose way back is another person's move is asked: the page counts
  their own alone.
- The next step stands where the pointer is. A person who presses twice, slower
  than the browser's double press, takes the first and the next, which asks or
  has its Undo.
- After a Save that moved the state, its steps come in under it, and push down
  what stands below, Save too.
- From the sentence Tab goes on past the steps; the next one is Shift+Tab away.
- What is said is dressed by the theme as any text on the paper is, and what
  stands under it moves down a line or two.
- Whoever does not see the page and has left the button by then hears the two
  lines, and not this sentence.
- With something typed since the save, the form offers the choice of the state it
  was in until that is saved. So does the other renderer's form, where both are
  shown, until the record is opened again: it holds the version it read.
- A next version
  ([0115](0115-a-host-page-changes-an-open-version-from-a-date.md)) does not
  follow what its create stored, nor does a record created by somebody who may
  not update it: their state is another control, which only opening it gives.
- A keyboard moved onto the state while its save is out is on nothing once the
  state goes nowhere.
- The page hands on every call of formancy's engine by hand: one it gains is a
  type error in the page until it is handed on too. And the engines behind one
  form must hold the same fields, of the same kinds, in every state.

**What it forecloses.** The state's control as the place for the keyboard after a
step, and a state drawn as another kind of field in one state than in the next.

## Alternatives considered

- **A tick, "Do not ask again".** It would silence the question that has
  nothing after it as well, and is one more thing kept in a browser.
- **A setting for each move**, whether it asks. The policy already says which
  move can be made back, and a second answer could contradict it.
- **Every step at once, with an Undo for each.** The server would refuse the one
  that has no move back (0112).
- **An Undo where the button was.** There is one, on the line of the last save
  (0217); two would have to go at the same moment, and the reader would ask what
  the other is for.
- **What was done said over the buttons**, as this was first built. It moved the
  next step from under the pointer, and everything else with it.
- **The keyboard on the step offered next.** An Enter held down, or pressed
  twice, would then move the record there and back.
- **The keyboard left on the state**, as it was. It is what the reviews named.
- **The sentence as a live region.** The save would be heard three times.
- **Telling a double press by a timer.** The browser counts presses itself, by the
  person's own setting (0213).
- **Opening the form again after the save**, as a press on another row does. In
  Angular that is another application, some moments later: the paper empty until
  then and the page scrolled away, the keyboard on nothing, every lookup asking
  for its label again, and a half typed search gone. The grid's row, the form's
  line and its sentence would start clean, and each have to be carried over.
- **Reading the record again.** One more request, for what the save's answer
  holds.
- **Every state in the select, always**, and the server to refuse. It is what
  0127 ended.
