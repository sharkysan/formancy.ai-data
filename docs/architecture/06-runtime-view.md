# 6. Runtime view

The path a form takes from a catalog to a person's record and back to
review, as `main` has it. Each step names the file that takes it and the
record that decided it; each scenario ends with what holds it and what it
costs. What every request meets before its route -- the path, the rate
limit, the origin, the audit event, the token read from `Authorization:
Bearer` alone (`app.ts`) -- is in sections 7 and 8. A path with no package
is under `packages/data-server/src`. Suites that reach a database run
against real servers of both engines
([0003](../decisions/0003-real-databases-in-every-test-run.md)).

## 6.1 Discovering a scope as a restricted account

1. The studio's Connect step (`apps/studio/src/connect.tsx`) asks `GET
   /v1/connections/:id/metadata`, on the only plane it speaks
   ([0024](../decisions/0024-the-studio-speaks-only-the-admin-plane.md)),
   with a token holding a role in `FORMANCY_DATA_ADMIN_ROLES`
   ([0020](../decisions/0020-administration-is-a-separate-plane.md)).
   With Include routines ticked the request carries `?routines=true`, and
   the adapter reads the routines in scope as well
   ([0158](../decisions/0158-a-snapshot-records-the-routines-in-scope-when-asked-and-only-then.md),
   [0163](../decisions/0163-the-studio-binds-a-routine-as-an-action-offering-each-parameter-only-what-the-generator-binds-and-says-what-it-does-before-it-is-granted.md)).
   `discover` in `routes/admin.ts` takes the approved schemas and the ports
   from the allowlist (`connections.ts`): only a listed id opens, on first
   use, through `drivers.ts`, and a failed open is tried again next time
   ([0019](../decisions/0019-a-published-form-is-checked-every-time-it-is-read.md),
   [0025](../decisions/0025-each-adapter-owns-its-driver.md)). A database
   that does not answer is 503, its address in the log and not the answer.
2. The adapter reads the catalog as the account the allowlist names:
   `packages/data-postgres/src/discovery/discover.ts` reads `pg_catalog` in
   one read-only REPEATABLE READ transaction
   ([0006](../decisions/0006-postgres-discovery-reads-pg-catalog.md)), and
   `packages/data-sqlserver/src/discovery/discover.ts` catalog views that
   leave out what the account holds nothing on
   ([0007](../decisions/0007-sqlserver-discovery-and-what-it-hides.md)).
   First each reads what the server is, by the query its ping shares
   (`server.ts`); a SQL Server catalog without `sys.edge_constraints`,
   every release before 2019, is refused there, naming its release
   ([0068](../decisions/0068-a-snapshot-records-the-server-it-was-read-from-and-nothing-refuses-a-server-discovery-can-read.md)).
3. Each column says what the account may do with it, as the database's
   privilege check answers; each object whether row security applies, the
   account may delete from it, and what refers to it; and its account
   ([0027](../decisions/0027-a-snapshot-says-what-its-account-may-do.md),
   [0049](../decisions/0049-a-snapshot-says-whether-its-account-may-delete-and-what-refers-to-each-table.md)).
4. What the account cannot establish is a gap, about the scope, a schema or
   an object, so "no relationship" and "cannot tell" stay apart.
   `createSnapshot` (`packages/data-core/src/snapshot.ts`), the only maker
   of a snapshot, sorts it and fingerprints the engine, the account's user,
   the objects and the gaps
   ([0004](../decisions/0004-a-snapshot-says-what-it-could-not-see.md));
   the server it was read from rides outside the fingerprint (0068).

Held by `packages/data-core/src/snapshot.test.ts`; each adapter's
`discovery-access.integration.test.ts`, where every capability reported for
owner, reader and writer is what a real statement gets; and
`packages/data-fixtures/src/conformance.test.ts`, the comparator both
answer to ([0005](../decisions/0005-one-fixture-written-twice.md)), where a
foreign key missing from a reader's snapshot without a gap disagrees; and
each adapter's `server.test.ts`, what its server's answer means, since no
container answers what it must tell apart. That no adapter builds a
snapshot by hand is held by review alone (0004), and that discovery refuses
a SQL Server before 2019 before reading its catalog by no test (0068). What
it costs: a snapshot is true as of discovery, so a grant revoked later is
`permission-denied` at runtime until review; nothing caches one, so each
proposal, review, restore, import and approval discovers again; SQL Server
without database VIEW DEFINITION reports row security `unknown` (0027).

## 6.2 Generating a form, and what its notes say

1. The Choose step (`apps/studio/src/choose.tsx`) picks a root, lookups
   with their display columns, a version column to confirm, columns to
   pin and the columns the server stamps, each ticked by the
   administrator, an audit name only a suggestion (`choose-stamps.tsx`,
   [0153](../decisions/0153-the-server-stamps-who-wrote-a-record-and-when.md)); `workbench.tsx` sends them as `POST /v1/form-proposals`, read by
   `readGeneration` (`generation.ts`) before a fresh discovery (6.1), by
   the rules a stored bundle's request is held to
   ([0030](../decisions/0030-presentation-is-a-patch-over-the-generated-base.md)).
2. `generateForm` (`packages/data-core/src/generate/generate.ts`) returns
   a spec 5 document, a field's help text its column's comment
   ([0118](../decisions/0118-generated-forms-move-to-spec-5-for-help-text-from-column-comments.md)),
   or a spec 7 one where a lookup is narrowed by its record, its select
   told the fields narrowing it (0193),
   its `FormBindings` and its notes, with no model, clock or randomness
   ([0009](../decisions/0009-generation-is-deterministic-and-says-what-it-chose.md)).
   `apps/examples` runs it in the browser, over a captured snapshot
   ([0021](../decisions/0021-generated-forms-preview-in-both-frameworks.md)).
3. What the account may do decides what is offered: no field over a column
   it may not read, writes per operation, create only with INSERT (0027),
   update only with a confirmed concurrency token (0009). A key the
   database fills is shown and never written
   ([0056](../decisions/0056-a-key-the-database-fills-is-never-written-and-a-uuid-is-ordered-as-each-engine-orders-it.md));
   delete is offered only where the version proves the record
   (`generate/offers.ts`, 0050,
   [0057](../decisions/0057-a-key-of-one-column-filled-by-a-never-repeating-default-counts-as-numbered.md));
   a lookup a person can search is a typeahead
   ([0066](../decisions/0066-a-lookup-a-person-can-search-is-generated-as-a-typeahead.md)).
4. Every choice is a note -- `inferred`, `excluded`, `read-only`, `blocked`
   or `access` -- whose sentence the Generate step (`generate.tsx`) shows;
   a refused request is 422 `cannot-generate`, naming approved metadata only.
   Once what each field writes is decided, a field the create writes starts
   at its column's constant default, read from the engine's spelling the
   snapshot holds and through the column's codec, and its note says so; a
   constant the field refuses and a lookup's are left to the database, in
   a note (`generate/defaults.ts`,
   [0149](../decisions/0149-a-new-record-starts-with-its-columns-constant-default.md)).
5. The administrator edits presentation as a patch over this base
   (`presentation.tsx`, 0030) -- a field's starting value among it, read
   before the session sees it as a publish reads it and set as a record
   holding it reads back (`starting-value.tsx`,
   [0150](../decisions/0150-an-administrator-gives-a-field-another-starting-value.md))
   -- and writes the `FormPolicy` (`policy.tsx`):
   who may do what, each field's grants, the row filters
   ([0011](../decisions/0011-every-operation-carries-a-trusted-policy-context.md)),
   and each foreign key a delete acts through, by name
   ([0052](../decisions/0052-the-studio-says-before-publication-who-may-delete-and-what-a-delete-also-does.md)).

Held by `packages/data-core/src/generate/generate.test.ts` -- every fixture
object on both engines gives a document the released `@formancy/spec`
accepts, byte-identical twice -- and `access.test.ts`;
`routes/admin.test.ts`; and `apps/studio/src/journey.test.tsx`. What it
costs is 0009's and 0042's, under *Forms* in
[section 11.2](11-risks-and-debt.md#112-known-limitations-by-area).

## 6.3 Publishing, alone and under review

1. The Publish step (`apps/studio/src/publish.tsx`) sends a format-2 bundle
   -- connection, request, base, presentation, form, bindings, policy and
   snapshot -- to `POST /v1/forms/:id/versions`, over the version it edited.
2. `storable` (`publishing.ts`) asks `validateBundle` (`bundle.ts`): the
   form against formancy's validator, the snapshot against its own
   fingerprint, the bindings against both, the policy against the bindings
   (0019); then a listed connection, that this server's generator
   writes exactly this base and these bindings (`bundle-format2.ts`, 0030),
   that each action's dialog, its words applied, is one formancy's
   validator accepts (0163),
   and that a list of these bindings can run every view the presentation
   names (`viewProblems`,
   [0105](../decisions/0105-a-forms-list-offers-views-its-administrator-named.md)).
   Otherwise 422 `invalid-bundle`, with the problems.
3. `keysRefusal` answers 422 `keys-reassigned` while the policy grants on a
   key that now stands for another column and the body does not confirm it
   ([0039](../decisions/0039-a-publish-says-what-happens-to-the-grants-of-reassigned-keys.md)).
4. `store.publish` (`config-store.ts`) writes a temporary file, flushes it
   and hard-links it to `<id>/<n>.json`. The link fails if the name exists,
   so of two publishes from one base one wins and the other is 409
   `conflict`, naming the current version
   ([0013](../decisions/0013-published-configuration-is-files-with-link-based-swap.md)).
   Every later read, on either plane, validates the bundle again
   (`published.ts`), so a version edited by hand is never served.

With `FORMANCY_DATA_PUBLISHER_ROLES` set, only an approval writes a version
([0065](../decisions/0065-with-publisher-roles-set-a-draft-is-published-only-when-a-publisher-who-did-not-submit-it-approves-it.md)):

5. `governance.ts` refuses a direct publish or import, 403
   `review-required`. `POST /v1/forms/:id/drafts` runs `gate`
   (`routes/admin-gate.ts`): `storable`, the database discovered now,
   `servable` -- another engine 422, drift that blocks 409 `incompatible`
   -- and the keys, then 409 for a base no longer the newest. `drafts.ts`
   appends the draft under `<store>/.drafts` by the same compare-and-swap,
   its submitter the token's `sub`.
6. `POST /v1/forms/:id/drafts/:draft/approval` refuses, in order, an
   unknown draft (404), an author (403 `publisher-required`), the submitter
   whatever roles they hold (403 `own-draft`) and a draft no longer pending
   (409); runs `gate` again; and writes the draft's bundle by
   `store.publish`. Who approved is the trail's `draft-approve` event
   (0033), never the version file. A rejection is a publisher's, or its
   submitter's withdrawal; a draft's state is derived on every read. An
   import (`routes/admin-promotion.ts`) passes `gate` before its write
   ([0062](../decisions/0062-a-published-version-moves-between-deployments-as-its-version-file.md)).

Held by `config-store.test.ts`, where concurrent publishes from one base
give exactly one winner; `bundle.test.ts`; `routes/admin.test.ts`;
`routes/admin-drafts.test.ts` and, on both engines with real tokens,
`routes/admin-drafts.integration.test.ts`; `routes/admin-promotion.test.ts`;
and `apps/studio/src/review.test.tsx`. What it costs: one instance (0013,
[section 7](07-deployment-view.md#what-an-operator-needs-to-know)); a direct
publish asks no database, so only review, an import and a restore refuse a
version the database cannot serve; an approval and a rejection at one
moment can both succeed, and nothing deletes a draft (0065).

## 6.4 A host page signs in and reads its menu

1. The host's identity provider signs a short-lived JWT; in the composed
   stack `deploy/mint-token.mjs` does
   ([0032](../decisions/0032-a-clean-install-is-the-composed-stack-and-ci-runs-its-guide.md)).
   Sign in (`apps/host/src/sign-in.tsx`) keeps it in the tab's memory only,
   and `forms()` (`packages/data-client/src/client.ts`) sends `GET
   /v1/forms`, the token in the Authorization header and nowhere else
   ([0029](../decisions/0029-a-host-renders-a-published-form-through-one-client.md)).
2. `createIdentityVerifier` (`identity.ts`, in `@formancy/data-identity`
   since [0091](../decisions/0091-the-host-identity-verifier-is-a-package-of-its-own-which-the-server-re-exports.md)) checks signature, issuer,
   audience, `exp` and `sub`, the algorithm pinned and no URL fetched
   ([0014](../decisions/0014-host-identity-is-verified-offline.md)). With
   `FORMANCY_DATA_IDENTITY_KEYS_FILE` the key is chosen by kid from a set
   `identity-file.ts` reads again on SIGHUP, the old set kept if refused,
   and `/health` staying 200 with `identityKeysStale` until a later read
   succeeds
   ([0059](../decisions/0059-the-host-identity-key-is-a-set-selected-by-kid-and-read-again-on-sighup.md),
   [0251](../decisions/0251-a-failed-key-set-reload-keeps-the-previous-set-and-health-says-the-keys-are-stale.md),
   [0256](../decisions/0256-a-stored-form-whose-delete-row-security-refuses-stays-served-and-a-stale-key-set-does-not-take-health-down.md)).
   A refusal is 401, logged by jose's code, never with the token. The
   token's `sub`, roles and mapped claims become the `PolicyContext`, and
   nothing in a body or a query does (0011).
3. `routes/runtime-menu.ts` reads each form's newest version, validated,
   leaves out one that does not validate or names a connection the
   allowlist lacks, saying so in the log, and reads each bundle alone into
   `menuForm`; `formMenu` (`packages/data-core/src/records/menu.ts`) names
   the forms the policy lets this person read, with the children
   `records/children.ts` derives -- each saying whether it is a section of
   the record, and under which of the record's answers it shows
   ([0109](../decisions/0109-a-form-whose-key-is-its-parents-is-a-section-of-the-parents-record.md))
   -- and the group each is listed under: its presentation's, or its root
   schema's name in words where the presentation, or a format-1 version,
   says nothing, and none over its engine's own default schema
   (`presentation/group.ts`,
   [0143](../decisions/0143-a-form-is-listed-in-a-group.md)).
   With `?language=de-CH`, each title and group is in that language where
   the form has it there, and as published otherwise: `inLanguage` over
   each bundle as it is read, before anything else reads it
   ([0242](../decisions/0242-a-forms-words-in-further-languages-are-part-of-its-presentation-and-a-request-says-which-it-is-answered-in.md)).
   No database is asked
   ([0045](../decisions/0045-the-runtime-plane-lists-the-forms-a-person-may-read-and-nothing-about-the-others.md)),
   and Forms (`apps/host/src/forms-nav.tsx`) draws the menu
   ([0047](../decisions/0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md)):
   the forms under their groups, narrowed by Find a form as the person
   types, then, once the open form's definition has answered, the forms
   linked to it -- those its `opens` names and its children in the menu,
   each once, never itself -- all decided in the browser from the menu
   and that definition by `apps/host/src/form-list.ts`, asking the server
   nothing more; while a linked form chosen is asked for, the keyboard
   waits on its link in its group
   ([0144](../decisions/0144-the-host-lists-its-forms-by-group.md)). The
   everyday page draws no linked forms: they are the open record's tabs and
   the Open of its lookups
   ([0239](../decisions/0239-the-everyday-page-says-each-thing-once-a-record-by-its-tab-and-a-form-by-its-title.md)).
   Opening a form reads every bundle the same way (`menuForms`), and
   `lookupOpens` names under each lookup the person may read the forms its
   record opens in: those over its target keyed by what its foreign key
   references, the child rule read the other way
   ([0140](../decisions/0140-a-form-names-the-forms-each-lookups-record-opens-in.md)).
4. The workspace arrives on the address's form when the menu names it, and
   where the address names none on the only form of the menu, the one kept
   in this browser or the first of the deployment's `start` the menu names;
   with none of these Forms is what main holds
   ([0234](../decisions/0234-a-person-arrives-on-the-list-they-used-last-and-with-none-on-their-forms-as-the-page.md)).
   It arrives in the address's layout, else the one the person last chose in the Layout
   group, which `apps/host/src/prefs.ts` keeps in their browser, else in
   Stacked, or Separate views on a phone (`arrival` in
   `apps/host/src/layout.ts`); an address's layout is shown and not kept,
   and neither is Drill down entered by a lookup's Open. In Stacked and in
   Side by side a line between the records and the record
   (`apps/host/src/split.tsx`) shares the window's height or the lanes'
   width, its limits from that size, its share kept apart from the other's;
   a window too short for Stacked's line to move has none
   ([0145](../decisions/0145-the-layout-is-the-persons.md)). In Separate views
   a press on a row shows its record in the records' place, as Enter does, and
   Space opens it behind them
   ([0216](../decisions/0216-in-separate-views-a-press-on-a-row-shows-its-record.md)). The density is
   the one kept in this browser, else compact, or comfortable where the main
   pointer is a finger, and a change of it redraws the grids where they stand
   ([0209](../decisions/0209-a-person-chooses-how-close-together-the-host-page-draws-its-records.md)).
   The page is the one kept, else the deployment's, Classic unless it says
   otherwise; a layout nobody chose is Side by side on the everyday page and
   changes with the page, and the grid, the record and what is typed stay
   ([0210](../decisions/0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md)).
   Nothing of it reaches the server.

Held by data-identity's `identity.test.ts`, `identity-keys.test.ts` and
`identity-file.test.ts` and the server's `identity-settings.test.ts`, a real
SIGHUP among them;
`scripts/mint-token.test.mjs`; `menu.test.ts` and `children.test.ts` in
`packages/data-core/src/records`; `routes/runtime-menu.test.ts`, where the
menu answers over a registry that refuses every connection, the same to the
byte after a form the person may not read is published; and
`apps/host/src/plane.test.tsx`: every request carries the token in its
header only; `presentation/group.test.ts`, where the default group is
worded and the default spelled out is refused at a write (0143); and
`apps/host/src/form-list.test.ts`, `forms-nav-alone.test.tsx` and
`forms-nav.test.tsx`, where the list is ordered, searched and linked,
heard from the keyboard, and drawn (0144); and `layout.test.ts`,
`prefs.test.ts`, `split.test.tsx`, `choices.test.tsx`,
`open-lookup.test.tsx`, where Open into Drill down keeps no layout, and
the browser gate's `apps/host/scripts/browser/stacked.mjs` and
`workspace.mjs`, where an arrival's layout is decided and kept and the
lines move (0145). What it
costs: every menu reads and validates every published form; a form it
names can be 409 `drift` when opened, since only opening asks the database
(0045); a form whose presentation names no group moves with the words a
release gives its schema (0143); the host's list keeps a letter's marks
in Find a form, "zurich" finding no "Zürich" (0144); a layout kept in a
viewer's browser is the last viewer's on a shared machine, and Stacked's
limits are worked out from the stylesheets' heights, not measured (0145);
a host with no
backend cannot hold a
signing secret (0014); a key file refused on SIGHUP is said in an `error`
line, and `/health` stays 200 with `identityKeysStale` (0059, 0251, 0256).

## 6.5 A page of records, sorted, searched and filtered

1. Opening a form, `GET /v1/forms/:id` (`routes/runtime-form.ts`), starts from
   what the policy grants (0045), describes the root in one statement, and
   offers only what the database allows now
   ([0041](../decisions/0041-the-runtime-refuses-what-drift-blocks.md)) --
   an enum's labels among the facts it reads, so a label renamed since
   publication stops the writes of its field here too, while an enum or a
   domain the session's search_path alone spells otherwise than
   discovery did is the same type
   ([0170](../decisions/0170-an-enum-is-a-select-of-its-labels-and-a-domain-whose-check-lists-its-values-a-select-of-them.md)):
   `operations`, the readable fields, `list` -- what a page may be sorted,
   searched and filtered by, and the published views this person could
   have built from those (`listColumns`, 0105), those for one of their
   roles (0124), each value relative to today or to them resolved for them
   (`viewsFor`,
   [0125](../decisions/0125-a-list-view-may-count-days-from-today-and-compare-with-the-signed-in-persons-attribute.md)),
   and their own views that still fit, read from the store's `.people`
   ([0126](../decisions/0126-a-person-keeps-their-own-list-views-on-the-server-for-themselves-alone.md)), or `null` -- `deleting`,
   `copied`, and `writable`, the fields each write it offers accepts from
   this person, by the over-posting check
   ([0117](../decisions/0117-a-form-names-what-each-write-accepts-and-a-host-page-sends-nothing-none-accepts.md)).
   With `?language=de-CH` the form's words, its views' names and its states'
   and actions' words are in that language where it has them; a view so
   named says beside it the name it is published under, by which the host
   page keeps the view a person picked (0242).
2. The Records panel (`apps/host/src/record-grid.tsx`, `grid-datasource.ts`)
   asks one `POST /v1/forms/:id/records/list` per block of AG Grid's
   infinite row model, the search applied once the typing stops, or at
   once by Enter, never per key
   ([0199](../decisions/0199-a-search-is-applied-when-the-typing-stops-and-has-no-button.md)),
   more typing abandoning the list that is out, and with every block the
   conditions its filter applied -- set in the panel a funnel in the
   column's header opens (`apps/host/src/filter-panel.tsx`:
   [0205](../decisions/0205-a-column-is-filtered-from-a-funnel-in-its-header-and-the-typed-line-is-behind-as-text.md)),
   typed as a line the browser reads into terms
   (`apps/host/src/filter-line.tsx`, data-core's `records/filter-line.ts`:
   [0131](../decisions/0131-a-person-types-a-grids-filter-as-a-line-and-sees-each-condition-as-a-chip.md)),
   or taken from a cell's value (`apps/host/src/cell-example.tsx`:
   [0133](../decisions/0133-a-cell-filters-by-its-value.md)), over the
   fields `list.filterable` names -- a lookup by the record it refers to,
   its token, which the server plans as each foreign-key column compared
   by the database's own equality ([0135](../decisions/0135-a-lookup-field-filters-by-the-record-it-refers-to.md)),
   and a column a lookup shows, `customer.name`, which it plans as an
   EXISTS over the lookup's target under the lookup's read filter, the key
   matched as the label is
   ([0139](../decisions/0139-a-lookups-shown-columns-filter-its-records.md)) -- the line and the funnels over those
   `offered`, which the presentation's `unfiltered` decides:
   [0123](../decisions/0123-an-administrator-chooses-the-fields-a-forms-filter-panel-offers.md)) and the section's sort -- a lookup's by its first display column, read
   in a lateral join of its own under the lookup's read filter
   ([0136](../decisions/0136-a-lookup-field-sorts-by-what-it-shows.md)) -- each block after the last row of the
   block before: the datasource keeps every answered page's `next` by the
   row the page after it starts at
   ([0108](../decisions/0108-a-forms-list-pages-after-the-last-row-it-showed-found-again-by-its-key.md));
   a new filter or sort starts the grid again from its first row. A page
   turned to and a new list's first page are asked for before AG Grid is
   shown them (`askFirst`, `apps/host/src/use-held-rows.ts`), the rows on
   screen staying, the grid's well dimmed and the grid busy, and AG Grid
   then takes that answer without asking again; a header pressed is told
   to the section (`apps/host/src/use-grid-sort.ts`) and answered with the
   rows on screen until the section's new list has answered; a refusal
   leaves the rows, and Ask again asks for what was refused; while a
   refused new list stands the pages wait for it, and a
   save's or a delete's reload asks for it, or for a new list on its way.
   Once a first page has more after it the list is counted by a request of
   its own (step 5, `apps/host/src/use-list-total.ts`), and the line says of how many
   rows the page is; a page turned to by its number (`apps/host/src/pages.tsx`),
   whose start no answer gave, and one whose row before it is gone are asked
   for with `skip`, up to `COUNT_BOUND` rows in
   ([0237](../decisions/0237-a-list-says-of-how-many-rows-its-page-is-and-any-page-is-a-number-away.md)).
   The line then says what the server answered
   (`apps/host/src/use-grid-line.ts`) in the room's teal for a moment
   (`apps/host/src/server-did.tsx`,
   [0146](../decisions/0146-the-page-says-what-the-server-did.md)). A form
   on its way is asked for with its children at once, and has its title in
   place meanwhile, over a list's empty lines
   ([0231](../decisions/0231-what-the-host-page-waits-for-is-said-where-it-will-stand-and-nothing-moves-as-it-comes.md)). A form
   that is its own child can show its records as a tree instead
   (`apps/host/src/record-tree.tsx`): each level the same list with
   `parent`, the roots with `record: null`, the field's columns NULL
   ([0110](../decisions/0110-a-form-that-is-its-own-child-is-shown-as-a-tree-of-its-records.md)).
   A row of views (`apps/host/src/view-picker.tsx`), a toolbar of
   buttons, offers `list.views`: a press on a view not shown sets both at
   once, as one first page, and the keys that move along the row, Left and
   Right, Home and End, send nothing
   ([0196](../decisions/0196-a-grids-views-are-a-row-of-buttons-and-a-press-shows-one.md)).
   The grid opens on what the viewer's browser kept for the form -- a
   view by name, or a sort -- else on the view marked `default`, when it
   is offered (0105), with the columns that browser kept shown and in its
   order
   ([0106](../decisions/0106-a-hosts-grid-keeps-its-columns-sort-and-view-in-the-viewers-browser.md)),
   and at the widths a person set there -- by a header's edge, by Alt and
   an arrow on it, or by the Columns panel's Wider, Narrower and Fit --
   which AG Grid tells the section as `uiColumnResized`, the section keeps
   in the same value, the grid draws when it makes each column, and the
   page's sizing to the content never sizes
   ([0151](../decisions/0151-a-person-sets-a-grid-columns-width-and-the-browser-keeps-it.md)).
   The row offers the person's own views, `list.own`, after the form's,
   each named "Your view" and its name; while the filter and the sort are
   their own, Save as view sends them, named, in
   `POST /v1/forms/:id/views/save`, and while one of theirs is shown
   Remove your view sends `POST /v1/forms/:id/views/remove`
   (`routes/runtime-own-views.ts`): each reads the person's views from the
   store, changes the one it names as `records/own-views.ts` decides --
   fitted to what their list offers them, as a view is -- and writes them
   by the store's compare-and-swap, reading again when another page of
   theirs wrote first, and answers their views as `list.own` would
   ([0126](../decisions/0126-a-person-keeps-their-own-list-views-on-the-server-for-themselves-alone.md)),
   which every grid of the open form then shows
   (`apps/host/src/use-own-views.ts`,
   [0128](../decisions/0128-the-grids-of-an-open-form-share-a-persons-own-views.md)).
3. `routes/runtime-lists.ts` checks the body and asks `planList`
   (`packages/data-core/src/records/list.ts`) before any statement:
   `listable` puts the read policy first -- its filter, every through
   ([0043](../decisions/0043-a-child-forms-rows-are-reached-only-through-a-parent-its-policy-admits.md)),
   the readable fields -- then needs a key that is NOT NULL and readable;
   `listOrder` ends the order with every key column, so it is total
   ([0044](../decisions/0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md));
   `columnFilter` plans each of the person's conditions on a readable
   column field, its values spelled as the column holds them -- a range's
   exclusive bounds as the column's strict comparison, a timestamp's as the
   midnight they mean
   ([0130](../decisions/0130-a-filters-range-may-leave-out-either-bounds-own-value.md)),
   several values of a field as the equality of each, joined by `or` in
   parentheses of their own
   ([0206](../decisions/0206-a-filters-condition-may-hold-several-values-of-a-field.md))
   -- or refuses it 400 `not-filterable`
   ([0104](../decisions/0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md));
   `decodeListCursor` (`records/cursor.ts`) reads the key a page continues
   after from `after`, or refuses it 400 `invalid-cursor` (0108).
4. Each adapter's `records/list.ts` runs one statement: the description,
   the row the page continues after found by its key under the read filter
   and every through, and `limit + 1` rows after it -- each compared with
   that row column against column, by the order's columns less those the
   scope holds to one value (`after` in `sql/order.ts`, `seekOf` in
   `records/list-terms.ts`, 0108) -- searched through `sql/search.ts`,
   ordered through `sql/order.ts`, its filters compared exactly
   ([0028](../decisions/0028-filters-labels-and-refusals-mean-the-same-on-both-engines.md)),
   and each condition of the person's filter one more predicate, its
   values bound as the column's type (0104). It runs under the request's
   signal: a grid that moves on aborts the page, and the statement stops in
   the database, on PostgreSQL on a client of the lists' own; the trail
   says 499 `abandoned`
   ([0198](../decisions/0198-a-page-of-records-nobody-waits-for-stops-in-the-database.md)).
   A page drift stops is 409 `drift`, its rows never sent (0041); a page
   whose row is gone is 409 `cursor-gone` (`cursorRefusal`), and the grid
   starts again at its first page.
   `recordPage` makes each row what a read by its token returns, the extra
   row saying whether more follow and `next` the cursor of the last row;
   the grid then resolves lookup labels.
5. How many records the list holds is a request of its own,
   `POST /v1/forms/:id/records/count`
   ([0236](../decisions/0236-a-list-is-counted-up-to-ten-thousand-apart-from-its-pages-and-a-page-may-be-asked-for-by-its-place.md)):
   `routes/runtime-counts.ts` asks `planCount`, which is `planList` with no
   order and no page, and the adapter's `countStatement` counts the rows
   that hold the list's own condition (`listed`), to one past
   `COUNT_BOUND`, beside the description the count is decided over. It
   sorts nothing, and stops at the lookups' deadline, 503 `count-timeout`.
   A page is also asked for by its place, `skip` in a list's body, which the
   statement runs as an offset; it goes on by its `next`.

Held by each adapter's `list.integration.test.ts`, its shared cases in
`LIST_PARITY` and `COLUMN_FILTER_PARITY`, and `list-limits.integration.test.ts`,
where a page given up on stops waiting while its lock is still held;
`routes/runtime-lists.test.ts` and `routes/runtime-counts.test.ts`;
`plan-list.test.ts` and `filter.test.ts` in
`packages/data-core/src/records`, with `own-views.test.ts`, and
`views.test.ts` in `packages/data-core/src/presentation`;
`config-store.test.ts` in `packages/data-server/src`;
`lists.integration.test.ts` and `transport.test.ts` in
`packages/data-client/src`; and `apps/host/src/grid-datasource.test.ts`,
`filter.test.tsx`, `views.test.ts`, `view-picker.test.tsx`,
`view-save.test.tsx`,
`columns.test.ts`, `columns-panel.test.tsx`, `remembered.test.tsx`,
`held-rows.test.tsx`, `server-did.test.tsx` and
`workspace.test.tsx`, and the browser gate's
`apps/host/scripts/browser/waiting.mjs` (0146); and the rows a deep page reads by both adapters'
`lookups-sized.integration.test.ts`.
What it costs: a page continues after where its row is now, an order no
index serves reads and sorts every admitted row for every page, and pages
are walked, never jumped to (0108); while a sort or a new list is asked for
the rows on screen are the last list's, and a page asked for again after a
save or a delete still blanks while it is asked (0146); the rest is 0044's and 0061's, in
[section 11.2](11-risks-and-debt.md#112-known-limitations-by-area).

## 6.6 Opening, creating and updating a record

1. A row opened sends `POST /v1/forms/:id/records/read` with its token, a
   reference and never a permission
   ([0012](../decisions/0012-a-lookup-token-is-a-reference-not-a-permission.md)).
   `planRead` (`packages/data-core/src/records/plan.ts`) decides filter,
   throughs and readable fields before any statement
   ([0018](../decisions/0018-one-planner-turns-answers-into-requests.md));
   the adapter returns the record as canonical text
   ([0008](../decisions/0008-exact-values-travel-as-strings.md)) and the
   description it is decided over (0041). One outside the filters is 404,
   as one that does not exist
   ([0015](../decisions/0015-a-record-operation-is-one-guarded-statement.md)).
   The host page names the record's lookups before it draws the form
   (`apps/host/src/names.ts`): from what its lists have called them, and
   the rest by one `lookups/:source/resolve` each, waited for a second at
   most ([0232](../decisions/0232-a-record-opens-with-its-lookups-names-from-the-list-that-said-them-or-asked-for-before-it-is-drawn.md)).
2. A save in the host's session (`apps/host/src/session.ts`) sends the
   client's `create` or `update` with a new `formancy-write-id`
   ([0031](../decisions/0031-an-answer-lost-after-a-write-is-unknown.md)),
   less every answer of a field `writable` names for neither write, which
   the session drew disabled
   ([0117](../decisions/0117-a-form-names-what-each-write-accepts-and-a-host-page-sends-nothing-none-accepts.md)).
   Where the form names `moves`, the session drew the state field as a
   choice of the state the record holds and each the person may move it
   to -- on a new record, where a create may start it -- or disabled where
   there is none, each state by the label the presentation gives it
   ([0129](../decisions/0129-an-administrator-labels-a-state-fields-states.md)) (`apps/host/src/moves.ts`, from data-core's
   `stateMoves`, which reads the policy as the check below does;
   [0127](../decisions/0127-a-host-page-draws-a-state-field-as-the-moves-its-person-may-make.md)).
   Where a saved record may go to one or two states, each is a button under
   that choice too: at its press where `moves` holds a move straight back,
   and once its question is answered where it holds none, the page sets the
   state in the form and submits it, so what goes is the same `update`; a step for which
   the form or the session sent nothing puts the state back.
   Once a save, a create or an Undo has left the record in another state, with
   nothing typed since, the session draws its form from the answer it holds, over
   the copy for that state, and puts that engine behind the one the page has:
   nothing is asked, and only the fields that differ are drawn
   (`apps/host/src/drawn-form.ts`)
   ([0213](../decisions/0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md),
   [0220](../decisions/0220-a-step-with-a-way-back-is-taken-at-once-and-the-form-follows-its-records-state.md)).
   `routes/write-once.ts` lets a write run the first time its id arrives;
   a later arrival gets that answer, audited `repeated`.
   `GET /v1/forms/:id` serves the form with the defaults this person's
   create takes and no other -- the column's or the one the presentation
   chose over it (0150) alike -- a field `writable.create` names, and on
   the state field a state one of their create moves starts a record in
   (`startingDefaults`, `packages/data-core/src/policy/starting.ts`) --
   since a renderer submits a field it draws disabled. New record opens an
   engine over no answers, so each field starts at the served `default`,
   and a child's new row starts the same way under its parent (`start`,
   through `@formancy/core`'s `withDefaults`); a record read, a copy and a
   form discarded back to start as handed in, and a saved record's state
   choice carries none. A save that leaves a default sends it
   ([0149](../decisions/0149-a-new-record-starts-with-its-columns-constant-default.md)).
3. A create asks the policy, describes the root and removes the empty echo
   of a field the actor may not write
   ([0022](../decisions/0022-the-runtime-plane-asks-the-policy-every-time.md));
   `planCreate` pins the tenant from the context, refuses over-posting and
   drift, and reads every answer through its column's codec, in its unit
   ([0026](../decisions/0026-name-every-column-fact-the-engines-disagree-on.md)).
   What the form stamps on the write is the planner's too
   (`records/stamps.ts`): who from the verified context, through the
   column's codec -- an attribute it lacks is 403 `missing-attribute`, an
   id the column cannot hold 403 `unstampable` -- and when as columns the
   adapter gives its engine's clock; a value sent for a stamped field is
   over-posting, and an update that changes nothing is refused before any
   stamp is planned
   ([0153](../decisions/0153-the-server-stamps-who-wrote-a-record-and-when.md)).
   An update reads the record first, where the actor may, to tell an
   unedited echo from a change, an instant or a time included
   ([0040](../decisions/0040-instants-and-times-are-read-to-the-shape-and-an-unedited-one-is-never-written.md));
   read at a version newer than the one sent, every echo of a field the
   actor may not write is removed, and the statement answers the save stale
   ([0098](../decisions/0098-an-echo-the-record-moved-since-it-was-read-is-a-stale-save.md)),
   and `planUpdate` needs a confirmed concurrency token. A stored form
   that grants update to a role that may not read is still opened; update
   is refused of a person who may not read
   ([0257](../decisions/0257-a-stored-form-that-grants-update-without-read-stays-served-and-update-is-refused-of-a-person-who-may-not-read.md)).
   Where the policy
   names a state field, a change of it is a listed move for one of the
   actor's roles from the record as read -- a create's from nothing -- or
   403 `transition-denied` before any statement, and the plan's `moved`
   reaches the audit event
   ([0112](../decisions/0112-a-policy-holds-a-state-field-to-the-moves-it-lists.md)).
   Read at another version than the one sent, nothing is decided from the
   record: the answer is `stale`, and no statement is sent
   ([0224](../decisions/0224-a-write-decided-from-a-record-read-at-another-version-is-stale-and-nothing-is-sent.md)).
4. Each lookup selection is checked by `lookups.rejects` under the actor's
   filters, with a deadline and no abandonment, since a write goes on after
   its client leaves; one that cannot answer is 503, nothing saved (6.8).
5. One guarded statement writes, carrying the definition it was decided
   over and every stamp -- PostgreSQL's `current_timestamp`, SQL Server's
   one reading of the clock per batch (0153); an update's key, filters, throughs and expected version are one
   WHERE (PostgreSQL [0016](../decisions/0016-postgres-operations.md), SQL
   Server [0017](../decisions/0017-sqlserver-operations.md)). Zero rows is
   followed by one read that tells `stale` from `not-found`. Stale is 409,
   and the session keeps the person's draft, merging nothing (0029). A save
   answered sets the stored answers back into the engine in one write, so a
   lookup narrowed by its record keeps its choice with the answer narrowing
   it ([formancy.ai 0253](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0253-a-choice-is-cleared-when-a-person-changes-an-answer-its-list-reads.md), 0193); a choice the engine cleared
   when that answer changed has left the form, and an update sends it as
   null, which a column the update is sent nothing for would not be
   (`packages/data-client/src/writing.ts`). A
   trigger that refuses the write with a message starting
   `formancy: refused: ` is 422 `declined` with the rest of it, which the
   host page says as the database's own words and the log and the audit
   never hold; a PostgreSQL trigger function's own SQL error is 422
   `refused`, where it was a 500 the client read as a lost answer
   ([0156](../decisions/0156-a-trigger-can-refuse-a-write-in-words-the-person-reads.md)).
6. A connection lost after the write was sent is `unknown-outcome`: logged
   once, answered 502 with the operation, record and version
   (`routes/runtime-errors.ts`), and never sent again. The client counts a
   write known only when the server says what happened, and `reconcile`
   reads what was addressed; the session holds an unknown create until a
   check finds it absent or the person enters it again. A browser's own
   resend gets the first answer, and which browser resends is named
   ([0058](../decisions/0058-the-browser-gates-run-in-chromium-firefox-and-webkit-and-each-fact-the-browsers-disagree-on-is-named-and-held.md)).

   What the person asks for next while the save is out -- another row, New
   record, another form -- the guard holds where every form it would drop has a
   save out and nothing else at stake (`apps/host/src/guard.ts`). It hears each
   of those sessions, and once they are answered, and the pane has done what the
   answer asks for, a created record opened in every form among it, it looks
   again: nothing at stake, the request is carried out; something, the person is
   asked. The same request a second later is asked about at once
   ([0223](../decisions/0223-a-request-made-while-a-save-is-out-waits-for-its-answer-and-is-asked-about-only-where-something-would-be-lost.md)).

7. Duplicate record, in the host's record header, asks the guard as New
   record does, reads the record again through step 1, and opens every
   pane on a new record holding the answers `GET /v1/forms/:id` names in
   `copied` -- `copiedFields` (`packages/data-core/src/records/copy.ts`):
   what this person may read and a create accepts from them, less every
   column of a key -- with no token and no version, so its save is step 3's
   create
   ([0107](../decisions/0107-a-record-is-duplicated-into-a-new-one-of-the-fields-the-server-names.md)).
8. On the host page a record opened is drawn under its header in the
   first of its tabs (`apps/host/src/record-tabs.tsx`), its form and its
   sections, beside one tab per other child the menu names (6.4), in the
   menu's order. A child's section, and its `POST
   /v1/forms/:child/records/list` with `parent` (6.5), wait until its tab
   is first shown -- an arrow passing over a tab shows it, and so asks for
   its first page -- and stay, hidden, while another is
   (`apps/host/src/tab-list.tsx`): a tab shown again sends nothing, and no
   change of tab asks the guard anything. A grid sizes its columns only
   where it is drawn, and one whose page lands, or whose separator is let
   go, while its tab is hidden sizes them when the tab is shown
   (`apps/host/src/use-grid-sizing.ts`). A save refused in a pane of a
   hidden tab shows that tab before its notice takes the keyboard; another
   record opened starts again on its own tab
   ([0142](../decisions/0142-a-records-child-forms-are-tabs-beside-it.md)).

Held by each adapter's `records.integration.test.ts`, where two updates
from one version give one winner and one `stale`; `routes/runtime.test.ts`
and `routes/write-once.test.ts`; `e2e-lost-answer.integration.test.ts`, on
both engines through a TCP hop that drops the answer: a create stored once,
an update's resend 409 `stale`;
`packages/data-client/src/lost-answer.integration.test.ts`;
`apps/host/src/session.test.ts`; and for a copy,
`packages/data-core/src/records/copy.test.ts`,
`packages/data-server/src/e2e.integration.test.ts`'s create of exactly
`copied` on both engines, and `apps/host/src/duplicate.test.tsx`; and for
the tabs, `apps/host/src/record-tabs.test.tsx` on both engines,
`tab-list.test.tsx`, `tabs.test.ts` and `grid-sizing.test.ts`, and the
browser gate's `drilling.mjs`, which loads a section while its tab is
hidden. What it costs is
[section 8.6](08-crosscutting-concepts.md#86-optimistic-concurrency-and-write-ids)'s,
and SQL Server over-reports a trigger's ROLLBACK and raise as unknown (0031).

## 6.7 Deleting a record

1. Delete record in the detail's header, or a row's Delete, opens a
   confirmation in place, worded from the form's `deleting`
   (`apps/host/src/deletion.ts`, `delete-confirm.tsx`)
   ([0053](../decisions/0053-a-host-deletes-a-record-from-its-detail-or-its-row-after-a-confirmation-in-place.md)).
   The client's `delete` sends `POST /v1/forms/:id/records/delete` with the
   token, the version the person read and a write id.
2. `routes/runtime-deletes.ts` asks the policy and describes the root;
   `planDelete` (`packages/data-core/src/records/delete.ts`) checks filters
   and throughs, that the form offers delete, what a delete also does
   (`deleteProblems`), drift, the token and the version
   ([0050](../decisions/0050-a-record-is-deleted-one-at-a-time-by-its-token-and-the-version-its-person-read.md)).
   A stored form whose delete a table's row security refuses is still
   opened; delete is not offered
   ([0256](../decisions/0256-a-stored-form-whose-delete-row-security-refuses-stays-served-and-a-stale-key-set-does-not-take-health-down.md)).
3. Each adapter's `records/delete.ts` deletes one row or none in one
   guarded statement, refused when a foreign key the policy does not name
   would act on the delete
   ([0051](../decisions/0051-a-delete-reaches-other-tables-only-through-foreign-keys-the-policy-names.md)).
4. The answer is 200 `{ record, deleted: true }`; 404; 409 `stale`, `drift`
   or `schema-changed`; 422 `referenced`, naming nothing, the key's name in
   the log; or 502 `unknown-outcome`, and deleting again at that version
   deletes nothing else (0031). The page never calls a 404 deleted.

Held by `packages/data-core/src/records/plan-delete.test.ts` and
`policy/cascades.test.ts`; each adapter's `delete.integration.test.ts` and
`cascade.integration.test.ts`; `routes/runtime-deletes.test.ts`;
`packages/data-client/src/deletes.integration.test.ts`; and
`apps/host/src/delete.test.tsx` and `unknown-delete.test.tsx`. What it
costs: one record at a time, no undo of a delete; two presses for every one; a row's
Delete is as old as its page, stale for a record changed since (0053).

## 6.8 Searching a lookup

1. A typeahead (0066) asks the option source `lookupSources` gives it
   (`packages/data-client/src/lookups.ts`), with the text and an abort
   signal; it sends `POST /v1/forms/:id/lookups/:source/query` with the
   operation the form is open for (0022).
2. `routes/runtime-lookups.ts` listens for the client leaving
   (`routes/abandoned.ts`), finds the lookup by its source name, asks its
   row filter and derives its config from the bindings and their snapshot
   (`buildLookupConfig`, 0012). A deadline starts when the adapter is asked
   (`lookup-deadline.ts`), and the signal aborts at it or when the client
   leaves ([0061](../decisions/0061-a-lookup-statement-stops-when-its-request-is-abandoned-or-its-deadline-passes.md)).
3. `lookups.search` runs one statement under that signal. PostgreSQL's runs
   on a client of its own (`drivers.ts`), and an abort sends a cancel
   (`packages/data-postgres/src/sql/cancel.ts`); SQL Server's asks
   mssql's `request.cancel()`. It matches displayed text and whole-number
   columns, under the actor's filters (0028) -- for a create or an update,
   with the lookup's condition appended after them, so the page offers
   only the rows a person may pick ([0189](../decisions/0189-a-lookup-offers-a-person-only-the-rows-its-condition-admits-and-a-value-already-chosen-stays-and-shows-its-label.md)).
4. A page answers with whether more follow; a search past the deadline is
   503 `lookup-timeout`, since the same search reads as much again; a
   client that left is 499 `abandoned`, which only the audit trail reads.
   `FORMANCY_DATA_LOOKUP_DEADLINE_MS` replaces the default, derived from
   the figures in `docs/performance/results.json` and kept alone in
   `packages/data-core/src/lookup/default-deadline.ts`, outside the
   measured product ([0063](../decisions/0063-the-default-lookup-deadline-is-outside-the-measured-product.md)).
5. The source answers the renderer that page as `{ options, more,
   withheld }` (`optionsPage`): `more` from `hasMore`, `withheld` from
   `omitted`, never a total, and the page it asked for is the source's
   `maxRows`, the server's own bound. The renderer's `optionsStatus` says
   what the control shows: under a plain select that there are more than
   it can show; in an open typeahead to keep typing, on the status line
   the open list is drawn over; nothing under a closed typeahead or a
   field nobody can change
   ([0085](../decisions/0085-a-lookup-says-when-its-list-goes-on-never-how-long-it-is.md)).

Held by `routes/runtime-lookup-limits.integration.test.ts`, where on both
engines an abandoned search and one past its deadline stop waiting in the
database while its lock is still held; `routes/runtime-lookups.test.ts`,
over fake ports; `routes/abandoned.test.ts`; `lookup-deadline.test.ts`;
`packages/data-performance/src/deadline.test.ts`, which fails when the
default is not what the figures derive; and each adapter's
`lookups-sized.integration.test.ts`, pinning the rows a search reads
([0034](../decisions/0034-performance-is-measured-through-the-shipped-server-and-held-without-a-clock.md)).
What it costs: a search still reads every row its filter admits, so the
deadline caps how long and not how much; that a proxy passes the abort on
is held by no test; the PostgreSQL adapter reads and patches three private
properties of postgres.js, which an upgrade can move (0061), and sends a
cancel again while a delivered one leaves the statement running, since a
cancel can reach PostgreSQL before the execute it followed and be dropped
([0121](../decisions/0121-a-postgres-lookups-cancel-is-sent-again-while-a-delivered-one-leaves-it-running.md)). A cancel that
lands while a statement's rows are on their way ends it part-way, which
postgres.js 3.4.9 answered by placing the next statement's rows on that
connection after empty slots; the adapter collects each statement's rows
itself, so the next lookup answers as it would have, and nothing of the
stopped statement reaches it
([0078](../decisions/0078-a-postgresql-statements-rows-are-collected-as-the-driver-reads-them.md)).
That a search says when its list goes on is held by
`packages/data-client/src/lookups.integration.test.ts` on both engines,
over tenant 3's paged customers, and by `apps/host/src/lookup-more.test.tsx`
in both renderers; where the sentence is drawn, by the host's browser gate
(`apps/host/scripts/browser/more.mjs`). What it costs: no total, and a
typeahead's sentence is under its own open list, so the eye does not read
it (0085).

### What a person picks, and what keeps its label

A lookup's condition (0189) is asked wherever a person picks, and nowhere
else, through `pickFilters` (`packages/data-core/src/lookup/pick.ts`),
which only appends:

1. A search for a create or an update: the route above, with the
   condition. A read's search, the grid's filter box among them, without.
2. A save's membership check (`records/selections.ts`): every selection of
   a create, a duplicate and a file's line, the value a change of chosen
   records sets, checked once for all of them, and an update's or a
   change from a date's selection that differs from the record as read at
   the version the write is guarded by -- or that the planner cannot
   compare with it -- with the condition; one sent back as it was read
   without, so a save of the order's note keeps a customer made inactive
   since. One outside the condition is refused 422 `invalid-values`, in
   the words a token of another tenant's gets.
3. A file's labels (`routes/lines-labels.ts`), with the condition, as its
   lines' creates are checked.
4. `resolve`, a list's and an export's labels, and every read path: never,
   so a value already chosen outside the condition keeps its label in the
   form, its cell and its file.

Held by `packages/data-server/src/routes/runtime-picks.test.ts`, over fake
ports, which hands each path's filters to the port and compares them;
`packages/data-core/src/records/selections.test.ts`; on both engines by
each adapter's `lookups-picks.integration.test.ts`, the shared
`PICK_PARITY` cases, and by `packages/data-client/src/lookups.integration.test.ts`;
and through the page by `apps/host/src/picks.test.tsx`. What it costs: a
value outside the condition is shown as stored and nothing says it is no
longer offered; every create picks every value it holds, so a duplicate
of an order whose customer is now inactive is refused on its field at its
first save.

### What a lookup narrowed by its record offers, and what a save holds it to

A lookup narrowed by another field of its record -- a visit's town among
its region's towns ([0191](../decisions/0191-a-lookup-may-be-narrowed-by-another-field-of-its-record-and-a-save-checks-the-value-the-record-will-hold.md)) -- reads that field's value
from two places, and never mixes them:

1. **A search to pick** (`routes/runtime-lookups.ts`), for a create or an
   update: the request's `answers`, which a host page sends because the
   form is served in spec 7 and the lookup's select is told the fields
   narrowing it, `optionsReads` ([0193](../decisions/0193-a-form-that-narrows-a-lookup-is-generated-in-spec-7-and-the-host-page-forwards-its-answers.md)): either renderer hands its
   source the answers the form holds now, and data-client's
   `lookupSources` sends them with a search and never with a label
   request; the grid's lookup cell works them out from the open record's
   engine the same way (`lookup-editor.tsx`). Of these answers, data-core's
   `answeredNarrowing` (`records/narrowing.ts`) reads the one answer of the
   field writing each pair's root column, through that field's own
   decoder. Each term is appended after the actor's filter and the
   condition by `pickFilters`. A missing, empty or refused answer is a page
   of nothing, `{ rows: [], hasMore: false, omitted: 0 }`, asked of no
   database. A read's search, a resolve and every read path read no
   answers and are never narrowed.
2. **A save** (`records/selections.ts`'s `membershipChecks`, given a
   `Holding` by each planner): the value the record will hold -- a
   create's planned value, a pin included; an update's patch, else the
   record as read at the version the write is guarded by; the next
   version's in a change from a date; each row of a save planned alone. A
   narrowed selection is checked under the narrowing where it is a
   create's, where it changed, or where a field narrowing it changed --
   then, if the update does not send it, the token the record holds, or
   `record-not-read` where only a read the planner lacks could say it. An
   unchanged pair is checked under the policy's filter alone, so a pair
   that already disagrees survives an unrelated save. An empty narrowing
   value refuses the selection with no statement, in the one sentence a
   foreign token gets. A file's line (0184) finds its town by its label
   under the actor's filter alone, and the page's checks then hold each
   line's town to the region that line writes (`routes/runtime-lines.ts`'
   `labelVouched`), never a label.

Held by `packages/data-server/src/routes/runtime-narrowed.test.ts`, over
fake ports, and `packages/data-core/src/records/narrowing.test.ts`; on both
engines by each adapter's `lookups-narrowed.integration.test.ts`, the shared
`NARROW_PARITY` cases, and by
`packages/data-server/src/e2e-narrowed.integration.test.ts`; the version
and the reads by `packages/data-core/src/generate/reads.test.ts` and
`packages/data-server/src/bundle-narrowed.test.ts`; what the host page
writes of the pair, without a server, by
`apps/host/src/narrowed-writes.test.ts`; and through the page, both
renderers and the grid's cell, by `apps/host/src/narrowed.test.tsx`
(0193). What it costs: a renderer older than 0.15.0 refuses the whole form;
while the narrowing field is empty the lookup offers nothing and says no
more than that nothing matches; an update that changes a narrowing field
and is planned without the record as read is refused `record-not-read`.

## 6.9 Reviewing drift, regenerating and restoring

1. The Drift step (`apps/studio/src/drift.tsx`) sends `POST
   /v1/forms/:id/drift`: the newest version, the database discovered now,
   and `diffSnapshots` (`packages/data-core/src/drift/diff.ts`) over the
   published snapshot, the current one, the bindings and the policy
   ([0010](../decisions/0010-drift-is-classified-against-the-bindings.md)).
2. Each change has a kind, a severity for this form -- blocking, review or
   info -- the fields it affects and a sentence. The report says what the
   form may still read and write, and `runtime`, what each request will
   refuse (0041). Privileges, row security and the account are kinds of
   their own (0027), and so is a key that acts on a delete (0050, 0051). A
   server this release was not tested on is `server-untested`
   (`drift/server.ts`), on every report, stopping nothing (0068).
3. Meanwhile each record request decides over its own description of the
   root by drift's root rules (`diffRootDefinition`, through
   `records/drift.ts`), and refuses with 409 `drift` what they stop (0041).
4. `POST /v1/forms/:id/regenerations` (`routes/admin-evolution.ts`) writes
   nothing: it generates again from the stored request, trials each lookup
   through `buildLookupConfig` -- one narrowed by its record that fails is
   tried again without its narrowing, kept with each pair that still
   builds, and the rest listed in `narrowingsDropped`
   ([0191](../decisions/0191-a-lookup-may-be-narrowed-by-another-field-of-its-record-and-a-save-checks-the-value-the-record-will-hold.md)) -- carries the presentation by
   `rebasePresentation` -- its list views by what their fields stand for,
   each dropped whole, `view-dropped`, where a field is gone or no longer
   offers what it asks (0105), its words in further languages with what
   each is for, `translation-dropped` once for each language that lost some
   (0242) -- and lists conflicts and reassigned keys
   (0030, 0039); the studio publishes the result as in 6.3.
5. `POST /v1/forms/:id/restorations` loads the version validated, discovers
   the database and asks `servable` (`publishing.ts`): another engine is
   422 `other-engine`, drift that blocks 409 `incompatible` with only those
   changes and nothing written; otherwise the stored document is the next
   version, by the store's compare-and-swap (0030). Under review a restore
   is a publisher's alone (0065).

Held by `diff.test.ts`, `columns.test.ts`, `relationships.test.ts` and
`privileges.test.ts` in `packages/data-core/src/drift`, every report they
build held by `drift/fixture.ts` to a runtime that never refuses what
review allows; `routes/runtime-drift.integration.test.ts`, where on both
engines the report's `runtime` is what the server then does;
`routes/admin-evolution.test.ts`; `e2e.integration.test.ts`, a table
altered under a published form on both engines; and
`apps/studio/src/versions.test.tsx`, and `server.test.ts` beside
`diff.test.ts`. What it costs: nothing reports drift but the Drift step
and, once a request is refused for it, the server's log; the runtime is
looser than review
([section 11.1](11-risks-and-debt.md#drift-between-a-published-form-and-its-database));
and a publisher alone restores any version, unreviewed ones too (0065).

## 6.10 Downloading a form's records

1. A client asks `POST /v1/forms/:id/records/export` with the search, the
   sort, the parent and the filter its grid shows
   ([0104](../decisions/0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md)) -- `exportRecords` in
   `packages/data-client/src/client.ts`, accepting `text/csv,
   application/json` -- where the form's `list` is not `null`
   ([0079](../decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md)).
   On the host page it is Download CSV, in the head of the Records panel
   or of a child section (`apps/host/src/download.tsx`): the panel's
   applied search, and the filter and sort the section holds and its
   grid's headers show
   ([0105](../decisions/0105-a-forms-list-offers-views-its-administrator-named.md)),
   and a child section's record as the parent
   ([0080](../decisions/0080-a-host-downloads-the-records-its-grid-lists-and-the-browser-saves-the-servers-file.md)). Its line says "Making <form id>.csv."; the button is
   `aria-disabled` and sends nothing more; the section leaving the page
   aborts the request.
2. `routes/runtime-exports.ts` starts the export's clock, checks the body
   (`validateExportQuery`), loads the bundle once and asks `planList` for
   the first page, so every refusal of the policy comes before a
   statement, as a list's does
   ([0044](../decisions/0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md)).
   `exportColumns` (`packages/data-core/src/records/export.ts`) takes the
   readable fields in the form's order and heads each, in the body's
   `language` where the form has a label in it (0242); each lookup among
   them is scoped by `lookupScope` (`routes/runtime-lookups.ts`) under the
   person's read filter, and a filter the policy refuses refuses the file.
3. The connection's gate: one export at a time per allowlisted connection
   in this server, another meanwhile 503 `export-busy`, before any
   statement.
4. Page after page, each the first page's request after the last row of
   the page before, read back from that page's `next`
   ([0108](../decisions/0108-a-forms-list-pages-after-the-last-row-it-showed-found-again-by-its-key.md)):
   before each, the export stops for a client that left (499,
   `routes/abandoned.ts`) or a deadline passed (503 `export-timeout`,
   `export-limits.ts`); then the adapter's one list statement, which a
   client that leaves meanwhile stops (0198), decided over
   its own description as a list page is
   ([0041](../decisions/0041-the-runtime-refuses-what-drift-blocks.md)),
   refused 409 `moved` when the row it continues after is gone, and
   `recordPage`. Then one resolve per lookup field for the page's
   tokens, its signal the lookup deadline cut to what is left of the
   export's
   ([0061](../decisions/0061-a-lookup-statement-stops-when-its-request-is-abandoned-or-its-deadline-passes.md)).
5. Each record is written by `exportRecord` through `csv.ts` -- canonical
   values, a lookup's label and token, the formula rule -- and counted:
   a key already written -- known by its values, so a record with no
   token is held to it too -- is 409 `moved`, text UTF-8 cannot carry or
   a lookup whose key fits no token 409 `unencodable`, a byte past
   `EXPORT_MAX_BYTES` 422 `export-too-large`.
   The trail's `rows` grows with each record written (0023).
6. When a page says nothing follows, the whole file is sent: 200,
   `text/csv; charset=utf-8`, `attachment; filename="<form id>.csv"`, its
   length. Anything that stopped it was answered with a JSON refusal and
   nothing of the file. The client keeps the body as a `Blob` only when it
   is CSV and arrived whole.
7. On the host page, a refusal is the server's sentence, in the page's
   language (0243), on the button's line, and pressing again is the retry. A file is handed to the browser
   by `saveFile` (`apps/host/src/save-file.ts`): an object URL of the
   `Blob`, an `<a download="<form id>.csv">` put in the document, clicked
   and taken out, the URL revoked in the task after; the line says "Made
   <form id>.csv; your browser saves it.", which is the page's side and not
   the browser's.

Held by `routes/runtime-exports.test.ts` and `export-limits.test.ts`;
`csv.test.ts`, `export.test.ts` and `list-query.test.ts` in
`packages/data-core/src/records`; each adapter's `list.integration.test.ts`,
its shared case `export: shipments` in `EXPORT_PARITY`;
`e2e.integration.test.ts` on both engines; `exports.integration.test.ts`
and `transport.test.ts` in `packages/data-client/src`; the host's
`export.test.tsx`, `save-file.test.ts` and `page.test.tsx`, and the
browser gate's `apps/host/scripts/browser/exporting.mjs`, whose download event
compares every byte with the server's (0080). What it costs: the
file is not the table at one moment -- a row edited between two pages in a
sorted column moves the next page with it (0108) -- and the bounds are a
budget and a derivation, not measurements
([section 11.2](11-risks-and-debt.md#112-known-limitations-by-area)).

## 6.11 Drilling down a form's levels

1. Drill down, the fourth choice of the open form's Layout group, shows one
   level at a time: the records, the record, then a child row of the level
   above and its own child sections, as deep as the menu's children go
   ([0090](../decisions/0090-a-hosts-workspace-can-drill-down-one-level-at-a-time-with-a-trail-back.md)). The level shown is the workspace's place,
   `#form=…&layout=drill&view=record&level=<n>` (`apps/host/src/layout.ts`),
   a number and never a record.
