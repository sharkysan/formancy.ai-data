# 0218 — The host page calls a record what the list calls it

- **Status:** accepted; amends [0053](0053-a-host-deletes-a-record-from-its-detail-or-its-row-after-a-confirmation-in-place.md), [0107](0107-a-record-is-duplicated-into-a-new-one-of-the-fields-the-server-names.md), [0141](0141-a-lookups-record-opens-below-the-record.md), [0142](0142-a-records-child-forms-are-tabs-beside-it.md), [0166](0166-a-person-chooses-a-pages-records-by-a-column-of-boxes-and-runs-an-action-over-them-from-a-bar-above-the-grid.md), [0180](0180-a-new-record-is-a-row-pinned-under-the-page-and-tab-past-its-last-cell-creates-it-and-opens-the-next.md) and [0217](0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md): what each has the page say of a record names it by its key; amends [0090](0090-a-hosts-workspace-can-drill-down-one-level-at-a-time-with-a-trail-back.md) and [0110](0110-a-form-that-is-its-own-child-is-shown-as-a-tree-of-its-records.md): a record with no name of its own is its key in the trail and the tree; amends [0135](0135-a-lookup-field-filters-by-the-record-it-refers-to.md) and [0179](0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md): a lookup's record the page has no label for is its key in a cell, a filter's panel and a chip; extended by [0232](0232-a-record-opens-with-its-lookups-names-from-the-list-that-said-them-or-asked-for-before-it-is-drawn.md): and in a form over its record
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** the first group needs no database: each rule in brackets
  below was broken on its own on 2026-12-25, its case watched failing and the
  file put back. The second ran first in CI.
  - `packages/data-client/src/record-key.test.ts` -- a token is its key's
    value, a composite key's values with a comma and a space between them, and
    an escaped character itself (with the token returned, and with the prefix
    cut off and nothing decoded), and what does not decode is as it was (with
    the prefix cut off).
  - `apps/host/src/words.test.tsx` -- a sentence of the page's names a record by
    its key, as plain text (with the token drawn, and with the key set as code),
    and text that looks like a token is left alone (with it read as one).
  - Each name built outside a sentence, in the file that builds it (each with
    its token left in): a row's box (`chosen-rows.test.ts`) and its Delete
    (`choose-column.test.tsx`), a row created under the page
    (`grid-edit.test.ts`), what a check found (`unknown-notice.test.ts`), what a
    save created and the form of a row under a record
    (`last-save-line.test.tsx`), a cell's editor (`lookup-editor.test.tsx`) and
    a record in the tree (`record-tree.test.tsx`).
  - A lookup's record with no label, in its cell (`grid-datasource.test.ts`,
    with text that looks like a token read as one too), its editor and that
    editor's list (`lookup-editor.test.tsx`), its column's filter
    (`filter-panel.test.tsx`), a chip (`filter-terms.test.ts`), and two records
    of one label told apart (`filter-panel.test.tsx`).
  - `apps/host/src/demo-tools.test.tsx` -- Record token is described by an
    example (with the example not tied to the field), and Load sends what was
    typed.
  - The host page's suites over both engines, among them
    `apps/host/src/delete-rows.test.tsx`, `drill.test.tsx` and
    `together.test.tsx`, the browser gate and `apps/host/src/guide.test.tsx`
    find every record by such a name; and `plane.test.tsx` holds what is sent.

  **Not mechanically enforced:** that a sentence written later names its record
  as `{ record }` rather than putting the token into its text.

## Context

A list shows an order as 38. Everything else on the host page called it
`k1:38`: its heading and tab, "Delete Order `k1:38`?", "Saved Order `k1:38`
(Notes).", the box that chooses it and the cell that edits it. `k1:` is the
version of the codec that spells a key as one string
([0012](0012-a-lookup-token-is-a-reference-not-a-permission.md)). It is there for
a program: it lets a stored answer be read years later, and it means nothing to
the person at the desk, who has to see that the 38 they pressed and the `k1:38`
they are asked about are one order. A key of two columns was worse, `k1:1,1001`,
and one with an umlaut, `k1:Z~00FCrich`, worse still. Two reviews of the page,
each by somebody who had not built it, named it as something nobody could read.

