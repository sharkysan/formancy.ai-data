# Architecture decision records

Every decision here was actually made, in the order the numbers suggest, while
building Formancy Data. Where a decision was reversed or narrowed later, the
record says so and points at the one that superseded it. Where a decision rests
on one made in formancy.ai, the record cites it as `formancy.ai NNNN` with a
link, and does not restate it.

## Why these exist

Two audiences:

1. **Contributors**, who need to know why the obvious simpler thing was not
   done, so they do not helpfully undo it.
2. **Customers and evaluators**, deciding whether to build on this module, who
   want the reasoning and not just the result — especially about the licence
   and about what the module refuses to do with their database.

## Format

[MADR](https://adr.github.io/madr/)-shaped, trimmed to what is load-bearing:

```markdown
# NNNN — Title in the imperative

- **Status:** accepted | superseded by NNNN | reversed
- **Date:** YYYY-MM-DD
- **Deciders:** who
- **Verified by:** the tests, gates or files that hold this decision in place

## Context

The forces. What was true when the decision was made.

## Decision

What was decided, in one or two sentences.

## Consequences

What this buys, what it costs, and what it forecloses. The cost paragraph is
not optional: a record with no downside is marketing, not a decision.

## Alternatives considered

Each with the reason it lost.
```

**Verified by** is the field that distinguishes a decision record from an
opinion. If a decision is load-bearing, something in the repository fails when
it is violated — a test, a CI gate, a script the workflow runs. A record whose
only enforcement is "we remember" says so plainly.

## Index

| # | Decision | Status |
|---|---|---|
| [0001](0001-a-paid-module-in-its-own-repository.md) | A paid module lives in its own repository, under its own licence | accepted; extended by 0048 |
| [0002](0002-depend-on-upstream-never-copy-it.md) | Depend on released upstream packages at exact versions; never copy them | accepted; spec 4 window closed, 0042; extended by 0055; narrowed by 0116 |
| [0003](0003-real-databases-in-every-test-run.md) | Database behaviour is proved against real servers, on both engines, in every run | accepted; narrowed by 0067, 0074; extended by 0073 |
| [0004](0004-a-snapshot-says-what-it-could-not-see.md) | A metadata snapshot says what it could not see, and is made in one place | accepted; narrowed by 0027; extended by 0049, 0158, 0170 |
| [0005](0005-one-fixture-written-twice.md) | One business model, written twice, and one comparator both adapters answer to | accepted; extended by 0026, 0027, 0034, 0043, 0049, 0056, 0152, 0158, 0170 |
| [0006](0006-postgres-discovery-reads-pg-catalog.md) | PostgreSQL discovery reads pg_catalog, and says what the account may not use | accepted; narrowed by 0027; extended by 0049, 0057, 0067, 0077, 0158, 0170 |
| [0007](0007-sqlserver-discovery-and-what-it-hides.md) | SQL Server discovery reads the catalog views, and names each thing they hide | accepted; narrowed by 0026, 0027, 0067; extended by 0049, 0068, 0158 |
| [0008](0008-exact-values-travel-as-strings.md) | Exact values travel as strings, are canonical, and are never rounded | accepted; narrowed by 0026, 0028; extended by 0079, 0182 |
| [0009](0009-generation-is-deterministic-and-says-what-it-chose.md) | A form is generated deterministically, and says what it chose and what it refused | accepted; narrowed by 0026, 0027, 0042, 0056; extended by 0066, 0109, 0137, 0152, 0155, 0159 |
| [0010](0010-drift-is-classified-against-the-bindings.md) | Drift is classified against the bindings | accepted; narrowed by 0026, 0027, 0028, 0041, 0049, 0050, 0158; extended by 0030, 0051, 0068, 0111, 0152, 0159, 0170, 0189, 0191 |
| [0011](0011-every-operation-carries-a-trusted-policy-context.md) | Every operation carries a trusted policy context | accepted; extended by 0043, 0050, 0112, 0159 |
| [0012](0012-a-lookup-token-is-a-reference-not-a-permission.md) | A lookup token is a reference, not a permission | accepted; narrowed by 0028, 0056; extended by 0044, 0061, 0085, 0184, 0189, 0191 |
| [0013](0013-published-configuration-is-files-with-link-based-swap.md) | Published configuration is files, and compare-and-swap is a hard link | accepted; extended by 0030, 0065, 0126; narrowed by 0062 |
| [0014](0014-host-identity-is-verified-offline.md) | Host identity is a token verified offline, with a pinned algorithm | accepted; extended by 0059; narrowed by 0101 |
| [0015](0015-a-record-operation-is-one-guarded-statement.md) | A record operation is one guarded statement, canonical in and out, never retried | accepted; narrowed by 0041; extended by 0031, 0043, 0044, 0050, 0079, 0113, 0160; narrowed by 0155; extended by 0165, 0173, 0175, 0183 |
| [0016](0016-postgres-operations.md) | PostgreSQL operations: canonical text in and out, every name from pg_catalog | accepted; narrowed by 0028, 0040, 0041, 0156; extended by 0031, 0043, 0044, 0050, 0051, 0061, 0078, 0160 |
| [0017](0017-sqlserver-operations.md) | SQL Server operations: one guarded batch, and a write reported done only when the table holds it | accepted; narrowed by 0026, 0028, 0031, 0040, 0041; extended by 0027, 0031, 0043, 0044, 0050, 0051, 0061, 0160 |
| [0018](0018-one-planner-turns-answers-into-requests.md) | One planner turns answers into requests, and leaves membership to the database | accepted; narrowed by 0028, 0041, 0095; extended by 0040, 0043, 0044, 0050, 0155, 0159, 0189, 0191 |
| [0019](0019-a-published-form-is-checked-every-time-it-is-read.md) | A published form is one bundle, checked every time it is read; a form reaches only allowlisted databases | accepted; extended by 0030, 0041, 0042, 0045, 0062, 0074 |
| [0020](0020-administration-is-a-separate-plane.md) | Administration is a separate plane, held by a role in the host's token | accepted; extended by 0033, 0065, 0099 |
| [0021](0021-generated-forms-preview-in-both-frameworks.md) | Generated forms are previewed in both frameworks, generated in the browser from a captured snapshot | accepted; narrowed by 0029; extended by 0058, 0069; extended by 0246 |
| [0022](0022-the-runtime-plane-asks-the-policy-every-time.md) | The runtime plane asks the policy on every request, and removes only the echo it can prove | accepted; narrowed by 0031, 0040, 0098, 0156; extended by 0041, 0044, 0045, 0050, 0112, 0117; narrowed by 0183 |
| [0023](0023-the-audit-trail-is-operational-not-evidence.md) | The audit trail is operational, never holds a value, and is not evidence | accepted; extended by 0031, 0033, 0044, 0045, 0050, 0079, 0112, 0113, 0155, 0161, 0165, 0173, 0175, 0183 |
| [0024](0024-the-studio-speaks-only-the-admin-plane.md) | The studio speaks only the administrator plane, holds the token in memory, and edits presentation with its own controls | accepted; narrowed by 0030; extended by 0032, 0052, 0058, 0060, 0062, 0065, 0075; palette copy reversed by 0096; extended by 0138 |
| [0025](0025-each-adapter-owns-its-driver.md) | Each adapter package owns its driver, and one suite runs the whole product on both engines | accepted; extended by 0061, 0074 |
| [0026](0026-name-every-column-fact-the-engines-disagree-on.md) | Name every column fact the two engines disagree on, and check values in the column's own unit | accepted; narrowed by 0040; extended by 0184 |
| [0027](0027-a-snapshot-says-what-its-account-may-do.md) | A snapshot says what its account may do, and whose it is | accepted; extended by 0049, 0155, 0158, 0189, 0191 |
| [0028](0028-filters-labels-and-refusals-mean-the-same-on-both-engines.md) | Row filters, labels and refusals mean the same on both engines | accepted; narrowed by 0067, 0156; extended by 0079, 0184, 0189 |
| [0029](0029-a-host-renders-a-published-form-through-one-client.md) | A host renders a published form through one client of the runtime plane | accepted; narrowed by 0031, 0047, 0060, 0066, 0085, 0243; extended by 0032, 0058, 0117, 0161 |
| [0030](0030-presentation-is-a-patch-over-the-generated-base.md) | Presentation is a patch over the generated base, kept beside it, and carried to the next base by what each field stands for | accepted; narrowed by 0033, 0039, 0041, 0042, 0066; extended by 0062, 0075, 0105, 0119, 0129, 0143, 0150, 0155, 0159, 0191, 0242 |
| [0031](0031-an-answer-lost-after-a-write-is-unknown.md) | An answer lost after a write is unknown, carried to the host as such, and never replayed by anything here | accepted; extended by 0040, 0041, 0047, 0050, 0053, 0058, 0113, 0155, 0160, 0161, 0162, 0165, 0173, 0175, 0183 |
| [0032](0032-a-clean-install-is-the-composed-stack-and-ci-runs-its-guide.md) | A clean install is the composed stack behind one proxy, and CI runs its guide | accepted; extended by 0035, 0037, 0046, 0051, 0059, 0071, 0102; narrowed by 0072, 0083 |
| [0033](0033-the-administrator-plane-is-audited.md) | The administrator's plane is audited like the runtime, one event per request | accepted; extended by 0060, 0062, 0065, 0099 |
| [0034](0034-performance-is-measured-through-the-shipped-server-and-held-without-a-clock.md) | Performance is measured through the shipped server against a sized lookup table, and held without a clock by rows read and round trips | accepted; narrowed by 0061, 0063, 0071, 0084; extended by 0061 |
| [0035](0035-a-release-report-is-derived-from-the-run-that-gated-it.md) | A release report is derived from the run that gated the release, and says what it did not test | accepted; extended by 0034, 0058, 0064, 0067, 0068, 0164; SBOM by 0092; publishing split by 0230 |
| [0036](0036-a-merged-branch-is-deleted-by-the-merge.md) | A merged branch is deleted by the merge, and only by the merge | accepted |
| [0037](0037-cloudflare-is-the-edge-not-the-runtime.md) | Cloudflare is the edge, not the runtime: one locally-managed tunnel with generated doors, and a server that refuses a path a proxy could read differently | accepted; extended by 0045, 0069; narrowed by 0070, 0071 |
| [0038](0038-readme-pictures-are-taken-by-a-script-and-held-to-the-text-they-show.md) | README pictures are taken by a script from states the product reaches, and held to the text they show | accepted; extended by 0058, 0072, 0168, 0169; narrowed by 0062, 0172 |
| [0039](0039-a-publish-says-what-happens-to-the-grants-of-reassigned-keys.md) | The server refuses a publish whose keys now name other columns, unless it says what happens to their grants | accepted; extended by 0043, 0062, 0065 |
| [0040](0040-instants-and-times-are-read-to-the-shape-and-an-unedited-one-is-never-written.md) | Instants and times are read to formancy's shape on both engines, and an unedited one is never written back | accepted; narrowed by 0041; extended by 0041, 0079, 0182 |
| [0041](0041-the-runtime-refuses-what-drift-blocks.md) | The runtime refuses what drift blocks in the form's own table, decided over a description read in each request, and every write holds the table to it | accepted; extended by 0044, 0050, 0051, 0155, 0159, 0160, 0161, 0170 |
| [0042](0042-generated-forms-stay-on-spec-3-after-spec-4-is-released.md) | Generated forms stay on spec 3 after spec 4 is released | superseded by 0118 |
| [0043](0043-a-child-forms-rows-are-reached-only-through-a-parent-its-policy-admits.md) | A child form's rows are reached only through a parent its policy admits | accepted; extended by 0044, 0050, 0079, 0155, 0160 |
| [0044](0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md) | A form's records are listed a page at a time under its read policy, searched and paged as a lookup is | accepted; narrowed by 0056; extended by 0079, 0099, 0104; narrowed by 0108; extended by 0110, 0136; amended by 0198, 0236 |
| [0045](0045-the-runtime-plane-lists-the-forms-a-person-may-read-and-nothing-about-the-others.md) | The runtime plane lists the forms a person may read, and nothing about the others | accepted; extended by 0050, 0109, 0143, 0155 |
| [0046](0046-a-built-app-carries-the-licence-and-notice-texts-of-everything-it-bundles.md) | A built app carries the licence and notice texts of everything it bundles | accepted; extended by 0069, 0072 |
| [0047](0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md) | A host's workspace lists, opens and edits records in linked grids, on the runtime plane alone | accepted; extended by 0050, 0058, 0070, 0080, 0115; narrowed by 0053; amended by 0097; extended by 0106, 0107, 0108, 0109, 0110, 0131, 0142, 0144, 0145, 0146; amended by 0151; narrowed by 0155; extended by 0162, 0166; narrowed by 0168; extended by 0174; narrowed by 0179; extended by 0185; amended by 0199; amended by 0201; extended by 0210; amended by 0216, 0237 |
| [0048](0048-the-licence-is-in-force-before-a-lawyer-has-read-it.md) | The licence is in force before a lawyer has read it | accepted; extended by 0054; amended by 0064 |
| [0049](0049-a-snapshot-says-whether-its-account-may-delete-and-what-refers-to-each-table.md) | A snapshot says whether its account may delete from each table, and every foreign key that refers to it | accepted; narrowed by 0050; extended by 0056 |
| [0050](0050-a-record-is-deleted-one-at-a-time-by-its-token-and-the-version-its-person-read.md) | A record is deleted one at a time, by its token and the version its person read, under the form's policy, in one guarded statement | accepted; narrowed by 0067, 0113; extended by 0051, 0052, 0053, 0057; narrowed by 0155; extended by 0159, 0173 |
| [0051](0051-a-delete-reaches-other-tables-only-through-foreign-keys-the-policy-names.md) | A delete reaches other tables only through foreign keys the policy names, each with what it does | accepted; narrowed by 0067; extended by 0052, 0053 |
| [0052](0052-the-studio-says-before-publication-who-may-delete-and-what-a-delete-also-does.md) | The studio says before publication who may delete and what a delete also does, and asks for each foreign key by name | accepted; extended by 0058, 0163 |
| [0053](0053-a-host-deletes-a-record-from-its-detail-or-its-row-after-a-confirmation-in-place.md) | A host deletes a record from its detail or its row, after a confirmation in place, and says what the server did | accepted; extended by 0058; narrowed by 0155; extended by 0162, 0174; amended by 0218 |
| [0054](0054-version-1-1-names-the-address-for-a-redistribution-agreement-too.md) | Version 1.1 of the licence names the address for a redistribution agreement too | accepted |
| [0055](0055-an-upstream-release-is-adopted-the-day-it-is-published.md) | An upstream release is adopted the day it is published, and only upstream is exempt from the release age | accepted |
| [0056](0056-a-key-the-database-fills-is-never-written-and-a-uuid-is-ordered-as-each-engine-orders-it.md) | A key the database fills is never written by a form unless the person gives another part of it, and a uuid is ordered as each engine orders it | accepted |
| [0057](0057-a-key-of-one-column-filled-by-a-never-repeating-default-counts-as-numbered.md) | A key of one column that `gen_random_uuid()` or `newsequentialid()` fills, and no foreign key includes, counts as one the database numbers | accepted |
| [0058](0058-the-browser-gates-run-in-chromium-firefox-and-webkit-and-each-fact-the-browsers-disagree-on-is-named-and-held.md) | The browser gates run in Chromium, Firefox and WebKit, and each fact the browsers disagree on is named and held | accepted; extended by 0072, 0083, 0178 |
| [0059](0059-the-host-identity-key-is-a-set-selected-by-kid-and-read-again-on-sighup.md) | The host identity key is a set selected by kid, read again from its file on SIGHUP, and nothing is fetched | accepted |
| [0060](0060-the-runtime-plane-answers-the-origins-an-operator-lists-and-the-administrators-plane-none.md) | The runtime plane answers the origins an operator lists, exactly, and the administrator's plane answers no other origin | accepted; extended by 0079 |
| [0061](0061-a-lookup-statement-stops-when-its-request-is-abandoned-or-its-deadline-passes.md) | A lookup statement stops when its request is abandoned or its deadline passes, and a search is not bounded before it scans | accepted; extended by 0063, 0079, 0121, 0155, 0160, 0184, 0198, 0236 |
| [0062](0062-a-published-version-moves-between-deployments-as-its-version-file.md) | A published version moves between deployments as its version file, and is imported as a publish the target's database must be able to serve | accepted; extended by 0065 |
| [0063](0063-the-default-lookup-deadline-is-outside-the-measured-product.md) | The default lookup deadline is outside the measured product | accepted |
| [0064](0064-the-first-releases-notes-summarise-the-development-before-it.md) | The first release's notes summarise the development before it | accepted; amended by 0171 |
| [0065](0065-with-publisher-roles-set-a-draft-is-published-only-when-a-publisher-who-did-not-submit-it-approves-it.md) | With publisher roles set, a draft is published only when a publisher who did not submit it approves it, and a restore is one publisher's alone | accepted; extended by 0099 |
| [0066](0066-a-lookup-a-person-can-search-is-generated-as-a-typeahead.md) | A lookup a person can search is generated as a typeahead, and a host draws the control it is given | accepted; extended by 0085 |
| [0067](0067-the-adapter-suites-run-on-every-image-of-a-per-engine-matrix.md) | The adapter suites run on every image of a per-engine matrix, and what the versions disagree on is named | accepted; extended by 0077 |
| [0068](0068-a-snapshot-records-the-server-it-was-read-from-and-nothing-refuses-a-server-discovery-can-read.md) | A snapshot records the server it was read from, data-core says whether this release was tested on it, and nothing refuses a server discovery can read | accepted |
| [0069](0069-the-examples-page-is-served-at-formancy-ai-data-examples.md) | The examples page is served at formancy.ai/data/examples/, by a Worker of its own that Cloudflare deploys from main, under a policy that refuses anything inline | accepted; narrowed by 0072; extended by 0070, 0083; amended by 0177; amended by 0248 |
| [0070](0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md) | The live demo at formancy.ai/data/demo/ runs the real data server and PostgreSQL in a Cloudflare Container of each visitor's own, started only by a sign-in and gone when it sleeps | accepted; narrowed by 0086, 0087; extended by 0088; amended by 0177; amended by 0212; amended by 0221; extended by 0244; extended by 0248 |
| [0071](0071-the-server-believes-the-forwarded-address-only-from-the-proxies-an-operator-names.md) | The server believes a forwarded client address only from the proxies an operator names, each by its address, and the composed stack names its nginx and cloudflared alone | accepted; narrowed by 0100 |
| [0072](0072-the-apps-serve-their-own-fonts-and-no-page-asks-another-host-for-anything.md) | The apps serve their own fonts, from Fontsource's packages at the release formancy.ai installs, and no page asks another host for anything | accepted; narrowed by 0096 |
| [0073](0073-azure-sql-is-not-tested-and-the-release-says-so.md) | Azure SQL Database and Azure SQL Managed Instance are not tested, and the release says so where it said nothing | accepted; narrowed by 0074 |
| [0074](0074-a-sql-server-connection-may-log-in-as-an-entra-principal-and-no-test-logs-in-as-one.md) | A SQL Server connection may log in as an Entra managed identity or service principal, over TDS 8.0 with one credential per connection asked for Azure SQL's token alone, and no test logs in as either | accepted; extended by 0081 |
| [0075](0075-a-field-may-move-to-another-generated-section.md) | A field may move to another generated section, recorded on its own entry and carried by what it stands for | accepted |
| [0076](0076-the-architecture-is-documented-as-arc42-and-every-change-updates-the-section-it-touches.md) | The architecture is documented as arc42 in docs/architecture, and every change updates the section it touches | accepted |
| [0077](0077-a-not-null-added-not-valid-is-read-as-the-unvalidated-check-it-is.md) | A NOT NULL that PostgreSQL 18 added NOT VALID is read as the check it is: the column nullable, the constraint enforced and not validated | accepted |
| [0078](0078-a-postgresql-statements-rows-are-collected-as-the-driver-reads-them.md) | A PostgreSQL statement's rows are collected as the driver reads them, never taken from the array it resolves with | accepted |
| [0079](0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md) | A person downloads the records a list shows them as one CSV file, made whole or not at all | accepted; extended by 0080, 0104, 0108, 0165, 0182, 0183, 0242; amended by 0198 |
| [0080](0080-a-host-downloads-the-records-its-grid-lists-and-the-browser-saves-the-servers-file.md) | A host downloads the records its grid lists, and the browser saves the server's file | accepted; amended by 0105; extended by 0146, 0185 |
| [0081](0081-a-sql-login-that-asks-for-tls-is-refused-when-the-server-answers-that-it-will-not-encrypt.md) | A SQL login that asks for TLS is refused when the server answers that it will not encrypt, before its login is sent | accepted; tedious 20.3.7 refuses too, the guard stays |
| [0082](0082-a-sql-server-container-that-never-becomes-ready-says-how-it-ended-and-is-given-no-memory-bound.md) | A SQL Server container that never becomes ready fails its start with how Docker says it ended, and is given no memory bound | accepted; narrowed by 0202 |
| [0083](0083-the-studio-and-the-host-page-are-served-under-a-content-security-policy-each.md) | The studio and the host page are served under a Content-Security-Policy each, the examples page's with only what each was measured needing | accepted; amended by 0248 |
| [0084](0084-a-release-does-not-wait-for-the-performance-figures-to-be-measured-again.md) | A release does not wait for the performance figures to be measured again | accepted |
| [0085](0085-a-lookup-says-when-its-list-goes-on-never-how-long-it-is.md) | A lookup says when its list goes on, never how long it is | accepted; narrowed by 0178 |
| [0086](0086-a-failed-start-of-the-live-demo-says-why-in-the-workers-live-log.md) | A failed start of the live demo says why in the Worker's live log | accepted; extended by 0087 |
| [0087](0087-a-live-demo-start-cloudflare-has-no-instance-for-is-started-again-within-a-minute.md) | A live demo start Cloudflare has no instance for is started again, within a minute | accepted; extended by 0221 |
| [0088](0088-the-demo-image-makes-postgresqls-socket-directory-at-every-start-and-the-gate-runs-it-with-run-empty.md) | The demo image makes PostgreSQL's socket directory at every start, and the gate runs it with /run empty, as Cloudflare does | accepted |
| [0089](0089-the-live-demos-account-may-not-write-when-a-customer-was-created.md) | The live demo's account may not write when a customer was created | accepted |
| [0090](0090-a-hosts-workspace-can-drill-down-one-level-at-a-time-with-a-trail-back.md) | A host's workspace can drill down one level at a time, with a trail back | accepted; amended by 0094, 0097; extended by 0141, 0142, 0145; narrowed by 0155; amended by 0218 |
| [0091](0091-the-host-identity-verifier-is-a-package-of-its-own-which-the-server-re-exports.md) | The host identity verifier is a package of its own, which the server re-exports | accepted |
| [0092](0092-the-sbom-describes-what-a-consumer-installs-and-is-held-to-that-install.md) | The SBOM describes what a consumer installs, and is held to that install | accepted |
| [0093](0093-a-column-named-proto-is-generated-under-another-key.md) | A column named `__proto__` is generated under another key, and `constructor` keeps its own | accepted |
| [0094](0094-a-held-rows-delete-names-the-levels-it-drops-in-its-confirmation.md) | A row a Drill down level holds names the levels it drops in its Delete's confirmation, and drops nothing before Delete it | accepted |
| [0095](0095-a-nullable-yes-no-column-is-a-select-of-yes-and-no.md) | A nullable yes/no column is a select of Yes and No, not a radio group | accepted |
| [0096](0096-the-apps-wear-formancys-room-css-rather-than-a-copy-of-admin-css.md) | The apps wear formancy's `room.css` rather than a copy of `admin.css` | accepted; extended by 0214 |
| [0097](0097-back-goes-on-past-the-open-forms-own-entries-in-every-layout.md) | Back goes on past the open form's own entries in every layout | accepted |
| [0098](0098-an-echo-the-record-moved-since-it-was-read-is-a-stale-save.md) | An echo the record moved since it was read is a stale save, not over-posting | accepted |
| [0099](0099-a-browse-role-reads-any-table-or-views-rows-as-the-connections-account-does.md) | A browse role reads any table or view's rows, a page at a time, as the connection's account reads them | accepted; extended by 0103, 0104, 0147, 0198 |
| [0100](0100-a-proxy-list-whose-entries-together-trust-every-peer-is-refused.md) | A proxy list whose entries together trust every peer of a family is refused | accepted |
| [0101](0101-a-host-token-is-refused-unless-it-is-its-compact-form-exactly.md) | A host token is refused unless it is its compact form exactly | accepted |
| [0102](0102-the-server-image-gives-its-user-the-store-and-not-its-code.md) | The server image gives its user the store, and not its code | accepted |
| [0103](0103-a-browsed-row-follows-its-foreign-keys-either-way.md) | A browsed row follows its foreign keys either way, each follow a browse narrowed to the row's values | accepted; extended by 0104 |
| [0104](0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md) | A list and a browse are filtered by a person's conditions on their columns, each value spelled as its column holds it | accepted; extended by 0105, 0123; amended by 0106; extended by 0130, 0131; amended by 0134, 0135; extended by 0139, 0147, 0206 |
| [0105](0105-a-forms-list-offers-views-its-administrator-named.md) | A form's list offers views its administrator named, each one a filter and a sort a person could have built | accepted; extended by 0106, 0123, 0124, 0125, 0126, 0136; amended by 0196, 0242 |
| [0106](0106-a-hosts-grid-keeps-its-columns-sort-and-view-in-the-viewers-browser.md) | A host's grid lets a person choose its columns, and keeps them, its sort and its view in the viewer's browser | accepted; extended by 0126; narrowed by 0151; amended by 0196 |
| [0107](0107-a-record-is-duplicated-into-a-new-one-of-the-fields-the-server-names.md) | A record is duplicated into a new one, of the fields the server names, without its key | accepted; extended by 0180, 0191; amended by 0218 |
| [0108](0108-a-forms-list-pages-after-the-last-row-it-showed-found-again-by-its-key.md) | A form's list pages after the last row it showed, found again by its key, not by an offset | accepted; amended by 0236, 0237 |
| [0109](0109-a-form-whose-key-is-its-parents-is-a-section-of-the-parents-record.md) | A form whose key is its foreign key onto its parent's is shown under the parent's record as one section, while the record holds the value its generation names | accepted |
| [0110](0110-a-form-that-is-its-own-child-is-shown-as-a-tree-of-its-records.md) | A form that is its own child is shown as a tree of its records: its roots, and under each record those naming it | accepted; amended by 0218 |
| [0111](0111-a-deploy-pipeline-checks-drift-with-a-command-that-fails-on-a-blocking-change.md) | A deploy pipeline checks drift with a command the image ships, which fails on a blocking change and never passes a form it could not check | accepted |
| [0112](0112-a-policy-holds-a-state-field-to-the-moves-it-lists.md) | A policy holds a state field to the moves it lists, each for named roles, checked from the record as read | accepted; amended by 0127 |
| [0113](0113-a-form-over-versions-changes-the-open-one-from-a-date.md) | A form over a table of versions changes the open version from a date, ending it and starting the next in one write | accepted; extended by 0114, 0115 |
| [0114](0114-the-studio-names-a-chain-of-versions-in-the-choose-step.md) | The studio names a chain of versions in the Choose step, and keeps it through a regeneration | accepted |
| [0115](0115-a-host-page-changes-an-open-version-from-a-date.md) | A host page changes an open version from a date, its next version opened in every pane | accepted; extended by 0117 |
| [0116](0116-every-typescript-and-javascript-file-is-linted-and-formatted-by-the-rules-the-four-repositories-share.md) | Every TypeScript and JavaScript file is linted and formatted by the rules the four formancy repositories share, a copy of Formancy Health's until formancy.ai publishes them, with this repository's paths; `verify` runs both after the typecheck; five files split before the format so none passes the size budget; a branch begun before the format merges main through `scripts/prettier-merge.mjs`; the format commits, which blame skips, merged with a merge commit | accepted |
| [0117](0117-a-form-names-what-each-write-accepts-and-a-host-page-sends-nothing-none-accepts.md) | A form names the fields each write accepts from its person, and a host page neither offers nor sends one that no write accepts | accepted; narrowed by 0122 |
| [0118](0118-generated-forms-move-to-spec-5-for-help-text-from-column-comments.md) | Generated forms move to spec 5 for a field's help text from its column's comment, and the server serves spec 3 beside it | accepted; extended by 0119; narrowed by 0120; amended by 0149; extended by 0193 |
| [0119](0119-a-fields-help-text-is-presentation-the-studio-edits.md) | A field's help text is presentation the studio edits, carried by its column through a regeneration | accepted; amended by 0242 |
| [0120](0120-a-whole-number-field-refuses-a-fraction-in-the-browser.md) | A whole-number field refuses a fraction in the browser, as the server does | accepted |
| [0121](0121-a-postgres-lookups-cancel-is-sent-again-while-a-delivered-one-leaves-it-running.md) | A PostgreSQL lookup's cancel is sent again while a delivered one leaves its statement running | accepted; extended by 0198 |
| [0122](0122-a-host-page-draws-a-saved-record-for-the-update-and-a-new-one-for-the-create.md) | A host page draws a saved record for the update it may send, and a new one for the create | accepted; extended by 0127, 0179, 0180; amended by 0220 |
| [0123](0123-an-administrator-chooses-the-fields-a-forms-filter-panel-offers.md) | An administrator chooses the fields a form's Filter panel offers | accepted; amended by 0134, 0135 |
| [0124](0124-a-list-view-may-be-offered-to-some-roles-and-open-their-grids.md) | A list view may be offered to some roles, and open their grids | accepted; amended by 0125 |
| [0125](0125-a-list-view-may-count-days-from-today-and-compare-with-the-signed-in-persons-attribute.md) | A list view may count days from today and compare with the signed-in person's attribute | accepted |
| [0126](0126-a-person-keeps-their-own-list-views-on-the-server-for-themselves-alone.md) | A person keeps their own list views, on the server, for themselves alone | accepted; amended by 0128, 0196 |
| [0127](0127-a-host-page-draws-a-state-field-as-the-moves-its-person-may-make.md) | A host page draws a state field as the moves its person may make | accepted; amended by 0129, 0152; extended by 0149, 0170, 0213; amended by 0220 |
| [0128](0128-the-grids-of-an-open-form-share-a-persons-own-views.md) | The grids of an open form share a person's own views | accepted |
| [0129](0129-an-administrator-labels-a-state-fields-states.md) | An administrator labels a state field's states | accepted; amended by 0242 |
| [0130](0130-a-filters-range-may-leave-out-either-bounds-own-value.md) | A filter's range may leave out either bound's own value | accepted |
| [0131](0131-a-person-types-a-grids-filter-as-a-line-and-sees-each-condition-as-a-chip.md) | A person types a grid's filter as a line, and sees each condition as a chip | accepted; extended by 0132, 0135; amended by 0134; amended by 0205; extended by 0206; amended by 0243, 0245 |
| [0132](0132-each-column-header-filters-its-column.md) | Each column header filters its column | superseded by 0205 on the host page; extended by 0133; amended by 0135, 0147; amended by 0201 |
| [0133](0133-a-cell-filters-by-its-value.md) | A cell filters by its value | accepted; amended by 0135; amended by 0205 |
| [0134](0134-the-build-a-condition-panel-is-retired.md) | The Build a condition panel is retired | accepted |
| [0135](0135-a-lookup-field-filters-by-the-record-it-refers-to.md) | A lookup field filters by the record it refers to | accepted; amended by 0136; extended by 0139; amended by 0205; extended by 0206; amended by 0208; amended by 0218 |
| [0136](0136-a-lookup-field-sorts-by-what-it-shows.md) | A lookup field sorts by what it shows | accepted |
| [0137](0137-two-lookups-into-one-table-are-told-apart-by-their-columns.md) | Two lookups into one table are told apart by their columns | accepted |
| [0138](0138-the-studio-offers-every-lookup-it-can-by-default.md) | The studio offers every lookup it can by default | accepted |
| [0139](0139-a-lookups-shown-columns-filter-its-records.md) | A lookup's shown columns filter its records | accepted |
| [0140](0140-a-form-names-the-forms-each-lookups-record-opens-in.md) | A form names the forms each lookup's record opens in | accepted |
| [0141](0141-a-lookups-record-opens-below-the-record.md) | A lookup's record opens below the record | accepted; amended by 0157; amended by 0218 |
| [0142](0142-a-records-child-forms-are-tabs-beside-it.md) | A record's child forms are tabs beside it | accepted; extended by 0155; amended by 0218; amended by 0239 |
| [0143](0143-a-form-is-listed-in-a-group.md) | A form is listed in a group | accepted; extended by 0144; amended by 0242 |
| [0144](0144-the-host-lists-its-forms-by-group.md) | The host lists its forms by group, with a search and the forms linked to the open one | accepted; amended by 0239; amended by 0241 |
| [0145](0145-the-layout-is-the-persons.md) | The layout is the person's: Stacked first, its height shared by a line they move, and the layout they chose kept | accepted; amended by 0210 |
| [0146](0146-the-page-says-what-the-server-did.md) | The page says what the server did, and keeps the demo's controls out of the way | accepted; extended by 0179; narrowed by 0214; amended by 0237; amended by 0239 |
| [0147](0147-the-studio-browses-with-the-filter-line-its-chips-and-a-box-under-each-header.md) | The studio browses with the filter line, its chips and a box under each header | accepted |
| [0148](0148-the-workspaces-node-is-one-every-package-it-installs-accepts-and-so-is-the-server-images.md) | The workspace's Node is one every package it installs accepts, and so is the server image's | accepted; the Node the images run superseded by 0188 |
| [0149](0149-a-new-record-starts-with-its-columns-constant-default.md) | A new record starts with its column's constant default | accepted; amended by 0150; extended by 0152, 0170 |
| [0150](0150-an-administrator-gives-a-field-another-starting-value.md) | An administrator gives a field another starting value | accepted |
| [0151](0151-a-person-sets-a-grid-columns-width-and-the-browser-keeps-it.md) | A person sets a grid column's width, and the browser keeps it | accepted |
| [0152](0152-a-column-whose-values-a-check-lists-is-a-select-of-them.md) | A column whose values a check lists is a select of them | accepted; extended by 0170 |
| [0153](0153-the-server-stamps-who-wrote-a-record-and-when.md) | The server stamps who wrote a record, and when | accepted |
| [0154](0154-the-readme-speaks-to-a-buyer-first-and-the-detail-lives-in-the-guide.md) | The README speaks to a buyer first, and the detail lives in the guide | accepted; extended by 0168, 0172 |
| [0155](0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md) | A record's rows may be saved with it, in one transaction guarded by its version and checked as a whole | accepted; extended by 0159, 0183; extended by 0217 |
| [0156](0156-a-trigger-can-refuse-a-write-in-words-the-person-reads.md) | A trigger can refuse a write in words the person reads | accepted; extended by 0160 |
| [0157](0157-a-lookups-first-open-sits-beside-its-field.md) | A lookup's first Open sits beside its field, joined to its box | accepted; extended by 0213 |
| [0158](0158-a-snapshot-records-the-routines-in-scope-when-asked-and-only-then.md) | A snapshot records the routines in scope when asked, and only then | accepted; amended by 0159; extended by 0161, 0163, 0167 |
| [0159](0159-a-form-binds-a-database-routine-as-an-action-over-the-open-record.md) | A form binds a database routine as an action over the open record | accepted; extended by 0160; amended by 0161; extended by 0163, 0165, 0167 |
| [0160](0160-an-action-runs-in-one-transaction-that-locks-the-record-moves-its-version-and-calls-the-routine-guarded-and-never-retried.md) | An action runs in one transaction that locks the record, moves its version and calls the routine, guarded and never retried | accepted; extended by 0161, 0165, 0167 |
| [0161](0161-the-runtime-plane-runs-an-action-once-per-write-id-under-a-deadline-and-never-queues-it.md) | The runtime plane runs an action once per write id, under a deadline, and never queues it | accepted; extended by 0162, 0163, 0165 |
| [0162](0162-the-host-page-runs-an-action-from-the-open-records-header-after-its-dialog-and-a-confirmation-in-place-and-reads-the-record-again.md) | The host page runs an action from the open record's header, after its dialog and a confirmation in place, and reads the record again | accepted; extended by 0166, 0176 |
| [0163](0163-the-studio-binds-a-routine-as-an-action-offering-each-parameter-only-what-the-generator-binds-and-says-what-it-does-before-it-is-granted.md) | The studio binds a routine as an action, offering each parameter only what the generator binds, and says what it does before it is granted | accepted; extended by 0166; extended by 0193 |
| [0164](0164-a-suite-that-outgrows-every-other-job-runs-in-shards-and-the-report-holds-them-to-every-file-once.md) | A suite that outgrows every other job runs in shards, and the report holds them to every file once | accepted |
| [0165](0165-an-action-runs-over-a-selection-of-up-to-a-page-of-records-in-one-transaction-locked-in-key-order-all-or-nothing.md) | An action runs over a selection of up to a page of records in one transaction, locked in key order, all or nothing | accepted; extended by 0166 |
| [0166](0166-a-person-chooses-a-pages-records-by-a-column-of-boxes-and-runs-an-action-over-them-from-a-bar-above-the-grid.md) | A person chooses a page's records by a column of boxes, and runs an action over them from a bar above the grid | accepted; extended by 0174, 0176, 0185; amended by 0201; amended by 0218 |
| [0167](0167-a-snapshot-says-whether-the-engine-calls-a-routine-given-a-null-and-the-generator-refuses-a-strict-one-before-publication.md) | A snapshot says whether the engine calls a routine given a NULL, and the generator refuses a STRICT one before publication | accepted |
| [0168](0168-the-readme-pictures-the-workspace-a-buyer-meets-and-each-step-of-how-it-works.md) | The README pictures the workspace a buyer meets, and each step of How it works; the exact digits move to the host page's guide | accepted; extended by 0169, 0172 |
| [0169](0169-the-guides-pages-picture-drill-down-a-persons-own-view-columns-and-a-starting-value-and-the-camera-waits-two-frames-between-shots.md) | The guide's pages picture Drill down, a person's own view, Columns and a starting value, and the camera waits two frames between shots | accepted |
| [0170](0170-an-enum-is-a-select-of-its-labels-and-a-domain-whose-check-lists-its-values-a-select-of-them.md) | An enum is a select of its labels, and a domain whose check lists its values a select of them | accepted |
| [0171](0171-every-releases-notes-are-a-summary-and-an-unreleased-entry-is-a-sentence-or-two.md) | Every release's notes are a summary, and an Unreleased entry is a sentence or two | accepted |
| [0172](0172-the-readme-is-a-short-pitch-page-and-how-it-works-opens-with-a-sketch-drawn-by-hand.md) | The README is a short pitch page, and How it works opens with a sketch of the architecture drawn by hand | accepted; extended by 0194; amended by 0214 |
| [0173](0173-chosen-records-are-deleted-each-on-its-own-with-one-answer-per-record.md) | Chosen records are deleted each on its own, with one answer per record | accepted; extended by 0174, 0175, 0183 |
| [0174](0174-the-host-page-deletes-the-chosen-records-of-a-page-and-the-studio-grants-who-may.md) | The host page deletes the chosen records of a page, and the studio grants who may | accepted; extended by 0176, 0185, 0186 |
| [0175](0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md) | Chosen records are changed each on its own to the values given, in fields a policy names | accepted; extended by 0176, 0183, 0191 |
| [0176](0176-the-host-page-changes-the-chosen-records-of-a-page-and-the-studio-grants-who-may-and-in-which-fields.md) | The host page changes the chosen records of a page, and the studio grants who may and in which fields | accepted; extended by 0187 |
| [0177](0177-the-examples-page-and-the-live-demo-ask-to-be-indexed-each-at-its-own-address-and-only-the-deploy-that-puts-it-there-says-so.md) | The examples page and the live demo ask to be indexed, each at its own address, and only the deploy that puts it there says so | accepted |
| [0178](0178-the-browser-gates-decide-a-selects-text-behind-its-drawn-arrow-with-the-arrow-set-aside.md) | The browser gates decide a select's text behind its drawn arrow with the arrow set aside, where the arrow lies clear of the text | accepted; extended by 0214 |
| [0179](0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md) | A grid edits the open record's cells, and saves its row when it is left | accepted; extended by 0180; narrowed by 0181; amended by 0201; narrowed by 0216; amended by 0217; amended by 0218 |
| [0180](0180-a-new-record-is-a-row-pinned-under-the-page-and-tab-past-its-last-cell-creates-it-and-opens-the-next.md) | A new record is a row pinned under the page, and Tab past its last cell creates it and opens the next | accepted; extended by 0181; amended by 0201; amended by 0218 |
| [0181](0181-a-lookup-is-edited-in-its-cell-by-a-combobox-over-the-forms-lookup-source.md) | A lookup is edited in its cell, by a combobox over the form's lookup source | accepted; extended by 0193 |
| [0182](0182-a-file-of-records-reads-back-to-the-answers-it-was-made-from-and-a-map-gives-any-csv-files-columns-their-fields.md) | A file of records reads back to the answers it was made from, and a map gives any CSV file's columns their fields | accepted; extended by 0183; narrowed by 0184; extended by 0185, 0242 |
| [0183](0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md) | A file's lines are checked, then created each on its own, a page at a time, with one answer per line | accepted; extended by 0184, 0185, 0186 |
| [0184](0184-a-files-column-of-labels-fills-its-lookup-where-exactly-one-option-bears-the-label.md) | A file's column of labels fills its lookup where exactly one option bears the label | accepted; extended by 0185, 0189 |
| [0185](0185-the-host-page-creates-records-from-a-csv-file-after-the-person-maps-its-columns-and-sees-what-each-line-will-do.md) | The host page creates records from a CSV file after the person maps its columns and sees what each line will do | accepted |
| [0186](0186-the-studio-grants-who-may-create-records-from-a-file-a-box-for-each-role-given-create.md) | The studio grants who may create records from a file, a box for each role given create | accepted; extended by 0187 |
| [0187](0187-a-box-the-studios-change-grant-takes-away-or-stops-offering-leaves-the-keyboard-on-the-box-beside-it.md) | A box the studio's change grant takes away or stops offering leaves the keyboard on the box beside it | accepted |
| [0188](0188-every-image-runs-one-exact-node-22-at-its-digest-the-newest-when-it-was-pinned.md) | Every image runs one exact Node 22 at its digest, the newest when it was pinned | accepted; the Node and its tie to every CI job's major superseded by 0190 |
| [0189](0189-a-lookup-offers-a-person-only-the-rows-its-condition-admits-and-a-value-already-chosen-stays-and-shows-its-label.md) | A lookup offers a person only the rows its condition admits, and a value already chosen stays and shows its label | accepted; extended by 0191 |
| [0190](0190-every-image-runs-an-exact-node-26-the-active-lts-and-the-packages-suites-run-on-it.md) | Every image runs an exact Node 26, the active LTS, and the packages' suites run on it | accepted; the other jobs' Node superseded by 0200 |
| [0191](0191-a-lookup-may-be-narrowed-by-another-field-of-its-record-and-a-save-checks-the-value-the-record-will-hold.md) | A lookup may be narrowed by another field of its record, and a save checks the value the record will hold | accepted; extended by 0193 |
| [0192](0192-the-live-demos-order-offers-only-active-customers.md) | The live demo's order offers only active customers | accepted |
| [0193](0193-a-form-that-narrows-a-lookup-is-generated-in-spec-7-and-the-host-page-forwards-its-answers.md) | A form that narrows a lookup is generated in spec 7, and the host page forwards its answers | accepted; amended by 0246 |
| [0194](0194-the-readme-says-who-the-module-is-for-and-where-a-production-licence-is-asked-for-before-how-it-works.md) | The README says who the module is for, and where a production licence is asked for, before How it works | accepted |
| [0195](0195-coderabbit-reviews-a-pull-request-and-decides-nothing.md) | CodeRabbit reviews a pull request and decides nothing | reversed |
| [0196](0196-a-grids-views-are-a-row-of-buttons-and-a-press-shows-one.md) | A grid's views are a row of buttons, and a press shows one | accepted |
| [0197](0197-dependabot-opens-the-pull-request-for-a-dependencys-advisory-and-merges-nothing.md) | Dependabot opens the pull request for a dependency's advisory, and merges nothing | accepted; extended by 0203 |
| [0198](0198-a-page-of-records-nobody-waits-for-stops-in-the-database.md) | A page of records nobody waits for stops in the database, on a PostgreSQL client of the lists' own | accepted; extended by 0236 |
| [0199](0199-a-search-is-applied-when-the-typing-stops-and-has-no-button.md) | A search is applied when the typing stops, and has no button | accepted |
| [0200](0200-ci-and-the-release-run-node-26-and-the-install-gate-the-lowest-major-the-workspaces-floor-admits.md) | CI and the release run Node 26, and the install gate the lowest major the workspace's floor admits | accepted; narrowed by 0204 |
| [0201](0201-ag-grid-37-draws-the-host-pages-grids-and-the-page-says-itself-what-a-rows-keys-do.md) | AG Grid 37 draws the host page's grids, and the page says itself what a row's keys do | accepted; amended by 0205 |
| [0202](0202-a-sql-server-container-that-crashes-before-it-is-ready-is-started-once-more-and-the-report-says-so.md) | A SQL Server container that crashes before it is ready is started once more, and the release report says so | accepted |
| [0203](0203-dependabot-is-asked-for-at-most-three-open-pull-requests-an-ecosystem.md) | Dependabot is asked for at most three open pull requests for ordinary updates an ecosystem, so that they do not take every runner; a security fix is not counted | accepted |
| [0204](0204-ci-names-the-lowest-node-26-it-may-run-and-not-the-major-alone.md) | `.github/node-version` holds `^26.15.1`, the lowest Node 26 CI may run, and not `26`, which is whatever the runner's image has cached: it had 26.15.0, with a critical flaw | accepted |
| [0205](0205-a-column-is-filtered-from-a-funnel-in-its-header-and-the-typed-line-is-behind-as-text.md) | A column is filtered from a funnel in its header, and the typed line is behind As text | accepted; amended by 0208; amended by 0216, 0238 |
| [0206](0206-a-filters-condition-may-hold-several-values-of-a-field.md) | A filter's condition may hold several values of a field, one of which a row holds | accepted; extended by 0208 |
| [0207](0207-the-release-names-the-cosign-it-signs-with-and-stays-on-2.md) | The release names the Cosign it signs with, and stays on 2 | accepted |
| [0208](0208-a-columns-panel-ticks-several-of-its-values.md) | A column's panel ticks several of its values, and a lookup's takes several records | accepted |
| [0209](0209-a-person-chooses-how-close-together-the-host-page-draws-its-records.md) | A person chooses how close together the host page draws its records: comfortable, compact or dense | accepted; amended by 0210 |
| [0210](0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md) | The host page has an everyday frame over the same workspace, and each person chooses | accepted; extended by 0213; amended by 0217, 0238 |
| [0211](0211-the-sbom-is-judged-in-another-job-than-the-one-that-makes-it.md) | The SBOM is judged in another job than the one that makes it, which runs cdxgen, whose dependencies nothing locks | accepted |
| [0212](0212-the-live-demos-orders-open-on-those-to-ship.md) | The live demo's orders open on those to ship, one of three views its order form is published with | accepted |
| [0213](0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md) | A record's next step is a button under its state, and asks before it is taken | accepted; amended by 0217, 0220 |
| [0214](0214-the-apps-are-light-as-formancys-room-is-and-no-stylesheet-writes-a-colour-of-its-own.md) | The apps are light, as formancy's room is since 0.17.0, and no stylesheet writes a colour of its own | accepted |
| [0215](0215-the-live-demo-has-a-building-services-firm-of-its-own-whose-sums-the-database-keeps.md) | The live demo has a building services firm of its own beside the fixture's rows, whose turnover the database keeps by triggers and whose bookkeeper takes an order to its invoice | accepted |
| [0216](0216-in-separate-views-a-press-on-a-row-shows-its-record.md) | In Separate views a press on a row shows its record; a funnel opens under a finger, and Space leaves the list in place | accepted |
| [0217](0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md) | The last save is said in sight of who made it, on both pages, and an ordinary second save takes it back until the next thing is done | accepted; amended by 0218 |
| [0218](0218-the-host-page-calls-a-record-what-the-list-calls-it.md) | The host page calls a record what the list calls it: its key, "Order 38", and its token only in what is sent, kept and read back | accepted |
| [0219](0219-the-readme-and-the-demo-say-whose-the-name-is-in-formancys-words.md) | The README and the live demo's foot say whose the name is, in formancy.ai's sentence, by country and never by ® | accepted; amended by 0240 |
| [0220](0220-a-step-with-a-way-back-is-taken-at-once-and-the-form-follows-its-records-state.md) | A step with a way back is taken at once, by one press, with Undo after it, and one without asks first; and after a save that moved its record the form offers what the state it is in does | accepted |
| [0221](0221-the-live-demo-counts-its-places-says-when-none-is-free-and-keeps-an-idle-server-five-minutes.md) | The live demo counts its places, says when none is free before a sign-in, and keeps an idle server five minutes | accepted |
| [0222](0222-a-german-firm-stands-beside-the-swiss-one-in-the-live-demo-of-the-same-tables-and-rules.md) | A German building services firm stands beside the Swiss one in the live demo, in a schema of its own, of the same tables, triggers and draws, its tax, its coin, its reference and its words its country's, with a bookkeeper of its own | accepted; extends 0215 |
| [0223](0223-a-request-made-while-a-save-is-out-waits-for-its-answer-and-is-asked-about-only-where-something-would-be-lost.md) | A request made on the host page while a save is out waits for its answer and is carried out then; asked about only where something would be lost by then, or where it is made again a second later | accepted |
| [0224](0224-a-write-decided-from-a-record-read-at-another-version-is-stale-and-nothing-is-sent.md) | A write decided from a record read at another version than it names is stale, and nothing is sent: a state's move, an echo, a pick, a narrowed pair, a change from a date | accepted; amended by 0255, 0257 |
| [0225](0225-a-live-demo-server-ends-an-hour-after-it-started-in-use-or-not.md) | A live demo server ends an hour after it started, in use or not, so that nobody holds a place for longer | accepted |
| [0226](0226-a-release-runs-actions-pinned-to-commits-from-a-commit-main-has-and-no-checkout-keeps-its-token.md) | A release runs every action by a commit, GitHub's own too, takes only a commit main has, and no checkout keeps its token | accepted |
| [0227](0227-one-internet-connection-holds-three-of-the-live-demos-places-known-by-a-mark-and-not-by-its-address.md) | One internet connection holds three of the live demo's ten places, known by a mark kept with the place and never by its address | accepted |
| [0228](0228-what-a-server-is-given-is-read-strictly-and-what-it-leaves-unprotected-is-said-at-its-start.md) | What a server is given is read strictly -- a PEM's key, the audit key's length, the file of connections, a PostgreSQL client's options -- and a connection without TLS is said at every start | accepted |
| [0229](0229-the-live-demos-database-runs-without-the-visitors-key-and-logs-nothing-they-typed.md) | The live demo's PostgreSQL runs without the visitor's identity key, and logs what stops it and nothing a visitor typed | accepted |
| [0230](0230-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md) | npm is asked beside the gates whether it takes the release's own identity for each package, the token standing in until a release has gone without it; and signing, the image, npm and the GitHub release are a job each | accepted |
| [0231](0231-what-the-host-page-waits-for-is-said-where-it-will-stand-and-nothing-moves-as-it-comes.md) | What the host page waits for is said where it will stand: a form's title in its place over a list's lines, a ring on the button pressed; nothing in the first third of a second, and nothing moves as it comes | accepted |
| [0232](0232-a-record-opens-with-its-lookups-names-from-the-list-that-said-them-or-asked-for-before-it-is-drawn.md) | A record opens with its lookups' names, kept from the list that said them or asked for before the form is drawn and waited for a second at most; one with no name is its key | accepted |
| [0233](0233-a-list-is-on-the-screen-sooner-since-nothing-waits-that-need-not-and-nothing-unseen-is-asked-for.md) | A list is on the screen sooner: the workspace is asked for as the person signs in and takes the page's place at once, a page's lookups are named together, and no form is drawn before there is a record | accepted |
| [0234](0234-a-person-arrives-on-the-list-they-used-last-and-with-none-on-their-forms-as-the-page.md) | A person arrives on the list they used last, the only one or the deployment's; with none of these the forms are the page, each group by its titles; an address's form they may not read has no other in its place | accepted |
| [0235](0235-the-everyday-list-has-the-windows-width-until-a-record-is-open-and-a-record-can-be-closed.md) | The everyday list has the window's width until a record is open; Close, in the corner of the record's lane, gives it back and the keyboard to the cell it came from | accepted; amended by 0239 |
| [0236](0236-a-list-is-counted-up-to-ten-thousand-apart-from-its-pages-and-a-page-may-be-asked-for-by-its-place.md) | A list is counted up to ten thousand rows by a request of its own, under the lookups' deadline, and a page may be asked for by how many rows come before it | accepted |
| [0237](0237-a-list-says-of-how-many-rows-its-page-is-and-any-page-is-a-number-away.md) | A list on the host page says of how many rows its page is, counted once after its first page, and any page is a number away, the first and the last a press | accepted |
| [0238](0238-on-a-phone-the-everyday-page-gives-the-window-to-the-list-and-its-pages-are-in-sight.md) | On a phone the everyday page gives the window to the list: two rows over it and two under it, its pages in sight, and As text in Display | accepted |
| [0239](0239-the-everyday-page-says-each-thing-once-a-record-by-its-tab-and-a-form-by-its-title.md) | The everyday page says each thing once: a record by the first of its tabs, whose row holds what is done with it, and a form by its title | accepted |
| [0240](0240-the-demos-foot-says-formancy-is-a-trademark-and-its-owner-is-named-in-the-legal-notice.md) | The live demo's foot says that “formancy” is a trademark, by country, and its owner is named in the legal notice it links | accepted |
| [0241](0241-the-host-page-speaks-the-persons-language-and-a-text-is-its-own-key.md) | The host page speaks the person's language, English or German, and a text is written in English where it is said and is its own key | accepted; amended by 0242, 0243, 0244, 0245; amended by 0249 |
| [0242](0242-a-forms-words-in-further-languages-are-part-of-its-presentation-and-a-request-says-which-it-is-answered-in.md) | A form's words in further languages are part of its presentation, and a request says which it is answered in | accepted; amended by 0243; extended by 0244 |
| [0243](0243-a-refusal-is-said-in-the-pages-language-found-by-its-english-and-a-sentence-with-a-gap-says-what-it-is-made-of.md) | A refusal is said in the page's language, found by its English, and a sentence with a gap says what it is made of | accepted |
| [0244](0244-the-live-demo-is-in-german-too-its-forms-by-their-presentation-and-its-people-from-the-grants.md) | The live demo is in German too: its forms by their presentation, a word without German stopping the image's build, and its people's sentences made for each language from the grants the policies are made of; the page says its language in the address, and a list says a choice by the form's word | accepted; amends 0241; extends 0070, 0242 |
| [0245](0245-a-list-writes-days-times-and-amounts-as-the-persons-region-does-and-never-another-value.md) | A list writes days, times and amounts as the person's region does, and never another value | accepted |
| [0246](0246-a-published-form-runs-in-vue-and-what-a-write-takes-is-the-clients-to-say.md) | A published form runs in Vue, and what a write takes of it is the client's to say | accepted |
| [0247](0247-enter-in-a-records-form-is-its-save.md) | Enter in a record's form is its Save | accepted |
| [0248](0248-the-pages-carry-formancys-mark-and-the-demos-sign-in-is-as-wide-as-the-page.md) | The pages carry formancy's mark, and the live demo's sign-in is as wide as the page | accepted |
| [0249](0249-a-link-says-which-language-the-host-page-opens-in.md) | A link says which language the host page opens in | accepted |
| [0250](0250-a-connection-without-tls-or-that-trusts-any-certificate-stops-the-server-unless-its-host-is-loopback-or-the-operator-allows-it.md) | A connection without TLS, or that trusts any certificate, stops the server unless its host is loopback or the operator allows it | accepted; amends 0228 |
| [0251](0251-a-failed-key-set-reload-keeps-the-previous-set-and-health-says-the-keys-are-stale.md) | A failed key set reload keeps the previous set, and `/health` says the keys are stale | accepted; amended by 0256; amends 0059 |
| [0252](0252-an-hs256-identity-key-is-warned-at-every-start.md) | An HS256 identity key is warned at every start | accepted |
| [0253](0253-the-postgresql-through-parent-race-stays-because-locking-the-parent-needs-update.md) | The PostgreSQL through-parent race stays, because locking the parent needs UPDATE | accepted |
| [0254](0254-a-delete-is-refused-when-a-table-it-reaches-has-row-security-the-snapshot-records.md) | A delete is refused when a table it reaches has row security the snapshot records | accepted; amended by 0256; amends 0051 |
| [0255](0255-a-role-that-may-update-must-be-able-to-read.md) | A role that may update must be able to read | accepted; amended by 0257; amends 0224 |
| [0256](0256-a-stored-form-whose-delete-row-security-refuses-stays-served-and-a-stale-key-set-does-not-take-health-down.md) | A stored form whose delete row security refuses stays served, and a stale key set does not take `/health` down | accepted; amends 0254, 0251 |
| [0257](0257-a-stored-form-that-grants-update-without-read-stays-served-and-update-is-refused-of-a-person-who-may-not-read.md) | A stored form that grants update without read stays served, and update is refused of a person who may not read | accepted; amends 0255 |
| [0258](0258-the-host-page-and-the-live-demo-keep-style-src-self-because-ag-grid-loads-static-css.md) | The host page and the live demo keep `style-src 'self'`, because AG Grid loads static CSS | accepted; amends 0083, 0070; extended by 0261 |
| [0259](0259-ci-the-security-workflow-and-the-cla-check-run-actions-pinned-to-commits.md) | CI, the security workflow and the CLA check run actions pinned to commits | accepted; amends 0226 |
| [0260](0260-a-live-demo-sign-in-without-sec-fetch-site-is-refused.md) | A live demo sign-in without `Sec-Fetch-Site` is refused | accepted; amends 0070 |
| [0261](0261-the-host-gate-reads-grid-pixels-without-the-style-webkit-injects-for-a-screenshot.md) | The host gate reads grid pixels without the style WebKit injects for a screenshot | accepted; extends 0258 |