2. A row opened in a section of level n -- a click, Space or Enter -- or
   its New goes down. `apps/host/src/use-drill.ts` shows the level below
   again when it already holds that row; otherwise it asks the guard with a
   `drill` request, which drops every level below n
   (`apps/host/src/leave.ts`, owners named by `drillOwner` and
   `drillBase`), sends `POST /v1/forms/:child/records/read` (6.6), drops an
   answer the person has since moved past, and asks again on the answer,
   as `opening.ts` does. `apps/host/src/drill-level.tsx` draws the row in
   its own sessions, the parent's field preset and disabled, and its own
   children in tabs beside it as the record's are (6.6), each listed with
   `parent: { field, record }` (6.5) once its tab is shown
   ([0142](../decisions/0142-a-records-child-forms-are-tabs-beside-it.md)),
   each child form's definition asked once per form.
3. A crumb (`apps/host/src/trail.tsx`) or Back shows a level above and
   drops nothing; an entry asking for a level no longer held shows the
   deepest one above it and is written over (`apps/host/src/address.ts`).
   In another layout, Back onto one of the form's own entries takes it
   over, written over with what the page shows, and the next Back goes on
   ([0097](../decisions/0097-back-goes-on-past-the-open-forms-own-entries-in-every-layout.md)).
   A crumb's name is read from the stored record by
   `apps/host/src/crumbs.ts`, when the level opens and after a save or a
   Load the saved record, which also has the section above list the row
   again.
