# 0247 — Enter in a record's form is its Save

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/host/src/in-flight.test.tsx`: Enter in a box of an open record saves it once,
  under React and Angular on both engines, a second Enter while the save is out sends nothing and says
  so, and in a text of several lines it begins a line; and `apps/examples/src/typed.test.tsx`: under
  React, Angular and Vue, Enter presses the form's button, and a number typed with a decimal comma is
  that number or is refused.

## Context

The host page draws each form inside a `<form>` of its own, whose sending it stops, so that a radio group
has an owner and the browser never leaves the page. Through formancy 0.20.0 the button under a form was
one that Enter does not press, so Enter in a box did nothing, and nothing said so. In the list beside it
Enter has saved a row since [0179](0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md).

From 0.21.0 the button is a submit button, and Enter in a box presses it wherever the form stands in a
`<form>`. A host that does not want that takes the `<form>` away.

## Decision

**The `<form>` stays, and Enter saves.** On an open record it is Save, in the form of a row saved with its
record it is Done, in the questions of an action and in a change of the chosen records it is Continue,
and in the previews of the studio and the examples page it is Validate. Nothing is decided anew: it is
that button, with all it refuses and asks.

**A step of the record's state is never what Enter takes** ([0213](0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md)):
its button, and the Open beside a lookup, are no submit buttons, and a button of ours inside the paper
says its `type`.

## Consequences

**What it buys.** A record is changed and saved without leaving the keyboard, in the form as in the list.

**What it costs.**

- Enter pressed by habit, to get to the next box, saves a record that is half changed. What it saved is
  said, with Undo beside it ([0217](0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md));
  a new record that lacks an answer is refused by the form, one that lacks none is created.
- A scanner that ends each code with Enter saves after the first one.
- Done and Continue are the same button of the renderers, and no test here presses Enter on them.
- A release of formancy that changes which button Enter presses changes what this page saves by.

## Alternatives considered

- **Take the `<form>` away**, or stop Enter in it. The page would keep a key that does nothing, beside a
  list where it saves.
- **Enter goes on to the next box**, as in a spreadsheet. Tab does that everywhere, and a form is no sheet:
  what comes next depends on what is typed.
- **Ctrl+Enter saves.** Safer, and nobody finds it.
