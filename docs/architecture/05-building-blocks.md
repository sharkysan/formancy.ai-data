# 5. Building blocks

## Level 1 — the workspace

The workspace is what `pnpm-workspace.yaml` names, `packages/*` and
`apps/*`, and nothing else: the guards under `scripts/` and the stack under
`deploy/` are not packages. Dependencies point downward only. `data-core`
decides, an adapter translates, the server composes, and each app speaks
one plane.

```
apps         examples              studio                  host
(private)    data-core             data-core               data-client
             react · angular · vue builder-core · react    react · angular
             no server             administrator plane     runtime plane
──────────────────────────────────────────────────────────────────────────
server       data-server           Fastify; meets the adapters in
                                   drivers.ts and nowhere else
──────────────────────────────────────────────────────────────────────────
identity     data-identity         jose and Node alone: the host's token,
                                   verified; no data-core, no setting read
──────────────────────────────────────────────────────────────────────────
edges        data-postgres         data-sqlserver          data-client
             data-core, postgres   data-core, mssql        data-core, fetch
──────────────────────────────────────────────────────────────────────────
core         data-core             @formancy/spec and expressions at run
                                   time and nothing else: no driver, no
                                   HTTP, no Node
──────────────────────────────────────────────────────────────────────────
upstream     @formancy/spec · expressions · core · react · angular · vue · themes
             · builder-core: released Apache-2.0 packages at exact
             versions, never copied

beside them, private, for tests and measurement:
             data-fixtures         data-core, both drivers, testcontainers
             data-performance      data-server, data-client, both adapters,
                                   data-fixtures

and the live demo's own code, private, which nothing installs:
             live-demo             data-core; the demo's data, people, forms
                                   and Worker, which forwards the runtime plane
```

The README draws the same workspace for somebody deciding, as
[a sketch](../images/architecture.svg), `docs/images/architecture.svg`,
drawn by hand: a host's pages and the studio, each over its plane of the
server; the server's one image holding both planes, data-core,
data-identity and the configuration store; and the two adapters below it,
with their databases. `scripts/architecture-sketch.test.mjs` fails when it
names a package or app this workspace does not have or leaves out a
published one; that its arrows say what the imports above say is review's
([0172](../decisions/0172-the-readme-is-a-short-pitch-page-and-how-it-works-opens-with-a-sketch-drawn-by-hand.md)).

What each manifest lets it import:

| Package | Published | At run time | Besides, in its tests and scripts |
|---|---|---|---|
| `@formancy/data-core` | yes | `@formancy/spec`, `@formancy/expressions` | `@formancy/core` |
| `@formancy/data-postgres` | yes | data-core, `postgres` | data-fixtures |
| `@formancy/data-sqlserver` | yes | data-core, `mssql`, `@types/mssql` | data-fixtures |
| `@formancy/data-client` | yes | data-core, `@formancy/spec` | data-server, data-fixtures, both drivers, `jose`, `@formancy/core` |
| `@formancy/data-identity` | yes | `jose` | — |
| `@formancy/data-server` | yes | data-core, data-identity, data-postgres, data-sqlserver, `@formancy/spec`, `fastify`, `@fastify/rate-limit` | data-fixtures, `jose` |
| `@formancy/data-fixtures` | no | data-core, `postgres`, `mssql`, testcontainers, `vitest` | — |
| `@formancy/data-performance` | no | data-core, data-client, data-server, both adapters, data-fixtures, both drivers, `jose` | — |
| `@formancy/data-examples` | no | data-core; formancy's renderers, engine, spec and themes; Fontsource's faces; React, Angular, Vue | data-fixtures, data-postgres and `postgres` for the snapshot capture; `@formancy/conformance` |
| `@formancy/data-studio` | no | data-core, `@formancy/builder-core`; formancy's React renderer, engine, spec and themes; Fontsource's faces; React | data-server, both adapters, data-fixtures, `@formancy/conformance` |
| `@formancy/data-host` | no | data-client; formancy's renderers, engine, spec and themes; Fontsource's faces; AG Grid Community; React, Angular | data-core, data-server, data-fixtures, both drivers, `@formancy/conformance`; `@formancy/vue` and Vue, for the guide's component; data-live-demo, for the Worker's answer types in the demo build and its code in the tests |
| `@formancy/data-live-demo` | no | data-core, in the Worker and the image's programs | data-server and data-fixtures in its tests and the image's build; `postgres`; `@cloudflare/workers-types`, for the Worker's types alone |

**What holds it.** The manifests, and pnpm's isolated linker
(`node-linker=isolated` in `.npmrc`), which links into a package's
`node_modules` only what that manifest declares: an import of anything
else does not resolve, unless the root manifest happens to declare it, and
`pnpm typecheck` and `pnpm build` fail. Every `tsdown.config.ts` under
`packages/` sets `deps: { onlyBundle: [] }`, so a build that would inline a
package nobody declared fails, naming it ([0046](../decisions/0046-a-built-app-carries-the-licence-and-notice-texts-of-everything-it-bundles.md)).
`data-core` declares no `@types/node`, the rule `@formancy/core` holds
upstream for the same reason
([formancy.ai 0008](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0008-layered-packages.md));
`data-client` compiles with the DOM library and `types: []`, so its source
sees the browser's globals and not Node's.