4. A delete (6.7) of a record a level holds -- at its level, or from any
   grid in any layout, whose confirmation names the levels' work and drops
   nothing before Delete it
   ([0094](../decisions/0094-a-held-rows-delete-names-the-levels-it-drops-in-its-confirmation.md))
   -- takes that level and the levels below with it, matched by the record
   and not the depth, and shows the level above, replacing the entry, its
   section's grid saying the row is gone. Back, like a crumb, drops a
   row's read still out.
5. For each lookup of the record at level n, and in every layout,
   `apps/host/src/lookup-opens.ts` offers one Open per form `GET
   /v1/forms/:id` names for it (`opens`, 6.4), on the answer the engine
   holds now, drawn in the paper by `apps/host/src/react-form.tsx` and
   `apps/host/src/angular-form.ts`: the first form's beside the lookup's
   box through each renderer's `fieldBeside`, drawn unavailable while the
   lookup is empty, and the rest under the field through its field
   addition
   ([0157](../decisions/0157-a-lookups-first-open-sits-beside-its-field.md)).
   Open asks the guard with a `drill` request as a section's row does,
   sends `GET /v1/forms/:form` (`apps/host/src/child-forms.ts`'s
   `levelFormOf`) beside `POST /v1/forms/:form/records/read` (6.6) by the answer
   as the token, and places a level reached `through` the lookup, with no
   field preset; from another layout it becomes Drill down first, the
   entry written over at level n. A refused read stays on level n, its
   line saying why
   ([0141](../decisions/0141-a-lookups-record-opens-below-the-record.md)).

