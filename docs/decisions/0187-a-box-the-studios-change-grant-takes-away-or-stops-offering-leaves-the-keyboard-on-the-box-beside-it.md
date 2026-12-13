# 0187 — A box the studio's change grant takes away or stops offering leaves the keyboard on the box beside it

- **Status:** accepted
- **Date:** 2026-12-13
- **Deciders:** Daniel Bacher
- **Verified by:** the studio's grant of who may change chosen records
  together, which needs no database. Written on 2026-12-13 on a Windows
  machine, and run there, each case watched failing with its rule taken
  out and the file put back byte for byte.
  `apps/studio/src/policy-bulk.test.tsx`, against the real server behind
  a fake `fetch`: Space on a refused role's box takes it away and leaves
  the keyboard on the box drawn in its place, else on the one before,
  else, once no box is left, on the policy check, and the policy written
  then is the one before the grant (watched failing with the change's
  own boxes, which left the keyboard on the page: "expected [ 'the page
  itself', false ] to deeply equal [ 'temp', true ]"); Space on the box
  of a field the form does not bind takes it away and leaves the
  keyboard on the box drawn in its place, else on the last box offered
  before it (watched failing before the move, with the same message
  naming 'lost', and with the box before passed over for the policy
  check: "expected [ 'Policy check', false ] to deeply equal [ 'Notes',
  true ]"); and Space on the record's key, ticked by a grant written by
  hand, stops offering its box and leaves the keyboard on the next box
  offered after it, past every box between that nobody given update
  writes (watched failing with no move from a box that stays: "expected
  [ 'Id', true ] to deeply equal [ 'Amount', true ]", jsdom leaving the
  focus on the disabled box). The studio's whole suite passes. Never run:
  the studio's browser gate, which draws the Policy step but presses no
  box of a grant, so no browser has measured where the keyboard goes.

## Context

0176 gave the studio's Policy step who may change chosen records
together, and in which fields: a box for each role given update and one
for each field the form binds, a role or a field the grant names that the
server refuses kept, ticked and described by why, until it is unticked.
Unticked, a refused role's box and the box of a field the form no longer
binds leave the page, and a refused field's box stays, disabled. The
browser drops the focus of an element that leaves or turns disabled to the
top of the page (`focus.ts`), and a keyboard or screen reader user starts
the step again from there. 0186 moved the keyboard for a deletion's and a
create's role boxes, which it drew through one component,
`policy-bulk-roles.tsx`'s `RoleBoxes`, and left the change's boxes, drawn
by their own code, moving it nowhere: a cost it named.

## Decision

1. **The change's roles are `RoleBoxes`'** (`apps/studio/src/policy-bulk-change.tsx`):
   which roles get a box, a refused one kept and described, and where the
   keyboard goes when it is unticked away -- the box drawn in its place,
   else the one before, else the policy check -- are one rule for the
   three grants. The change's boxes keep their ids, their note and their
   group, "Roles that may change them", which `RoleBoxes` draws where it
   is given a legend, and none while there is no box.
2. **A field's box an untick takes away or stops offering moves the
   keyboard the same way**: to the next box still offered, the one drawn
   in its place first, else to the last one offered before it, else to
   the policy check. A box not offered -- disabled, which no key reaches
   -- is passed over. An untick changes no role, so what is refused is
   what it was before it, and only the box unticked is drawn otherwise.
3. **The policy check's id reaches the change's grant** from the Policy
   step, as it reaches a deletion's and a create's.

## Consequences

**What it buys.** No untick on the Policy step's grants leaves the
keyboard at the top of the page; the three grants' role boxes are one
rule, so where the keyboard goes cannot differ between them unnoticed.

**What it costs.**

- **The keyboard can land several boxes on.** After a refused field's
  box is unticked, it goes to the next box offered, past every box not
  offered between them, and a screen reader says that field's name, not
  the one unticked.
- **A refused field's box, unticked, is not reached by Tab again**, as
  0176 drew it: its reason is read by reading the page, as every box not
  offered is.
- **`RoleBoxes` takes a legend** the deletion's and the create's grants do
  not pass.
- **No browser has measured it**, as the Verified by line says: jsdom
  holds it, which keeps the focus on a box turned disabled where a browser
  may not.

**What it forecloses.** Nothing.

## Alternatives considered

**The keyboard left on a refused field's box, disabled.** Lost: no key
acts on a disabled box, and what a browser does with the focus there is
its own; the next box offered is one the person can act on.

**A refused field's box kept enabled while it has the keyboard.** Lost:
the box would be offered for as long as it held the keyboard, a tick
writing a field the server refuses.

**The change's own move for its roles, a copy of `RoleBoxes`'.** Lost:
two copies of one rule, as 0186 found for the deletion's and the create's
boxes, that nobody would find disagreeing until one changed.

**The roles' group drawn always, its sentence inside it while there is no
box.** Lost: the group would change for every form nobody may update with
yet, and `RoleBoxes` must stay drawn when the last box goes for its move
to the policy check to run, which a group drawn around it only while it
has boxes would undo.

## Older records

Extended, not edited away: 0176 (its grant's role boxes are `RoleBoxes`,
under a legend of their own, and a role's or a field's box an untick takes
away or stops offering leaves the keyboard on the box beside it, else the
policy check); and 0186 (the change's boxes move the keyboard as a
deletion's and a create's do, so its cost that they keep their own
keyboard holds no longer).
