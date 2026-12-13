# 0186 — The studio grants who may create records from a file, a box for each role given create

- **Status:** accepted; extended by [0187](0187-a-box-the-studios-change-grant-takes-away-or-stops-offering-leaves-the-keyboard-on-the-box-beside-it.md): the change's role boxes are `RoleBoxes` too, and its boxes move the keyboard as a deletion's and a create's do, so its cost that the change's boxes keep their own keyboard holds no longer
- **Date:** 2026-12-13
- **Deciders:** Daniel Bacher
- **Verified by:** the studio's grant of `bulk.create`, which needs no
  database. Written on 2026-12-13 on a Windows machine, and run there, each
  case watched failing with its rule taken out and the file put back byte
  for byte. `apps/studio/src/policy-bulk.test.tsx`, against the real server
  behind a fake `fetch` -- nobody by default, no box before create is
  granted, a box for each role given create, and the policy published
  with exactly `bulk.create { roles }` added to the one before, which
  `validatePolicy` accepts, and none once the box is unticked (watched
  failing before the step drew the group, and with an unticked last box
  kept as an empty grant); a role that may no longer create kept, ticked
  and described by why the server refuses it, until unticked, when Space
  takes its box away and leaves the keyboard on the policy check (watched
  failing with the boxes drawn from the create roles alone, and with the
  keyboard left on the page); a refused box unticked away leaving the
  keyboard on the box drawn in its place, else on the one before
  (watched failing with the keyboard left on the page, with the box
  after it sought under its old id, and with the box before passed over
  for the policy check); nothing offered on a form that offers no
  create, and a grant there naming somebody or nobody listed with a
  Remove that takes it out and puts the keyboard on the policy check
  (watched failing with the Remove taking the delete grant, as the
  deletion's does); nothing offered on a
  together child, its create grant and a deletion's listed side by side,
  each named by its own sentence, each Remove taking its own grant alone
  and the change of its rows kept and published (watched failing with
  `offers()` asked in place of `offeredFor`, and with the create's notice
  under the deletion's id); who may delete and change chosen records kept
  through a tick and an untick of a create box, all three published and
  accepted (watched failing with `withBulkCreateRoles` writing `bulk`
  whole); and a create alone's grant held by its box, ticked, on an order
  that offers a create alone (watched failing before the step drew the
  group). Axe and a name on every control in each state. The deletion's
  cases, as 0174 and 0176 wrote them, pass over the boxes and the notice
  it now shares (`policy-bulk-roles.tsx`), its refused box's case asking
  where the keyboard goes too (watched failing with it left on the page),
  and so does the studio's whole suite. Never run: the studio's browser
  gate, in Chromium, Firefox and WebKit, which draws the Policy step with
  the new group, first in CI.

## Context

0183 built the server's half of creating a form's records from a file's
lines: `FormPolicy.bulk.create { roles }`, which `bulk-fit.ts`'s
`createFit` refuses for a role `operations.create` does not grant, on a
form that offers no create, and on a together child, whose rows are
created only in a save of their record (0155). 0185 built the host page's
Import CSV, which sends them where the form serves `bulk.create`. Neither
gave the studio a box: an administrator wrote the grant into a policy by
hand, or imported one, and the studio kept it through every edit of the
other grants (`withBulkDeleteRoles`, `withBulkUpdate`) and named it to a
draft's reviewer (`draft-policy.tsx`). 0174 and 0176 had given the Policy
step its grants of deleting and changing the chosen records of a page;
0174's is roles alone, as a create from a file's is.

## Decision

1. **The box** (`apps/studio/src/policy-bulk-create.tsx`, its change
   `policy-model.ts`'s `withBulkCreateRoles`): on the Policy step, after
   who may change chosen records together, "Who may create records from a
   file", a box for each role given create, none ticked, each read with a
   note of what the grant does -- a CSV file's lines created on the host
   page, a page of them in each request, every line checked first, then
   each created on its own under the create's own field grants, one that
   cannot be created named and the others created, a file that can end
   half created with nothing undone, and a file sent twice creating its
   records twice where no unique key refuses them. What it publishes is
   exactly `bulk.create { roles }`, no field list and nothing else of the
   policy changed, and no `bulk.create` while no box is ticked -- no `bulk`
   where it then names no grant.
2. **Where nothing is offered**, each saying why, by `createFit`'s own
   rule, asked through data-core's `offers` and `offeredFor`: a form that
   offers no create; a together child, though its policy grants the
   create its record's save uses; and, where the form offers one, while
   nobody may create.
3. **A grant the server refuses.** A ticked role that may no longer
   create keeps its box, described by why the server refuses it, until it
   is unticked, when its box leaves and the keyboard goes to the box drawn
   in its place, else to the one before, else to the policy check, the
   verdict the untick changed -- never to the top of the page, where the
   browser drops the focus of an element that leaves (`focus.ts`). A
   grant on a form that offers no create of one record -- left from a
   generation that offered one, or imported, naming somebody or nobody --
   is listed with a Remove, which takes the create grant alone and puts
   the keyboard on the policy check, as 0174's Remove does for a
   deletion.
4. **One rule for the two grants of roles alone.** The boxes and the
   notice of a grant the form cannot offer are `policy-bulk-roles.tsx`'s
   `RoleBoxes` and `StrayGrant`, taken out of 0174's `policy-bulk.tsx`,
   which draws a deletion's grant through them: which roles get a box, a
   refused one kept and described, where the keyboard goes when it is
   unticked away, and how a stray grant is listed and removed are one rule
   for both, each grant in its own words and under ids of its own. A
   change of chosen records names fields too, holds a tick of one kind
   alone, and draws its own (0176).
5. **Every grant kept through the others' edits.** A tick of a create box
   keeps who may delete and change chosen records, as their boxes keep
   this, each through `grantsNone`'s one reading of an empty `bulk`. A
   `bulk` that names no operation is still 0175's to judge, as 0183 left
   it: the deletion's notice lists one on a form that offers neither an
   update nor a delete of a record alone, one that offers a create alone
   included, since the server refuses it there.

## Consequences

**What it buys.** An administrator grants the creation of records from a
file to the roles that should have it, from the studio, nobody by
default, told why where a form cannot offer it; the box and the policy
check are one rule, `createFit`'s; and the Import CSV that 0185 built
reaches a form whose policy nobody wrote by hand.

**What it costs.**

- **Only roles already given create are offered**: a role that should
  create from a file is given create first, as a deletion's grant asks
  for delete.
- **A grant of roles, never of fields.** What a line writes is the
  create's own field grants, so a role given it may set from a file every
  field its create may write; narrowing a file's fields is narrowing that
  role's create.
- **One more group on the Policy step**, beside the two grants over
  chosen records, on every form that offers create, whether or not its
  hosts offer Import CSV.
- **A `bulk` naming no operation on a form that offers a create alone is
  still refused** by the server and listed to remove by the deletion's
  notice; the studio never writes one, since unticking the last box takes
  `bulk` out.
- **The change's boxes keep their own keyboard.** Who may change chosen
  records together draws its own boxes (0176), which the keyboard's move
  in 3 does not reach: an untick that takes one away -- a role that may
  no longer update, a field the form no longer binds -- moves the
  keyboard nowhere, and the browser drops it to the top of the page; one
  that disables a refused field's box moves it nowhere either.
- **Not a security boundary**, as 0183 said: whoever may create can send a
  create per line with the token the host gave their browser.
- **No picture shows it.** The pictures' own plane grants no `bulk`, and
  the Policy step's pictures are its operations, its row filters and a
  lookup's, so no README or guide picture changes.
- **The studio's browser gate has not measured it**: the new group's
  contrast, target sizes and width at 320 pixels are first measured in
  Chromium, Firefox and WebKit by CI.

**What it forecloses.** Nothing: a field list for a file's lines, were one
ever wanted, would be a later record's grant and a box beside this one.

## Alternatives considered

**A typed list of roles, as an action's.** Lost: every role must be one
given create, which a box per create role makes the only choice; a role
typed there that may not create would be refused at once, as 0174 found
for a deletion.

**Every role given create ticked by default.** Lost: absent is nobody's
throughout a policy (0011), and a grant that writes a page of records in
one request is decided, never inherited; a form published before this
record keeps the grant it had, none or one written by hand.

**A copy of the deletion's boxes and notice in the create's file.** Lost:
two copies of one rule -- which role gets a box, how a refused one is
kept, how a stray grant is removed -- that nobody would find disagreeing
until one changed; and the notice's id, copied, named both notices by the
deletion's sentence where a together child holds both grants.

**One component for all three grants.** Lost: a change names fields,
holds a tick of one kind alone and refuses fields by the server's
reasons; drawn through one component, the two grants of roles alone would
carry its fields and its held tick as options.

**Widening the `{}` rule to a form that offers a create alone, now that
the studio grants one**, which 0183 left until it did. Lost for now: it
is a change to the server's check, which the studio mirrors, and the
studio never writes a `bulk` that names nothing.

## Older records

Extended, not edited away: 0174 (its boxes and its notice of a grant the
form cannot offer are `policy-bulk-roles.tsx`'s, shared with a create
from a file's grant, and a refused box unticked away leaves the keyboard
on the box after it, else the one before, else the policy check); and
0183 (the studio grants `bulk.create`, so its cost that the studio offers
no box, an administrator writing the grant by hand, holds no longer).
