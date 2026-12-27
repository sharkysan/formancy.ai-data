# 0237 — A list says of how many rows its page is, and any page is a number away

- **Status:** accepted; amends [0047](0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md): the pager names the page and how many there are, and goes to any of them, where it stepped back and on; amends [0108](0108-a-forms-list-pages-after-the-last-row-it-showed-found-again-by-its-key.md): where the row a page comes after is gone, the host page asks for the page by its place and says that its rows moved up, where the list started again at its first page; amends [0146](0146-the-page-says-what-the-server-did.md): a refused list's rows stand under pages that wait, said in words that name no button
- **Date:** 2026-12-27
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/host/src/pages.test.tsx`: which ways are offered, where a number goes,
  that what is no page puts back the page shown, one number typed after another, watched
  failing with the second put beside the first, and none drawn for one page.
  `use-list-total.test.tsx`: when a list is counted, and never twice for one list, for another
  order of it or for a page that says the number itself. `grid-datasource.test.ts`: a page
  asked for by its place, and the words of the line. `use-held-rows.test.tsx`: AG Grid moved to
  a page past every row it was shown, and the last page turned to winning over one on its way,
  each watched failing without. Over both
  engines, whose first run was CI's: `workspace.test.tsx`, a list of four pages turned by its
  number, to the last and back, with one count sent; and the row a page comes after deleted.
  In each browser: `apps/host/scripts/browser/paging.mjs`, the number chosen whole as its page
  comes, and the pages on one row down to 320 pixels; and `demo.mjs` over the demo's own data.

## Context

The foot of a list said "Rows 1–50; more follow." beside Previous rows and Next rows. How many
orders there are, how far in one is and how to get to the end were not to be had, and a list
of twelve rows had both buttons too, faint, for nothing. Since 0236 the server counts a list
up to ten thousand rows, by a request of its own, and answers a page by its place.

## Decision

**The line says of how many rows the page is**: "Rows 151–200 of 420." Past what is counted it
says "of more than 10,000". A list all on one page says its rows alone, as it did.

**The pages stand at the end of the line, where there is more than one**: first, previous,
_Page 4 of 9_, next, last. The number can be typed over. Enter goes there, and so does leaving
it, since the number pad of a phone may have no Enter. A number past the last goes to the
last. Escape, or what is no page, puts back the page shown.

**The page turned to last is the one shown.** Three quick presses of Next are three pages: the
page on its way is where the next goes on from, and the server is told to stop the ones
nobody waits for. A second press sent nothing before.

**The count is asked for once, after a list's first page has answered that more follow.** No
page waits for it. Turning pages and sorting ask for none, and the last page says the number
itself. After a save, a delete or an action it is asked for again, and the number there was
stands meanwhile, less the record a delete took.

**Where nobody knows how many there are, the list is walked as before.** The count may have
been refused, or the server may be from before 0236. The number is then read and not typed
over, and the last page says why it cannot be gone to.

**A page whose row before it is gone is asked for by its place**, and the line says "The record
before these rows is gone, so the rows after it have moved up." Only past ten thousand rows
does the list still start again at its first page.

## Consequences

**What it costs.**

- One count for each list with more than a page, and one after each change made on it. What
  it reads is in 0236.
- The first page's sentence changes as the count comes, so a screen reader hears the line
  twice for a list with more than a page.
- A record moved up onto the page before is not shown on the page asked for. The line says
  that the rows moved, and not which one did.
- A page turned to that is no longer there, since its rows were deleted by somebody else, is
  looked for a page at a time from there back.
- In a list of more than ten thousand rows there is no last page, and a number reaches page
  200. Next goes on from there. Sorted the other way, the end comes first.
- The buttons are drawn as signs, and are named in words to a screen reader and under the
  pointer.
- A number typed and left by a press on a row turns the page and opens the row of the page
  before.
- No key turns a page from within the list. Next is four presses of Tab away.

## Alternatives considered

- **Rows loaded as the person scrolls.** The list would have no end to reach, and "the row
  from page 7" no place to go back to.
- **The number of rows beside the pages and not in the line.** The line would then not change
  as the count comes. It would say "more follow" beside the number that says it better.
- **A field to type in while the count is not there.** A number typed for a page nobody
  knows to be there would show an empty one.
- **A number given up as it is left.** It was built so first. On a phone it could then not be
  sent at all.
- **The count awaited with the first page.** Every list would be later by its count.