**What does not hold it.** No test reads the import graph. A development
dependency is as importable from source as a runtime one, so that the
studio's source takes only types from `@formancy/data-server`
(`import type`, for the plane's answers) and that the host's source reaches
`data-core` only through `data-client`'s re-exports are held by review.

Repository rules sit on the same line. Upstream packages are
dependencies at exact released versions and none of their code is here
([0002](../decisions/0002-depend-on-upstream-never-copy-it.md)), adopted the
day they are published and exempt from pnpm's release age by name and
version alone
([0055](../decisions/0055-an-upstream-release-is-adopted-the-day-it-is-published.md)):
`scripts/upstream-deps.mjs`, in `pnpm test:repo`. Every published package
declares the source-available licence and ships `LICENSE.md` and `NOTICE`
([0001](../decisions/0001-a-paid-module-in-its-own-repository.md)):
`scripts/verify-licenses.mjs`, in the gates. And only `data-fixtures` may
declare testcontainers, so a suite or a gate that starts a container
through it does so through data-fixtures, which records what answered for
the release report
([0035](../decisions/0035-a-release-report-is-derived-from-the-run-that-gated-it.md)):
`scripts/release-report/tested-on.test.mjs`. It reads declarations only;
compose and `docker run` start databases it does not see.

Packages meet each other through `dist/`: every `exports` map points there,
and turbo builds a package's dependencies before its tests
(`dependsOn: ["^build"]` in `turbo.json`). Inside the workspace a sibling
still resolves through a symlink, so `pnpm test:e2e:install`
(`scripts/install-test.mjs`) packs the published packages, installs the
tarballs into a plain npm project and type-checks it with `skipLibCheck`
off: the one gate that sees a package as a consumer does.

## Level 2 — inside each package

### `@formancy/data-core`

The database-neutral core: what both adapters must agree on, so nothing
above them needs to know which engine answered. No driver, no HTTP, no
Node. Its suites sit beside the modules they test and need no Docker.

| Module | Responsibility |
|---|---|
| `adapter.ts` | `DatabaseAdapter` — `ping`, `discover`, `close` — and `DATABASE_KINDS`, a tuple, so a third engine is a compile error wherever a `switch` covers them |
| `metadata.ts`, `snapshot.ts` | `MetadataSnapshot`, and `createSnapshot`, the only way one is made: sorted by codepoint, checked, fingerprinted with `@formancy/spec`'s canonical hash. It carries what it could not see as gaps ([0004](../decisions/0004-a-snapshot-says-what-it-could-not-see.md)), whose it is and what that account may do column by column ([0027](../decisions/0027-a-snapshot-says-what-its-account-may-do.md)), the column facts the engines disagree on ([0026](../decisions/0026-name-every-column-fact-the-engines-disagree-on.md)), and DELETE and every key that refers to each table ([0049](../decisions/0049-a-snapshot-says-whether-its-account-may-delete-and-what-refers-to-each-table.md)); PostgreSQL's enum, a type of its own with its name and its labels in the engine's order, and a column's domains, outermost first with their checks, each absent from every column of any other type, so a snapshot without either is the one made before them ([0170](../decisions/0170-an-enum-is-a-select-of-its-labels-and-a-domain-whose-check-lists-its-values-a-select-of-them.md)) |
| `routines.ts` | `RoutineMeta`, a function or procedure as a snapshot records it when its scope asks for routines, and `checkedRoutines`, which `createSnapshot` asks: present exactly when asked, refused when no catalog could have produced it, sorted, and hashed only when present, so a scope that does not ask makes the snapshot it made before, to the byte. Each parameter carries the engine's own identity for its type, `typeId`, and is `unsupported` outside the adapter's closed type table, and whether it has a default, which only PostgreSQL's catalog says; a `routines` gap is refused in a snapshot whose scope did not ask ([0158](../decisions/0158-a-snapshot-records-the-routines-in-scope-when-asked-and-only-then.md)); `onNull`, whether the engine calls the routine given a NULL, absent where discovery did not read it and hashed only where it did, and refused as `not-called` on a procedure, which neither engine can declare so ([0167](../decisions/0167-a-snapshot-says-whether-the-engine-calls-a-routine-given-a-null-and-the-generator-refuses-a-strict-one-before-publication.md)); `generate/actions.ts` binds one as an action, refusing one PostgreSQL does not call given a NULL by `nullInputProblem` (0167), and nothing runs or shows one yet ([0159](../decisions/0159-a-form-binds-a-database-routine-as-an-action-over-the-open-record.md)) |
| `server.ts` | Which servers this release was tested on, and whether a given one is: `TESTED_SERVERS`, the majors of the test matrix and SQL Server's compatibility floor; `serverStanding`, tested or not with a sentence a person reads, an unknown never tested; `SQLSERVER_RELEASES`, the one table of SQL Server's years. Each adapter translates what its server answered into these facts, the snapshot carries them outside the fingerprint, and nothing here refuses a server ([0068](../decisions/0068-a-snapshot-records-the-server-it-was-read-from-and-nothing-refuses-a-server-discovery-can-read.md)) |
| `generate/`                  | `generateForm`: a spec 5 document ([0118](../decisions/0118-generated-forms-move-to-spec-5-for-help-text-from-column-comments.md)), or spec 7 where a lookup is narrowed by its record ([0193](../decisions/0193-a-form-that-narrows-a-lookup-is-generated-in-spec-7-and-the-host-page-forwards-its-answers.md)), its `FormBindings` and a note on every choice, the same bytes on every run ([0009](../decisions/0009-generation-is-deterministic-and-says-what-it-chose.md)). `controls.ts` is the control a column's type gets, a nullable yes/no a select of Yes and No ([0095](../decisions/0095-a-nullable-yes-no-column-is-a-select-of-yes-and-no.md)), an enum a select of its labels in its type's order (0170); `access.ts` what the account may do, applied to the form; `help.ts` a field's help text from its column's comment ([0118](../decisions/0118-generated-forms-move-to-spec-5-for-help-text-from-column-comments.md)); `defaults.ts` the answer a field the create writes starts with, its column's constant default read from each engine's spelling and through the column's codec, and the note on each taken or refused ([0149](../decisions/0149-a-new-record-starts-with-its-columns-constant-default.md)); `check-lists.ts` reads a check that compares one column with literals out of each engine's spelling of it, and a PostgreSQL domain's, which compares `VALUE` (`readDomainList`, [0170](../decisions/0170-an-enum-is-a-select-of-its-labels-and-a-domain-whose-check-lists-its-values-a-select-of-them.md)), and `listed.ts` decides what a list means for a column, the table's checks and its domains' together -- a select of exactly its values, nothing, or a note saying why not -- and what each enforced list admits, which the generator and drift review both ask ([0152](../decisions/0152-a-column-whose-values-a-check-lists-is-a-select-of-them.md)), `list-source.ts` naming the check a list is of, the table's or a domain's, and `quoted.ts` quoting a value in a note, each a module of its own that any of these may import; `names.ts` the field keys, none of which is a name formancy refuses ([0093](../decisions/0093-a-column-named-proto-is-generated-under-another-key.md)), and the labels, two lookups into one table told apart by their columns ([0137](../decisions/0137-two-lookups-into-one-table-are-told-apart-by-their-columns.md)); `offers.ts` which writes a form offers, `offeredFor` what it offers alone and in a save of a record with its rows, which the planners and the menu ask ([0155](../decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md)), and `numbersKey`, the one answer to whether the database numbers a key ([0056](../decisions/0056-a-key-the-database-fills-is-never-written-and-a-uuid-is-ordered-as-each-engine-orders-it.md), [0057](../decisions/0057-a-key-of-one-column-filled-by-a-never-repeating-default-counts-as-numbered.md)); `version.ts` the spec versions written and served and the bindings version read ([0042](../decisions/0042-generated-forms-stay-on-spec-3-after-spec-4-is-released.md)), and `reads.ts` which of them a form says and what each narrowed lookup's select is told, `optionsReads`, from its bindings, held by the bundle check too (0193). A lookup a person can search is a typeahead ([0066](../decisions/0066-a-lookup-a-person-can-search-is-generated-as-a-typeahead.md)); `section.ts` checks a lookup that makes its form a section of the records it references, its foreign key the root's whole key, and the condition it is shown by ([0109](../decisions/0109-a-form-whose-key-is-its-parents-is-a-section-of-the-parents-record.md)); `only-where.ts` checks a lookup's condition on the rows it offers to pick -- columns of its target, each a value spelled as it holds it or empty -- and types it into the binding ([0189](../decisions/0189-a-lookup-offers-a-person-only-the-rows-its-condition-admits-and-a-value-already-chosen-stays-and-shows-its-label.md)); `narrowed-by.ts` checks a lookup's narrowing by another field of its record -- a target column equal to a root column another field writes, of one kind, no loop -- and binds each pair with its type and that field ([0191](../decisions/0191-a-lookup-may-be-narrowed-by-another-field-of-its-record-and-a-save-checks-the-value-the-record-will-hold.md)); `validity.ts` holds a chain of versions to what it needs, narrows what the form writes and offers no delete over it ([0113](../decisions/0113-a-form-over-versions-changes-the-open-one-from-a-date.md)); `stamps.ts` holds each column the server stamps to what can fill it and to nothing else the form makes of it, shows its field and never writes it, and stops a write the account may not stamp ([0153](../decisions/0153-the-server-stamps-who-wrote-a-record-and-when.md)); `together.ts` writes a lookup choice's `together`, its field written on create only, and a request's touch column onto a rowversion's concurrency, and reads and holds each to what a save can hold -- `max` at most `TOGETHER_MAX_ROWS`, one row less than a list's page -- which the generator asks of the bindings it writes and `records/prepare.ts` of every bindings it plans from (0155); `actions.ts` binds each routine the request names as an action -- `bindAction`, the one rule, which the planner asks again of a stored binding: which routines a run calls, every parameter mapped once from a source its parameter's type holds (`fitProblem`), a refusal a `blocked` note -- `action-dialog.ts` the dialog asked first, generated into the bindings and served as stored, and `offers.ts`'s `actionUnoffered` the ground a run needs, the delete's `versionProvesRecord` among it, and `actionMove` how a run moves the version ([0159](../decisions/0159-a-form-binds-a-database-routine-as-an-action-over-the-open-record.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `policy/`                    | `FormPolicy` over a trusted `PolicyContext`, deny by default ([0011](../decisions/0011-every-operation-carries-a-trusted-policy-context.md)). `inputs.ts` reads both at run time before anything is decided; `evaluate.ts` answers each question or refuses, and names the fields each write accepts from an actor by asking the over-posting check one field at a time ([0117](../decisions/0117-a-form-names-what-each-write-accepts-and-a-host-page-sends-nothing-none-accepts.md)); `validate.ts` is `validatePolicy`, and `narrowed-fit.ts` what it asks of a lookup narrowed by its record: who writes it reads every field narrowing it, and who updates such a field reads the lookup (0191); `through.ts` scopes a child form through a parent ([0043](../decisions/0043-a-child-forms-rows-are-reached-only-through-a-parent-its-policy-admits.md)); `cascades.ts` is what a delete also does, and whether the policy names it ([0050](../decisions/0050-a-record-is-deleted-one-at-a-time-by-its-token-and-the-version-its-person-read.md), [0051](../decisions/0051-a-delete-reaches-other-tables-only-through-foreign-keys-the-policy-names.md)); a state field's moves are read in `inputs.ts`, fitted in `validate.ts` and asked by `evaluate.ts`'s `checkTransition`, which `records/transition.ts`'s `planMove` calls from the record as read ([0112](../decisions/0112-a-policy-holds-a-state-field-to-the-moves-it-lists.md)), and `stateMoves` the moves it lets one person make, which `GET /v1/forms/:id` names ([0127](../decisions/0127-a-host-page-draws-a-state-field-as-the-moves-its-person-may-make.md)); `starting.ts` the defaults a person's new record starts at, those their create takes, which that route serves ([0149](../decisions/0149-a-new-record-starts-with-its-columns-constant-default.md)), and `startsAt`, the states a create starts a record in, which a publish takes a starting value by ([0150](../decisions/0150-an-administrator-gives-a-field-another-starting-value.md)); who may run an action is read in `inputs.ts`, fitted in `validate.ts` -- a role that may read, and every field the action passes, never update -- and asked by `evaluate.ts`'s `authorizeAction` and `runnableActions` ([0159](../decisions/0159-a-form-binds-a-database-routine-as-an-action-over-the-open-record.md)); and who may delete chosen records together, `bulk`, likewise -- every role one that may delete, on a form that offers delete -- asked by `authorizeBulk` and `bulkOffered` ([0173](../decisions/0173-chosen-records-are-deleted-each-on-its-own-with-one-answer-per-record.md)); who may change them and in which fields, `bulk.update`, fitted with it in `bulk-fit.ts` -- every role one that may update, every field one each may write and none of the kinds no change of chosen records may set, a lookup narrowed by its record and a field narrowing one among them (0191) -- and `read-together.ts` the fields a rule of the form reads together with another, which the bundle's check refuses ([0175](../decisions/0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md)); and who may create records from a file's lines, `bulk.create`, fitted there too -- every role one that may create, on a form that offers a create alone, never a together child -- and asked by `authorizeBulk` and `bulkOffered` ([0183](../decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `presentation/` | The patch over the generated base ([0030](../decisions/0030-presentation-is-a-patch-over-the-generated-base.md)). `layout.ts` reads the one layout shape the generator writes; `derive.ts` (`presentationOf`) refuses every edit but a label, help text ([0119](../decisions/0119-a-fields-help-text-is-presentation-the-studio-edits.md)), a starting value (0150), a place in its section's grid, a move to another generated section that leaves each section a field ([0075](../decisions/0075-a-field-may-move-to-another-generated-section.md)), and full width; `placement.ts` is where fields sit once the moves are made, which applying, deriving and rebasing all ask; `apply.ts` is what the server checks a stored form against; `rebase.ts` carries a patch to a new base, its moves through `rebase-moves.ts` and its list views through `rebase-views.ts`, and names the keys that now stand for another column ([0039](../decisions/0039-a-publish-says-what-happens-to-the-grants-of-reassigned-keys.md)); `views.ts` reads a list view's shape, the roles it is offered to ([0124](../decisions/0124-a-list-view-may-be-offered-to-some-roles-and-open-their-grids.md)), and fits it to what a list offers, which `records/list.ts`'s `listColumns` and `viewProblems` ask for an offer and a write ([0105](../decisions/0105-a-forms-list-offers-views-its-administrator-named.md)), and `viewsFor` the views one person is offered; `view-values.ts` a view's values relative to today and to the person, their shape, what may hold one, and their value for one person on one day ([0125](../decisions/0125-a-list-view-may-count-days-from-today-and-compare-with-the-signed-in-persons-attribute.md)); `unfiltered.ts` the fields the Filter panel does not offer, their shape, their fit and their carry ([0123](../decisions/0123-an-administrator-chooses-the-fields-a-forms-filter-panel-offers.md)); `state-labels.ts` the labels of a state field's states, their shape and their fit to the policy's moves ([0129](../decisions/0129-an-administrator-labels-a-state-fields-states.md)); `group.ts` the group a form is listed under, its default -- the root schema's name in words, none for the engine's own default schema -- its shape, and its fit, the default never spelled out ([0143](../decisions/0143-a-form-is-listed-in-a-group.md)); `starting-value.ts` a field's starting value: which fields take one, which value each takes, read as the generator reads a column's constant, and on the state field only a state a create starts in, which applying, rebasing, a publish and the studio all ask ([0150](../decisions/0150-an-administrator-gives-a-field-another-starting-value.md)); `actions.ts` the words of a form's actions -- their shape, their fit to the bindings, and `presentedActions`, each action as a page will be offered it -- and `rebase-actions.ts` their carry by the action's name and each input's key ([0159](../decisions/0159-a-form-binds-a-database-routine-as-an-action-over-the-open-record.md)); `translations.ts` the form's words in further languages, their shape and their fit to the form, which a publish refuses by and the studio leaves out by; `language.ts` the tag a request asks in and which translation is nearest to it; `in-language.ts` a bundle in the words of one language and everything else as it was, and its form in each; and `rebase-translations.ts` their carry, one conflict for each language ([0242](../decisions/0242-a-forms-words-in-further-languages-are-part-of-its-presentation-and-a-request-says-which-it-is-answered-in.md)) |
| `records/`                   | Where a browser's request meets the policy, the codecs, the tokens and the bindings ([0018](../decisions/0018-one-planner-turns-answers-into-requests.md)): `plan.ts` for one record, `selections.ts` for what each selection a write makes is checked under, a pick under its lookup's condition too ([0189](../decisions/0189-a-lookup-offers-a-person-only-the-rows-its-condition-admits-and-a-value-already-chosen-stays-and-shows-its-label.md)), and a lookup narrowed by its record under the value the record will hold, which `narrowing.ts` reads from each planner's write and the record as read, and for a search from the answers the form holds (`answeredNarrowing`, 0191), `list.ts` for a page ([0044](../decisions/0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md)), `cursor.ts` for the cursor a page is continued after, a row's key spelled as a token is under its own prefix ([0108](../decisions/0108-a-forms-list-pages-after-the-last-row-it-showed-found-again-by-its-key.md)), `export.ts` and `csv.ts` for a file of every page -- its columns, each value as text, `canonicalValue` undoing what a control holds, and RFC 4180 with the formula rule -- and `list-query.ts`'s `validateExportQuery` for its body ([0079](../decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md)), `csv-read.ts` for such a file read back, csv.ts's exact inverse, a line it cannot read refused by its number, and `lines.ts` for its columns given the form's fields by a map -- `linesMap`'s default the export's own header row, `linesColumns` each column written or said with why not, and the file refused once where a field every create needs, `plan.ts`'s `requiredOnCreate`, has no column -- in the words of the language the file is headed in, `headedIn` (0242) -- and `lineAnswers`, a line's cells as a create's answers through its codecs ([0182](../decisions/0182-a-file-of-records-reads-back-to-the-answers-it-was-made-from-and-a-map-gives-any-csv-files-columns-their-fields.md)), with `lines-labels.ts` for a lookup filled from its labels -- the page's labels each field asks for, and a line's label the token it names or refused in a create's words ([0184](../decisions/0184-a-files-column-of-labels-fills-its-lookup-where-exactly-one-option-bears-the-label.md)), and `lines-body.ts`, `readLinesBody`, a request's page of a file's lines -- its headers, its map, one to a page of `{ line, cells }` -- and the shapes the routes and the client share ([0183](../decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md)), `delete.ts` ([0050](../decisions/0050-a-record-is-deleted-one-at-a-time-by-its-token-and-the-version-its-person-read.md)), `bulk.ts` for the chosen records of a page deleted each on its own -- `readBulkBody`, one to a page of `{ record, version }`, `chosenTwice`, a key named twice, and the shapes the route and the client share -- each record then `delete.ts`'s plan ([0173](../decisions/0173-chosen-records-are-deleted-each-on-its-own-with-one-answer-per-record.md)) -- and changed, `readChangeBody` and `bulkAnswers`, the answers held to the grant and the over-posting check and decoded once, with each selection's membership check, each record then `plan.ts`'s update ([0175](../decisions/0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md)), `heading.ts` for what a page or a file calls a field -- its string label, otherwise its key -- which the export, the host and the examples page share, `copy.ts` for the fields a copy of a record carries into a new one, which the over-posting check and the root's keys decide ([0107](../decisions/0107-a-record-is-duplicated-into-a-new-one-of-the-fields-the-server-names.md)), a lookup narrowed by its record only with every field narrowing it (0191), `own-views.ts` for a person's own list views -- read as a request reads them, fitted to what their list offers them, saved in place or last, removed, and read back from the server's file ([0126](../decisions/0126-a-person-keeps-their-own-list-views-on-the-server-for-themselves-alone.md)), `browse.ts` for a page of any table or view as the connection's account reads it, its order ended by a key it shows or by every column, and `validateBrowseQuery` for its body ([0099](../decisions/0099-a-browse-role-reads-any-table-or-views-rows-as-the-connections-account-does.md)), narrowed by its `equal` to the rows holding given values in shown columns of a key kind, `follow.ts` for the foreign keys a browsed row can be followed through either way -- `browseRelations` from a snapshot, naming each it cannot follow and why, and `followTerms`, a row's values as the other end's `equal`, or none when one is NULL ([0103](../decisions/0103-a-browsed-row-follows-its-foreign-keys-either-way.md)), `filter.ts` for a person's conditions on a list's, an export's or a browse's columns -- `filterOffer`, what a column's kind offers, `readFilter` for a body's filter by field or by column, and `columnFilter`, a condition planned with its values spelled as the column holds them ([0104](../decisions/0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md)), `filter-line.ts` for a grid's filter typed as a line, read in the browser into those terms and written back from them, and `filter-complete.ts` for what may come next at the caret ([0131](../decisions/0131-a-person-types-a-grids-filter-as-a-line-and-sees-each-condition-as-a-chip.md)), with `nameableFields` the fields one word in the line says alone, which leaves out a browsed column it cannot name, `filter-header.ts` for a column header's box, the line's condition on one column, read with the field's name in the line in front ([0132](../decisions/0132-each-column-header-filters-its-column.md), [0147](../decisions/0147-the-studio-browses-with-the-filter-line-its-chips-and-a-box-under-each-header.md)), `sort-label.ts` for a lookup's label in a list's order, as an adapter reads it, which `scope.ts`'s `sortLabelsOf` plans under the lookup's own read filter ([0136](../decisions/0136-a-lookup-field-sorts-by-what-it-shows.md)), `related-filter.ts` for a condition through a lookup on a column its label shows, keyed `<lookup>.<column>`, which `scope.ts`'s `relatedFieldsOf` offers where the same filter resolves and the adapters run as one EXISTS per lookup ([0139](../decisions/0139-a-lookups-shown-columns-filter-its-records.md)), `lookup-filter.ts` for a lookup field's condition, the record it refers to planned as each foreign-key column's `refers` by the database's own equality, or whether it refers to one ([0135](../decisions/0135-a-lookup-field-filters-by-the-record-it-refers-to.md)), `drift.ts` for what a request refuses over the table as it described it ([0041](../decisions/0041-the-runtime-refuses-what-drift-blocks.md)), `menu.ts` and `children.ts` for the menu ([0045](../decisions/0045-the-runtime-plane-lists-the-forms-a-person-may-read-and-nothing-about-the-others.md)), each form in it under its group ([0143](../decisions/0143-a-form-is-listed-in-a-group.md)). `types.ts` declares `RecordAdapter`. Each `*-terms.ts` is how an adapter reads a request, and throws on one the planner would not have made; `supersede.ts` plans a change from a date, the open version ended and the next one a create's ([0113](../decisions/0113-a-form-over-versions-changes-the-open-one-from-a-date.md)); `stamps.ts` what a write stamps: who from the verified context through the column's codec, and when as `ClockColumn`s, which carry no time ([0153](../decisions/0153-the-server-stamps-who-wrote-a-record-and-when.md)); `save.ts` plans a record and the rows of its together children as one save, every part by the planners above under its own form's policy, `save-steps.ts` one child's steps, `save-types.ts` the request and outcome `RecordAdapter.save` takes, `save-limits.ts` how many rows one child may hold and how long a save may take by default, both measured, and `together.ts` which children require rows of a record, what a person may do with a child's rows in a save, whether one SQL Server batch holds it, and the policy a together child may have, which the bundle check asks ([0155](../decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md)); `refusal.ts` what a trigger's message worded for the person says, and whether its shape is one passed on, which both adapters ask of the message their engine raised ([0156](../decisions/0156-a-trigger-can-refuse-a-write-in-words-the-person-reads.md)) |
| `lookup/`                    | The database-neutral half of a lookup ([0012](../decisions/0012-a-lookup-token-is-a-reference-not-a-permission.md)): `token.ts` the key token, `config.ts` `buildLookupConfig`, `rows.ts` membership and paging, `filters.ts` and `display.ts` row filters and labels that mean the same on both engines ([0028](../decisions/0028-filters-labels-and-refusals-mean-the-same-on-both-engines.md)), `search.ts` and `searchable.ts` what a search may be, shared with a list, `labels.ts` the options a file's label names -- `labelQuery` the skeletons one statement narrows by, `labelMatches` which rows bear the label exactly, by the label a page shows ([0184](../decisions/0184-a-files-column-of-labels-fills-its-lookup-where-exactly-one-option-bears-the-label.md)), `pick.ts` what a person picks under, the actor's filters with the lookup's condition appended and never widened (0189), and a narrowing's terms after them (0191). `types.ts` declares `LookupAdapter`. `default-deadline.ts` holds the measured default deadline and nothing else ([0061](../decisions/0061-a-lookup-statement-stops-when-its-request-is-abandoned-or-its-deadline-passes.md), [0063](../decisions/0063-the-default-lookup-deadline-is-outside-the-measured-product.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `drift/`                     | `diffSnapshots`, every change classified against one form's bindings and policy ([0010](../decisions/0010-drift-is-classified-against-the-bindings.md)), and `diffRootDefinition`, its root families alone, which a request asks (0041). One family per file: `columns.ts`, `relationships.ts` -- a lookup's key, display, filter, condition (0189) and narrowing (0191) columns among them, what affects a field affecting each lookup it narrows -- `access.ts` for gaps, `privileges.ts` for the account, `referrers.ts` for what a delete acts through, `server.ts` for a server this release was not tested on, which stops nothing (0068), `listed.ts` for a published select against every check that lists its column ([0152](../decisions/0152-a-column-whose-values-a-check-lists-is-a-select-of-them.md)), a domain's among them, and `compare.ts`'s labels of an enum, one gone a tightened column and one added a field the column outgrew (0170). `access.ts` compares a `routines` gap only between two snapshots whose scopes both asked for routines (0158), and `routines.ts` the routines a form's actions bind, and the others between two snapshots that both record them, beside `rootActionStops`, the actions a change of the root stops, and `callShape`, what a call of a routine rests on, which the planner compares too ([0159](../decisions/0159-a-form-binds-a-database-routine-as-an-action-over-the-open-record.md)); a bound PostgreSQL routine made STRICT since publication stops the actions over it there and in `runtimeRoutineStops`, and whether a routine is called given a NULL is compared only between two snapshots that both say (0167). `fixture.ts` is test support that `index.ts` does not reach                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `codecs/` | `codecFor(column)`: exact numbers as strings, never rounded ([0008](../decisions/0008-exact-values-travel-as-strings.md)); text counted in its column's own unit (0026); dates and times in formancy's shapes, taken from `@formancy/spec` ([formancy.ai 0067](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0067-a-temporal-answer-is-one-fixed-width-string.md)), which both adapters cut a stored instant or time to, so `planUpdate` never writes back an unedited one ([0040](../decisions/0040-instants-and-times-are-read-to-the-shape-and-an-unedited-one-is-never-written.md)); a concurrency token as text |
| `runtime.ts` | The runtime plane's answers, declared once so the server that sends them and the client that reads them compile against one shape ([0029](../decisions/0029-a-host-renders-a-published-form-through-one-client.md)); the write id's header ([0031](../decisions/0031-an-answer-lost-after-a-write-is-unknown.md)), the list's page size, a file's byte budget `EXPORT_MAX_BYTES` and its name `exportFileName` ([0079](../decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md)), and the headers a cross-origin request may carry ([0060](../decisions/0060-the-runtime-plane-answers-the-origins-an-operator-lists-and-the-administrators-plane-none.md)) |
| `sentence.ts` | `sentence()`, a sentence a person reads with what it is made of where it has a gap, both from one text, and `sentenceOf`, the two for whoever hands a refusal on ([0243](../decisions/0243-a-refusal-is-said-in-the-pages-language-found-by-its-english-and-a-sentence-with-a-gap-says-what-it-is-made-of.md)) |
| `save.ts` | A save's body, its answer, the part of it a refusal names and the refusal, beside `runtime.ts` for the route that answers it and the client that sends it (0155) |
| `actions/` | An action, a routine bound to a form and run over the open record ([0159](../decisions/0159-a-form-binds-a-database-routine-as-an-action-over-the-open-record.md)), or over a selection of up to a page of records ([0165](../decisions/0165-an-action-runs-over-a-selection-of-up-to-a-page-of-records-in-one-transaction-locked-in-key-order-all-or-nothing.md)): `types.ts` the request's choice, the binding, the run's planned request and `ActionAdapter`, the port both adapters run it through ([0160](../decisions/0160-an-action-runs-in-one-transaction-that-locks-the-record-moves-its-version-and-calls-the-routine-guarded-and-never-retried.md)); `plan.ts`'s `planAction`, where a run meets the policy, the tokens, the codecs and the bindings, a field or a key passed as a column of the locked row; `failure.ts`'s `runFailure`, a record failure as a run's, and `unmovedFailure`, what a selection that locked fewer records than it addressed answers, so the adapters cannot read one refusal two ways (0165); `wire.ts` the shapes the route and the client share |

Bundle validation is not here. `validateBundle` is the server's
(`packages/data-server/src/bundle.ts`), and asks this package: the
fingerprint through `createSnapshot`, `bindingsVersionProblem`,
`validatePolicy` except a grant of update to a role that may not read,
`rowFilterColumnProblem`, `throughProblems`,
`deleteProblems` except a table's row security, `presentationShapeProblems`
and `applyPresentation` on every read, and `generateForm`,
`deleteRowSecurityProblems` and that update grant at every write but a restore
([0256](../decisions/0256-a-stored-form-whose-delete-row-security-refuses-stays-served-and-a-stale-key-set-does-not-take-health-down.md),
[0257](../decisions/0257-a-stored-form-that-grants-update-without-read-stays-served-and-update-is-refused-of-a-person-who-may-not-read.md)).

### The ports

| Port | Declared in | Asked | PostgreSQL | SQL Server |
|---|---|---|---|---|
| `DatabaseAdapter` | `adapter.ts` | `ping`, `discover`, `close` | `createPostgresAdapter` | `createSqlServerAdapter` |
| `RecordAdapter` | `records/types.ts` | `describe`, `read`, `list`, `insert`, `update`, `supersede`, `delete`, `save` | `createPostgresRecords` | `createSqlServerRecords` |
| `LookupAdapter`   | `lookup/types.ts`  | `search`, `resolve`, `rejects`, `byLabel` (0184), each with the actor's filters -- a pick's with its lookup's condition appended (0189), and its narrowing by the record (0191) -- and a signal | `createPostgresLookups` | `createSqlServerLookups` |
| `ActionAdapter` | `actions/types.ts` | `describe`, the root and the routine in one statement, and `run`, with the server's deadline and no signal | `createPostgresActions` | `createSqlServerActions` |

Records and lookups are ports of their own beside `DatabaseAdapter`, so the
two halves are built and tested apart; a write is one guarded statement,
canonical in and out, and never retried
([0015](../decisions/0015-a-record-operation-is-one-guarded-statement.md)).
A save of a record with its rows is `RecordAdapter.save`, the request
planned in `records/save-types.ts`, which both adapters run as one
transaction and one set of shared cases holds, `SAVE_PARITY` (0155).
An action's run is `ActionAdapter.run`, the request planned in
`actions/plan.ts`, which both adapters run as one transaction that locks
the record, moves its version and calls the routine, held by
`ACTION_PARITY` (0160); whether the engine calls each routine of the
actions schema given a NULL, by `ACTION_ON_NULL` (0167).
Each port has two implementations and something that fails when they
disagree, against real servers in every run (0003): discovery answers to
`FIXTURE_MODEL` through `data-fixtures`' comparators
([0005](../decisions/0005-one-fixture-written-twice.md)), and its routines
to `FIXTURE_ROUTINES` through `routineDisagreements` (0158); records, lists,
deletes and lookups answer to expectations written once in `data-fixtures`,
which a test names with `covers()`, and the release report fails a run in
which a shared case passed through one adapter only
([0035](../decisions/0035-a-release-report-is-derived-from-the-run-that-gated-it.md));
and `packages/data-server/src/e2e.integration.test.ts` runs the whole
product on both engines
([0025](../decisions/0025-each-adapter-owns-its-driver.md)).

The server has interfaces that are not database ports. `ConnectionFactory`
is the composition root's, so the registry is tested with a fake.
`AuditSink` is a function whose default writes the server's log
([0023](../decisions/0023-the-audit-trail-is-operational-not-evidence.md)).
`ConfigurationStore` is an interface with one implementation,
`createFileConfigurationStore`, kept for a second that
[0013](../decisions/0013-published-configuration-is-files-with-link-based-swap.md)
names — a shared store for more than one instance — and that does not exist.
`config-store.test.ts` is written against the interface; nothing fails while
the second is missing.

### Inside each adapter

Each adapter package owns its driver and opens its own connections, so a
connection and the code that binds values on it come from one copy of the
driver (0025). Nothing in either reads configuration: the composition root
connects and hands the driver in. One catalog concern per file in
`discovery/`; quoting, binding and statement building in `sql/`; the
operations in `records/` and `lookups/`.

| Concern | `data-postgres` | `data-sqlserver` |
|---|---|---|
| Connecting | `connect.ts`, `connectPostgres`, over postgres.js | `connect.ts`, `connectSqlServer`, over mssql; no native module, no ODBC. A SQL login, over TDS 7 through `encryption.ts`'s connector when it asks for TLS, which refuses a server that answers it will not encrypt before the login is sent ([0081](../decisions/0081-a-sql-login-that-asks-for-tls-is-refused-when-the-server-answers-that-it-will-not-encrypt.md)); or an Entra principal through `entra.ts`, over TDS 8.0: one credential for each login it is given, kept across pools, asked for Azure SQL's token alone, and a failed login said in a sentence naming nothing of the principal ([0074](../decisions/0074-a-sql-server-connection-may-log-in-as-an-entra-principal-and-no-test-logs-in-as-one.md)) |
| `DatabaseAdapter` | `adapter.ts`, and `server.ts`, the one query ping and discovery share for what the server is (0068) | `adapter.ts`, and `server.ts`, the same query, and the refusal of a catalog without `sys.edge_constraints`, every release before 2019 (0068) |
| `discovery/` | `pg_catalog`, one query per concern, all in one `REPEATABLE READ` read-only transaction ([0006](../decisions/0006-postgres-discovery-reads-pg-catalog.md)): `objects`, `columns`, `types`, `keys`, `foreign-keys`, `checks`, `comments`, `access`, `account`, `referenced-by`, assembled by `discover.ts`; `domains`, the join that walks a column's domain chain and reads an enum's labels, for discovery and the root's description alike (0170); and when the scope asks, `routines`, pg_proc's functions and procedures but an extension's, with `ROUTINE_TYPES`, the closed table of built-in types by oid a cast is spelled from (0158), and `proisstrict`, whether PostgreSQL calls one given a NULL (0167) | the catalog views, one concern per query, side by side and not one consistent read ([0007](../decisions/0007-sqlserver-discovery-and-what-it-hides.md)): `objects`, `columns`, `types`, `keys`, `foreign-keys`, `checks`, `access`, `account`, `referenced-by`, and besides them `visibility.ts` and `row-security.ts` for what a permission-filtered catalog hides, and `catalog.ts` for a gap found before its object has a name; and when the scope asks, `routines`, the T-SQL procedures and functions Microsoft did not ship, each with its parameters in one statement, with `ROUTINE_TYPES` by user_type_id and a gap on each CLR or replication-filter routine it does not read, and `visibility.ts`'s `routineGaps` for one the catalog may hide (0158); every procedure called given a NULL, and a function as sys.sql_modules' `null_on_null_input` says, nothing where it shows no row (0167); no enum, an alias type its system type, and no bound rule read, said in `types.ts` (0170) |
| `sql/` | `identifiers.ts` quotes one part at a time; `cancel.ts` stops a lookup's or a list's statement in the database through three of postgres.js's own properties (0061, 0198), sending a cancel again while a delivered one leaves it running ([0121](../decisions/0121-a-postgres-lookups-cancel-is-sent-again-while-a-delivered-one-leaves-it-running.md)); `statement.ts` sends every value as text the server casts, and collects a statement's rows as the driver reads them ([0078](../decisions/0078-a-postgresql-statements-rows-are-collected-as-the-driver-reads-them.md)); `values.ts` reads each column back as canonical text; `types.ts` names the type a value is cast to, an enum by its own quoted name (0170); `catalog.ts` names every function, operator, type and collation in `pg_catalog` ([0016](../decisions/0016-postgres-operations.md)); `filters.ts`, `order.ts` -- the order, and the rows after a row in it ([0108](../decisions/0108-a-forms-list-pages-after-the-last-row-it-showed-found-again-by-its-key.md)) -- `search.ts` | `quote.ts` bracket-quotes as QUOTENAME does; `statement.ts` binds each value under a generated name; `values.ts` ([0017](../decisions/0017-sqlserver-operations.md)); `filters.ts`, `order.ts` -- the order, and the rows after a row in it (0108) -- `search.ts` |
| `records/` | `records.ts`, `sql.ts`, `requests.ts`; `definition.ts`, the table's definition a write is guarded by (0041); `list.ts`, and `list-run.ts`, a list run until its caller gives up, on a client of the lists' own where one is given ([0198](../decisions/0198-a-page-of-records-nobody-waits-for-stops-in-the-database.md)); `filter.ts`, a person's condition as one predicate ([0104](../decisions/0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md)); `delete.ts`; `errors.ts`; `versions.ts`, a change from a date as one statement that checks itself (0113); `sql.ts`'s `clockSql`, a stamp's clock as `current_timestamp`, a wall clock and a day UTC's (0153); `explain.ts`, the read that tells a write which changed nothing stale from gone, and the path a definition chooses, which a write alone and a save's steps share; `save.ts`, a record with its rows as one `sql.begin`, and `save-sql.ts`, its timeouts, touch, `within`, counts and read-back (0155) | `records.ts`, `statements.ts`, whose `clockSql` is the batch's one reading of `sysutcdatetime()`, an instant at +00:00 (0153); `definition.ts`; `list.ts`; `filter.ts`, the same, a zoneless day's midnight a `datetime2` of the column's scale (0104); `delete.ts`; `errors.ts`; `versions.ts`, a change from a date as two statements in the write batch (0113); `batch-steps.ts`, the adapter's own errors and what every step of a write batch carries -- the transaction's check, the definition's guard, the INSTEAD OF guard, the text check and the version read after triggers -- which a write alone's batch and a save's share; `explain.ts`, the checks before a write is sent and the read that explains one that changed nothing; `save.ts` and `save-batch.ts`, a record with its rows as one batch, CATCH recording the step it stopped at, translated by `errors.ts`' one rule (0155) |
| `actions/` | `definition.ts`, the routine's facts and digest, found by `to_regprocedure` of its bound signature and read by discovery's own `routineOf`, a STRICT routine refused by the generator's own `nullInputProblem` (0167), and the digest of its whole definition as the catalog cache holds it, which the locked path's call is guarded by; `statements.ts`, the statement timeout, the lock that moves the version with each through's parent `FOR SHARE`, every record of a selection sorted by key and each row returned with the positions of the records it answers to (0165), and the call with every argument named and cast, each bound value read from a derived table the planner keeps; `errors.ts`, an error classified by where it arose, by its context field; `run.ts`, `createPostgresActions`, one `sql.begin` of the two (0160) | `definition.ts`, the procedure's facts and digest by OBJECT_ID, and discovery's own `ROUTINE_ROWS` for its description; `statements.ts`, the one batch -- the lock `WITH (UPDLOCK, HOLDLOCK)`, one UPDATE per record of a selection in `lockOrder`'s key order and two keys of one row found before any call (0165), every record's arguments read from its locked row before the first call and each a variable of its parameter's type, a code-page one read back, the routine's guard and EXECUTE, the EXEC and its status; `errors.ts`, by ERROR_PROCEDURE() and the adapter's own numbers in `batch-steps.ts`; `results.ts`, what a run keeps of its result sets as they stream, every row not its own dropped; `run.ts`, `createSqlServerActions`, the batch sent once at the deadline (0160) |
| `lookups/` | `lookups.ts`, `sql.ts`; a label's skeleton by `translate()` under `"C"`, the rarer characters found by a regular expression (0184) | `lookups.ts`, `statements.ts`; a statement is stopped by `request.cancel()` (0061); a label's skeleton by `TRANSLATE` and `REPLACE` under a binary collation, the rarer characters found by LIKE over ranges, each row's two made once by `CROSS APPLY` (0184) |

Where the engines differ, the adapter says so in its own files rather than
the core smoothing it over. SQL Server's catalog is filtered by permission
and PostgreSQL's is not, which is why only one adapter has
`visibility.ts`. PostgreSQL's lookups run on a client of their own, because
PostgreSQL delivers a cancel on a separate connection and a late one stops
whatever that backend runs next (0061), and its lists on another, so that a
few slow pages cannot keep every lookup waiting (0198). Actions run on a
client of their own on both engines, a fourth on PostgreSQL and a second
pool on SQL Server, all opened by `packages/data-server/src/drivers.ts` at
the cost of up to four times the connections per PostgreSQL database, so a
run holding its locks to its deadline cannot stall reads and writes
(0160). Each behaviour is held by the package's
`*.integration.test.ts` suites against the images they name (0003).

### `@formancy/data-identity`

The host's token, verified offline under a pinned algorithm
([0014](../decisions/0014-host-identity-is-verified-offline.md)), against
one key or a key set selected by kid and read again whenever asked
([0059](../decisions/0059-the-host-identity-key-is-a-set-selected-by-kid-and-read-again-on-sighup.md)):
the server's, and that of any product that verifies the same tokens
without the server
([0091](../decisions/0091-the-host-identity-verifier-is-a-package-of-its-own-which-the-server-re-exports.md)).
jose and Node's built-ins, and nothing of this workspace. It reads no
setting: the server's `identity-settings.ts` reads the environment and
hands it a key.

| File | Responsibility |
|---|---|
| `identity.ts` | `createIdentityVerifier`: a token's signature, issuer, audience, `exp` and `sub`, and the actor, roles and attributes it vouches for; `oneKeySet`, the set a one-key setting verifies with, which the server's key set tool writes |
| `identity-keys.ts`, `ed25519.ts` | `KeySet`, made only by `readKeySet` and the builders, which refuse a key under which anyone signs, and verified under only through `verifyWithKeySet`, which the package's entry does not export |
| `identity-file.ts` | `openKeySetFile`: a key set file read now and again whenever asked, a refused read leaving the set in force |
| `secrets.ts` | `resolveSecret`: `env:NAME` or `file:/absolute/path`, and no error that repeats the reference's value |

The server re-exports the values it exported before, the same objects
(`packages/data-server/src/index.test.ts`), and the install gate verifies
a token through both packages' published code.

### `@formancy/data-server`

Fastify. `createDataServer` (`app.ts`) installs what every route passes —
no answer kept by a cache and a path refused that a proxy could read
differently ([0037](../decisions/0037-cloudflare-is-the-edge-not-the-runtime.md)),
the per-address rate limit on all but `/health`, the client address
believed only from the proxies an operator names
([0071](../decisions/0071-the-server-believes-the-forwarded-address-only-from-the-proxies-an-operator-names.md)),
and the cross-origin rule (0060) — then `/health` and `/v1/whoami`, and
registers the administrator's plane only when given a registry, a store,
administrator roles and an audit sink
([0020](../decisions/0020-administration-is-a-separate-plane.md)), and the
runtime plane only when given a registry and a store.

| File | Responsibility |
|---|---|
| `main.ts` | The composition root: every setting is read here, and a missing or malformed one stops the process with a sentence saying which. Turns the planes on, resolves the audit key, says once for each Entra connection that no test logs in as one and stops for a managed identity while `AZURE_FEDERATED_TOKEN_FILE` is set (0074, `scripts/server-start.test.mjs`), reads the key set again on SIGHUP, closes every pool on SIGTERM (0025) |
| `planes.ts` | `servedPlanes`: one audit sink, the server's log, for both planes ([0033](../decisions/0033-the-administrator-plane-is-audited.md)); out of `main.ts` so `server-log.test.ts` can hold the wiring |
| `drivers.ts` | `DRIVER_FACTORIES`, the one place the server meets the adapters: per engine, its connection opened through the adapter's own connect function, as a SQL login or, on SQL Server, an Entra principal, one login object for each connection while its secret is the same (0074), pinged, and its ports made (0025); on PostgreSQL lookups and lists each on a client of their own, named `formancy-data lookups` and `formancy-data lists` (0061, 0198); actions on a client of their own, each named `formancy-data actions` to its database, SQL Server's sized at `SQLSERVER_ACTION_POOL`, mssql's default, since mssql reports no bound (0160), which `drivers.integration.test.ts` holds against both engines |
| `connections.ts` | The operator's allowlist, every problem at once, and `createConnectionRegistry`, the only place a connection's name becomes a database ([0019](../decisions/0019-a-published-form-is-checked-every-time-it-is-read.md)). An entry logs in as a SQL login or as an Entra principal, and refuses a key it does not read (0074). A connection without TLS, or that takes any certificate, whose host is not loopback stops the process unless `FORMANCY_DATA_ALLOW_UNPROTECTED_TLS` is true ([0250](../decisions/0250-a-connection-without-tls-or-that-trusts-any-certificate-stops-the-server-unless-its-host-is-loopback-or-the-operator-allows-it.md)) |
| `config-store.ts` | `<root>/<id>/<version>.json`, compare-and-swap by hard link (0013); `drafts()` beside it under review; `people(person)` beside it, a person's own views, each form's newest version alone ([0126](../decisions/0126-a-person-keeps-their-own-list-views-on-the-server-for-themselves-alone.md)) |
| `bundle.ts`, `bundle-format2.ts`, `served-schema.ts`, `generation.ts`                                                                | `validateBundle`, on publish and on every read (0019): the form in a spec version the server serves, the generator's or spec 3 (0118), spec 7 exactly where its bindings narrow a lookup by its record and each such lookup told the fields that narrow it (`readsProblems`, 0193), the fingerprint, the bindings, the policy, and in format 2 the base with its presentation (0030); a lookup saved with its record and a touch column compared with the request, held to what a save can hold, and refused in format 1 (0155); a lookup's condition on the rows it offers read from the request by `generation.ts`, compared with the bindings on every read and refused in format 1 ([0189](../decisions/0189-a-lookup-offers-a-person-only-the-rows-its-condition-admits-and-a-value-already-chosen-stays-and-shows-its-label.md)), and a lookup's narrowing by its record likewise, a binding's pair spelled as the request spells it refused (0191); each action's dialog, its words applied, against formancy's validator and in a version the server serves (0163); a delete a table's row security refuses, and a grant of update to a role that may not read, are asked at a write and do not make a stored version unserved ([0256](../decisions/0256-a-stored-form-whose-delete-row-security-refuses-stays-served-and-a-stale-key-set-does-not-take-health-down.md), [0257](../decisions/0257-a-stored-form-that-grants-update-without-read-stays-served-and-update-is-refused-of-a-person-who-may-not-read.md)) |
| `published.ts` | `loadPublished` and `loadVersion`: one read, validated, for both planes |
| `publishing.ts`, `reassigned.ts` | What a version must be to be written and what the database must be to serve it, shared by publish, restore and import ([0062](../decisions/0062-a-published-version-moves-between-deployments-as-its-version-file.md)); the keys a publish must confirm (0039); on SQL Server a together child's `max` rows within one batch, at a write alone (0155) |
| `governance.ts`, `drafts.ts`, `publisher-roles.ts` | Publication under review ([0065](../decisions/0065-with-publisher-roles-set-a-draft-is-published-only-when-a-publisher-who-did-not-submit-it-approves-it.md)): `GRANTS` classifies every administrator operation and `refusalFor` is the one decision; each form's drafts are numbered entries beside its versions, their state derived on every read; the setting that turns review on |
| `browse-roles.ts` | The setting that names who may read rows, `FORMANCY_DATA_BROWSE_ROLES`; unset, nobody ([0099](../decisions/0099-a-browse-role-reads-any-table-or-views-rows-as-the-connections-account-does.md)). `governance.ts` refuses the browse to everyone else, review or not |
| `identity-settings.ts` | The identity key's settings, one key or a key set file read again on SIGHUP ([0059](../decisions/0059-the-host-identity-key-is-a-set-selected-by-kid-and-read-again-on-sighup.md)), opened through `@formancy/data-identity`, whose verifier, key set and secret references `index.ts` re-exports (0091). An HS256 key is warned at every start ([0252](../decisions/0252-an-hs256-identity-key-is-warned-at-every-start.md)) |
| `identity-keys-tool.ts`, `identity-keys-cli.ts` | The key set file tool the image ships beside the server, reading the settings through `identity-settings.ts` as `main.ts` does (0059) |
| `drift-check.ts`, `drift-check-cli.ts` | The drift check a deploy pipeline runs, which the image ships beside the server: `POST /v1/forms/:id/drift` for each form named, exiting 1 on a failing change and 2 on a form it could not check ([0111](../decisions/0111-a-deploy-pipeline-checks-drift-with-a-command-that-fails-on-a-blocking-change.md)) |
| `audit.ts` | `auditRequests`, the one set of hooks both planes install: one event per request, and a route without an audit name stops the server (0023, 0033) |
| `export-limits.ts` | `EXPORT_DEADLINE_MS`, how long a file of records may take, derived from the read timeout of the proxy in front, which `export-limits.test.ts` holds it below in `deploy/web/nginx.conf` ([0079](../decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md)) |
| `cors.ts`, `trusted-proxies.ts`, `lookup-deadline.ts`, `save-deadline.ts`, `action-deadline.ts`, `bulk-deadline.ts`, `rate-limit.ts` | Each setting's rule, parsed here so it is tested without starting a process; `createDataServer` holds an embedder's origins, proxies and deadlines to the same rules (0060, 0071, 0061, 0155, [0161](../decisions/0161-the-runtime-plane-runs-an-action-once-per-write-id-under-a-deadline-and-never-queues-it.md)); `bulk-deadline.ts` parses its setting by `lookup-deadline.ts`' rule ([0173](../decisions/0173-chosen-records-are-deleted-each-on-its-own-with-one-answer-per-record.md)), one setting for a delete and a change of chosen records ([0175](../decisions/0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md)) and a page of a file's lines, `LINES_LOOKUP_FIELDS` the lookup fields a page is held to answer before a proxy's 60 s with ([0183](../decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md)); `save-deadline.ts` also holds the save deadline below mssql's request timeout wherever a SQL Server connection is allowed, which `main.ts` asks of the allowlist |
| `paths.ts` | `plainPath`: the server routes only a path with nothing in it to normalise, and refuses every other before any route's work (0037) |

The routes, one plane per file prefix:

| File | Plane | Routes |
|---|---|---|
| `routes/admin.ts` | administrator | the role check and governance for every route; connections, a connection's test and metadata, `form-proposals`, publish, `versions/latest`, drift; registers the files below |
| `routes/admin-evolution.ts`                                               | administrator | the versions list and one version, regeneration and restore (0030); a lookup whose narrowing by its record no longer builds kept without it, listed in `narrowingsDropped` (0191)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `routes/admin-promotion.ts` | administrator | import (0062) |
| `routes/admin-drafts.ts` | administrator | `/v1/administration`; under review, the queue, submit, read, approval, rejection (0065) |
| `routes/admin-browse.ts` | administrator | a connection's browse: a page of a table or view, discovered again and planned by `planBrowse` (0099), narrowed to a row's values when it follows a foreign key, 400 `not-comparable` for a narrowing the plan refuses (0103), and filtered by a person's conditions by column, 400 `not-filterable` for one the plan refuses (0104); the page stopped when the browser leaves (0198) |
| `routes/admin-gate.ts` | administrator | the gate an import, a submit and an approval each pass |
| `routes/admin-audit.ts` | administrator | `ADMIN_OPERATIONS`, every route's audit name (0033) |
| `routes/runtime.ts` | runtime | a record's read; `ROUTE_OPERATIONS`; registers the files below ([0022](../decisions/0022-the-runtime-plane-asks-the-policy-every-time.md)) |
| `routes/runtime-writes.ts` | runtime | a create and an update, each once per sending of its write id (0031), an echo of a field the person may not write removed first (0022, 0098) and each selection checked against its lookup within the lookup deadline (0061); the update's body `updateOne`, which the route below calls for each record, a check its request has vouched for not asked again ([0175](../decisions/0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md)); and the create's body `createOne`, which a file's lines call for each line over the request's one description, its vouched checks not asked again ([0183](../decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md)) |
| `routes/runtime-menu.ts` | runtime | `GET /v1/forms`, each bundle read alone (0045), its presentation's group with it (0143); `servedForms`, every bundle as the menu reads it, which `GET /v1/forms/:id` reads too for the forms each lookup's record opens in ([0140](../decisions/0140-a-form-names-the-forms-each-lookups-record-opens-in.md)) and for the create a together child narrows, and the create and save routes for the children that require rows of a record (0155) |
| `routes/runtime-form.ts` | runtime | `GET /v1/forms/:id`: the operations the policy grants of what the form offers, the create as the menu narrows it (0155), kept to what the root, described once, still allows ([0041](../decisions/0041-the-runtime-refuses-what-drift-blocks.md)); then what a page draws them with -- the readable fields, `list`, `deleting`, `copied`, `versions`, `writable`, `moves`, `opens`, `together`, `actions` and `bulk` -- and the form with the defaults this person's create would take (0149) |
| `routes/asked-language.ts` | runtime | the language a GET asks a form's words in, by its query and never a header, and a bundle in them, for the menu, the form and an export; and the form in each language, for a file's header ([0242](../decisions/0242-a-forms-words-in-further-languages-are-part-of-its-presentation-and-a-request-says-which-it-is-answered-in.md)) |
| `routes/runtime-lists.ts` | runtime | a page of records (0044), stopped in the database when the browser leaves (0198) |
| `routes/runtime-counts.ts` | runtime | how many records a list holds, up to `COUNT_BOUND` ([0236](../decisions/0236-a-list-is-counted-up-to-ten-thousand-apart-from-its-pages-and-a-page-may-be-asked-for-by-its-place.md)): the list's own steps in its order, one statement that counts one past the bound, stopped at the lookups' deadline (503 `count-timeout`) or when the browser leaves |
| `routes/runtime-own-views.ts` | runtime | a person's own views saved and removed, read and written by the store's compare-and-swap under a hash of who they are, and read for `GET`'s `list.own` ([0126](../decisions/0126-a-person-keeps-their-own-list-views-on-the-server-for-themselves-alone.md)) |
| `routes/runtime-exports.ts` | runtime | a file of every page, made whole or refused, one export per connection at a time, its labels through `lookupScope` (0079), the page it is on stopped when the browser leaves (0198) |
| `routes/runtime-deletes.ts` | runtime | a delete (0050), its body `deleteOne`, which the route below calls for each record |
| `routes/runtime-bulk.ts` | runtime | the chosen records of a page deleted each on its own, once per sending of its write id: the body's shape, the write id, the form and its connection, `authorizeBulk` and `chosenTwice` before any statement, then each record in the order sent, the deadline first and then `deleteOne`, going on past a refusal about the record and stopping at the first `unknown-outcome`, `unavailable` or delete that throws; a first record refused for what the form or its connection is answered once ([0173](../decisions/0173-chosen-records-are-deleted-each-on-its-own-with-one-answer-per-record.md)); and changed, `update-chosen`, by the same loop, `eachChosen`, after the answers (`bulkAnswers`) and each selection's check, once for the request, each record then `updateOne` ([0175](../decisions/0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md)) |
| `routes/each-alone.ts` | runtime | the one loop every request over many records runs, `eachAlone`: each item a write of its own in the order sent, the deadline before each, a refusal and it goes on, a lost answer, a database out of reach or a throw and it stops, every item after it not sent, and a first item refused for what the form or its connection is the request's answer, `aboutTheForm`, a file's line refused `permission-denied` being that line's -- for a delete and a change of chosen records ([0173](../decisions/0173-chosen-records-are-deleted-each-on-its-own-with-one-answer-per-record.md), [0175](../decisions/0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md)) and a page of a file's lines ([0183](../decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md)) |
| `routes/runtime-lines.ts` | runtime | a page of a file's lines: `check-lines`, which writes nothing, `create-lines`, once per sending of its write id, and `create-lines-answer`, the answer `write-once.ts` kept for a sending whose answer was lost, never sending it. The body's shape, the write id, the form and its connection, `authorizeBulk` and a form a together child requires rows of before any statement; the columns (`linesColumns`); the root described once; each lookup a label column fills asked for the page's labels in one statement, `pageLabelled` in `routes/lines-labels.ts`, a token it finds vouched for ([0184](../decisions/0184-a-files-column-of-labels-fills-its-lookup-where-exactly-one-option-bears-the-label.md)); every line's plan; one membership check per lookup field for the page, a selection of the form's own table it rejects on a line after one that is sent left to that line's create; then each line not refused through `eachAlone`, each `createOne` ([0183](../decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md)) |
| `routes/runtime-supersede.ts` | runtime | a change from a date, read and decided as an update is ([0113](../decisions/0113-a-form-over-versions-changes-the-open-one-from-a-date.md)) |
| `routes/runtime-save.ts`, `routes/save-body.ts`, `routes/save-answers.ts` | runtime | a record with its together children's rows, in one transaction, once per sending of its write id: the body's shape, each child the menu's, every part's policy and a new record's create as the menu offers it before any read, the reads and `planSave`, the membership checks, one call of `RecordAdapter.save`, and its answer or refusal at the part it names (0155) |
| `routes/runtime-actions.ts` | runtime | an action run over the open record, or over a selection of up to a page of records ([0165](../decisions/0165-an-action-runs-over-a-selection-of-up-to-a-page-of-records-in-one-transaction-locked-in-key-order-all-or-nothing.md)), once per sending of its write id, each action an operation of its own: the body's shape, the write id, a sending already acted on answered as it was, the binding and who may run it before the connection is opened, a connection of the actions' pool free -- the runs in flight counted against `OpenConnection.actionPool`, a full pool 503 with nothing sent -- the root and the routine described, `planAction`, one run under the server's deadline, and its answer in 0160's codes, a refusal about records naming them by the tokens sent; and `formActions`, what `GET` offers ([0161](../decisions/0161-the-runtime-plane-runs-an-action-once-per-write-id-under-a-deadline-and-never-queues-it.md)) |
| `routes/runtime-lookups.ts`, `routes/abandoned.ts`                        | runtime       | a lookup's query and resolve, stopped in the database when the browser leaves or the deadline passes (0061); `lookupScope`, the one place a lookup's filter is decided, which an export asks too and which never applies a lookup's condition, so a resolve, a read's search and an export name a value already chosen as before; a search for a create or an update has the condition appended after it by data-core's `pickFilters`, the one search made to pick (0189), and a narrowed lookup's terms from the one answer of each field narrowing it, an empty page asked of no database where one is missing (0191)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `routes/write-once.ts`, `routes/runtime-errors.ts` | runtime | a write applied once per sending (0031); a refusal as an HTTP answer that names a rule, never a value (0011) |

What holds the planes: `routes/admin.test.ts` holds a clerk the host
vouches for to 403 on the administrator's routes; `routes/admin-audit.test.ts`
fails when a route on either plane has no audit name, and sends every route
the router holds; `e2e.integration.test.ts` runs both planes over HTTP on
both engines.

### `@formancy/data-client`

The browser's side of the runtime plane, one function per runtime route
over `fetch` and nothing else (0029): `forms`, `form`, `read`, `list`,
`count` (0236), `exportRecords`, `create`, `update`, `delete`, `query` and `resolve` in
`client.ts`, plus `reconcile`. `exportRecords` is the transport's one
answer read as bytes: a `Blob` and the name the form's id gives it, a 200
that is not CSV `unexpected` and a body cut short `incomplete` ([0079](../decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md)); `exportFileName`, re-exported, is that name for a page that says it before the file arrives ([0080](../decisions/0080-a-host-downloads-the-records-its-grid-lists-and-the-browser-saves-the-servers-file.md)). The token is asked of the host on every request and sent in the
Authorization header only. The base is the page's own origin unless the
host names another, which the server answers only when its operator lists
the page's origin (0060). `writes.ts` and `reconcile.ts` carry a write whose
answer was lost as unknown, never as refused, and read what it addressed
instead of sending it again (0031). `save` sends a record with its
together children's rows, its answer read in `saves.ts` by the same
rules and its refusal with the part it names; `reconcile` reads a lost
save by its record alone (0155). `runAction` runs an action over the open record, or over a selection of up to a page of records, a refusal naming the records it is about (0165), its answer read in
`actions.ts` by the same rules -- `heard`, the one reading a write and a run
share -- done only on a token for every record, and anything else an
`UnknownAction` naming the action and the records with their versions
([0161](../decisions/0161-the-runtime-plane-runs-an-action-once-per-write-id-under-a-deadline-and-never-queues-it.md)).
`chosen.ts` makes the calls over the chosen records of a page --
`deleteChosen`, `updateChosen` and `reconcileChosen` -- by `chosenRoutes`
over the client's transport, as `linesRoutes` makes a file's, and reads
their answers. `deleteChosen` deletes them, each record read by
`writeOutcome` as a delete of it alone, one not sent `not-sent`, and a
request lost an `UnknownChosen` naming every record with its version,
which `reconcileChosen` reads record by record
([0173](../decisions/0173-chosen-records-are-deleted-each-on-its-own-with-one-answer-per-record.md));
`updateChosen` changes them to the same answers, each record read as an
update of it alone and reconciled as one ([0175](../decisions/0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md)).
`lines.ts` is a file of records read in the page and sent a page at a
time: `readLinesFile` refuses a file past `EXPORT_MAX_BYTES` by its size
and one that is not UTF-8, reads it with data-core's `readCsv` (0182), and
`linesPages` cuts its lines into pages of at most `LIST_PAGE_SIZE` lines
and `REQUEST_BODY_MAX_BYTES` bytes as sent; `checkLines`, `createLines`
and `linesAnswer`, made by `linesRoutes` over the client's transport, send
a page, each line read by `writeOutcome` as a create of it alone and a
page whose answer was lost an `UnknownLines`, which `reconcileLines`
settles from the answer the server kept, then by reads
([0183](../decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md)). `lookups.ts` turns a form's lookups into
option sources every renderer takes, a document naming a source and nothing
else, a search sending the answers its list is told and a label request none
(0193)
([formancy.ai 0077](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0077-options-may-come-from-a-named-source.md),
0012), each answering a search with a page that says whether its list goes
on and stating the server's page as its `maxRows`
([0085](../decisions/0085-a-lookup-says-when-its-list-goes-on-never-how-long-it-is.md)). `writing.ts` gives the form for one write, what it does not take disabled, and
the answers to send of what was typed (0246). `problems.ts` gives a refusal's field problems as sentences a
renderer prints; `record-key.ts` says a record's token as the key a page
calls the record by, through data-core's decoder
([0218](../decisions/0218-the-host-page-calls-a-record-what-the-list-calls-it.md)); `shapes.ts` tells the server's answer from a proxy's page;
and `words.ts` puts every sentence of an outcome into the page's words by
the function a host gives the client, `say`, as each function hands it on
([0243](../decisions/0243-a-refusal-is-said-in-the-pages-language-found-by-its-english-and-a-sentence-with-a-gap-says-what-it-is-made-of.md)).
Nothing is cached and nothing is retried (0022). Its integration suites run
over real HTTP into the real server on both engines.

### `@formancy/data-fixtures`

Test support, private. One business model written for each engine
(`fixtures/postgres.sql`, `fixtures/sqlserver.sql`) with its neutral truth,
`FIXTURE_MODEL` (`model.ts`), and the comparators each adapter's discovery
answers to (`conformance.ts`) (0005), the fixture's routines among them --
`FIXTURE_ROUTINES`, one routine written twice and SQL Server's security
predicate, and `routineDisagreements` (0158); the `parity` schema and the one
expectation per case both adapters' parity suites share (`parity.ts`, 0028);
the shared cases by id, which a test declares with `covers()` (`cases.ts`,
0035), the column filters' among them, with the rows they are asked of
(`column-filters.ts`, 0104); the containers (`containers.ts`), each labelled with the file that
started it, the report a SQL Server container that never became ready
fails its start with, Docker's account of how it ended and the lines it wrote
that say most, and the one more start a container that crashed is given
(`unready.ts`, [0082](../decisions/0082-a-sql-server-container-that-never-becomes-ready-says-how-it-ended-and-is-given-no-memory-bound.md),
[0202](../decisions/0202-a-sql-server-container-that-crashes-before-it-is-ready-is-started-once-more-and-the-report-says-so.md)); a TCP hop that can lose an answer
after the database sent it (`tcp-hop.ts`, 0031); a stand-in that answers a
client's PRELOGIN in a SQL Server's place and keeps the type of every
packet the client sends after (`prelogin.ts`, 0081); the sized customer table
the measurements read ([0034](../decisions/0034-performance-is-measured-through-the-shipped-server-and-held-without-a-clock.md));
the images the suites start (`images.ts`): `DEFAULT_IMAGES`, one per
engine, and `MATRIX_IMAGES`, each engine's default first, of which
`FORMANCY_IMAGES` chooses one per engine for a run; `VERSION_FACTS`
(`versions.ts`), what the versions of one engine disagree on, each named
and asserted by the major its server answered
([0067](../decisions/0067-the-adapter-suites-run-on-every-image-of-a-per-engine-matrix.md));
and the shared cases for drift, deletes, cascades, uuid keys, what a
new record starts with, what a check that lists a column's values
makes of its field, what a write a trigger refuses in words for the person
answers, what a save of a record with its rows does, with the forms and
the plan a save is made through, what a delete of chosen records answers,
and a change of them, held by the server's end-to-end suite alone (`bulk.ts`, [0173](../decisions/0173-chosen-records-are-deleted-each-on-its-own-with-one-answer-per-record.md), [0175](../decisions/0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md)), and what an action's run does, over the
actions schema every fixture container loads beside the parity one
(`fixtures/*.actions.sql`), with the forms and the plan a run is made
through (`drifting.ts`, `deletes.ts`, `cascades.ts`,
`uuid.ts`, `defaults.ts`, `check-lists.ts`, `declines.ts`, `saves.ts`,
`actions.ts`; 0041, 0050, 0051, 0056, 0155, 0160,
[0149](../decisions/0149-a-new-record-starts-with-its-columns-constant-default.md),
[0152](../decisions/0152-a-column-whose-values-a-check-lists-is-a-select-of-them.md),
[0156](../decisions/0156-a-trigger-can-refuse-a-write-in-words-the-person-reads.md)), the model giving each check the list data-core reads out of it; tenant 3's paged customers and orders, a lookup page of each and
more, which the client's and the host page's suites insert beside the
model (`paged.ts`, 0085); and for a file of records, `exports.ts`: `EXPORT_PARITY`, the bytes
both adapters' lists must make through data-core, and `EXPORT_ROWS`, the
customers whose names a file must quote or neutralise ([0079](../decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md)); for a file read back, `lines.ts`: `LINES_TABLE`, the twin of sales.shipment each adapter's lines suite creates in its own DDL, `LINES_POLICY`, and `LINES_PARITY`, what each column of the shipments' file does and the file the twin gives again ([0182](../decisions/0182-a-file-of-records-reads-back-to-the-answers-it-was-made-from-and-a-map-gives-any-csv-files-columns-their-fields.md)); for a file's labels, `labels.ts`: `LABEL_TABLE` and `LABEL_ROWS`, firms each adapter's label suite creates under a collation blind to case and accents, and `LABEL_PARITY`, what each label names ([0184](../decisions/0184-a-files-column-of-labels-fills-its-lookup-where-exactly-one-option-bears-the-label.md)); and PostgreSQL's alone, the `states` schema of enums and domains every PostgreSQL container loads (`fixtures/postgres.states.sql`), `STATES_MODEL`, which the shared comparator holds discovery of it to -- an enum's labels in order and a column's domains with what data-core reads of their checks, and none on a column of none --, and `STATES`, what its suites expect (`states.ts`, [0170](../decisions/0170-an-enum-is-a-select-of-its-labels-and-a-domain-whose-check-lists-its-values-a-select-of-them.md)), no shared case. `load.test.ts` holds both SQL files to the same constraint names, both actions files to the same tables, constraints and routines, and every PostgreSQL file to closing each dollar quote it opens.

### `@formancy/data-performance`

Private, and nothing in it is a contract. It starts the shipped server,
`data-server`'s `dist/main.mjs`, as a child process configured only
through its environment, sends the requests a host sends through
`data-client` against both fixtures with the sized table loaded, and
renders `docs/performance.md` from `docs/performance/results.json` (0034).
Rows read and round trips are pinned on both engines in CI; timing never
is. `scripts/performance-stale.mjs` names what changed in the measured
product since the results; `RELEASING.md` runs it before a release and no
workflow does, so nothing refuses a release for it
([0084](../decisions/0084-a-release-does-not-wait-for-the-performance-figures-to-be-measured-again.md)), and the default lookup deadline is left out of
that product on purpose (0063).

### The applications

Every app with a page -- the examples page, the studio and the host page --
is private, built by Vite, and carries the licence and notice
texts of everything it bundles in `THIRD-PARTY-NOTICES.txt` (0046). Each
is formancy.ai's admin applied: the admin's palette, `@formancy/themes`'
`room.css`, imported in `apps/*/src/main.tsx` before the app's own
stylesheet, which declares none of its variables
([0096](../decisions/0096-the-apps-wear-formancys-room-css-rather-than-a-copy-of-admin-css.md)) and writes no colour of its own off the paper
([0214](../decisions/0214-the-apps-are-light-as-formancys-room-is-and-no-stylesheet-writes-a-colour-of-its-own.md)), and the room's faces imported in
`apps/*/src/main.tsx` from Fontsource's packages and bundled, so no page
asks another host for anything
([0072](../decisions/0072-the-apps-serve-their-own-fonts-and-no-page-asks-another-host-for-anything.md)).
Each has a browser gate,
`apps/*/scripts/browser-test.mjs`, which CI runs in Chromium, Firefox and
WebKit
([0058](../decisions/0058-the-browser-gates-run-in-chromium-firefox-and-webkit-and-each-fact-the-browsers-disagree-on-is-named-and-held.md)),
and takes the README's pictures with `apps/*/scripts/pictures.mjs`
([0038](../decisions/0038-readme-pictures-are-taken-by-a-script-and-held-to-the-text-they-show.md)).

**`apps/examples`** has no server
([0021](../decisions/0021-generated-forms-preview-in-both-frameworks.md)).
`apps/examples/scripts/capture-snapshot.mjs` discovers the shared
PostgreSQL fixture and
writes `src/fixture-snapshot.json`; `src/snapshot.ts` refuses the file
unless it hashes to its fingerprint; `generateForm` runs in the browser; and
`src/app.tsx` draws each form under React, Angular and Vue (`src/panes.tsx`;
[0246](../decisions/0246-a-published-form-runs-in-vue-and-what-a-write-takes-is-the-clients-to-say.md)), each
with an engine of its own (`src/engines.ts`), beside the generator's notes
(`src/notes.tsx`). Its lookups answer from the captured rows in memory
(`src/lookup-source.ts`). The page alone is on the internet, at
`formancy.ai/data/examples/`, served by a Worker with no code
([0069](../decisions/0069-the-examples-page-is-served-at-formancy-ai-data-examples.md)):
`scripts/demo.test.mjs`. `src/examples.test.ts` holds every document it
shows to the released spec.

**`apps/studio`** speaks the administrator's plane and nothing else
([0024](../decisions/0024-the-studio-speaks-only-the-admin-plane.md)):
`src/api.ts` is one function per route and `/v1/whoami`, the token held in
memory. `src/workbench.tsx` is the journey's steps: connect, choose,
generate, policy, presentation, preview, publish, drift, under review a
Review step (0065), and last a Browse step, `src/browse.tsx`, for a holder
of a browse role ([0099](../decisions/0099-a-browse-role-reads-any-table-or-views-rows-as-the-connections-account-does.md)),
where a row follows its foreign keys either way, as data-core's
`browseRelations` derives them from the step's discovery, with a trail
back ([0103](../decisions/0103-a-browsed-row-follows-its-foreign-keys-either-way.md)),
and a page is filtered by conditions on its columns
([0104](../decisions/0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md)),
seen three ways over data-core's reader, printer and box reader:
`src/browse-line.tsx` the line it is typed in, `src/browse-chips.tsx` its
conditions as chips with Undo, which `src/browse-filter.tsx` puts above the
table, and `src/browse-boxes.tsx` a box under each column's header, with
`src/browse-terms.ts` what each column offers, the columns the line can
name and what a chip says, and `src/browse-pages.ts` how the step asks for
a page, a press made while one is on its way sent once it has settled, on
the page as it then stands
([0147](../decisions/0147-the-studio-browses-with-the-filter-line-its-chips-and-a-box-under-each-header.md)). Presentation edits, a field's move to another section
among them (0075), go through `@formancy/builder-core`'s session with
controls of the studio's own (`src/presentation.tsx`, 0030), a field's
starting value under its help text through `src/starting-value.tsx`, which
asks data-core's `startingValue` before the session sees a value
([0150](../decisions/0150-an-administrator-gives-a-field-another-starting-value.md)), and below them
`src/list-views.tsx` lists a form's list views and `src/view-form.tsx` makes
or edits one, its conditions typed as the Browse step's are, through the
one module both use, `src/condition-draft.tsx`
([0105](../decisions/0105-a-forms-list-offers-views-its-administrator-named.md)),
or counted from today or equal to the person's attribute
([0125](../decisions/0125-a-list-view-may-count-days-from-today-and-compare-with-the-signed-in-persons-attribute.md)),
and `src/state-labels.tsx` labels the states the policy's moves name
([0129](../decisions/0129-an-administrator-labels-a-state-fields-states.md)),
and `src/group.tsx` names the group the form is listed under
([0143](../decisions/0143-a-form-is-listed-in-a-group.md)); its words in
further languages no step edits yet: a draft carries them, the publish
leaves out those for what was taken away, and `src/draft-words.tsx` shows
them to a reviewer
([0242](../decisions/0242-a-forms-words-in-further-languages-are-part-of-its-presentation-and-a-request-says-which-it-is-answered-in.md));
the Policy step asks `validatePolicy` and `deleteProblems` as the server
does and names each key a delete acts through
([0052](../decisions/0052-the-studio-says-before-publication-who-may-delete-and-what-a-delete-also-does.md)),
and `src/policy-moves.tsx` writes a state field's moves, which
`src/draft-policy.tsx` says to a draft's reviewer
([0112](../decisions/0112-a-policy-holds-a-state-field-to-the-moves-it-lists.md));
the Choose step's `src/choose-versions.tsx` names a chain of versions
([0114](../decisions/0114-the-studio-names-a-chain-of-versions-in-the-choose-step.md)),
`src/choice.ts`'s `choiceFor` starts it with every foreign key it can
offer ticked as a lookup
([0138](../decisions/0138-the-studio-offers-every-lookup-it-can-by-default.md)),
and its `proposalFor` asks again for a lookup's condition that a
regeneration taken up carries, which nothing in the studio declares
(0189), and its narrowing by the record likewise, which
`src/regenerate.tsx` lists under Narrowings left out where a
regeneration had to drop one (0191),
and `src/choose-together.tsx` offers a form's rows saved with their record
under a lookup, and a rowversion's touch column, ticking and choosing
neither, with `src/together.ts` asking the generator itself, in the
browser, the bundle check's `togetherPolicyProblems` and the publish
gate's `togetherBatchProblem` what each refuses of them, said in their
words before anything is sent
([0155](../decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md));
`src/connect.tsx`'s Include routines asks the discovery for the routines
in scope, which `src/metadata.tsx` lists, `src/choose-actions.tsx`
offers each as an action over the open record, ticking none, with
`src/actions.ts` asking data-core's `routineProblem`, `actionUnoffered`,
`sourceProblem` and `fieldKeyFor` and the generator itself, in the browser, what each
refuses, `src/policy-actions.tsx` grants each after a note of what it
does that nothing binds, `src/presentation-actions.tsx` and
`src/action-words.ts` hold its words to the server's spelling, and
`src/drift.tsx` says what drift leaves of it
([0163](../decisions/0163-the-studio-binds-a-routine-as-an-action-offering-each-parameter-only-what-the-generator-binds-and-says-what-it-does-before-it-is-granted.md));
`src/policy-bulk.tsx` grants who may delete chosen records together, a box
for each role given delete, through `src/policy-model.ts`'s
`withBulkDeleteRoles`, says why nothing is offered where data-core's
`offers` and `offeredFor` find no delete of one record, and lists a grant
there to remove, which `src/draft-policy.tsx` names to a draft's reviewer
([0174](../decisions/0174-the-host-page-deletes-the-chosen-records-of-a-page-and-the-studio-grants-who-may.md)),
keeping through every edit a change of chosen records written by hand,
`bulk.update`, which it names to the reviewer with its fields
([0175](../decisions/0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md)),
and a create from a file, `bulk.create`, which a form offering a create
lists as no stray grant, and which `src/draft-policy.tsx` names to the
reviewer
([0183](../decisions/0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md));
`src/policy-bulk-change.tsx` grants who may change them and in which
fields, a box for each role given update and for each field, through
`src/policy-model.ts`'s `withBulkUpdate`, a field it does not offer saying
why in data-core's `unsettableField` and `readTogetherReason`
([0176](../decisions/0176-the-host-page-changes-the-chosen-records-of-a-page-and-the-studio-grants-who-may-and-in-which-fields.md));
`src/policy-bulk-create.tsx` grants who may create records from a file, a
box for each role given create, through `src/policy-model.ts`'s
`withBulkCreateRoles`, says why nothing is offered where `offers` and
`offeredFor` find no create of one record, and lists a grant there to
remove; it and `src/policy-bulk.tsx` draw their boxes and that notice
through `src/policy-bulk-roles.tsx`'s `RoleBoxes` and `StrayGrant`, one
rule for the two grants of roles alone
([0186](../decisions/0186-the-studio-grants-who-may-create-records-from-a-file-a-box-for-each-role-given-create.md)),
and `src/policy-bulk-change.tsx` draws its roles' boxes through
`RoleBoxes` too, its fields' boxes leaving the keyboard by the same rule
when an untick takes one away or stops offering it
([0187](../decisions/0187-a-box-the-studios-change-grant-takes-away-or-stops-offering-leaves-the-keyboard-on-the-box-beside-it.md));
`src/versions.tsx` and `src/import.tsx` download and import a version's file
(0062). Its tests run the real `createDataServer` behind a fake `fetch`
(`src/test-server.ts`), and `src/journey.test.tsx` fails on any request
outside the plane.

**`apps/host`** speaks the runtime plane through `data-client` and nothing
else ([0047](../decisions/0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md)).
`src/pane.tsx` draws the paper as a `<form>`, so that Enter in a box is the
renderer's own button, Save
([0247](../decisions/0247-enter-in-a-records-form-is-its-save.md)).
`src/session.ts` is one pane's session — engine, record, version, what a
save's answer does, its stored answers written back in one write that keeps
a narrowed lookup's choice with the answer narrowing it, and a choice the
engine cleared sent as null in an update, the one decision data-client's
`writing.ts` makes for a record and a together row alike (0193,
[0246](../decisions/0246-a-published-form-runs-in-vue-and-what-a-write-takes-is-the-clients-to-say.md)) —
framework-neutral, so both renderers show one decision
(0029); through `src/drawn-copies.ts`, the copies of a form a record is
drawn with, it draws disabled, and sends in no save, a field its person may
write in no operation ([0117](../decisions/0117-a-form-names-what-each-write-accepts-and-a-host-page-sends-nothing-none-accepts.md)), and draws a saved record for its update and a new one for its create ([0122](../decisions/0122-a-host-page-draws-a-saved-record-for-the-update-and-a-new-one-for-the-create.md)), its state field through `src/moves.ts` as the moves its person may make from where the record is ([0127](../decisions/0127-a-host-page-draws-a-state-field-as-the-moves-its-person-may-make.md)). `src/drawn-form.ts` makes the engine a form is drawn from, over the copy that draws its record, and follows the record to the state a save left it in: another engine behind the one `src/live-engine.ts` hands the renderers and the page for as long as the form is open ([0220](../decisions/0220-a-step-with-a-way-back-is-taken-at-once-and-the-form-follows-its-records-state.md)). A new record -- `open()` over no answers, and `start(prefill)` for a child's new row, through `@formancy/core`'s `withDefaults` -- starts at the defaults the form is served with, which `GET /v1/forms/:id` keeps only where this person's create takes them (data-core's `policy/starting.ts`); a record read, a copy and a form discarded back to open with their answers and start at none, and a saved record's state choice carries no default, which its choice need not offer ([0149](../decisions/0149-a-new-record-starts-with-its-columns-constant-default.md)). `src/forms-nav.tsx` draws the menu (0045) -- Find a form (`src/find-form.tsx`), the forms under their groups (`src/form-groups.tsx`) and the forms linked to the open one (`src/linked-forms.tsx`, which keeps the keyboard when the link it was on is drawn no more), each link a `src/form-link.tsx`, which `src/form-list.ts` orders, matches and links ([0144](../decisions/0144-the-host-lists-its-forms-by-group.md)); `src/record-grid.tsx`,
`src/grid-datasource.ts` and `src/grid-options.tsx` put a page of records
at a time in AG Grid Community (0044), `src/grid-keys.ts` deciding what a
key or a press does on a cell and what is said of a row (0047), which
`src/row-voice.tsx` says in a live region of the page's own beside the grid
([0201](../decisions/0201-ag-grid-37-draws-the-host-pages-grids-and-the-page-says-itself-what-a-rows-keys-do.md)), its sort the section's, held beside
its filter, which its headers show and a press on one tells back
(`src/use-grid-sort.ts`), and `src/use-grid-line.ts` says each page asked
for, answered or refused on the grid's line and keeps the pager's place;
`src/pages.tsx` draws the list's pages, and `src/use-list-total.ts` decides
when its rows are counted, once after a first page that has more
([0237](../decisions/0237-a-list-says-of-how-many-rows-its-page-is-and-any-page-is-a-number-away.md));
`src/use-held-rows.ts` asks for a page and a new list's first page before
AG Grid is shown them, so the rows on screen stay while they are asked,
and `src/server-did.tsx` draws what the server answered on a line in the
room's teal for a moment, under reduced motion as `src/use-media.ts` reads
it ([0146](../decisions/0146-the-page-says-what-the-server-did.md));
`src/use-typed-search.ts` decides when what is typed into Search is the
search the Records grid lists, after the pause `src/typing-pause.ts` holds
for it and for a lookup's cell alike, or at once by Enter
([0199](../decisions/0199-a-search-is-applied-when-the-typing-stops-and-has-no-button.md));
`src/view-picker.tsx` is a grid's row of views, a toolbar of buttons, one
Tab stop whose Left and Right arrows, Home and End move along it and send
nothing, a press showing a view
([0196](../decisions/0196-a-grids-views-are-a-row-of-buttons-and-a-press-shows-one.md)),
and `src/views.ts` which view a filter and a sort are, if any, and so
which button is pressed, and which one a grid opens on
([0105](../decisions/0105-a-forms-list-offers-views-its-administrator-named.md)),
and `src/use-own-views.ts` a person's own views, saved and removed by
Save as view and Remove your view beside the row and shared by the open
form's grids (`OwnViewsScope`,
[0128](../decisions/0128-the-grids-of-an-open-form-share-a-persons-own-views.md)) ([0126](../decisions/0126-a-person-keeps-their-own-list-views-on-the-server-for-themselves-alone.md));
`src/columns-panel.tsx` is a grid's Columns panel, `src/columns.ts` a
grid's columns as arranged and what a browser keeps of a grid, and
`src/use-grid-state.ts` where a section holds its filter, sort and columns
and keeps them through `src/prefs.ts`
([0106](../decisions/0106-a-hosts-grid-keeps-its-columns-sort-and-view-in-the-viewers-browser.md)),
and `src/widths.ts` a column's width as a person sets it -- the widths a
browser keeps, a press of the panel's Wider or Narrower and a header's
floor, measured again by `src/use-header-floors.ts` once the page's fonts
load -- which the grid draws once and `src/use-grid-sizing.ts` never
sizes away
([0151](../decisions/0151-a-person-sets-a-grid-columns-width-and-the-browser-keeps-it.md));
`src/header-cell.tsx` is the inside of a filterable column's header, its
name and a funnel; `src/use-filter-panel.tsx` which column's panel is open
in a grid and where the keyboard goes when it closes, `src/filter-panel.tsx`
the panel, `src/filter-values.tsx` its controls by what the column's values
are and `src/filter-draft.ts` the condition they make, read by the line's
own reader, with `src/header-filter.tsx` what a grid's headers read and
change of its section's filter
([0205](../decisions/0205-a-column-is-filtered-from-a-funnel-in-its-header-and-the-typed-line-is-behind-as-text.md));
`src/grid-filter.tsx` the filter in the toolbar: how a column is filtered,
`src/filter-line.tsx` the line it is typed in, behind As text, and
`src/filter-chips.tsx` its conditions as chips, with Undo and the way out of
a list nothing matches
([0131](../decisions/0131-a-person-types-a-grids-filter-as-a-line-and-sees-each-condition-as-a-chip.md));
`src/use-lookup-search.ts` searches a lookup for its panel, with
`src/known-records.ts` the records a grid has heard of, by which the line,
the chips and the panels say a lookup's condition
([0135](../decisions/0135-a-lookup-field-filters-by-the-record-it-refers-to.md)),
and `src/names.ts` keeps for the forms opened over them
([0232](../decisions/0232-a-record-opens-with-its-lookups-names-from-the-list-that-said-them-or-asked-for-before-it-is-drawn.md)),
`src/cell-example.tsx` a cell's value kept as its column's condition
([0133](../decisions/0133-a-cell-filters-by-its-value.md)),
and `src/use-header-filters.ts` a grid's side of the headers and the cells
-- which columns have a funnel, a cell's value kept and the keyboard back on
its row, and the records a page shows heard of --
with `src/filter-terms.ts` what they offer and say
([0104](../decisions/0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md)),
over the fields offered ([0123](../decisions/0123-an-administrator-chooses-the-fields-a-forms-filter-panel-offers.md));
the panel that built one condition from menus is retired
([0134](../decisions/0134-the-build-a-condition-panel-is-retired.md));
`src/duplicate.ts` is Duplicate record's copy of a record and what its
line says, the record read through `src/opening.ts`
([0107](../decisions/0107-a-record-is-duplicated-into-a-new-one-of-the-fields-the-server-names.md)),
and `src/next-version.ts` Change from a date's next version of an open one,
which the session saves with `supersede`
([0115](../decisions/0115-a-host-page-changes-an-open-version-from-a-date.md));
`src/form-head.tsx` is an open form's header, and `src/detail.tsx` the
open record's, which ends in `src/demo-tools.tsx`, the demo's controls --
the renderer switch and `src/record-bar.tsx`'s opening by token -- behind
one disclosure kept per viewer (0146), and which on the everyday page is
the end of Display, the record's header the row of its tabs, as
`src/styles/record-head.css` draws it
([0239](../decisions/0239-the-everyday-page-says-each-thing-once-a-record-by-its-tab-and-a-form-by-its-title.md));
`src/children.tsx` lists a record's child rows, and `src/one-child.tsx`
draws a child that is a section of the record -- its one row in a form, or
Add -- shown by `src/section.ts` while the record as stored holds its
condition's answer
([0109](../decisions/0109-a-form-whose-key-is-its-parents-is-a-section-of-the-parents-record.md));
`src/record-tabs.tsx` draws a record and those children as tabs beside it,
the record's own first, `src/tabs.ts` deciding which children get a tab,
what each is named and where a key moves the selection, and
`src/tab-list.tsx` WAI-ARIA's tabs over them, each panel drawn the first
time its tab is shown and kept after, all of them forgotten for another
record, and `src/use-grid-sizing.ts` a grid's columns sized only where it
is drawn, owed while it is hidden, as `src/grid-sizing.ts` decides, and
its well as tall as its page
([0142](../decisions/0142-a-records-child-forms-are-tabs-beside-it.md));
`src/together.tsx` draws a child whose rows are saved with the record --
its rows in a grid of the page's own set, each change in words, Add and
Remove inside the bound and the menu's flags, a line saying why, Go to
Save, and a row open on a rail with Done -- drawn with the tabs rather
than when first shown, so the record's Save can show it; `src/save-set.ts`
holds those rows until the record's own Save, framework-neutral beside
`src/session.ts`, whose save carries them through `src/with-rows.ts` and
applies its answer to them, Keep my line changes and Load this line among
it, and holds a press of any pane of the record while one pane's save of
them is out or lost; and `src/rows-said.ts` says what they hold, in the grid, on the line,
in the guard and after a save ([0155](../decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md));
`src/record-tree.tsx` shows a form that is its own child as a tree of its
records, a level asked for when it is expanded, and `src/tree-lines.ts`
what it says of a level that holds none
([0110](../decisions/0110-a-form-that-is-its-own-child-is-shown-as-a-tree-of-its-records.md));
Drill down, a layout of one level at a time, is
`src/use-drill.ts` -- the levels below the record, in memory -- with
`src/drill-level.tsx` drawing a level, its children in tabs as the
record's are, `src/trail.tsx` the trail back up,
`src/crumbs.ts` what each crumb is called, and `src/child-forms.ts` the
children the menu names for a level's form
([0090](../decisions/0090-a-hosts-workspace-can-drill-down-one-level-at-a-time-with-a-trail-back.md)),
and the form a lookup's record opens in, a level holding that record too:
`src/lookup-opens.ts` is which Opens a lookup offers on its answer, what
each is named, which one sits beside its box and which under it, and what
a refused one says, drawn in the paper by `src/react-form.tsx` and
`src/angular-form.ts` -- the first beside the box through each renderer's
`fieldBeside`, the rest under the field through its field addition --
the Angular half handed them through
`src/angular-offer.ts`, and each pane handing its renderers one offer
while its Opens say the same through `src/steady-offer.ts`
([0141](../decisions/0141-a-lookups-record-opens-below-the-record.md),
[0157](../decisions/0157-a-lookups-first-open-sits-beside-its-field.md)); `src/state-step.ts` is which
steps a record's state offers, which of them has a way back and every word of
them, and `src/step-region.tsx` draws their buttons, the question one without a
way back asks and what is said of one that is stored, once
for both renderers, through a portal into the element each keeps under the
state's control -- the Angular half told where through `src/angular-step.ts`,
and the second press of a double press passed over by `src/second-press.ts` -- while `src/pane.tsx` saves a step as its Save saves
([0213](../decisions/0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md),
[0220](../decisions/0220-a-step-with-a-way-back-is-taken-at-once-and-the-form-follows-its-records-state.md)); `src/take-back.ts` is what of a save can go
back and every sentence said of it, `src/rows-back.ts` the same of the rows
saved with a record, `src/last-save.ts` the open form's last save, held in
memory, its Undo sent and its answer taken into every form that holds the
record, by the rule `src/stored-answers.ts` holds for a save's own answer too,
`src/hear-writes.ts` the client every part of the form writes through, which
ends the offer with the next write, `src/last-save-line.tsx` the line on both
pages, which `src/form-view.tsx` puts under the list or at the window's foot,
and `src/undo-key.ts` Ctrl+Z over the page
([0217](../decisions/0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md)); `src/download.tsx` is Download CSV in the head of the Records
panel and of each child section, and `src/save-file.ts` hands the file to
the browser through an object URL and a clicked `<a download>`
([0080](../decisions/0080-a-host-downloads-the-records-its-grid-lists-and-the-browser-saves-the-servers-file.md)); `src/guard.ts` and `src/leave.ts` are one guard over every way
of leaving a form, which holds a request that would drop nothing but saves out
until they are answered
([0223](../decisions/0223-a-request-made-while-a-save-is-out-waits-for-its-answer-and-is-asked-about-only-where-something-would-be-lost.md)), and `src/words.tsx` draws every sentence of the page's,
a record in it by its key
([0218](../decisions/0218-the-host-page-calls-a-record-what-the-list-calls-it.md)); `src/say.ts` puts each into
the language `src/language.ts` holds, from English where it is said and from
`src/german/`, a file for each part of the page
([0241](../decisions/0241-the-host-page-speaks-the-persons-language-and-a-text-is-its-own-key.md),
[0249](../decisions/0249-a-link-says-which-language-the-host-page-opens-in.md)),
a day, a time and an amount as the browser's region writes them by
`src/region.ts`
([0245](../decisions/0245-a-list-writes-days-times-and-amounts-as-the-persons-region-does-and-never-another-value.md)),
and what the server, the client or data-core refused from
`src/german/server.ts`, by the `tSentence` the client is given
([0243](../decisions/0243-a-refusal-is-said-in-the-pages-language-found-by-its-english-and-a-sentence-with-a-gap-says-what-it-is-made-of.md)),
and the client the sign-in makes asks for the forms' own words in it, which
`src/host.tsx` asks for again before the page is drawn in another
([0242](../decisions/0242-a-forms-words-in-further-languages-are-part-of-its-presentation-and-a-request-says-which-it-is-answered-in.md));
`src/delete-flow.ts` and `src/deletion.ts` a delete
confirmed in place, asked for by the detail's Delete record or by a
row's Delete in the grid (`src/delete-column.tsx`)
([0053](../decisions/0053-a-host-deletes-a-record-from-its-detail-or-its-row-after-a-confirmation-in-place.md));
`src/action-flow.ts` and `src/running.ts` an action run over the open
record -- its dialog, a confirmation in place, the run, the record read
again, and a lost answer checked by a read -- and `src/action-region.tsx`
its buttons in the detail's header and its region under it
([0162](../decisions/0162-the-host-page-runs-an-action-from-the-open-records-header-after-its-dialog-and-a-confirmation-in-place-and-reads-the-record-again.md));
the same flow over the records a person chose of the Records grid's page:
`src/chosen-rows.ts` the choice, of the page shown and at the versions
read, `src/choose-column.tsx` the grid's first column of boxes, and
`src/selection-bar.tsx` the bar above the grid with its actions and the
region under it ([0166](../decisions/0166-a-person-chooses-a-pages-records-by-a-column-of-boxes-and-runs-an-action-over-them-from-a-bar-above-the-grid.md)),
and where the form offers them the deletion or the change of the records
chosen, one rule for both: `src/chosen-request.ts` their states and what
became of each record, `src/chosen-flow.ts` and `src/chosen-flow-state.ts`
a request against the server and the guard, and `src/chosen-region.tsx`
its confirmation and what the server answered, under the bar
([0174](../decisions/0174-the-host-page-deletes-the-chosen-records-of-a-page-and-the-studio-grants-who-may.md));
`src/chosen-deletion.ts` what a deletion alone says, and
`src/chosen-change.ts`, `src/chosen-change-flow.ts` and
`src/chosen-change-region.tsx` a change's fields on paper, its values and
its words ([0176](../decisions/0176-the-host-page-changes-the-chosen-records-of-a-page-and-the-studio-grants-who-may-and-in-which-fields.md)); `src/master-panes.ts` makes the record's own forms, one session
per renderer, as the guard knows them, and `src/use-master-record.ts`
what the detail holds and every way it changes -- a row opened, New,
Duplicate record, Change from a date, Load, a save answered, a record
gone; the open record edited in its row of the Records grid: `src/grid-edit.ts`
which cells are edited in the cell, in the record's form or never and
why, read from `src/drawn-copies.ts`'s copy, the row's states and when
leaving it saves, framework-neutral; `src/use-grid-edit.ts` doing it on
AG Grid and the page, and `src/grid-cells.ts` asking it of each cell, the
open row's read from the engine and every other's from its copy, and
drawing the open row from the engine; `src/cell-editors.tsx` the
editors, native controls of the page's own writing into the engine;
and `src/pane-reach.ts` the pane's Save and fields, which the grid's save
and F2 go through ([0179](../decisions/0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md));
`src/grid-edit-api.ts` what the grid and the edit ask of each other,
`src/grid-answer.ts` what a save's answer does to the row, and
`src/grid-rows.ts` where a row is -- on the page or pinned under it -- and
the rows pinned there: the new record the detail holds, and each record
created there until the page is read again
([0180](../decisions/0180-a-new-record-is-a-row-pinned-under-the-page-and-tab-past-its-last-cell-creates-it-and-opens-the-next.md));
a lookup's cell in edit: `src/lookup-cell.ts` what each key does in its
combobox, what leaving the cell writes and what is said, framework-neutral,
and `src/lookup-editor.tsx` the combobox itself, over the open record's
session's own lookup source, drawn by AG Grid as a popup in the grid's well
([0181](../decisions/0181-a-lookup-is-edited-in-its-cell-by-a-combobox-over-the-forms-lookup-source.md)),
its search told the answers its `optionsReads` names, read from the open
record's engine as the form's select reads them (0193);
a form's records created from a CSV file, framework-neutral:
`src/lines-mapping.ts` what each of the file's columns may be given and
the map every request carries, `src/lines-flow.ts` the run's states and
what each answer does to them, `src/lines-run.ts` a store sending what
the run names, one request at a time, through the client's calls,
`src/lines-said.ts` every sentence it says, and `src/lines-file.ts` the
file of the lines not created, through the export's own writer; and the
page that draws it, `src/use-lines.ts` the run as the Records panel holds
it -- the keyboard on each step's heading, its work the grid's to the
guard (0166), the grid read again when it ends -- `src/lines-button.tsx`
Import CSV and the run's polite live region, `src/lines-region.tsx` the
region drawn in place under the panel's head, `src/lines-choose.tsx` the
native file input, `src/lines-columns.tsx` the mapping step's native
selects, `src/lines-progress.tsx` the progress bar with Stop,
`src/lines-preview.tsx` and `src/lines-grid.tsx` the preview and its
read-only AG Grid of the lines, `src/lines-outcome.tsx` what became of
each line, and `src/lines-download.tsx` both files of lines
([0185](../decisions/0185-the-host-page-creates-records-from-a-csv-file-after-the-person-maps-its-columns-and-sees-what-each-line-will-do.md));
`src/unknown-notice.tsx` an unknown write (0031). The address names the
form, layout and view, never the record (`src/layout.ts`), and an arrival
whose address names no layout opens in the one the person chose last,
kept by `src/prefs.ts`, else in Stacked, or Separate views on a phone;
`src/split.tsx` is the window splitter between the records and the record,
Side by side's across the lanes' width and Stacked's down the window's
height, none where Stacked's could not move, each share and its limits
`src/prefs.ts`'s
([0145](../decisions/0145-the-layout-is-the-persons.md)).
`src/density.ts` holds the three densities, each one's heights of a grid's
row and header, which every grid reads from its context, and which one is
drawn; `src/density-choice.tsx` is the choice at the foot of Forms, and
`src/styles/density.css` the three lengths the page's other stylesheets
read
([0209](../decisions/0209-a-person-chooses-how-close-together-the-host-page-draws-its-records.md)).
The workspace is drawn in one of two frames, which `src/page.ts` keeps for
the viewer: `src/use-records.ts` holds the Records grid's list -- its search,
filter, sort, columns, views and a run of a CSV file -- and `src/records.tsx`
places its controls as the classic page or the everyday one does, the grid at
one place of the tree in both; `src/everyday-bar.tsx` is the everyday page's
bar, `src/display.tsx` its Display, a dialog whose place and keys are
`src/use-over.ts`'s, as a column's filter panel's are, `src/page-choice.tsx`
the classic page's way to it, and `src/styles/everyday.css` its look, on a phone
`src/styles/phone.css`'s
([0238](../decisions/0238-on-a-phone-the-everyday-page-gives-the-window-to-the-list-and-its-pages-are-in-sight.md);
[0210](../decisions/0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md)),
the record's lane out of sight while `src/form-view.tsx` holds no record
([0235](../decisions/0235-the-everyday-list-has-the-windows-width-until-a-record-is-open-and-a-record-can-be-closed.md));
`src/styles/start.css` is the forms as the page, where none is open
([0234](../decisions/0234-a-person-arrives-on-the-list-they-used-last-and-with-none-on-their-forms-as-the-page.md)). `src/host.tsx`
loads the workspace, AG Grid with it, only as a person signs in
([0233](../decisions/0233-a-list-is-on-the-screen-sooner-since-nothing-waits-that-need-not-and-nothing-unseen-is-asked-for.md)).
`src/plane.test.tsx` reads every request off the wire against the server's
own `ROUTE_OPERATIONS`, fails on any other and on any it never sent; the
suites run against the real server on both engines. Its demo build, `build:demo`, is the live
demo's page: `src/main.tsx` takes the demo's wiring only in Vite's `demo`
mode, which the ordinary build drops; `src/demo.ts` asks the path the page
was served from for the demo's people and a sign-in, and
`src/persona-sign-in.tsx` offers each person as a button where the token
form would be, in the page's language and again when it is changed (0244),
then asks for the menu through a client made as the token
form makes it, at that path
([0070](../decisions/0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md)).

**`apps/live-demo`** is the live demo's own code, and has no page: the host
page's demo build is its page. It is built by tsdown, like a package, and
nothing installs it. `src/data/` generates the sample sales data from a
fixed seed, with no dependency and no clock, holds it to its invariants
and writes it as SQL for the image; `src/firm/` does the same for two
building services firms, one Swiss and one German, `firms.ts` saying what of
each is its country's; both are made by `deploy/demo/firm.sql`, each in a
schema of its own, whose
sums triggers keep ([0215](../decisions/0215-the-live-demo-has-a-building-services-firm-of-its-own-whose-sums-the-database-keeps.md),
[0222](../decisions/0222-a-german-firm-stands-beside-the-swiss-one-in-the-live-demo-of-the-same-tables-and-rules.md)); `src/personas.ts` says once what each
person's role may do on each form, which the forms' policies and the page's
sentences, one in each language, are both derived from; `src/token.ts` signs
their tokens with
WebCrypto; `src/image/` generates and publishes the forms during the
image's build, through the real administrator's plane, each with its words in
German out of `src/image/german-words.ts`, without one of which
`src/image/german.ts` stops the build
([0244](../decisions/0244-the-live-demo-is-in-german-too-its-forms-by-their-presentation-and-its-people-from-the-grants.md)). `src/language.ts` reads the
language a request to the Worker asks in, by its query and never a header.
`src/worker/` is
everything the Worker decides with -- the routes, the cookie, the
sign-in's refusals, the answers and the headers it forwards, the key, the
wait for a start and who holds one of the demo's places
([0221](../decisions/0221-the-live-demo-counts-its-places-says-when-none-is-free-and-keeps-an-idle-server-five-minutes.md))
-- tested in Node; `src/worker.ts`, its `fetch`, the `DemoServer` Durable Object
and the one `DemoPlaces` that counts the places, is the one file that imports
`cloudflare:workers`, which the package's own suite does not run:
`scripts/live-demo-gate/worker.test.mjs` runs it over the gate's stand-in
for Cloudflare's runtime with containers that fail to start and with every
place taken, and `pnpm
test:live-demo` in front of the image. The image it starts is
`deploy/demo/Dockerfile`, beside `deploy/demo/build.sh`, which loads and
publishes at build time, and `deploy/demo/start.sh`, which starts each
container; `apps/live-demo/wrangler.json` is the Worker's config, which
`scripts/live-demo.mjs` refuses to deploy unless it is exactly the demo's
(0070).

In a deployment the studio and the host page are served by one nginx
(`deploy/web/nginx.conf`) at `/studio/` and `/host/`, beside `/v1` on the
same origin
([0032](../decisions/0032-a-clean-install-is-the-composed-stack-and-ci-runs-its-guide.md)).
