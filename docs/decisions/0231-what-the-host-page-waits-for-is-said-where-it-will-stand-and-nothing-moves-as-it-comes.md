# 0231 — What the host page waits for is said where it will stand, and nothing moves as it comes

- **Status:** accepted; extends [0146](0146-the-page-says-what-the-server-did.md), which keeps the rows on screen while the next are asked for: here there are none yet; amends [0227](0227-one-internet-connection-holds-three-of-the-live-demos-places-known-by-a-mark-and-not-by-its-address.md): a start is seen in the pressed person's row, and a refusal alone above the people; extended by [0233](0233-a-list-is-on-the-screen-sooner-since-nothing-waits-that-need-not-and-nothing-unseen-is-asked-for.md): the sign-in page stays until the workspace is there
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/host/scripts/browser/everyday.mjs`, in each browser: with a form's
  definition held back, its title stands where the form's own is once it has come.
  `apps/host/src/form-opening.test.tsx`: the words, the list's lines at the rows' height, no
  ring under reduced motion, and a refusal in the same place.
  `apps/host/src/persona-refusal.test.tsx`: the pressed button is busy, its row says what is
  waited for, and the others are unavailable. `apps/host/src/races.test.tsx`: a form that is
  its own child is one request. `apps/host/scripts/browser/demo.mjs`: in a
  narrow window nothing stands empty between the forms and the page. That the words come a
  third of a second late is seen by nobody but a reader of the stylesheet.

## Context

On the live demo, filmed on 2026-12-27, a press on _Sign in as Clara_ took 3.9 s and changed
one grey line, which moved every button under it; and a form chosen under Forms took 1.5 s to
its first row, for most of which the page was white but for its title and a line, in the
corner, both of which moved as the form came. The second is the server's first look at a
form's tables ([0041](0041-the-runtime-refuses-what-drift-blocks.md)), on a quarter of a CPU.

## Decision

**A wait is said where what is waited for will stand.** A form on its way has its title in
the bar, where its own will be, _Opening Order…_ under it, and the lines of a list at the
rows' height, fading out: how many rows come is not known, nor are the columns, so neither
is drawn.

**A press is answered on what was pressed.** The person's button turns a ring and is
`aria-busy`, what is waited for stands in the place of what they may do, and the other
buttons are unavailable until it is over.

**One ring, beside words and never alone**, and none where less motion is asked for.

**Nothing is said in the first third of a second.** An answer that quick would make it a
flash. Chosen, not measured.

**A form's children are asked for with it** and not after it, and a form that is its own
child, as an employee's reports are employees, is asked for once.

## Consequences

**What it costs.**

- A form that is refused has had its children asked for, for nothing.
- The first opening is no quicker for it: the demo took 1.5 s before and after, since the
  server looks at every one of those tables on the same quarter of a CPU. Where its
  answers wait on the network, they wait once and not twice.
- The lines promise a list, and a form without one says so only when it has come.

## Alternatives considered

- **A ring in the middle of the empty page.** The page stays empty, and everything moves as
  the form comes.
- **Grey bars where the words will be.** They say how many columns there are and how wide,
  which is not known, and they flicker in front of somebody all day.
- **A bar of progress.** Nothing here knows how far a start or a look at a table is.
