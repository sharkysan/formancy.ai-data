# Status

Which release Formancy Data is at, what that release added, where `main`'s
changes since are listed, and what is not yet measured or read by hand. [The
README](../../README.md#status) gives the short version.

**Status: 0.7.1, a security release, out on 2026-12-23.** It is 0.7.0 with
every image on Node 26.15.1, the first 26 without a critical flaw in
`JSON.parse` that 0.7.0's server image has
([CVE-2026-143945](https://github.com/advisories/GHSA-x786-6gw9-p85p)): a
container that runs 0.7.0's is replaced. Over 0.6.0, 0.7.0 added
the host page's Import CSV, which gives each column of a CSV file its
field, checks every line and creates each on its own
([0185](../decisions/0185-the-host-page-creates-records-from-a-csv-file-after-the-person-maps-its-columns-and-sees-what-each-line-will-do.md)),
granted on the studio's Policy step
([0186](../decisions/0186-the-studio-grants-who-may-create-records-from-a-file-a-box-for-each-role-given-create.md))
and run through the runtime plane a page at a time
([0183](../decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md));
a lookup offering only the rows its condition admits
([0189](../decisions/0189-a-lookup-offers-a-person-only-the-rows-its-condition-admits-and-a-value-already-chosen-stays-and-shows-its-label.md))
or narrowed by another field of its record
([0191](../decisions/0191-a-lookup-may-be-narrowed-by-another-field-of-its-record-and-a-save-checks-the-value-the-record-will-hold.md),
[0193](../decisions/0193-a-form-that-narrows-a-lookup-is-generated-in-spec-7-and-the-host-page-forwards-its-answers.md));
every `@formancy/*` dependency at formancy's 0.15.0; and every image on
Node 26
([0190](../decisions/0190-every-image-runs-an-exact-node-26-the-active-lts-and-the-packages-suites-run-on-it.md)).
[`CHANGELOG.md`](../../CHANGELOG.md)'s 0.7.1 and 0.7.0 sections say what else changed,
what to do when upgrading from 0.6.0, and what is knowingly missing; its
*Unreleased* says what is on `main` since. The examples page at
https://formancy.ai/data/examples/
([0069](../decisions/0069-the-examples-page-is-served-at-formancy-ai-data-examples.md))
and the [live demo](live-demo.md) at https://formancy.ai/data/demo/
([0070](../decisions/0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md))
are deployed by Cloudflare from `main`, not from a release. Each line
under [*What it does*](capabilities.md) links the decision record whose **Verified by**
names what fails when the line stops being true. [The performance
page](../performance.md) was measured on 0.7.0's code, with tedious 20.3.7. Not yet:
performance figures for a page of records, a file of them, the menu of forms, a
delete, a save, an action or a change of chosen records; a host page on another origin run in a browser; a run through a real
Cloudflare tunnel; anything that reads what Cloudflare sends at the
examples page's address, which was read by hand once, on 2026-10-16, or
a sign-in to the live demo on Cloudflare, which was read by hand on
2026-10-19
([0088](../decisions/0088-the-demo-image-makes-postgresqls-socket-directory-at-every-start-and-the-gate-runs-it-with-run-empty.md));
a test that logs in as an Entra principal; and a licence a lawyer has
reviewed.