Held by `apps/host/src/drill.test.tsx`, `open-lookup.test.tsx` and
`record-tabs.test.tsx` on both engines, `layout.test.ts`, `leave.test.ts`, `crumbs.test.ts`,
`lookup-opens.test.ts`, `steady-offer.test.ts`, `lookup-addition.test.tsx`, `address.test.tsx`, and
the browser gate's `apps/host/scripts/browser/drilling.mjs` and
`apps/host/scripts/browser/beside.mjs`. What it costs:
the levels are in memory only, so a reload opens the records; a row open on
a rail in another layout and the same row a level down are two panes; a
crumb's name comes from a rule over the form's fields (0090); an Open from
another layout leaves it for Drill down, and asks the form's definition
each time (0141); the Open beside a box shows a glyph and no words, is a
Tab stop while it can do nothing, and a lookup of two forms or more keeps
its others under the field (0157).

## 6.12 Browsing a connection's rows

1. In the studio's Browse step, after a discovery, an administrator whose
   token holds a role `FORMANCY_DATA_BROWSE_ROLES` names chooses a table or
   view, and a search; the step sends `POST /v1/connections/:id/browse`
   with the object, the search, a sort and a page. Without such a role
   `governance.ts` refuses it, 403 `browse-role-required`, before the
   route reads its body, and the step was listed as waiting for one
   ([0099](../decisions/0099-a-browse-role-reads-any-table-or-views-rows-as-the-connections-account-does.md)).
