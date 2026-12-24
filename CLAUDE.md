# Working in this repository

## What this is, and what it is not

Formancy Data is a **paid, source-available** module that builds on the
Apache-2.0 [formancy](https://github.com/sharkysan/formancy.ai) packages. It
lives in its own repository so that formancy's licence and its promise — a
self-hoster never hits a paywall — stay true without qualification
([0001](docs/decisions/0001-a-paid-module-in-its-own-repository.md)).

Three things follow, and each has a guard:

- **Depend on upstream, never copy it.** `@formancy/*` packages are
  dependencies at **exact** released versions; `scripts/upstream-deps.mjs`
  refuses a range, a `workspace:` link or a path
  ([0002](docs/decisions/0002-depend-on-upstream-never-copy-it.md)). A generic
  improvement the module needs goes upstream through formancy's own
  contribution rules, not into a patched copy here. The lint and format
  rules are such a dependency: `@formancy/code-style`, pinned exactly as a
  root devDependency, which `scripts/upstream-deps.mjs` reads too, and
  called with this repository's paths by `eslint.config.mjs`. A rule
  changes in formancy.ai's package, never here ([0116](docs/decisions/0116-every-typescript-and-javascript-file-is-linted-and-formatted-by-the-rules-the-four-repositories-share.md)).
- **Every package declares the source-available licence**, never Apache-2.0.
  `scripts/verify-licenses.mjs` refuses a manifest that says otherwise and a
  tarball without `LICENSE.md` and `NOTICE`. The realistic mistake is a
  manifest copied from upstream, which is how every manifest here started.
- **Never call it open source.** Not in a README, a package description, a
  commit message or a landing page. "Source-available" is the phrase, and the
  licence table in `README.md` is the explanation.

The regulatory documentation set (IEC 62304, SOUP, safety analysis) lives in
formancy.ai and describes **that** software. This repository does not claim one
yet. If it ever does, the claim is a decision record first.

## How the pieces fit

One path runs through the packages, and most changes touch one step of it.
`data-core` decides; an adapter only translates.

1. **Discover.** An adapter's `discover(scope)` reads the catalog as the
   connected account and returns a `MetadataSnapshot`, made only through
   `data-core`'s `createSnapshot`, with a gap for whatever that account could
   not see (0004, 0027). A holder of a browse role reads a page of any
   discovered table or view's rows as that account does, planned by
   `records/browse.ts` and run as a list (`routes/admin-browse.ts`; 0099),
   and follows a row's foreign keys either way, each follow a browse of the
   other end narrowed to the row's values (`records/follow.ts`; 0103).
   A person's conditions on its columns filter a browse as they filter a
   form's list and its export (`records/filter.ts`; 0104).
2. **Generate.** `generateForm` (`data-core/src/generate/`) turns a snapshot
   and a `GenerationRequest` into a formancy form, its `FormBindings` — field
   to column — and notes saying what it inferred and what it refused (0009).
3. **Govern and arrange.** A `FormPolicy` (`policy/`) says who may read,
   create and update which fields and which rows. A presentation
   (`presentation/`) is a patch over the generated base, rebased by what each
   field stands for when the base is regenerated (0030), and names the views
   a list of the form offers, each a filter and a sort a person could have
   built (`presentation/views.ts`; 0105).
4. **Publish.** The administrator plane stores a bundle — snapshot, request,
   base, presentation, bindings, policy — in the file configuration store,
   where compare-and-swap is a hard link (0013). `validateBundle` checks it on
   publish and on every read (0019). With publisher roles set, publication is
   reviewed (0065): `governance.ts` decides who may do what, `drafts.ts` keeps
   each form's drafts beside the versions, and `routes/admin-drafts.ts`
   submits, lists, reads, approves and rejects them, through the gate an
   import passes (`routes/admin-gate.ts`).
5. **Run.** The runtime plane serves a published form's records and lookups.
   `data-core/src/records/plan.ts` -- and `records/list.ts` for a page of
   records (0044) -- is where a browser's request meets the policy, the
   codecs, the tokens and the bindings and becomes a typed request to an
   adapter (0018, 0022). The adapter runs it as one guarded statement and
   never retries it (0015). A lookup statement carries the request's signal
   and stops in the database when the browser abandons the request or the
   lookup deadline passes (`routes/runtime-lookups.ts`, each adapter's
   lookups; 0061). A lookup narrowed by another field of its record is
   bound by `generate/narrowed-by.ts`; its search is narrowed by the
   answers the form holds now, read in the lookup route through
   `records/narrowing.ts`'s `answeredNarrowing`, and a save rechecks a
   pick under the value the record will hold (`records/selections.ts`),
   the policy fitted to the pair by `policy/narrowed-fit.ts` (0191).
   Its form is generated in spec 7, the lookup's select told the fields
   that narrow it by `generate/reads.ts`, whose `readsProblems` the bundle
   check asks of every stored form, base and dialog; data-client's
   `lookupSources` sends those answers with a search, and the host page's
   grid cell works them out in `lookup-editor.tsx` (0193).
   The menu, `GET /v1/forms`
   (`routes/runtime-menu.ts`), names the forms a person may read and their
   children, each bundle read alone by `menuForm` and compared by `formMenu`
   (`records/menu.ts`, `records/children.ts`), asking no database (0045).
   A person's own list views are saved and removed through
   `routes/runtime-own-views.ts`, fitted by `records/own-views.ts` and kept
   in the store's `.people`, one file per person and form (0126).
   A record and the rows of its together children are saved in one request
   (`routes/runtime-save.ts`), planned by `records/save.ts` and run by each
   adapter's `records/save.ts` as one transaction (0155). An action is run
   over the open record (`routes/runtime-actions.ts`), planned by
   `actions/plan.ts` and run by each adapter's `actions/` as one
   transaction, once per write id, never queued on the actions' pool
   (0159, 0160, 0161). A file's lines are checked, then created a page
   at a time (`routes/runtime-lines.ts`), the request read by
   `records/lines-body.ts` and its columns by `records/lines.ts`, each
   line created alone by `createOne` through the loop the chosen
   records' routes share (`routes/each-alone.ts`), and a lost answer
   read back, never sent again, from write-once's `kept`; data-client's
   `lines.ts` reads the file and cuts it into pages in the browser
   (0182, 0183). A file's lookup column of labels is looked up a page
   at a time by `routes/lines-labels.ts`'s `pageLabelled`: one
   `LookupAdapter.byLabel` statement per field, under the create's
   lookup filter and the lookup deadline, narrowed by each adapter's
   `lookups/` and decided by data-core's `lookup/labels.ts` and
   `records/lines-labels.ts` (0184). A person creates a form's records
   from a CSV file on the host page through Import CSV in the Records
   panel's head, the grid's alone and never the tree's
   (`apps/host/src/use-lines.ts`, `lines-region.tsx` and one component
   per step), the run decided by `lines-flow.ts` and sent one request
   at a time by `lines-run.ts` (0185). Who may is a role in the
   policy's `bulk.create`, which data-core's `authorizeBulk`
   (`policy/evaluate.ts`) asks before any statement and
   `policy/bulk-fit.ts` fits to the form (0183), granted in the
   studio's Policy step a box for each role given create
   (`apps/studio/src/policy-bulk-create.tsx`; 0186).
6. **Review drift.** `diffSnapshots` (`drift/`) classifies a fresh snapshot
   against what a published form's bindings and lookups rest on (0010).

The ports, each implemented by `data-postgres` and `data-sqlserver`:
`DatabaseAdapter` (ping, discover, close), `RecordAdapter` (describe, read,
list, insert, update, supersede, delete, save), `LookupAdapter` (search,
resolve, rejects, byLabel) and
`ActionAdapter` (describe, run). Each adapter package exports `connect…`,
`create…Adapter`, `create…Records`, `create…Lookups` and `create…Actions`
and owns its driver (0025); `data-server/src/drivers.ts` is the one place
the server meets them, and opens lookups and lists (on PostgreSQL) and
actions on clients of their own (0061, 0160, 0198). Inside an adapter, `discovery/` holds one
catalog concern per file, `sql/` the quoting, binding and statement building,
and `records/`, `lookups/` and `actions/` the operations.

`data-server` is Fastify. `createDataServer` registers the administrator
plane (`routes/admin*.ts`) only when given a connection registry, a store and
administrator roles, and the runtime plane (`routes/runtime.ts`) only when
given a registry and a store. Both planes audit through the one set of hooks
in `audit.ts` (0023, 0033). `main.ts` is the composition root: every setting
is read there, and a secret reference it names is resolved by
`data-identity`'s `secrets.ts`. The identity key's settings are parsed by
`identity-settings.ts`, through which `identity-keys-cli.ts`, the key set
file tool the image ships beside the server, reads them too; a key set file
is read, and read again on SIGHUP, by `data-identity`'s `identity-file.ts`
(0059). `data-identity` is the host's token verified, jose and Node alone,
which the server re-exports and another product can install without it
(0091).
`data-client` is the browser's side of the runtime plane. `data-fixtures` is test support: one business model
(`model.ts`) loaded into both engines through testcontainers, the comparator
each adapter's discovery answers to (`conformance.ts`), and the one
expectation per case both parity suites share (`parity.ts`) (0005, 0028).

Of the apps, `examples` has no server and generates in the browser from a
captured snapshot, `studio` speaks only the administrator plane, and `host`
only the runtime plane, through `data-client`. `compose.yaml` and `deploy/`
put the server image, both databases and one nginx serving both apps on the
origin of `/v1` together, as `docs/getting-started.md` walks through (0032).
Two pages are served on the internet, each by a Worker that Workers Builds
deploys from `main`: the examples page at `formancy.ai/data/examples/`, by a
Worker with no code, through `scripts/demo.mjs` (0069), and the live demo at
`formancy.ai/data/demo/`, the host page's demo build in front of a container
of each visitor's own with the server and PostgreSQL, from `apps/live-demo`
and `deploy/demo/` through `scripts/live-demo.mjs` (0070). No workflow here
holds a Cloudflare token.

Nothing fails when this map goes stale. It names files rather than counting
them, so a rename is the edit to make here. The full map, every package and
app with what it may import and what is inside it, is
[the building blocks](docs/architecture/05-building-blocks.md);
`scripts/architecture.test.mjs` fails when they leave out a workspace
package or app, and nothing checks what they say a package may import.

## Every change keeps the documentation true

A change is not done until the documents that describe it say so. Update them
in the same pull request as the code, not in a follow-up:

- **`README.md` and `docs/guide/`** when behaviour, a package or a command
  changes. The README speaks to somebody deciding whether to use the module
  and the guide's pages hold the detail
  ([0154](docs/decisions/0154-the-readme-speaks-to-a-buyer-first-and-the-detail-lives-in-the-guide.md)):
  a feature's line goes on the capabilities page, `docs/guide/capabilities.md`,
  and on the page of the app it changes, and into the README's *What you get*
  or *What it does not do yet* only where the README's reader would notice.
  The README's *Status* and `docs/guide/status.md` each describe one point
  in time and no other.
- **`CHANGELOG.md`** — a line under *Unreleased* for anything a user or
  integrator would notice: a sentence or two with its record, the reason
  attached and the detail in the record
  ([0171](docs/decisions/0171-every-releases-notes-are-a-summary-and-an-unreleased-entry-is-a-sentence-or-two.md)).
  A bump of an upstream `@formancy/*` version is always noticed.
- **Decision records** (`docs/decisions/`) — a new record for every decision
  someone could helpfully undo, in the format `docs/decisions/README.md`
  describes: next free number, the cost paragraph, the alternatives, and a
  **Verified by** line naming the test or gate that fails if it is violated.
  Add it to the index. A decision that changes an old one marks the old record
  `superseded by NNNN` or `reversed` rather than editing it away. A decision
  that depends on a formancy.ai record cites it as `formancy.ai 0003`.
- **Architecture** (`docs/architecture/`, arc42, entered from
  `docs/README.md`) — the section the change touches: building blocks for a
  new package or module, the runtime view for a new flow, cross-cutting
  concepts, quality requirements, verification, and risks and debt for
  anything accepted rather than fixed. A new decision record is linked from
  the section it changes
  ([0076](docs/decisions/0076-the-architecture-is-documented-as-arc42-and-every-change-updates-the-section-it-touches.md)).

Keep the voice of the existing documents: say what it costs and what it does
not do, and never claim more than a test shows.

## A claim in prose is backed by something that fails

Documentation drifts silently, because prose does not break. So where a document
states a fact about the repository, something fails when it stops being true,
and the document says what. Three shapes, in order of preference:

1. **Derive it.** `codecov.yml` is generated from the workspace by
   `scripts/codecov-config.mjs`.
2. **Check it.** `scripts/codecov-config.test.mjs` fails when the committed
   file is not what the generator produces; `scripts/check-cla.test.mjs` fails
   when `CLA.md` changes under a signature; `scripts/upstream-deps.test.mjs`
   fails on an inexact upstream version; `scripts/architecture.test.mjs`
   fails when a relative link in a Markdown file git holds, but a decision
   record or `CHANGELOG.md`, or the heading it points at, names nothing,
   when a path from the repository's root written in the architecture in
   backticks names nothing,
   when the building blocks leave out a workspace package and when no
   section links a decision record -- it
   never reads whether a sentence is still true; `scripts/lint.test.mjs`
   fails when a TypeScript or JavaScript file git holds is not linted, has
   a rule at warn or a recommended rule off beyond `require-await`, a
   test's seven relaxations and the install fixtures' typed rules, is in no
   program lint types it with, or resolves to another style, and when the
   format check stops naming a misformatted file of an extension git holds
   (0116). All of them run as
   `pnpm test:repo`, and CI runs that — **a guard that is not a gate is a
   comment.**
3. **Measure it.** Below.

Counts written into prose go stale. **Prefer wording without a number.** Where a
number is the point, derive it; where that is impossible, date it.

**When you write a guard, make it fail first.** Revert the thing it guards,
watch it fail, put it back. A test that has never failed has not been shown to
test anything. And derive the fact from the code or the data, never from
wording: a check that matches a phrase passes for the wrong reason the moment
the phrase appears somewhere else.

## Measure before you write a number

Numbers here are measured, not estimated. A number in this repository — a
timeout, a page size, a startup time, a benchmark — comes with how it was
measured, on what, and when.

## Database behaviour is proved against real servers

**There is no mocked driver in this repository and there is not going to be
one** ([0003](docs/decisions/0003-real-databases-in-every-test-run.md)).
Database semantics are the product: what quoting does to a reserved word, what
a catalog view hides from a restricted account, what `rowversion` is and is
not. A suite that passed without a database would be proving the mock.

- Every adapter behaviour is tested on **both** engines, through testcontainers,
  against the exact images the tests name. Passing on one does not imply the
  other, and passing on one release does not imply all historical versions.
- A test needs Docker. There is no `--skip-db` flag and no environment variable
  that turns the suites into no-ops, because a suite that can be skipped is a
  suite that is skipped.
- Pure logic — codecs, generation, drift analysis — is unit-tested in
  `data-core` where it lives, and that is the right place for it. It does not
  excuse the adapter from proving what the database does with the result.

## Secrets and identifiers

- **Nothing in a package reads configuration.** An adapter takes a connected
  driver; the composition root opens the connection, which is where a secret
  is handled, once. A connection string in a log line, an error message or a
  test fixture is a defect.
- **Identifiers come from approved metadata and are quoted by the adapter.**
  Values are bound as parameters. Neither the browser nor a form document ever
  supplies SQL or a raw identifier to execute. A function that builds SQL from
  a string an outsider can influence does not merge.
- **Fail closed.** A lookup source that cannot answer refuses the submission; a
  concurrency strategy that is not proven keeps the form read-only; a metadata
  snapshot that cannot establish completeness says so rather than reporting
  "no relationships". Upstream's
  [0022](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0022-fail-open-fail-closed.md)
  is the rule and this repository inherits it.

## The user interface is formancy.ai's concept, applied

The first UI here is `apps/examples`, the page that previews a generated form
under both renderers
([0021](docs/decisions/0021-generated-forms-preview-in-both-frameworks.md));
the second is `apps/studio`, the administrator's application over the
server's administrator plane
([0024](docs/decisions/0024-the-studio-speaks-only-the-admin-plane.md)); the
third is `apps/host`, a host application's workspace over the runtime plane:
the forms a person may read, a page of a form's records in an AG Grid
Community grid with search, and the open record's form with its child rows,
under React, Angular or both
([0029](docs/decisions/0029-a-host-renders-a-published-form-through-one-client.md),
[0047](docs/decisions/0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md)).
All three, and the landing page when it arrives, are formancy.ai's concept
applied, not a new one:

- **The same room.** The admin, the playground and the site upstream share one
  look: white sheets on a tinted ground, violet for what the person acts on and
  teal for what the server did, with the builder's panes from `workbench.css`
  recoloured only through its `--wb-*` variables and not one rule overridden
  for colour. The Studio is that admin extended with connection, discovery,
  mapping and drift panes. It wears the admin's palette, `@formancy/themes`'
  `room.css`, not a palette of its own, so the tool stays one tool in two
  places. It edits presentation
  with controls of its own over `@formancy/builder-core`'s session, not the
  builder's panes, which cannot be held to edits that keep the bindings
  (0024); so it loads no `workbench.css`, and the `--wb-*` that `room.css`
  sets recolour nothing in it.
- **Form previews on white paper, in Blueprint.** An administrator previews
  what the people filling in the form will see, not the admin. A generated form
  renders through `@formancy/react` or `@formancy/angular` with a shipped theme.
  The host page draws the published form the same way: the bench around it is
  the room, the paper is the theme's.
- **Renderers ship no CSS; themes target `data-formancy-part`.** Nothing this
  repository adds to a form carries styling. A control, if one is ever needed,
  is operable without a theme (formancy.ai 0101) and is dressed by all four
  reference themes without a component change, or the headless claim is false.
- **Keyboard first, accessible name only.** Every drag has a keyboard path
  (formancy.ai 0046). Tests find elements by role and accessible name and
  nothing else (0034), and axe runs in the suite. Where the accessibility
  tree cannot answer — an element id, an element with no role — a test reads
  the DOM, and its header says which and why rather than claiming otherwise.
- **One shell for every page of the site** (formancy.ai 0106). The
  `formancy.ai/data` page, when it exists, is a page in that shell, built in
  that repository's `apps/site`, not a second site with a second header.
- **A number on a page is derived.** Supported databases, field types, decision
  records: counted at build time, never typed.

What holds this section, brought with the first UI from upstream's guards for
the same promises:

- **The size budget**, `scripts/source-size.test.mjs` in `pnpm test:repo`:
  no source file past the 600 lines below, stylesheets included.
- **The starter-demo test**, `apps/examples/src/examples.test.ts`: every
  document the page shows is one the released spec accepts, places every field
  in the layout both previews draw, and has what the page says it shows.
- **The studio's journey and presentation tests**,
  `apps/studio/src/journey.test.tsx` and `presentation.test.tsx`, against the
  real server behind a fake `fetch`: every request the studio makes is one of
  the administrator plane's routes; axe and a name on every control at every
  step; and nothing the presentation step offers can remove, rename or retype
  a bound field, while what it produces publishes.
- **The server's own check of a published form**, in
  `packages/data-server/src/bundle.test.ts` and `routes/admin.test.ts`: a
  bundle is published only when its generated base and bindings are exactly
  what the generator produces from the request it carries, and the form is
  that base with presentation alone applied, so a client other than the
  studio cannot publish a binding change as a layout edit
  ([0030](docs/decisions/0030-presentation-is-a-patch-over-the-generated-base.md)).
- **The host page's suites**, `apps/host/src/*.test.tsx`, against the real
  server on both engines behind a fake `fetch`: every request is one of the
  runtime plane's routes and carries the token in its header only
  (`plane.test.tsx`); axe and a name on every control in every state a person
  reaches (`page.test.tsx`); and what a save says when the server has not
  answered yet — typing kept, a second press that sends nothing, every
  answer heard (`in-flight.test.tsx`).
- **The browser gates**, `apps/examples/scripts/browser-test.mjs`,
  `apps/studio/scripts/browser-test.mjs` and
  `apps/host/scripts/browser-test.mjs`, run as `pnpm test:browser` in a CI
  leg per browser, for what jsdom cannot see: in Chromium, Firefox and
  WebKit, every check in every one, no sideways scroll and
  nothing past either edge down to 320 pixels, the first Tab on the skip link
  and the next into the content, and axe's colour-contrast and target-size
  rules — for the examples clean and after a failed submit, for the studio and
  the host page at every step of the journey against the real server on their
  own origin, where each also fails when any rule of its stylesheet selects an
  element on the paper. The host's gate also fails when Enter on the skip link
  leaves the keyboard anywhere but on `<main>`. Where the browsers differ, the
  difference is a named fact in `scripts/browsers.mjs`'s `FACTS`, held by a
  check with one name in every browser, and the report fails a run in which
  one browser made a check another did not
  ([0058](docs/decisions/0058-the-browser-gates-run-in-chromium-firefox-and-webkit-and-each-fact-the-browsers-disagree-on-is-named-and-held.md)).
- **The palette guard**, `scripts/palette.test.mjs` in `pnpm test:repo`:
  every app that draws with the admin's palette imports `@formancy/themes`'
  `room.css` before its own stylesheet, and no stylesheet here declares one
  of its variables again
  ([0096](docs/decisions/0096-the-apps-wear-formancys-room-css-rather-than-a-copy-of-admin-css.md)).
- **The README's screenshots**, the hero's and one under each step of *How
  it works* in `README.md`, and each app's on its page of the guide,
  `scripts/pictures/readme.test.mjs` in
  `pnpm test:repo` and each app's `pictures.mjs --check` in
  `pnpm test:pictures`, in Chromium, in a CI job of its own: every screenshot is whole elements of a state the page
  reaches, and a caption quotes only text those elements hold
  ([0038](docs/decisions/0038-readme-pictures-are-taken-by-a-script-and-held-to-the-text-they-show.md)).
- **The README's sketch of the architecture**, `docs/images/architecture.svg`,
  drawn by hand, and `scripts/architecture-sketch.test.mjs` in
  `pnpm test:repo`: every package or app it names is the workspace's, every
  published package is drawn, its `<desc>` and the README's alt name what it
  draws, it loads nothing, and its colours are `room.css`'s
  ([0172](docs/decisions/0172-the-readme-is-a-short-pitch-page-and-how-it-works-opens-with-a-sketch-drawn-by-hand.md)).

What nothing holds yet, said: that the examples' `app.css` never reaches
into a preview's paper is held by review; what a README screenshot looks
like, and whether the sketch's arrows say what the code does, which review
alone holds; and the one-shell bullet has nothing to hold until the
`formancy.ai/data` page exists.

## Branch names

Name a branch after what it changes, with a prefix for the kind of change:
`feat/postgres-discovery`, `fix/sqlserver-rowversion-codec`, `docs/licence-draft`.
Not a generated name: the branch is what a reviewer sees first.

## Branch from `main`, and target `main`

No stacked pull requests. Branch from `main`, target `main`, and where a branch
replaces another say "supersedes #N" in the description rather than stacking.

A branch begun before 0116's format takes `main` in through
`scripts/prettier-merge.mjs`, as `CONTRIBUTING.md` shows. A pull request that
brings a commit `.git-blame-ignore-revs` names -- a format, or a Prettier
release's reformat -- merges with a merge commit, never a squash or a
rebase, which would leave the file naming nothing on `main`.

**A merged branch is deleted by the merge.** GitHub deletes the head branch
when the pull request merges, a repository setting that nothing here can
check ([0036](docs/decisions/0036-a-merged-branch-is-deleted-by-the-merge.md)).
Never delete a remote branch by hand. Remove the local branch and its
worktree once `gh pr view N --json state` says `MERGED`, and not before.

**Commit as `Daniel Bacher <dbacher@gmail.com>`**, never
`daniel.bacher@ergon.ch`. The CLA record names that address, and the check
reads commit authors.

**No tool attribution.** No "Generated with Claude Code" line or session link
in pull request descriptions, and no `Co-Authored-By: Claude` or
`Claude-Session` trailers in commits. The author is the person above.

## Tests, and what the bar actually is

**Coverage is reported, not gated.** There is no threshold in
`vitest.coverage.ts` and none is wanted. The bar is this:

- **New behaviour arrives with a test that fails without it.** Test-first, and
  the failure observed.
- **Every case says which failure it prevents**, in a comment, in the same
  voice as the code. "tests the happy path" is not that; "a ping that answered
  from the driver's configuration would pass against a server that is not
  there" is.
- **A code path no test reaches is a claim nobody checked.** If it is hard to
  reach, that is usually the design saying something.
- Run `pnpm exec turbo run test:coverage --filter=@formancy/<package>` for
  each package you changed and read the report. A file whose number dropped
  is the question, not the failure.

### When the test is wrong and the code is right

It happens. When a test disagrees with the code, work out which is wrong before
changing either. Match the whole property, not the shape it usually has.

## The code reads as though a senior wrote both halves

The standard is not "it works". It is that a senior back-end engineer who knows
PostgreSQL and SQL Server recognises the shape immediately and finds nothing to
explain away.

**Ports and adapters.** `data-core` describes intent; an adapter translates it
into one database's operations. A use-case takes an adapter, not a connection.
A port exists because there are two implementations and a conformance suite
that proves they agree; **no interface with one implementation**, no layer that
only forwards, no abstract base class for two concrete cases.

**Database neutrality must not silently erase precision, time semantics or
relationship behaviour.** A capability is explicit — editable, read-only,
unsupported — and visible before publication. The place where the two engines
genuinely differ is written down in the adapter, with the difference named, not
smoothed over in the core.

**Duplication is cheaper than the wrong abstraction, and both are cheaper than
a silent divergence.** Two adapters implementing one operation by hand is
deliberate. Two implementations of the *same decision* — how a composite key is
encoded, what a stale version means — is the thing the core exists to prevent.
The question is never "is this repeated" but **"if these two ever disagree,
would anybody find out?"**

### Size is a signal

**600 lines** for a source file, tests excluded; `scripts/source-size.test.mjs`
fails past it. Split by **the reason to change**, never by line count. The
seams that will work here: one catalog concern per file in an adapter, one
operation family per file in the core. The same applies below the file, held
by review: a function past about 60 lines, a `switch` growing a case per
feature, a class whose name needs "and" to describe it.

## Running one thing

Packages import each other through `dist/`: every `exports` map points there
and nothing aliases a workspace package to its source. A change in
`data-core` is invisible to an adapter's tests until `data-core` is built
again, so either run `pnpm build` or let turbo build the dependencies first:

```bash
pnpm exec turbo run test --filter=@formancy/data-postgres                  # dependencies built, then that suite
FORMANCY_IMAGES=postgres:16-alpine pnpm exec turbo run test --filter=@formancy/data-postgres # the same on another image of the matrix (0067)
pnpm --filter @formancy/data-postgres test                                 # that suite, against dist/ as it stands
pnpm --filter @formancy/data-core exec vitest run src/lookup/token.test.ts # one file
pnpm --filter @formancy/data-core exec vitest run -t "a test's name"       # one case
```

Run `pnpm format` before committing, and `pnpm lint` after `pnpm build`,
since the type-aware rules read the built declarations: `verify` fails a
TypeScript or JavaScript file that Prettier would write otherwise or that
breaks a lint rule (0116). A finding is fixed, not disabled; a disable
comment is for a finding that is deliberate, and says why after `--`.

In the packages, a file that starts containers is named
`*.integration.test.ts`. `data-client` and `apps/host` start both databases
once per run in a vitest `globalSetup` instead, so every file there needs
Docker. `data-core`, `data-identity`, `apps/examples` and `apps/studio` need
none. `pnpm test:repo` needs `pnpm build` first too: `scripts/mint-token.test.mjs` runs
the built server's code. `pnpm test:browser` measures in Chromium alone
unless `FORMANCY_BROWSERS` names more (`firefox`, `chromium,webkit`, `all`);
CI runs every browser. The dev servers and the snapshot captures are on
the guide's pages for each app, `docs/guide/studio.md`,
`docs/guide/host.md` and `docs/guide/examples.md`.

## Checks before pushing

The gates are `.github/workflows/gates.yml`, which `ci.yml` calls on every
pull request and `release.yml` calls before it publishes, so a release passes
exactly what CI does. It runs `pnpm build`, `pnpm typecheck`, `pnpm lint`,
`pnpm format:check`, `pnpm check:pkg`, `node scripts/verify-licenses.mjs`
and `pnpm test:repo` in one job; each package's `test:coverage` in a job of
its own, the host's in two, each a shard of its files (0164), on its own
runner, because nine suites sharing one runner timed
out a test that takes two seconds alone
(`scripts/ci-test-jobs.test.mjs` fails when that list and the workspace
disagree); in jobs of their own `pnpm test:e2e:install`, `pnpm test:browser`
once per browser, `pnpm test:pictures` and the server image; and `pnpm test:getting-started` in the
`getting-started` job, run once with the runner's Compose and once with the
oldest release `docs/getting-started.md` names; and `pnpm test:cloudflare` in
the `cloudflare` job, likewise with both Compose releases, which needs Docker
and the server's `pnpm build`, and holds `deploy/cloudflare/` to
`docs/deploy/cloudflare.md` offline
([0037](docs/decisions/0037-cloudflare-is-the-edge-not-the-runtime.md));
`pnpm test:live-demo` in the `live-demo` job, which walks the live demo's
Worker and image on the runner
([0070](docs/decisions/0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md));
and in the `test-images` job `data-fixtures`' and both adapters' suites
again, on every image of the matrix but the default
([0067](docs/decisions/0067-the-adapter-suites-run-on-every-image-of-a-per-engine-matrix.md)). The
last job, `report`,
builds the release report from what every other job found
([0035](docs/decisions/0035-a-release-report-is-derived-from-the-run-that-gated-it.md))
and fails the run when a job ended other than success or left no results, a
test or a file was skipped or failed, a shared case passed through one
adapter only, an engine's default image never answered, or two builds of one
package differ; `scripts/release-report/workflows.test.mjs` holds the three
workflows to that shape, `verify`'s lint and format check after the
typecheck and before the guards among it. Locally `pnpm test:coverage`
still runs every package's suite. Run the ones for what you changed.

Two things `pnpm test:repo` fails on until you do them. After a dependency
or an image changes, `node scripts/release-report/readme.mjs --write`, so the
*What it is tested on* blocks -- `docs/guide/tested-on.md`'s table and the
adapters' lines -- say what is installed. A new decision
record needs its entry in `docs/release/limitations.json` -- the costs a user,
integrator or operator meets, or why it has none -- and an edited one, a
Status line naming a later record included, a re-read and
`node scripts/release-report/limitations.mjs --stamp NNNN`. And a test that
asserts a shared case declares it with `covers()`, or the report fails the
run with that case missing on that engine. [`docs/release/`](docs/release/README.md)
says how, and how to build a report on one machine.

`test:getting-started` runs `docs/getting-started.md` as written -- its own
`docker compose` commands, from the checkout, with Node and Docker and
nothing installed -- then the journey the guide describes over HTTP on both
engines, and fails if a secret or a token reaches a log
([0032](docs/decisions/0032-a-clean-install-is-the-composed-stack-and-ci-runs-its-guide.md)).
It builds both images and starts both databases in a compose project of its
own, which it removes, volumes included, however it ends. A change to
`compose.yaml`, `deploy/`, the guide or a control the guide names is a change
it checks; `scripts/getting-started/steps.test.mjs`, in `test:repo`, holds the
guide's generated tables, its control names and its Compose pin without
Docker, and each app's `guide.test.tsx` holds the controls.

`test:coverage` needs Docker and starts both databases. The first run pulls the
SQL Server image, which is about a gigabyte and a half.

`test:browser` builds the apps and measures them in the browsers
`FORMANCY_BROWSERS` names, Chromium alone when it is unset, which Playwright
downloads once per machine, with Firefox's and WebKit's system libraries
through sudo:
`pnpm --filter @formancy/data-examples exec playwright install --with-deps chromium firefox webkit`.
WebKit runs on Linux only. `test:pictures` checks the README's and the
guide's pictures in Chromium.

`test:e2e:install` is the only gate that looks at the packages from outside. It
packs them, installs the tarballs into a plain npm project, type-checks it with
`skipLibCheck` **off** and runs it under Node — because every other gate
resolves a package through a symlink to its source, so an `exports` map that is
wrong for a consumer can be right for the whole suite. It needs `pnpm build`
first.

## Conventions that live upstream

Do not restate these here; go and read them in formancy.ai.

- **Layering: what may import what**, and why `data-core` has no `@types/node`
  — [0008](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0008-layered-packages.md).
- **A name and never an address** for anything a document names — option
  sources, checks — [0077](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0077-options-may-come-from-a-named-source.md).
  A lookup here is a named source the deployment resolves, and the database
  module is the resolver.
- **TypeScript is pinned to `~6.0.3`** for the reason the workspace catalog
  gives.
- **Releasing, provenance and signing** — [`RELEASING.md`](RELEASING.md).
- **Reporting a vulnerability** — [`SECURITY.md`](SECURITY.md).
