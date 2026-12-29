# Status

Which release Formancy Data is at, what that release added, where `main`'s
changes since are listed, and what is not yet measured or read by hand. [The
README](../../README.md#status) gives the short version.

**Status: 0.10.0, the tenth release, out on 2026-12-30.** Over 0.9.1 it moves every
`@formancy/*` dependency to formancy's 0.21.0, with which a number typed with a decimal comma is
stored as that number, and says what a write takes of a form, for a page in Vue as in React
([0246](../decisions/0246-a-published-form-runs-in-vue-and-what-a-write-takes-is-the-clients-to-say.md)),
and what a refusal is made of, for a page in another language
([0243](../decisions/0243-a-refusal-is-said-in-the-pages-language-found-by-its-english-and-a-sentence-with-a-gap-says-what-it-is-made-of.md)).
0.9.1, a security release, came out on 2026-12-29. Where an application makes the
server itself and gives the administrator's plane an audit sink that waits, a request that
was refused could have its route run all the same, at any version up to 0.9.0; 0.9.1 mends
that, with Fastify 5.12.10. 0.9.0, the ninth release, came out on 2026-12-27: over 0.8.1 it
reads what a server is given at its start strictly, and says which connections are unprotected
([0228](../decisions/0228-what-a-server-is-given-is-read-strictly-and-what-it-leaves-unprotected-is-said-at-its-start.md)),
and moves every `@formancy/*` dependency to formancy's 0.18.0. 0.8.1, a security release,
came out on 2026-12-25: a person signed in, who may
update a form and write its state field, could set a state their roles may not move it
to, in every version from 0.4.0 to 0.8.0; 0.8.1 mended that
([0224](../decisions/0224-a-write-decided-from-a-record-read-at-another-version-is-stale-and-nothing-is-sent.md)),
and a server at one of them is replaced. 0.8.0, the eighth release, out the same day,
added over 0.7.1
the host page's everyday page, the list and the record side by side
([0210](../decisions/0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md)),
rows at one of three heights
([0209](../decisions/0209-a-person-chooses-how-close-together-the-host-page-draws-its-records.md)),
a filter behind each column's header
([0205](../decisions/0205-a-column-is-filtered-from-a-funnel-in-its-header-and-the-typed-line-is-behind-as-text.md),
[0208](../decisions/0208-a-columns-panel-ticks-several-of-its-values.md)),
a search that runs as you type
([0199](../decisions/0199-a-search-is-applied-when-the-typing-stops-and-has-no-button.md))
and a record's next step as a button under its state
([0213](../decisions/0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md));
the host page, the studio and the examples page in formancy's light room, with
every `@formancy/*` dependency at formancy's 0.17.0 then
([0214](../decisions/0214-the-apps-are-light-as-formancys-room-is-and-no-stylesheet-writes-a-colour-of-its-own.md));
a list that stops in the database when nobody waits for it
([0198](../decisions/0198-a-page-of-records-nobody-waits-for-stops-in-the-database.md));
and a filter's condition over several values of a field
([0206](../decisions/0206-a-filters-condition-may-hold-several-values-of-a-field.md)).
0.7.0's server image has a critical flaw in Node's `JSON.parse`
([CVE-2026-143945](https://github.com/advisories/GHSA-x786-6gw9-p85p)), which
0.7.1 mended: a container that still runs it is replaced.
[`CHANGELOG.md`](../../CHANGELOG.md)'s 0.10.0, 0.9.1, 0.9.0, 0.8.1 and 0.8.0 sections say what else changed,
what to do when upgrading, and what is knowingly missing; its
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