2. `routes/admin-browse.ts` checks the body (`validateBrowseQuery`), then
   discovers the connection again, as `GET …/metadata` does, and
   `planBrowse` plans the page over that snapshot: an object it holds, the
   columns the account may select that have canonical text, and an order
   ended by a key it shows or, for a view, by every shown column. The
   object is in the audit event from here, as `schema.name`.
3. The request is a list's (6.5): the adapter's `list` runs it as one
   statement, through its own `listTerms`, with no row filter of a policy's,
   only what the account's grants and row security apply, and `browsePage`
   keeps fifty rows and whether more follow. The answer names the columns
   shown, those left out and why, and how the page is ordered.
4. A row follows its foreign keys either way
   ([0103](../decisions/0103-a-browsed-row-follows-its-foreign-keys-either-way.md)).
   From the snapshot the step holds, `browseRelations`
   (`packages/data-core/src/records/follow.ts`) finds the object's own
   foreign keys, and those its `referencedBy` names (0049), that a browse
   can follow: both ends in the scope, and every column at both ends one
   the account may read, of a key kind. When there is one, each row has a
   Related button listing them as the browses they make; whether or not
   there is, the page names each key it cannot follow, and why, and says
   when a table's discovery could not tell that every key referring to it
   was listed. A follow sends
   the other end's object with `equal`: `followTerms` pairs its columns
   with the row's values by position, and a key holding a NULL follows
   nothing. The page left goes onto a trail, and Back sends it again as it
   was -- its offset, sort, search and `equal`.
5. The server plans a follow as any page, over its own discovery:
   `planBrowse` takes an `equal` term only for a column the page shows, of
   a key kind, with a value it can hold, and refuses anything else 400
   `not-comparable`, naming the column and never the value; a column named
   twice is a malformed body, refused before the discovery. The
   terms are the list's `equal`, bound as a child form's parent is (0044)
   and compared with the database's own equality, as the key compares
   them; the audit event names the object, never a value.
6. A page is filtered by the administrator's own conditions on its columns
   ([0104](../decisions/0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md)).
   The step's filter line (`apps/studio/src/browse-line.tsx`) reads what
   is typed by data-core's `parseFilterLine` over each shown column that
   `filterOffer` offers anything in the studio's discovery and that one
   word in the line names alone (`nameableFields`), a box under each such
   column's header (`browse-boxes.tsx`) reads its condition by
   `headerCondition`, and each condition is a chip with a Remove and Undo
   (`browse-chips.tsx`)
   ([0147](../decisions/0147-the-studio-browses-with-the-filter-line-its-chips-and-a-box-under-each-header.md));
   whichever made it, the step sends `filter`, a list of `{ column, op, … }`, with page one;
   `validateBrowseQuery` reads it (`readFilter`), and `planBrowse` plans
   each condition through `columnFilter` for a column the page shows, or
   refuses it 400 `not-filterable`, naming the column and never the value.
   A page whose browser leaves stops in the database, as a form's does
   (0198); the discovery before it does not.
   The conditions reach the adapter as the list's `filter`, as a form's do
   (6.5), beside a follow's `equal`. Paging and sorting send the filter
   again; a follow starts the other end without one, and Back sends the
   page it left with its filter. A refusal of the server's is said in the
   step's alert, and the line or the box keeps what was typed until a page
   under it arrives; a box owns its refusal, which stays said until the box
   changes. A press made while a page is on its way is sent once that page
   has settled, on the page as it then stands (`browse-pages.ts`), and one
   that no longer applies there, made on a page a move is leaving, is
   dropped.

