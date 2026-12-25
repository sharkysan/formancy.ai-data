# 0220 — A step with a way back is taken at once, and what was done is said where its button was

- **Status:** accepted; amends [0213](0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md): only a step its person cannot move straight back asks first, and once a step is stored the keyboard is on what is said where its button was, no longer on the state
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** the first three files need no database: each rule in brackets
  below was broken on its own on 2026-12-25, its case watched failing and the
  file put back byte for byte. The last two run first in CI.
  - `apps/host/src/step-region.test.tsx`, on the pane around each renderer --
    a step with a way back is taken by one press, its request the one Save
    sends, compared whole, and typed work goes with it (watched failing while
    every step asked); pressed again while its save is out it sends nothing,
    its button there and unavailable (with nothing refusing the press, with the
    buttons drawn as the form is by then, and with them left available); the
    second press of a double press does nothing on Save, nor on the step back
    that stands there by then (with nothing passed over), one whose first press
    was elsewhere takes nothing (with the browser's count ignored), and neither
    does an Enter still held down from Keep it (with the key's repeats taken for
    presses); another save out, it asks (with it sent all the same), and it
    closes the question asked about the other step (with it left); refused as
    stale, by the form, or held, the keyboard is where it is after a Save, and
    nothing is said to be done. What was done is said where the button was, in
    no live region and no Tab stop, ahead of what is offered next (with it made
    each of the three otherwise), the keyboard on it (with the keyboard sent to
    the state) after a press that gave its button none too (with the button not
    given it), and left where the person has gone on (with it moved all the
    same); it goes when the state is chosen anew or the save taken back (with it
    left), the keyboard then on the step (with it given to nothing), is never
    said of a record the database keeps in another state (with it said whatever
    was stored), and stays through another save and a step that sent nothing
    (with it dropped). That it is gone once the record is opened again was not
    watched failing: the form is another one by then, and no code of the step's
    own does it.
  - `apps/host/src/state-step.test.ts` -- which step has a way back (with every
    one read as having it), and the sentence.
  - `apps/host/src/last-save-line.test.tsx`, the page itself over records from
    memory, under both renderers -- a step taken at once is taken back by Undo
    and by Ctrl+Z from the sentence, and offered again (with the keyboard given
    to nothing); one with no way back asks, and offers no Undo after (with it
    read as having one).
  - `apps/host/src/next-step.test.tsx`, against the real server on both engines
    -- a draft placed by a double press in one update, in each renderer, and the
    move back taken by the server as it takes any.
  - `apps/host/scripts/browser/stepping.mjs`, the host gate's journey over both
    kinds of step, in each browser at every width.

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
press does nothing wherever it lands: once the step is stored, the same place may
hold another one. Neither does a press the browser counts as a second one whose
first landed elsewhere, on a row that shows its record where the list was; nor a
key held down, since Keep it gives the keyboard back to the button with Enter
perhaps still down.

**What was done is said where the button was**: "Marked as placed." If the
keyboard was on the button that has gone, it is on that sentence, which takes no
Tab of its own and does nothing when a key is pressed on it. A step that asked
says the same. It is no live region: the pane's line and the line of the last
save have both been heard by then. It is there for as long as it is true, and
goes when the state is chosen anew in the form, when the save is taken back --
the keyboard then goes to the step, which is offered again -- and when the record
is opened again. A record that the database keeps in some other state than the
one asked for is not said to be marked.

**A step that was not stored says nothing**, and leaves the keyboard on its
button, or with the notice or the summary that took it, as after a Save.

**The step back stands after the sentence.** After a save the form keeps the
choice it was opened with
([0127](0127-a-host-page-draws-a-state-field-as-the-moves-its-person-may-make.md)),
which holds the state the record came from: a placed order offers Mark as draft
at once, and Mark as shipped when it is opened again. It did before; now it is
offered below the sentence rather than under a pointer that has just pressed.

## Consequences

**What it buys.** Forty orders are placed with forty presses, and one placed by
mistake costs one more. Nobody who has just taken a step changes the state by a
key.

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
- The sentence is dressed by the theme as any text on the paper is, and what
  stands under it moves down a line or two.
- Whoever does not see the page and has left the button by then hears the two
  lines, and not this sentence.

**What it forecloses.** The state's control as the place for the keyboard after a
step.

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
- **No step offered while the sentence stands.** Whoever has gone on to something
  else, and so has no Undo any more, would have to open the record again to move
  it back.
- **The keyboard on the step offered next.** An Enter held down, or pressed
  twice, would then move the record there and back.
- **The keyboard left on the state**, as it was. It is what the reviews named.
- **The sentence as a live region.** The save would be heard three times.
- **Telling a double press by a timer.** The browser counts presses itself, by the
  person's own setting (0213).
