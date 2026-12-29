# 0245 — A list writes days, times and amounts as the person's region does, and never another value

- **Status:** accepted; amends [0241](0241-the-host-page-speaks-the-persons-language-and-a-text-is-its-own-key.md): a day and an amount are written by the browser's region, in English too; amends [0131](0131-a-person-types-a-grids-filter-as-a-line-and-sees-each-condition-as-a-chip.md): a chip says them as the list does, and the line keeps what is typed
- **Date:** 2026-12-29
- **Deciders:** Daniel Bacher
- **Verified by:** `apps/host/src/region.test.ts`: what each region writes, that nothing is rounded or
  moved, and that what has no such shape is as it is stored; `apps/host/src/grid-datasource.test.ts`:
  that a cell is written by what the server says its column holds and by nothing the value looks like;
  `apps/host/src/filter-terms.test.ts`: that a chip writes them the same way; and
  `apps/host/src/grid-theme.test.ts`: that no stylesheet of the page's sets an amount to the right.

## Context

A list showed what the server sends: `2025-05-19` and `4401.5000`. The open record beside it said
19.05.2025, since a browser writes a day in its own box as its region does, and four places after the
point are the column's, not an amount anybody writes. Once the page spoke German, the list was the
last of it that did not. Amounts stood to the left, so that 61.4000 and 69076.8000 looked alike until
they were read.

## Decision

**The region is the browser's, for every language.** `Intl` writes by the tag 0241 already sorts and
groups by: 19.05.2025 and 4'401.50 for a Swiss browser, 4.401,50 for a German one, 05/19/2025 and
4,401.50 for an American one, 19/05/2025 for a British one.

**What a column holds is the server's word.** `list.filterable` says of each field whether its values
are days, exact amounts or times, and whose clock those are on
([0104](0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md)).
Nothing is guessed from a value: a note that reads like a day stays as it was typed.

**The value is never another one.** The region groups the whole of an amount and gives its signs; the
places are the stored ones, since `Intl` rounds. Of the zeros at the end those past the second go. A day's digits are written into the region's order, without a `Date` that would
move it by a zone. A time is written in UTC and says so, as the form shows it and the filter counts its
days; one stored in no zone names none. What has no such shape, a year of five digits, a fraction of a
second, `NaN`, an amount of more than sixty digits before or after its point, is written as it is stored.

**Amounts stand to the right**, by AG Grid's own `rightAligned`: whole numbers do not, since most are
numbers of something, and an order 10422 is no 10'422.

**What a person types and what leaves the page stay exact.** The chip over a list says a condition as
the list does; the filter's line and its boxes keep what was typed, the form's box holds what is
stored, and Download CSV writes what it wrote.

## Consequences

**What it buys.** A list, its chips and the record beside it say one day in one way, and amounts can be
compared by looking at them. It holds for a language the page has not learned yet.

**What it costs.**

- An amount is on the page twice in two writings: 4'401.50 in the list and 4401.5000 in the form's box,
  whose digits are the stored ones.
- What the list shows is not what its filter's line takes: 4'401.50 typed there is refused with what to
  write, and `=` on the cell writes it.
- Two people looking at one list see different texts, and a picture sent from one to the other can be
  misread: 05/06/2026 is May to one and June to the other.
- A lookup's label that holds a day is the server's text, and still says 2025-05-19.
- A field whose list offers no filter on it is written as it is stored.
- Swiss amounts have the apostrophe the browser's data has, which has been one sign and another.
- Every test and picture that reads a list reads the region of the browser it runs in.

## Alternatives considered

- **By the page's language alone.** A Swiss reader would be shown 4.401,50, which reads as four and a
  bit, and an English one could not be told from an American.
- **English left as it was.** The list and the form's own date box beside it would go on disagreeing in
  the language most pages are read in.
- **Two places for every amount.** 0.1250 would be 0.13 in the list and 0.125 in the invoice.
- **The form's box written so too.** It is a text field of formancy's, held to the column's digits by a
  pattern; what it shows is what is saved.
- **The server writes them**, as it gives a form's words. It would have to be told the region, and a
  client that reads a list to calculate would have to read the amounts back.
- **A setting for the person.** Browsers have it.