Held by `routes/admin-browse.test.ts`, `browse-roles.test.ts`, data-core's
`records/browse.test.ts` and `records/follow.test.ts`, both adapters'
`list.integration.test.ts` (the shared `browse:` cases, `browse: follows`
among them, and `column filter: date`, browsed) and the studio's
`browse.test.tsx`, `browse-filter.test.tsx` and `browse-line.test.tsx`. What it costs:
whoever holds the role reads every row the connection's account can read;
every page is a discovery and a statement; rows of a view equal in every
shown column may trade places between pages; only keys over key kinds are
followed; following what refers to a row may read the whole referring
table, since neither engine indexes its columns by itself; and the trail
is lost on a reload
([section 11.2](11-risks-and-debt.md#112-known-limitations-by-area)).

## 6.13 Changing a version from a date

1. A form generated with `validity: { from, to }` is over a table of
   versions: `GET /v1/forms/:id` names its `versions` to whoever may create
   and update, and offers no delete
   ([0113](../decisions/0113-a-form-over-versions-changes-the-open-one-from-a-date.md)).
   A client sends `POST /v1/forms/:id/records/supersede` with the open
   version's token, the version its person read, the next version's answers
   -- its start in `from`'s field -- and a write id.
2. `routes/runtime-supersede.ts` asks the policy for update and create,
   reads the version as an update reads its record, and drops the echo of a
   field the person may not write on create; `planSupersede`
   (`packages/data-core/src/records/supersede.ts`) drops the chain's own
   echoes, refuses an ended version and an early start from the read at
   the version named, and decodes the next version as a create.
3. Each adapter's `records/versions.ts` ends the open version, only while
   its end is NULL, and inserts the next from the row it ended: one
   statement on PostgreSQL, which fails itself when no next version was
   inserted; on SQL Server the UPDATE and the INSERT in the write batch's
   one transaction.
4. The answer is 201 with the next version; 409 `version-ended`, `stale` or
   `schema-changed`; 404; 422 with a field error on the start; or 502
   `unknown-outcome` naming the version sent. A create of a chain that has
   a version is 409 `chain-exists`, and an update of an ended version 409
   `version-ended`, each decided in its own statement.

On the host page, Change from a date in an open version's header reads it
again and opens every pane on its next version, the start to give; the
session sends the save as `supersede` with the version it follows
([0115](../decisions/0115-a-host-page-changes-an-open-version-from-a-date.md)).

Held by `packages/data-core/src/generate/validity.test.ts` and
`records/supersede.test.ts`; each adapter's
`versions.integration.test.ts`; `routes/runtime-supersede.test.ts`;
`apps/host/src/change.test.tsx`. What it costs: one spelling of a chain,
append only.

## 6.14 Saving a record with its rows

A record and the rows of its together children, saved in one transaction
and checked as a whole
([0155](../decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md)).
`POST /v1/forms/:id/records/save` takes one through
`@formancy/data-client`'s `save`, from the host page's own Save or a page
an integrator writes, over a child an administrator chose on the
studio's Choose step.

0. The route (`packages/data-server/src/routes/runtime-save.ts`) checks,
   each answering alone: the body's shape, before the write id is read
   (400, `save-body.ts`); each child a together child of this form in the
   person's menu through that field, every bundle read as the menu reads
   them (400); and every part's operation under its own form's policy --
   the record's create or update alone, each child's writes in a save --
   before anything is read (403, at the part), then a new record a together
   child requires rows of from a person the menu offers no create of it
   (403 at the record, naming no child). The rest runs once per sending of
   the write id.
1. Before the transaction the record is read (`readForWrite`), or under a
   new one its table described, and the children that require rows of a
   new record found among every served form (`rowsRequired`); over a saved
   record each changed child's rows are listed by `planSaveList`, one page
   of `max + 1` as the person reads them, which describes the child's
   table; under a new one each child's table is described. Each answer
   that only echoes what the record or the row as read holds, in a field
   the person may not write, is dropped (0022, 0098).
2. `planSave` (`packages/data-core/src/records/save.ts`) plans every part
   with today's planners under its own form's policy and returns one
   `SaveRequest`: the record's step -- an insert, an update, or the touch
   that moves its version where its own answers change nothing -- then
   each changed child, in codepoint order of form and field, its `within`,
   deletes, updates and creates, each pinned to the record's key; the
   counts; the record read back by its key; and the deadline.
3. `RecordAdapter.save` runs it. On PostgreSQL
   (`packages/data-postgres/src/records/save.ts`) it is one `sql.begin`:
   `SET LOCAL lock_timeout` and `statement_timeout` to the deadline, on the
   locked path one `LOCK … IN ROW EXCLUSIVE MODE` of every table it writes,
   then each step as today's statement, the deadline checked before each,
   and a step that changes nothing, a `within` that is false or a count
   outside its bounds thrown, so postgres.js rolls everything back. On SQL
   Server (`packages/data-sqlserver/src/records/save-batch.ts`) it is one
   batch: `set lock_timeout`, the steps in one transaction the batch owns,
   each followed by the text, row-count and after-trigger version checks a
   write alone's batch carries, and the first step on each table, and the
   first delete of each reach, by its definition, INSTEAD OF and reach
   checks too, which the lock that step leaves holds for the rest (0155);
   the deadline checked in the batch before each step, and CATCH recording
   the step it stopped at with SQL Server's own number, message and
   severity.
4. The answer is every row as its step left it and the record as read back
   by its key after every step, or the one step that refused the save:
   its failure, translated as a write alone's is and, for a step that
   changed nothing, explained after the rollback by the read a write alone
   asks, pinned as the step was; `within` refused; or a count and how many
   rows it held. Past the deadline, or a lock not got within it, the save
   is `unavailable`, rolled back before COMMIT. A connection lost once the
   record's step was sent, or a batch whose answer was lost, is
   `unknown-outcome`, and nothing sends it again; sent again with the
   version it was read at, it is `stale`.
5. The route answers (`save-answers.ts`): the record read back and each
   change as stored, in the order the body sent them, each new row by its
   `ref`; or the refusal at the part the step is, in a write alone's
   words for that step's form, a stale step in the save's; or 502
   `unknown-outcome` naming the record and the version sent. The plan's
   refusals come before anything is written, every part's field errors
   at once, and the membership checks between the plan and the
   transaction, each at its part. The audit writes one event, `save`,
   with the row changes' count.

On the host page (`apps/host/src/together.tsx`, `save-set.ts`) a
together child's tab is drawn with the record's tabs and lists the
record's rows as it opens: `list` with `parent` and `limit` `max + 1`,
held in the page's own set, which the grid is answered from through its
datasource's seam, asked again from memory each time the set changes. A
row's change is its forms', one per renderer, each typed into copied into
the other, and nothing is sent until the record's Save:

1. The record's session (`session.ts`) asks whether the save carries rows
   -- a change, or a new record a child requires rows of -- and if so
   takes them, each new or changed row's forms submitted first; a row
   whose form refuses is opened on its tab's rail, its summary taking the
   keyboard, and nothing is sent.
2. One `client.save`: the record's answers where they changed and none
   where they did not, so the server touches it, and each child's creates
   by a ref the page mints, updates and deletes by token and the version
   each row was read at.
   While it is out the rows are held for every pane of the record: a
   press in the other renderer's says busy, and after a lost save that
   created the record held, until it is checked; a row in that save has
   no Remove until it is answered.
3. The answer goes where it is about: stored, each row takes its stored
   self -- one typed into meanwhile keeps its newer answers and its mark,
   the stored version applied, and the keyboard, its forms keyed by a slot
   that outlives its key -- and the record's line says what was saved; a
   record created takes every row held for it, and opening it asks nothing
   about them; a refusal about a row opens that row, a stale one marked
   moved and one not found gone, and a bound goes onto the tab, each with
   the keyboard there; stale at the record, from a save of rows alone,
   Keep my line changes -- asking first where the record's own form holds
   typing, which it drops -- reads the record again and lists the rows
   again, each change kept at its version, so the next save is guarded row
   by row; lost, the record's notice checks by the record alone, and Load
   the saved record, asking first where the rows hold changes, lists them
   again.

Held by the shared cases in `packages/data-fixtures/src/saves.ts`, which
each adapter's `save.integration.test.ts` and
`save-lost-answer.integration.test.ts` assert through `covers()`; by each
adapter's `save-sized.integration.test.ts`; for the plan, by
`packages/data-core/src/records/save.test.ts` and `together.test.ts`; for
the route, by `packages/data-server/src/routes/runtime-save.test.ts` over
fake ports and `packages/data-server/src/e2e-lost-answer.integration.test.ts`
on both engines; for the client, by
`packages/data-client/src/saves.integration.test.ts` on both engines; and
for the host page, by `apps/host/src/together.test.tsx`,
`stale-set.test.tsx`, `save-set.test.ts` and the save cases of
`plane.test.tsx`, `page.test.tsx`, `in-flight.test.tsx`,
`leaving.test.tsx`, `unknown-child.test.tsx` and `leave.test.ts` on both
engines, and
`apps/host/scripts/browser/together.mjs` in the browser gate. What
it costs: two people saving different lines of one order at once are one
saved and one `stale`; on SQL Server a trigger that ends the transaction
can store a save in part, a batch SQL Server has not seen before is
compiled before it runs, and saves of different records wait on each
other at the count where the child's foreign key has no index (§11.2).

## 6.15 Running an action over the open record

A routine the deployment keeps in its database, bound to a form as an
action (0159) -- in a generation request of its administrator's own, or
on the studio's Choose step from a discovery that asked for the routines
([0163](../decisions/0163-the-studio-binds-a-routine-as-an-action-offering-each-parameter-only-what-the-generator-binds-and-says-what-it-does-before-it-is-granted.md)) -- and run by an adapter over the open record
([0160](../decisions/0160-an-action-runs-in-one-transaction-that-locks-the-record-moves-its-version-and-calls-the-routine-guarded-and-never-retried.md)),
through the runtime plane's route
([0161](../decisions/0161-the-runtime-plane-runs-an-action-once-per-write-id-under-a-deadline-and-never-queues-it.md)).

0. `GET /v1/forms/:id` offers in `actions` those this person may run that
   the root as described leaves runnable, each with its words and its
   dialog. A page draws the dialog, then the confirmation, then sends one
   `POST /v1/forms/:id/actions/:action/run`
   (`packages/data-server/src/routes/runtime-actions.ts`), as data-client's
   `runAction` does: the body's shape, the write id, the binding and the
   policy, all before the connection is opened -- a sending of the write
   id the server already acted on answered as it was before the binding
   is asked, whatever was published since; then, once per sending of the
   write id, a connection of the actions' pool free or 503 with nothing
   sent, step 1, and the run, step 2 or 3, under
   `FORMANCY_DATA_ACTION_DEADLINE_MS`. Step 1's description is not under
   that deadline: on PostgreSQL nothing bounds it, and on SQL Server
   mssql's default request timeout does.

1. `describe(table, routine)` reads the root and the routine in one
   statement, each with the adapter's definition token: on PostgreSQL the
   routine `to_regprocedure` of its bound signature resolves to, on SQL
   Server the procedure OBJECT_ID names, each normalised by discovery's
   own functions. One the catalog no longer resolves is `schema-changed`,
   409 with nothing sent; `planAction` decides the run over them (0159),
   and one that resolves to another description than the bound one is
   `drift`, 409.
2. `run(request, deadlineMs)` on PostgreSQL
   (`packages/data-postgres/src/actions/run.ts`) is one `sql.begin`:
   `SET LOCAL statement_timeout` to what remains of the deadline; on the
   locked path the root locked first (0041) and the timeout set again to
   what remains; the lock, which selects the
   record under the person's filters and throughs, each through's parent
   `FOR SHARE`, at the version read and the open version alone, under the
   root's definition guard, `for no key update` in key order, and moves
   its version; `SET LOCAL statement_timeout` to what remains, nothing
   remaining `action-timeout`; then the call over the moved row, every
   argument named and cast to its bound type, each bound value read from a
   derived table the planner keeps, under the routine's guard -- on the
   locked path, whose snapshot is the lock statement's, its whole
   definition as the catalog cache holds it too. A STRICT routine is
   refused by the description: PostgreSQL would not call it for a NULL
   argument. The description decides it by the generator's own rule over
   discovery's own reading of the routine, so a form is not published over
   one its snapshot records as STRICT, and review stops the actions over
   one made STRICT since
   ([0167](../decisions/0167-a-snapshot-says-whether-the-engine-calls-a-routine-given-a-null-and-the-generator-refuses-a-strict-one-before-publication.md)).
   Fewer rows or calls than records throws inside the transaction, so it
   rolls back, and a record not moved is explained by the read an update
   alone asks.
3. On SQL Server (`packages/data-sqlserver/src/actions/run.ts`) it is one
   batch with mssql's per-request timeout at the deadline: `SET
   LOCK_TIMEOUT` to half of it, the record locked and moved in one UPDATE
   `WITH (UPDLOCK, HOLDLOCK)`, each through's parent `WITH (HOLDLOCK)`, and
   the checks a write's step carries; the procedure's definition, EXECUTE
   AS among it, and EXECUTE checked; each argument read into a variable of its parameter's
   type and, for a code-page parameter, read back; `EXEC @status`, the
   transaction checked to be the batch's and a status other than 0 refused;
   COMMIT. CATCH records the step, SQL Server's number and the procedure
   it arose in. The batch's result sets are streamed, and a procedure's
   rows dropped as they arrive.
4. The answer is each record by its key as the lock read it, or an
   `ActionFailure`, classified by where the error arose: what the
   transaction did first, then the adapter's own errors, then on SQL
   Server an EXEC that does not resolve, by the procedure ERROR_PROCEDURE()
   names, then inside the routine or a trigger -- `declined` under the
   prefix (0156), `refused` otherwise -- then the adapter's own statement. Nothing is ever sent
   again: a lost answer is `unknown-outcome`, and a run sent again from the
   same read is `stale`, since the first moved the version.
5. The route answers 200 with each record's token, a refusal in the
   server's words -- the deployment's own under the prefix -- or 502 naming
   the action and each record with the version sent, and the trail holds
   one `action` event naming the action and the record's keyed hash.
6. On the host page ([0162](../decisions/0162-the-host-page-runs-an-action-from-the-open-records-header-after-its-dialog-and-a-confirmation-in-place-and-reads-the-record-again.md)), the open record's header offers each action
   step 0 served (`apps/host/src/action-region.tsx`); the region under it
   asks the dialog, drawn by the renderer the person chose, then a
   confirmation that lists what reading the record again drops, and sends
   the run once Run it is pressed with no save of the record out, naming
   the newest version the detail heard (`action-flow.ts`, `running.ts`).
   While it is out the record's forms send nothing. Done, the record's row
   is listed again and the record read again into its own forms through
   the guard -- the run moved its version -- and the sections' grids where
   the action names `children`. The forms send nothing until that read
   has opened, been refused or been kept from; what the confirmation
   listed drops without asking again; and a question the guard asks
   meanwhile about something else does not drop the read, which waits for
   the person's answer (`opening.ts`'s `readAgain`, the guard's
   `afterWaiting`). A 502 or a lost answer is "It may have
   run": one read of the record, and Run it again only at the version the
   run sent, which is stale if the first committed after all.

Held by the shared cases in `packages/data-fixtures/src/actions.ts`, which
each adapter's `actions.integration.test.ts` and
`actions-lost-answer.integration.test.ts` assert through `covers()`, and
by `packages/data-core/src/actions/failure.test.ts` for the one mapping of
a refusal; that a run goes on a client of its own, by
`packages/data-server/src/drivers.integration.test.ts`; the route, by
`packages/data-server/src/routes/runtime-actions.test.ts` and, losing an
answer on both engines, `e2e-lost-answer.integration.test.ts`; the
client, by `packages/data-client/src/actions.integration.test.ts` and
`transport.test.ts`; the host page, by `apps/host/src/page.test.tsx`,
`in-flight.test.tsx`, `actions.test.tsx` and `plane.test.tsx` on both
engines, and its browser gate.

## 6.16 Running an action over a selection

An action whose `scope` is `selection`, bound by the generator's rules for
the open record's, run over one to `LIST_PAGE_SIZE` records of the page a
list shows, in one transaction, all or nothing
([0165](../decisions/0165-an-action-runs-over-a-selection-of-up-to-a-page-of-records-in-one-transaction-locked-in-key-order-all-or-nothing.md)).
The steps are 6.15's, with these differences:

0. `readRunBody` refuses a body of no record or more than a page, 400
   before the write id is read, so no statement is sent; the planner holds
   the records to the binding's scope -- one for the open record's -- and
   refuses two tokens of one key 400 `duplicate-record`, naming both.
1. On PostgreSQL the lock is 0160's one statement over every record, each
   under the person's filters and throughs at the version read, sorted by
   key before it is locked `for no key update`; the call statement calls
   the routine once for each row moved, in an order PostgreSQL does not
   promise, every argument read under its one snapshot. Each row the lock
   returns carries the positions of the records whose key it equals, by
   the key's own equality: a row two records name is `duplicate-record`,
   rolled back before any call.
2. On SQL Server the batch runs one UPDATE per record `WITH (UPDLOCK,
   HOLDLOCK)` in the adapter's key order (`lockOrder`, a whole number by
   its value, any other key by its canonical text), each OUTPUT with its
   position; then the checks a write's step carries, two keys the
   database's equality makes one row -- found among the rows this
   transaction moved, read `WITH (NOLOCK)`, and THROWn as 51736 with
   their positions, before any call -- and every record moved; then every
   record's arguments, read from its locked row into a table variable
   before the first EXEC, a row not found refused as 51737; then, for
   each record in the order sent, the routine's guard, its arguments set
   from that read, and its EXEC. Each call is given what its row held
   once locked, on both engines, whatever an earlier call wrote.
3. Fewer records locked than sent is rolled back with nothing called, and
   each record not locked is explained by the read an update alone asks,
   one read each, and answered by data-core's `unmovedFailure`, which both
   adapters ask: a refusal about the run first, then `not-found`,
   `version-ended` and `stale`, naming every record with that code. A
   call refused undoes every record.
4. The route answers 200 with every token in the order sent; a refusal
   about records carries `records`, the tokens sent at the positions
   named (`ActionRecordsRefusal`); a lost answer names every record with
   its version. The trail's `action` event names every record by its
   keyed hash in `records`, their count in `rows`, and no `record`.
5. data-client's `runAction` sends every record and reads the records a
   refusal names, each one it addressed.
6. On the host page ([0166](../decisions/0166-a-person-chooses-a-pages-records-by-a-column-of-boxes-and-runs-an-action-over-them-from-a-bar-above-the-grid.md)), where the form serves its person an
   action over a selection, the Records grid's first column holds a box
   per record (`apps/host/src/choose-column.tsx`), and each page the grid
   draws is told to the choice (`chosen-rows.ts`): a page of another list
   or another page clears it, saying so on the bar's line, and the same
   page drawn again keeps it at the versions that read gave, or the
   detail heard since. The bar above the grid (`selection-bar.tsx`) offers
   each such action through a second `useActionFlow`, given the choice:
   step 6 of 6.15 over the records chosen, in the page's order -- the
   dialog, a confirmation counting them, one run, a second press sending
   nothing -- the dialog and the confirmation standing only while the
   choice holds the records they asked over, closed with nothing run
   when a box is ticked or unticked or another page clears it, and Run it
   sending the records chosen at the versions the page knows then, never
   a record the page no longer shows; once done the page listed again
   and the choice cleared, and the open record read again where it was
   chosen, its forms held while the run was out. A refusal naming records
   names them and offers to read the page again, never a run past it; a
   lost answer is one read per record, run again only where none moved.
   The open record's header still offers the actions over the open
   record alone.

Held by the shared cases `selection-done`, `selection-crossed`,
`selection-stale`, `selection-declined`, `selection-page` and
`selection-as-locked` in `packages/data-fixtures/src/actions.ts`, which
each adapter's `actions-selection.integration.test.ts` asserts through
`covers()`, with SQL Server's collation duplicate, a call that deletes a
later record and a record a trigger removed beside them; by
`packages/data-core/src/actions/plan.test.ts` and `failure.test.ts`;
by `packages/data-sqlserver/src/actions/statements.test.ts` for the order
the batch locks in and its arguments read before the first call; by `packages/data-server/src/routes/runtime-actions-selection.test.ts`
for the route and the trail; by `packages/data-client/src/transport.test.ts`;
and by `apps/host/src/actions.test.tsx` for the header that offers none
and, on both engines, the choice and the run from the bar, with
`running.test.ts`, `chosen-rows.test.ts` and `choose-column.test.tsx`
beside it and the host's browser gate (`apps/host/scripts/browser/choosing.mjs`).
The container suites were written without a database, and CI is their
first run. What it costs: every record is held until the last call
returns, the routine is called once per record and never for the set, a
selection is one page at most, on SQL Server two spellings a
case-insensitive collation equates sort apart in the lock order and a
procedure that ends the transaction commits a selection in part, and a
through onto the form's own table can still deadlock (§11).

## 6.17 Deleting the chosen records of a page

The chosen records of a page, one to `LIST_PAGE_SIZE`, each deleted on its
own, one after another in the order sent, each exactly as 6.7 deletes one
([0173](../decisions/0173-chosen-records-are-deleted-each-on-its-own-with-one-answer-per-record.md)).

1. `GET /v1/forms/:id` says `bulk: { delete: true }` where `operations`
   holds `delete` and the policy's `bulk.delete` names a role of the
   person's (`bulkOffered`). data-client's `deleteChosen` sends
   `POST /v1/forms/:id/records/delete-chosen` with `{ records: [{ record,
   version }] }` and a write id.
2. `routes/runtime-bulk.ts` reads the shape (`readBulkBody`), 400 for none
   or more than a page before the write id is read; then the write id, the
   form and its connection; then, once per sending of the write id,
   `authorizeBulk`, 403 before any statement, and `chosenTwice`, 400
   `duplicate-record` naming the token.
3. For each record: the deadline, `FORMANCY_DATA_BULK_DEADLINE_MS`, checked
   first; then `deleteOne`, the body of 6.7's route -- the policy, the
   root described, `planDelete`, one guarded statement. Its status and
   body are the record's outcome. A refusal about the record and the
   request goes on; `unknown-outcome` or `unavailable` and it stops, as it
   does at a delete that throws, that record answered 500 `internal` in
   the server's own words. Past the deadline, or after a stop, a record
   is `{ sent: false }`. A first record refused for what the form or its
   connection is -- drift, the table changed, a configuration the server
   cannot apply, a connection the database will not let delete -- is the
   request's answer, once.
4. The answer is 200 `{ records }` in the order sent. The trail's one
   event, `delete-chosen`, names every record by its keyed hash in
   `records`, their count in `rows`, and each record's code in `outcomes`.
5. data-client reads each record by `writeOutcome`, as a delete of it
   alone; a request whose answer was lost is an `UnknownChosen` naming
   every record with its version, and `reconcileChosen` reads each.
6. On the host page ([0174](../decisions/0174-the-host-page-deletes-the-chosen-records-of-a-page-and-the-studio-grants-who-may.md)), where `bulk.delete` is true, the Records
   grid has 6.16's column of boxes and the bar above it, and the bar's
   Delete the chosen… asks in place under it
   (`apps/host/src/chosen-flow.ts`, its states `chosen-request.ts`, which
   6.18's change shares, its words `chosen-deletion.ts`, its region
   `chosen-region.tsx`): a confirmation counting the
   records, in the form's `deleting` words -- a cascade only where the
   policy names one -- listing the forms it drops, standing only while the
   choice holds what it asked over, as 6.16's does, and waiting for a save
   of the open record out where it is chosen. Delete them sends the
   records chosen at the versions the page knows, the open record's Save
   held while it is out. The answer is drawn record by record: how many
   it deleted, each other record in the server's words, those after a stop
   as not sent. The page is read again; the records deleted, not found or
   found gone leave the choice, and the open record among them is closed
   as 6.7's delete closes it; the rest stay chosen, the bar naming them
   and each box's title saying why. A lost answer offers Check them, one
   `reconcileChosen` read of each record not known, read as a delete's
   check reads one, and nothing is sent again; the open record it finds
   gone is left open where its forms hold work, typed once the lost answer
   gave its Save back, until Close the record, as after a delete's check
   ([0053](../decisions/0053-a-host-deletes-a-record-from-its-detail-or-its-row-after-a-confirmation-in-place.md)). The
   studio's Policy step grants `bulk.delete` from the roles given delete
   (`apps/studio/src/policy-bulk.tsx`), and a draft's policy names the
   grant to its publisher.

Held by `packages/data-core/src/records/bulk.test.ts` and
`policy/validate.test.ts`; by `packages/data-server/src/routes/runtime-bulk.test.ts`
over fake ports and `bulk-deadline.test.ts`; on both engines by
`e2e-bulk.integration.test.ts` through `BULK_PARITY`, the lost answer in
`e2e-lost-answer.integration.test.ts`, and the time a page takes in
`bulk-sized.integration.test.ts`; and by `packages/data-client/src/chosen.test.ts`
and `deletes.integration.test.ts`; the host page by `apps/host/src/chosen-deletion.test.ts`,
`chosen-rows.test.ts`, `leave.test.ts` and `choose-column.test.tsx` without a server, and
on both engines by `bulk-delete.test.tsx`, `page.test.tsx` and
`plane.test.tsx`, with the browser gate's `apps/host/scripts/browser/choosing.mjs`;
and the studio's grant by `apps/studio/src/policy-bulk.test.tsx`. The
container suites and the browser gate were written without a database,
and CI is their first run. What it costs: a set left
half deleted, named record by record; a deadline chosen by the proxy in
front, about thirteen times the slowest page `bulk-sized` measured on
CI's runner (1,088 ms for 50 records on PostgreSQL, 2026-11-22); two
statements a record, three for one not deleted; and on the host page a
record not found that closes the open record, and why a record is still
chosen said by its box's title alone (§11).

## 6.18 Changing the chosen records of a page

The chosen records of a page, one to `LIST_PAGE_SIZE`, each changed on its
own to the same answers, one after another in the order sent, each exactly
as 6.6 updates one ([0175](../decisions/0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md)).

1. `GET /v1/forms/:id` says `bulk.update`, the fields this person may
   change chosen records in, where `operations` holds `update` and the
   policy's `bulk.update` names a role of theirs (`bulkOffered`), the
   grant's fields `writable.update` holds, in the form's order; `null`
   otherwise. data-client's `updateChosen` sends
   `POST /v1/forms/:id/records/update-chosen` with `{ records, answers }`
   and a write id.
2. `routes/runtime-bulk.ts` reads the shape (`readChangeBody`), then the
   write id, the form and its connection; then, once per sending of the
   write id, `authorizeBulk`, 403 before any statement, and
   `chosenTwice`, 400.
3. Once for the request, since neither depends on a record: the answers
   (`bulkAnswers`) -- `nothing-to-update` 400, a field outside the grant
   `over-posting` 403, every value through `planUpdate`'s own
   `decodeAnswers`, 422 with every error -- and each selection's
   membership check, 422 or 503. The deadline counts from the start of
   this step's sending, so the checks are counted in it; they run one
   after another without reading it, so checks that outlast it take as
   long as they take, and leave every record not sent.
4. For each record: the deadline first; then `updateOne`, the body of
   6.6's update route -- the policy, the read that carries the root's
   description, the echoes removed, `planUpdate` with the record's own
   move from its own state, any check the request did not vouch for, one
   guarded statement. Its status and body are the record's outcome, and
   the loop, its stop, its first record and its throw are 6.17's, one
   function (`eachChosen`) for both.
5. The answer is 200 `{ records }` in the order sent; the trail's one
   event, `update-chosen`, as 6.17's, with no `moved`. data-client reads
   each record by `writeOutcome` as an update of it alone; a request whose
   answer was lost is an `UnknownChosen` of `update-chosen`, and
   `reconcileChosen` reads each as an update.
6. On the host page ([0176](../decisions/0176-the-host-page-changes-the-chosen-records-of-a-page-and-the-studio-grants-who-may-and-in-which-fields.md)), where `bulk.update` names a
   field, the Records grid has 6.16's column of boxes and the bar above
   it, and the bar's Change the chosen… asks in place under it, through
   6.17's flow (`apps/host/src/chosen-flow.ts`, `chosen-request.ts`),
   one request over the choice out at a time: a box for each field
   offered, none ticked (`chosen-change-region.tsx`); each ticked field on
   paper, the published form narrowed to them, its state field the states
   some chosen record may move to from the one the page read it in,
   required, and its box refused, saying why, where none may move
   (`untickable`), a checkbox starting at no, its lookups the form's
   typeahead under the update's filter (`chosen-change.ts`); Continue
   runs the engine's submit and reads the label of each record a lookup
   it sets names (`chosen-change-flow.ts`);
   then a confirmation saying each field and its value, "cleared" for one
   left empty and sent `null`, that each record is changed on its own and
   moves from its own state, and the open record's forms that reading it
   again drops. Change them sends the records chosen at the versions the
   page knows, the open record's Save held while it is out. The answer is
   drawn as 6.17's, in a change's words; the page is read again; the
   records changed or not found leave the choice, the rest stay chosen
   with why; and the open record changed -- or a check finds moved on --
   is read again into its forms through the guard, as after 6.15's run, a
   read refused said in the region (`readRefused`). A lost answer offers
   Check them, `reconcileChosen` reading each as an update's check reads
   one, a record it cannot find counted as known. The studio's Policy step
   grants `bulk.update` from the roles given update and the fields every
   role ticked may write and the server's checks let a change set
   (`apps/studio/src/policy-bulk-change.tsx`, their reasons
   `unsettableField` and `readTogetherReason`), a field the form no longer
   binds kept ticked until unticked.

Held by `packages/data-core/src/records/bulk-change.test.ts`,
`policy/validate.test.ts` and `policy/read-together.test.ts`; by
`packages/data-server/src/routes/runtime-bulk-update.test.ts` over fake
ports and `bulk-deadline.test.ts`; on both engines by
`e2e-bulk.integration.test.ts` through `BULK_PARITY`, the lost answer in
`e2e-lost-answer.integration.test.ts`, and the time a page takes in
`bulk-sized.integration.test.ts`; by `packages/data-client/src/chosen.test.ts`
and `deletes.integration.test.ts`; the host page by `apps/host/src/chosen-change.test.ts`,
`chosen-deletion.test.ts`, `chosen-rows.test.ts` and `leave.test.ts` without a server,
and on both engines by `bulk-update.test.tsx`, `page.test.tsx` and
`plane.test.tsx`, with the browser gate's `apps/host/scripts/browser/choosing.mjs`;
and the studio's grant by `apps/studio/src/policy-bulk.test.tsx`. The
container suites and the browser gate were written without a database,
and CI is their first run. What it costs: a set left
half changed, named record by record; one value for every record; no
field a rule reads together with another; two statements a record, three
for one not changed, four on SQL Server for one whose read failed, past
what any deadline keeps inside the proxy's 60 s; and on the host page a
confirmation that cannot say which record will be refused, and one
request over the choice at a time (§11).

## 6.19 Editing the open record in its row

1. On the Records grid ([0179](../decisions/0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md)), F2 or a double click on a cell asks
   `apps/host/src/use-grid-edit.ts`, which reads `grid-edit.ts`'s rule,
   through `apps/host/src/grid-cells.ts`, over the copy a pane draws the
   record with (`drawn-copies.ts`): on the open row, the engine's snapshot
   of the field; on another, the copy's own rules. Never edited, the
   grid's line says why. Edited in the form, the
   record is shown as Enter shows it and the keyboard goes to that field,
   through the pane (`pane-reach.ts`).
2. On another row, the open one is left first -- saved where the grid
   edited it, or waited for where its save is out -- and the record is
   opened as Space opens it, through the guard; once it is read the edit
   begins, the line saying so where the read differs from the page.
3. An editor of the page's own (`cell-editors.tsx`) writes each change into
   the engine, so the record's form shows it as it is typed; AG Grid holds
   no value, and with `readOnlyEdit` writes none. Tab and Shift+Tab go to
   the row's next and previous editable cell; Escape puts the cell back,
   and the row's state as the editor began. The editor keeps the keyboard
   while it is open: the renderer's error summary, which focuses itself
   when a first problem appears, gives it back, and AG Grid never hears it
   leave.
4. The row is saved when it is left -- the keyboard or a press on another
   row, Tab past its last editable cell, Enter -- where the grid edited it
   and its answers still differ: the pane's own Save, sent as its Save sends
   it, the same `records/update` and outcomes, said in the pane, whose
   notice opens without taking the keyboard. While it is out the row says
   Saving…, its cells take no edit and the next row waits for its answer;
   while the form's own Save of a row the grid edited is out, the next row
   waits for that answer the same way. The row's state and the wait are
   the form's they were set in -- its session, record and generation: a
   form replaced meanwhile, by New, Load or the other renderer shown with
   its draft discarded, takes them with it, and the save answers as a
   replaced form's. The row that waits goes with whatever the person asks the
   guard for after it, which waits for the same save
   ([0223](../decisions/0223-a-request-made-while-a-save-is-out-waits-for-its-answer-and-is-asked-about-only-where-something-would-be-lost.md)).
5. Stored, the row takes what is stored and its version in place
   (`rowNode.setData`) and no page is read again; a lookup it changed is
   asked for its label; and the line of the last save says that it was saved, with its Undo ([0217](../decisions/0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md)).
   Not stored, the row's first cell says so, the line
   why, and an invalid one puts the keyboard back in its first invalid
   cell's editor.

Held by `apps/host/src/grid-edit.test.ts` and `cell-editors.test.tsx`
without a server, and on both engines by `grid-editing.test.tsx`,
`in-flight.test.tsx`, `grid-keys.test.tsx` and `page.test.tsx`, with the
browser gate's `apps/host/scripts/browser/editing.mjs`. The suites that
start a database and the browser gate were written without one, and CI is
their first run. What it costs: a read per row entered, a row out of its
sort until the page is read again, one draft at a time, and the form's
fields for a textarea, a time, a timestamp and a lookup (§11) -- a lookup
the form searches edited in its cell since 0181 (§6.21).

## 6.20 A new record as a row under the page

1. Wherever the detail holds a new record -- New record, Duplicate record,
   or Tab past the page's last row -- `apps/host/src/use-grid-edit.ts` pins
   its row under the Records grid's page ([0180](../decisions/0180-a-new-record-is-a-row-pinned-under-the-page-and-tab-past-its-last-cell-creates-it-and-opens-the-next.md)), through
   `grid-rows.ts`: drawn by AG Grid's pinned rows, outside the infinite
   model's page, so no block is asked for it. It is the open record's draft
   as 0179's open row is, its cells read from the create's copy and drawn
   from the engine, its first cell saying New record. Where the person may
   not create, or a together child requires rows of a new record, there is
   none (`grid-edit.ts`'s `offersNewRow`).
2. Every call that reaches it says it is pinned: a row's index alone is the
   page's. The arrows reach it as AG Grid moves them, and the grid's line
   says what it is when the person's keyboard comes to it, the region that
   says what a row's keys do saying nothing of a pinned row (0201). F2 edits a cell of it in an
   editor of the page's own; a row drawn as its editor opens has its cells
   made at once, and an editor gives the keyboard back from its own cell.
3. Tab past its last editable cell, and Enter, send the pane's own Save --
   `records/create`, with the outcomes every create has. Stored,
   `grid-answer.ts` keeps the row where it was, Created and its key, by
   the new row's own id, so AG Grid draws it in place with the keyboard
   where it was, before the row's state moves on; on Tab, once the created
   record is every pane's, `use-master-record.ts` opens a new record
   through the guard, and its row is edited in its first editable cell.
4. Refused, the row says so and the line names what to fix -- a required
   field the grid does not show as the record's form's. Lost, the row is
   held as the session holds its Save (HELD), and no further row opens
   until the record's notice has checked it.
5. A page drawn -- a page turn, a search, a sort, a filter, Ask again, the
   form's Save -- drops the records created under it from the pinned rows,
   and the list places them by its sort.

Held by `apps/host/src/grid-edit.test.ts`, `grid-sizing.test.ts` and
`session-work.test.ts` without a server, and on both engines by
`grid-new-row.test.tsx` and `page.test.tsx`, with the browser gate's state
in `apps/host/scripts/browser/editing.mjs`, run in Chromium and first in
Firefox and WebKit in CI. What it
costs: a pinned row of no page -- no box, no Delete, no selection, its
`aria-rowindex` one past a gap where more rows follow -- created records
pinned only until the page is read again, and the oldest leaving where the
well cannot hold them (§11).

## 6.21 A lookup edited in its cell

1. F2 or a double click on a lookup's cell of the open record's row, or of
   the new record's row, opens it where the drawn copy says the cell is
   edited and the record's form searches the lookup
   (`apps/host/src/grid-edit.ts`'s `editorOf`, [0181](../decisions/0181-a-lookup-is-edited-in-its-cell-by-a-combobox-over-the-forms-lookup-source.md));
   a lookup the form cannot search goes to the form, and the grid's line
   says why. AG Grid draws the editor as a popup the cell's size, in the
   grid's well (`popupParent`, `record-grid.tsx`), so no rule of the
   host's reaches it, and moves it off its cell only to keep it inside the
   well -- as it does while the cell is scrolled out of view.
2. `apps/host/src/lookup-editor.tsx` shows the row's label of the stored
   answer and asks the open record's session's own source -- the one the
   record's form asks, `lookupSources` over the session's operation, the
   update's or the create's -- for a page, 250 ms after the typing stops,
   each search under a signal that more typing and the editor's closing
   abort. Its list hangs below or above the cell, on the side with room
   in what the page shows of it, and its status says in the form's words
   what the page holds.
3. The arrows move the active option, the input keeping the keyboard;
   Enter writes its token into the form's engine and its label, where the
   cell knows it, into the row (`use-grid-edit.ts`'s `pick`), the edit
   staying open, a label that has not come yet asked for by the row's
   save; Tab and Shift+Tab take the option moved to and go on as 0179's
   Tab does; Escape closes the list, and Escape again puts back what the
   field held when the edit began. What each key does is
   `lookup-cell.ts`'s.
4. Text that names no option is never written, and a search that cannot be
   answered changes nothing: the grid's line says which, in the form's
   words. The row is saved when it is left, as §6.19 says.

Held by `apps/host/src/lookup-cell.test.ts`, `grid-edit.test.ts`,
`lookup-editor.test.tsx` and `grid-at-rest.test.tsx` without a server, and
on both engines by `grid-lookup-cell.test.tsx` and `page.test.tsx`, with
the browser gate's states in `apps/host/scripts/browser/editing.mjs`. What
it costs: a copy of the form's typeahead's behaviour beside the
renderers', a combobox that follows the grid's scroll up to a fifth of a
second late, and one held at the well's edge, its edit open, while its
cell is scrolled out of view (§11).

## 6.22 Creating records from a CSV file

A page of a file's lines, one to `LIST_PAGE_SIZE`, each created on its
own, one after another in the order sent, each exactly as 6.6's create
makes one, after a check of the page that writes nothing ([0183](../decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md)).
The reading of the file is data-core's (`records/csv-read.ts`,
`records/lines.ts`, [0182](../decisions/0182-a-file-of-records-reads-back-to-the-answers-it-was-made-from-and-a-map-gives-any-csv-files-columns-their-fields.md)).

1. `GET /v1/forms/:id` says `bulk: { create: true }` where `operations`
   holds `create` and the policy's `bulk.create` names a role of the
   person's (`bulkOffered`). A client sends a page as
   `{ headers, map?, lines: [{ line, cells }] }` -- the file's headers,
   the person's map of columns to fields where they gave one, and each
   line's cells as the reader made them -- to
   `POST /v1/forms/:id/records/check-lines` first, and then, with a write
   id, to `…/create-lines`.
2. `routes/runtime-lines.ts` reads the shape (`readLinesBody`), 400 for
   none or more than a page, a cell count other than the header's or a
   line number twice, before the write id is read; then the write id, the
   form and its connection; then, once per sending of a create's write
   id, `authorizeBulk`, which asks the create's grant too, 403 before any
   statement, and a form a together child requires rows of, 403 in a
   create's words (`createdWithRows`).
3. The columns: `linesColumns`, over the request's map or the headers'
   default -- read by the words of whichever of the form's languages
   names the most of them (`headedIn`, 0242), so a file downloaded in
   German reads back for whoever imports it -- each column written to its
   field or said with why not -- a
   lookup's label column written where no column holds its key, and not
   written beside one; a map it cannot read, a header two fields answer
   or a field every create needs with no column is 422 `file-columns`
   naming every problem, once.
4. The root described once, a form drift stops refused 409; then each
   lookup a label column fills asked for the page's labels, each once, in
   one statement, `LookupAdapter.byLabel`, under the create's lookup
   filter and the lookup deadline (`pageLabelled`,
   [0184](../decisions/0184-a-files-column-of-labels-fills-its-lookup-where-exactly-one-option-bears-the-label.md)): the
   database reads the rows whose display or key values, run together
   without the characters a label cleans, are a label's so made, in code
   points, and data-core's `labelMatches` keeps the options whose label
   is the cell exactly. A lookup that fails or passes its deadline is
   503, nothing written. Then every line's answers (`lineAnswers`, a
   label the one option's token) planned as a create (`plannedCreate`),
   a label naming none, several or more than the statement read a field
   error of that line beside its plan's (`lineLabelErrors`,
   `withLabelErrors`), a line's refusal that line's; then one membership
   check per lookup field for every token of the page but those a label
   found, under the create's lookup filter: a token rejected refuses the
   lines naming it, and every token accepted, or found by its label, is
   vouched for -- but one rejected on a lookup onto the
   form's own table, on a line after one that is sent, is left to that
   line's create, which asks just before its insert, since an earlier
   line may create the row. A check that fails or passes the lookup
   deadline is 503 for the request, nothing written.
5. `check-lines` answers 200 `{ columns, lines }`: each line the token
   its create would make, `null` where the database numbers the key, or
   its refusal.
6. `create-lines` goes on with each line not refused through `eachAlone`
   (`routes/each-alone.ts`, 6.17's loop): the deadline,
   `FORMANCY_DATA_BULK_DEADLINE_MS`, checked first; then `createOne`, the
   body of 6.6's create over the request's description and vouched checks,
   one statement, the insert. Its status and body are the line's outcome.
   A refusal and the request goes on; `unknown-outcome`, `unavailable` or
   a throw and it stops, every line after it `{ sent: false }`; a first
   line refused for what the form is is the request's answer, once --
   `permission-denied` not among them, a create's being as often row
   security on the line's own row. A line refused in 4 is answered with
   its refusal wherever the loop stopped.
7. The answer is 200 `{ lines }` in the order sent. The trail's one event,
   `create-lines`, counts the lines in `rows`, names each record created
   by its keyed hash in `records` and each line's code in `outcomes`;
   never a cell, a header or a line's number.
8. A sending whose answer was lost is asked after with the same body and
   write id, `POST …/create-lines-answer`: the answer this process kept
   for it, `repeated`, read by `write-once.ts`'s `kept`, as 200
   `{ status, body }` -- so a page refused whole is not this route's own
   refusal -- or 404 `not-kept`. It reads no form, asks no database and
   never sends the page.
9. `@formancy/data-client` is such a client (`lines.ts`). `readLinesFile`
   reads the person's file in the page -- refused past `EXPORT_MAX_BYTES`
   by the size it says it is, before a byte is read, and refused when it
   is not UTF-8 -- through `readCsv`, and `linesPages` cuts its lines into
   pages of at most `LIST_PAGE_SIZE` lines and `REQUEST_BODY_MAX_BYTES`
   bytes as they are sent, a line no request carries named and kept back.
   `createLines` sends each page with a write id of its own and reads each
   line as a create of it alone. A page whose answer was lost is an
   `UnknownLines`, which `reconcileLines` settles without sending it: by
   8, read as `createLines` would have read it, every line where the page
   was refused whole; else each line's record read by the token the
   server or its check named (6.6's reconcile), `present` or `absent`;
   else `unverifiable`.
10. On the host page ([0185](../decisions/0185-the-host-page-creates-records-from-a-csv-file-after-the-person-maps-its-columns-and-sees-what-each-line-will-do.md)),
    where `bulk.create` is true, Import CSV opens a region under the
    Records panel's head. The file chosen is read by `readLinesFile`, then
    its first line alone is checked with no map, so the server's answer
    is its default map for those headers. Every column matched and the
    check starts; otherwise each column is given its field or Not written
    in the mapping step (`apps/host/src/lines-mapping.ts`), and that map
    is every later request's. The check sends the lines a page at a time
    up to the preview; Create them sends the lines the check passed, a
    page at a time, each `createLines` call a write id of its own.
    `apps/host/src/lines-run.ts` sends what `lines-flow.ts`'s
    `nextRequest` names, never two at once, and drops the answer of a run
    the person closed, discarded, remapped or left for another file. Stop
    stops after the page out; a page refused whole stops the run as Stop
    does; a lost page is settled by `reconcileLines` with the tokens its
    check named, a page the server kept refused whole going back among
    the lines to send as that refusal heard at once does, and a line
    answered unknown by `reconcile`, before anything else is sent. The
    grid -- or the tree a run begun in the grid went on under, which
    draws no Import CSV of its own -- is read again when the creates end.
    The region is drawn in
    place (`apps/host/src/lines-region.tsx`), each step a component of its
    own, and the keyboard is taken to each step's heading; a page out and
    lines in doubt are the Records grid's work to the guard, and any other
    request the guard hears closes the region, forgetting the run. The
    studio's Policy step grants `bulk.create` from the roles given create
    (`apps/studio/src/policy-bulk-create.tsx`,
    [0186](../decisions/0186-the-studio-grants-who-may-create-records-from-a-file-a-box-for-each-role-given-create.md)),
    offering nothing where `createFit` refuses a grant, and a draft's
    policy names the grant to its publisher.

Held by `packages/data-core/src/records/lines-body.test.ts`,
`records/bulk.test.ts`, `policy/validate.test.ts`, and for labels
`lookup/labels.test.ts` and `records/lines-labels.test.ts`, with the
shared `LABEL_PARITY` cases on both engines in each adapter's
`lookups-labels.integration.test.ts`; by
`packages/data-server/src/routes/runtime-lines.test.ts` over fake ports
and `bulk-deadline.test.ts`; on both engines by
`e2e-lines.integration.test.ts`, the lost answer in
`e2e-lost-answer.integration.test.ts`, and the time a page takes in
`lines-sized.integration.test.ts`; `apps/host/src/plane.test.tsx`
holds that the host page sends all three from Import CSV, the token in
the header alone, and `apps/host/src/lines.test.tsx` the page's run on
both engines through the real server, with `page.test.tsx` its floor in
every state and its live region, `in-flight.test.tsx` Create them
pressed twice, and the browser gate's `apps/host/scripts/browser/lines.mjs`
its layout, keyboard and colours; the host page's
run, without a database, by `apps/host/src/lines-mapping.test.ts`,
`lines-flow.test.ts`, `lines-run.test.ts` over a client the test answers,
`lines-said.test.ts` and `lines-file.test.ts`; the client's half
by `packages/data-client/src/lines.test.ts`, run without a database, and
on both engines through the real server by
`lines.integration.test.ts`; and the studio's grant by
`apps/studio/src/policy-bulk.test.tsx`. What it costs: a
file left half created, named line by line; a check that sees no trigger,
unique key or check constraint, and refuses no selection of the form's
own table an earlier line may create; a page's selections checked once,
before its first line; a label that names an option only exactly, one
two options bear refused, a page whose labels' rows pass a page of
options each answered `too-many-options`, and a row of the form's own
table an earlier line of the page creates found by no label; a lost answer read back only from the process that
answered it, for ten minutes; and a form with more lookup fields than
`LINES_LOOKUP_FIELDS` allows for whose page's answer a proxy could cut
(§11).

## 6.23 Taking the last save back

1. A pane whose save the server stored tells the open form's last save
   (`apps/host/src/last-save.ts`), which asks the session what the save
   changed (`change` in `session.ts`): the answers the form was opened or last
   saved with, those the record holds now, the version it was left at, and the
   rows saved with it. `take-back.ts` answers what would put it back, or why something of it cannot go: a field written and not read, a state with no move
   back in the form's `moves`, a version that ended, a row added or deleted
   ([0217](../decisions/0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md)).
   The line (`last-save-line.tsx`) names what was saved and what of it changed,
   with Undo where there is something to send, and why there is none where there
   is not. It is under the list where the list is beside the record or alone in
   the window, and at the window's foot otherwise (`form-view.tsx`).
2. Every part of the form writes through a client that tells of each write
   (`hear-writes.ts`). Undo waits while one is out, and one that was done, or
   may have been, ends the offer; a refusal does not, nor does a save of the
   same record, over the version the last one left, that changed nothing.
3. Undo pressed, by its button or by Ctrl+Z outside a text
   field (`undo-key.ts`), sends
   what goes back, and nothing typed since, at the version
   the save left: `records/update`, or `records/save` where rows went with it.
   Every form the guard knows that holds the record at that version is saving
   while it is out. The server decides it as any save: the policy, the state's
   move, each selection that differs from the record as read under its lookup's
   condition, the version (§6.6).
4. Stored, each form that holds the record takes it by the rule a save's own
   answer has (`stored-answers.ts`), what was typed since staying, and its pane
   tells its owner of a save, so that a grid, a crumb and a section's condition
   follow; where no form drawn holds it, each list of the form's records is read
   again. Refused, nothing changes and the line says why; a stale one in the page's
   own words, the lists read again and the saved record offered to a form that
   still holds the one before.
5. Lost, it is sent no second time
   ([0031](../decisions/0031-an-answer-lost-after-a-write-is-unknown.md)). Check
   whether it was taken back is one read: still at the version sent, Undo is
   there again; moved on, the line says so and the form offers the saved record.
   The guard asks about one out, or lost and not checked, on another form and on
   Sign out.

Held without a database by `apps/host/src/take-back.test.ts`,
`last-save.test.ts`, `hear-writes.test.ts` and `last-save-line.test.tsx`, on
both engines by `take-back-page.test.tsx`, and in the browsers by
`apps/host/scripts/browser/taking-back.mjs`; the last two were written without a
database, and CI is their first run. What it costs: the last save alone, an Undo
offered that the server may refuse, triggers run again and stamps made anew, and
a line over the window's foot until the next thing is done (§11).
