# Status

Which release Formancy Data is at, what that release added, where `main`'s
changes since are listed, and what is not yet measured or read by hand. [The
README](../../README.md#status) gives the short version.

**Status: 0.6.0, the sixth release, out on 2026-12-12.** Over 0.5.0 it adds
the host page's Records grid editing the open record in its row, saved
when the row is left
([0179](../decisions/0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md));
a new record as a row under the page, so records are entered row after
row without leaving the grid
([0180](../decisions/0180-a-new-record-is-a-row-pinned-under-the-page-and-tab-past-its-last-cell-creates-it-and-opens-the-next.md));
a lookup searched in its cell, over the very source the record's form
asks
([0181](../decisions/0181-a-lookup-is-edited-in-its-cell-by-a-combobox-over-the-forms-lookup-source.md));
a lookup's first Open beside its box
([0157](../decisions/0157-a-lookups-first-open-sits-beside-its-field.md));
and every `@formancy/*` dependency at formancy's 0.14.0, generated forms
staying on spec 5
([0118](../decisions/0118-generated-forms-move-to-spec-5-for-help-text-from-column-comments.md)).
[`CHANGELOG.md`](../../CHANGELOG.md)'s 0.6.0 section says what else changed,
what to do when upgrading from 0.5.0, and what is knowingly missing; its
*Unreleased* says what is on `main` since. The examples page at
https://formancy.ai/data/examples/
([0069](../decisions/0069-the-examples-page-is-served-at-formancy-ai-data-examples.md))
and the [live demo](live-demo.md) at https://formancy.ai/data/demo/
([0070](../decisions/0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md))
are deployed by Cloudflare from `main`, not from a release. Each line
under [*What it does*](capabilities.md) links the decision record whose **Verified by**
names what fails when the line stops being true. Not yet: performance
figures measured on this release -- [the performance page](../performance.md)
describes 0.1.0
([0084](../decisions/0084-a-release-does-not-wait-for-the-performance-figures-to-be-measured-again.md))
-- and any for a page of records, a file of them, the menu of forms, a
delete, a save, an action or a change of chosen records; a host page on another origin run in a browser; a run through a real
Cloudflare tunnel; anything that reads what Cloudflare sends at the
examples page's address, which was read by hand once, on 2026-10-16, or
a sign-in to the live demo on Cloudflare, which was read by hand on
2026-10-19
([0088](../decisions/0088-the-demo-image-makes-postgresqls-socket-directory-at-every-start-and-the-gate-runs-it-with-run-empty.md));
a test that logs in as an Entra principal; and a licence a lawyer has
reviewed.