The token was drawn because it was at hand: it is what the page holds, compares
and sends.

## Decision

**Wherever the page names a record to a person, it says the record's key, as the
list shows it**: "Order 38", "Order line 1, 2", "Town Zürich". Plain text, in
the sentence's own type, not set as code. That holds for headings, tabs, the
trail, the lines, the questions, the notices, and the names a screen reader
hears of a box, a button, a pane and a cell's editor.

**One function says it**: `recordKey(token)`, in `@formancy/data-client`, since a
host application that draws its own page has the same need. It decodes the token
with data-core's own decoder and joins the values by a comma and a space; it
reads nothing of the codec itself. What does not decode -- a token of a later
codec -- is returned as it is, since it is still the only name there is.

**A record is told from text by the page, never by its look.** A sentence's
parts are text or `{ record: token }` (`apps/host/src/leave.ts`), and only the
second is decoded: a product somebody named `k1:38` keeps its name. No sentence
sets anything as code any more, so the part that did is gone.

**A lookup's record is named by its label, and by its key where there is no
label**: not read yet, or of a record this person may not see. So it is in its
cell, in the cell's editor, in its column's filter, on a chip and in the question
over a change of chosen records. Two records of one label are told apart by
their keys in the column's filter.

**A record with a name of its own keeps it where it had it**: "Customer Muster
AG" in Drill down's trail and the tree
([0090](0090-a-hosts-workspace-can-drill-down-one-level-at-a-time-with-a-trail-back.md)),
and nowhere further.

**The token stays the token** in everything sent, compared, kept in memory and
used as an element's id; in a filter written as text, which the line reads back;
in a CSV file, which an import reads back; in the server's own sentences; and in
the audit.

**Record token, behind For the demo, still takes the token**
([0146](0146-the-page-says-what-the-server-did.md)),
and says how the names the page shows are typed: "For example `k1:38` for the
record called 38, or `k1:1,2` for the one called 1, 2."

## Consequences

**What it buys.** The order pressed, the order opened, the order asked about and
the order saved are called the same, by the number a person reads out on the
telephone.

**What it costs.**
- A token can no longer be read off the page. Whoever needs one -- to load a
  record by it, to hand it to somebody else, to write a request by hand -- types
  `k1:` and the key, and for a key that holds anything but letters, digits, `-`,
  `.` and `_` the page's example does not say how. The key alone is refused
  there, in the server's words for what is no token.
- The page says 38 and the server's sentences and a filter written as text say
  `k1:38`, where they name a record at all.
- Two keys can read the same: `a, b` with `c`, and `a` with `b, c`. Both are
  called "a, b, c", and only the rows' other cells tell them apart; what is
  pressed is still the one meant.
- An empty key, or one of spaces, leaves nothing after the form's title, and a
  character that cannot be seen is not shown, as in the list; the token spelled
  both out.
- A key nobody knows by heart, a UUID, is no easier to read than before.
- Whoever finds the host page's controls by their names, in a test or a script
  of their own, finds them by new ones.

**What it forecloses.** A name on the page that is read back as a token.

## Alternatives considered

- **Cutting `k1:` off in the page.** Two lines, and right for a number. A
  composite key keeps its bare comma, an escaped character its escape, text that
  starts the same way loses its start, and a second place knows the codec.
- **The record's own name everywhere**, "Customer Muster AG". The page knows it
  only for the open record's form, from a field picked by a rule a person did
  not choose, and a save can change it under a line that has named the record. In a
  row of a grid the cells beside the button say it already.
- **The function in the host page alone.** Another host application would write
  the first alternative.
- **A field of the server's answer.** The key is in the token the page already
  holds, and every plane would have one more thing to version.
- **Record token taking 38 too.** It would have to guess whether what was typed
  is a token or a key, and a composite key's comma is a value's as well.
- **The token in a tooltip.** It is heard with every name by whoever cannot see
  the page, and found by nobody else.
