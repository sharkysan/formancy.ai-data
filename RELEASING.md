# Releasing

Releases are cut by [`.github/workflows/release.yml`](.github/workflows/release.yml)
and nowhere else. A release built on a laptop cannot carry provenance — the
attestation is a statement *by GitHub* about which workflow, at which commit,
produced a tarball, and only the workflow can make it.

## Cutting one

```bash
# 1. Bump every package to the new version (one number across all of them)
node scripts/bump.mjs 0.1.0

# 2. Write the version's section of CHANGELOG.md as a summary, as 0.4.0's is
#    (0171): what the release is, how to get it, what upgrading from the
#    release before asks of an operator or an integrator, what is new, and
#    what is knowingly missing, each line with its record. Below it, move
#    every entry under "## Unreleased", unchanged, under a heading no
#    release announces -- "## Development between 0.4.0 and 0.5.0" -- and
#    start Unreleased again, empty. The release report names the upstream
#    @formancy/* versions the release was tested with; the changelog need not.
#    The section becomes the release's notes, which GitHub caps at 125,000
#    characters; scripts/release-notes.test.mjs, in `pnpm test:repo`, fails
#    a section that would not fit (0064), and an entry under Unreleased past
#    500 characters, a sentence or two and its record's link (0171).

# 2b. Whether docs/performance.md still describes what ships (0034). If this
#     names a difference, either stop everything else on the machine -- the
#     demo, other containers -- run `pnpm performance`, and commit
#     docs/performance/results.json and the page it rendered; or say in the
#     version's section that the figures were measured on an earlier
#     product, naming the version they were measured on. Nothing refuses a
#     release for it (0084); this step and that sentence are all there is
node scripts/performance-stale.mjs

# 3. Verify locally — the workflow runs these again, but finding out here is cheaper
pnpm build && pnpm typecheck && pnpm test:coverage && pnpm check:pkg && pnpm test:repo
pnpm lint && pnpm format:check
node scripts/verify-licenses.mjs
pnpm test:getting-started   # docs/getting-started.md as written; needs Docker, not the build
pnpm test:cloudflare        # docs/deploy/cloudflare.md's overlay, offline; needs Docker and the server's build
pnpm test:live-demo         # the live demo's image behind its Worker's own code, and a visitor's journey; needs Docker and the build

# 4. Get the release commit onto main, through a pull request like any other.

# 5. Rehearse on it, then read the run's report and the body in its summary.
gh workflow run release.yml --ref main

# 6. Have npm trust the workflow with every package, on the day of the tag:
#    "npm's trust" below. npm drops a trust no release has used within two
#    days. Without it the release goes out with the token, and says so.

# 7. Tag that commit and push the tag, and nothing else.
git tag -a v0.1.0 -m "Formancy Data 0.1.0"
git push origin v0.1.0
```

Pushing the tag is what starts the release. Everything after that is the
workflow's job.

## What the workflow does

In this order
([0035](docs/decisions/0035-a-release-report-is-derived-from-the-run-that-gated-it.md)),
so that every check on what would be published runs before anything that
cannot be taken back:

1. **`tag`: decides once whether this run publishes** — only on the push of a
   `v*` tag — and refuses a tag that disagrees with the manifests. A tag
   saying `v0.2.0` on a tree saying `0.1.0` would publish the wrong version
   under the right name, which cannot be fixed afterwards.
2. **`npm-token`: the token must work, beside the gates.** Set, accepted by
   `npm whoami`, and a warning when the account wants a one-time password on
   writes. A missing or refused token is red while the gates are still
   running, not after them. **`npm-identity`, beside it: whether npm takes the
   workflow's own identity** for each published package, in the token's place
   ([0230](docs/decisions/0230-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md)).
   A package it refuses is named in a warning, with npm's answer, and is
   published with the token.
3. **`gates`: the gates CI runs, from
   [`gates.yml`](.github/workflows/gates.yml)** — build, types, packaging,
   licences and the repository guards; each package's suite on a runner of
   its own, against both databases; the browser gates; the install gate,
   which packs, installs and runs the tarballs and keeps them; the server
   image; the live demo's image behind its Worker's own code
   ([0070](docs/decisions/0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md)),
   which a release does not deploy; and [`docs/getting-started.md`](docs/getting-started.md) as written,
   from a clean checkout, once with the runner's Compose and once with the
   oldest the guide names
   ([0032](docs/decisions/0032-a-clean-install-is-the-composed-stack-and-ci-runs-its-guide.md)).
   Unlike CI, a release restores no Actions cache: a tag's run may restore
   one a main-branch run saved, and every job installs from the registry
   against the lockfile instead. Its last job builds [the release report](docs/release/README.md) of this
   run, and the release body — the version's changelog section and the
   report's summary — and fails when the body has no section or is longer
   than the 125,000 characters GitHub accepts.
4. **`check`, `sbom` and `check-sbom`, one after the other, each a job that
   holds `contents: read` and no secret**
   ([0211](docs/decisions/0211-the-sbom-is-judged-in-another-job-than-the-one-that-makes-it.md)).
   `check` refuses a report with any problem, a partial or local one, or one of
   another commit, run, release or version; tarballs that are not, byte for
   byte, the install gate's, one per published package, each at the release's
   version; a tarball without `LICENSE.md` and `NOTICE` or with the wrong
   licence field; and a missing or overlong body. Then it pins what it checked,
   the sha256 of every file of the report and of every tarball, as its output.

   Only then does `sbom` generate a CycloneDX SBOM of those tarballs, installed
   by npm into a project of their own as a consumer installs them, with no
   lifecycle script and no peer. cdxgen's own dependencies are not locked, so
   it has that job to itself, and nothing else runs there.

   `check-sbom` first refuses a report or a tarball that is not what `check`
   pinned. It has npm write a lockfile of the same tarballs, and refuses an SBOM
   that names anything that install does not hold or leaves out anything it
   holds but a package of types alone, or that leaves out either driver, a
   published package at its version or an upstream package their install
   brings, or gives a published package -- or mssql, tedious -- a runtime
   dependency at a version neither the suites ran nor the install gate's clean
   install resolved, read from the SBOM's dependency graph
   ([0092](docs/decisions/0092-the-sbom-describes-what-a-consumer-installs-and-is-held-to-that-install.md)).
   Then it pins the SBOM.

   None of the three is a job that can write nothing: every job of a run can
   write to the run's artefacts. The pins are what tie what is published to
   what was checked. None asks whether the published performance figures were
   measured on this product: step 2b asks that, and nothing refuses a release
   for the answer
   ([0084](docs/decisions/0084-a-release-does-not-wait-for-the-performance-figures-to-be-measured-again.md));
   `scripts/performance-stale.test.mjs` fails when a workflow runs the check.
5. **What cannot be taken back, only on a tag, in four jobs one after the
   other**, each with the permission it needs and no other
   ([0230](docs/decisions/0230-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md)).
   Each first refuses any file it downloaded that `check` or `check-sbom` did
   not pin or pinned otherwise, and a report that is not this run's, green and
   whole -- each artefact in a directory of its own, since over the checkout
   one could replace the script that judges it or what the image is built
   from. No step in them carries a condition of its own: the job is the
   boundary.
   1. **`sign`** signs the SBOM and the report with cosign, keylessly, and pins
      the signatures. npm does not take its identity.
   2. **`image`** builds, pushes and signs the server image and attaches the
      SBOM to it. npm does not take its identity either.
   3. **`publish`** publishes the tarballs `check` passed to npm with
      provenance, in dependency order. It runs GitHub's own actions and one
      script, and nothing else.
   4. **`github-release`** creates the GitHub release with the SBOM, the report
      and the signatures `sign` pinned attached. It is the one job that may
      write to the repository, and has no identity.

`--access public` is about the registry's visibility of a scoped package;
`LICENSE.md` is what says what may be done with it.

The server image is built by this workflow at the tagged commit, pushed to
`ghcr.io/<owner>/formancy-data-server:<tag>` with build provenance, signed with
cosign **by digest**, and carries the SBOM as an attestation. There is no
`latest` tag. The gates build the same image on every pull request and prove it
starts, refuses when unconfigured, runs unprivileged, can write its store's
directory, and reads `FORMANCY_DATA_RATE_LIMIT`: a limit of 2 answers the
third request 429, and a value that is not a whole number stops it. The
report labels that one as the gate's image, never as the published one.

The composed stack's web image -- nginx with the studio and the host page,
`formancy/data-web:compose` -- is never released. Compose builds it from the
checkout on the operator's machine, and no workflow pushes it: the studio is
private ([0024](docs/decisions/0024-the-studio-speaks-only-the-admin-plane.md))
and the host page an example. That is held by review; nothing fails if a
workflow did push it. The server image compose builds is tagged
`formancy/data-server:compose`, never the released name.

## Rehearsing

`gh workflow run release.yml --ref <branch>`, or **Run workflow** on the
Actions page, runs `tag`, `gates`, `check`, `sbom` and `check-sbom` on that
branch: every gate, the
report, the release body, the SBOM and every check on the tarballs, exactly as
a tag would. It skips `npm-token`, `npm-identity` and the four jobs after
`check-sbom`, so it needs no secret and cannot publish, sign or push; its jobs hold `contents: read` and nothing
else. Its report and body name the release `dry-run`, and its body uses the
version's changelog section when there is one and `Unreleased` otherwise, so
a rehearsal on the release commit renders the body that will be released.

Agents ask before dispatching it, and never tag or publish.

## If `check-sbom` refuses the SBOM

Where it says the SBOM and the install differ in the version of a package
neither this repository nor formancy publishes, a release of that package came
between the two times npm was asked. Run the `sbom` job again, which runs
`check-sbom` after it; `check-sbom` by itself would judge the same SBOM again.
Nothing is signed or published until `sign` runs.

## If a step after npm fails

Only the GitHub release comes after npm. Run the failed `github-release` job
again, and nothing before it is.

If `publish` itself stopped after some of the packages, wait until
`npm view <name>@<version> dist.integrity` answers for each one it published,
which can take minutes, then run the failed `publish` job again: `publish.mjs`
skips every version npm already holds with the same bytes and refuses one npm
holds with other bytes. Signatures are logged in Rekor before npm is reached,
and those entries stay even when a release never happens.

| Job and step | What cannot be taken back | Can fail on | Already done when it fails |
|---|---|---|---|
| `sign`: `sign-sbom`, `sign-report` | Rekor log entries | Sigstore | nothing published |
| `image`: `image`, `sign-image`, `attest-sbom` | an image tag in GHCR (deletable) and Rekor entries | the registry; a moved base tag breaking a build the container gate passed earlier in the run; Sigstore | signatures only |
| `publish`: `npm-publish` | each version number on npm, forever | the registry; any one of the packages | signatures and the image |
| `github-release` | nothing: a release can be edited or deleted | the GitHub API | npm and the image |

Until 0.9.0 the four were one job, `publish`. No release had run them as four
by 27 December 2026: a test holds their shape
(`scripts/release-report/workflows.test.mjs`), and the next tag is the first
time they run.

## The demo on formancy.ai

The Worker `formancy-data-examples` is created once, in Cloudflare's
dashboard or by a first `pnpm demo:deploy`, by the steps in
[REPO-METADATA.md](.github/REPO-METADATA.md#creating-the-worker); until
then https://formancy.ai/data/examples/ is formancy.ai's 404. From then
on Cloudflare deploys the examples page there on every push to `main`,
through Workers Builds
([0069](docs/decisions/0069-the-examples-page-is-served-at-formancy-ai-data-examples.md)).
The Worker builds with `pnpm build` and deploys with
`node scripts/demo.mjs`, the two halves of `pnpm demo:deploy`, with the
settings in
[REPO-METADATA.md](.github/REPO-METADATA.md#the-demos-worker-on-cloudflare).
So the demo is main's page, not the latest release's, and a release needs
nothing more for it. GitHub's workflows hold no Cloudflare token and never
deploy.

`node scripts/demo.mjs` refuses:
- a checkout with changes;
- a Worker config in `apps/examples/wrangler.json` that is not the demo's,
  another Worker's name included;
- an examples Vite config that names what it bundles without a hash;
- a built page that asks formancy.ai for a file other than by a path
  relative to it, holds a file in `assets/` copied from the public
  directory, whose name has not a hash's shape or that the page never
  loads -- an earlier build's, which turbo leaves when it replays a cached
  build over `dist/` -- does not fit the
  Content-Security-Policy of `scripts/demo-headers.mjs`, or carries no
  `THIRD-PARTY-NOTICES.txt`.

Then it stages the build under `data/examples/` with the `_headers` file
beside it, and deploys with the pinned Wrangler, with the commit in the
deployment's message. A failed build leaves the last deployment serving.
Its log is on the Worker's page in Cloudflare's dashboard, and nothing in
this repository reads it. After a deploy, open the address, press Validate
in a preview, and see both renderers refuse the empty required fields; and
`curl -sI https://formancy.ai/data/examples/THIRD-PARTY-NOTICES.txt`
should say `Content-Type: text/plain; charset=utf-8`, as it did when read
by hand on 2026-10-16. Nothing here reads it, so this is the check after
every deploy.

The browser's console shows one error on every load of the address:
"Executing inline script violates the following Content Security Policy
directive 'script-src 'self''". That is expected. It is the script
Cloudflare's bot detection puts into the page as it serves it, which the
page's policy refuses, as 0069 records; the built page has no inline
script, and nothing on it needs that one. Any other error is not
expected.

By hand, from a clean checkout of `main`, with a Cloudflare login that can
edit Workers on formancy.ai's zone:

```bash
npx --yes wrangler@4.146.0 login     # once per machine
pnpm demo:deploy
```

The deploy refuses changes, not another branch: run from a branch, it would
serve that branch's page until the next push to `main`.

`node scripts/demo.mjs --dry-run`, after `pnpm build`, does everything but
the upload and the refusal of uncommitted changes, with no login: it
checks a working tree as it stands.

## The live demo on formancy.ai

The Worker `formancy-data-demo` is created once, in Cloudflare's dashboard
or by a first `pnpm live-demo:deploy`, by the steps in
[REPO-METADATA.md](.github/REPO-METADATA.md#creating-the-live-demos-worker),
on an account with the Workers Paid plan; until then
https://formancy.ai/data/demo/ is formancy.ai's 404. From then on
Cloudflare deploys the live demo there on every push to `main`, through
Workers Builds
([0070](docs/decisions/0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md)): the host page's demo build as static assets, the
Worker, and the image of `deploy/demo/Dockerfile` that each visitor's
container runs. The Worker builds with `pnpm build` and deploys with
`node scripts/live-demo.mjs`, the two halves of `pnpm live-demo:deploy`.
So the live demo is main's server and page, not the latest release's, and
a release needs nothing more for it. GitHub's workflows hold no Cloudflare
token and never deploy.

`node scripts/live-demo.mjs` refuses:
- a checkout with changes;
- a Worker config in `apps/live-demo/wrangler.json` that is not the live
  demo's: another Worker's name; a route but `formancy.ai/data/demo` and
  `formancy.ai/data/demo/*` on formancy.ai's zone, or a Custom Domain;
  workers.dev or version addresses; a variable, secret or binding of any
  kind beyond its one Durable Object; an assets binding, or the Worker run
  before the files for anything but the session and the runtime plane;
  more than one container, another image, build context, instance type or
  cap, or anything else on it -- SSH, authorized keys, constraints, image
  variables; another Durable Object binding or export; observability on;
- Docker not answering, since Wrangler builds the image;
- a host page demo build that fails the examples' checks -- a file asked
  for other than by a path relative to the page, a file in `assets/` with
  no hash or that the page never loads, no `THIRD-PARTY-NOTICES.txt` --
  or does not fit the Content-Security-Policy of
  `scripts/live-demo-headers.mjs`, which is the examples page's, with
  nothing added
  ([0258](docs/decisions/0258-the-host-page-and-the-live-demo-keep-style-src-self-because-ag-grid-loads-static-css.md)).

Then it stages the build under `data/demo/` with the `_headers` file beside
it, and deploys with the pinned Wrangler and `--containers-rollout=immediate`,
with the commit in the deployment's message. Wrangler builds the image,
pushes it when it changed, and then replaces every running container with
the new image at once: every visitor's changes are gone, as they are when
their server sleeps. Cloudflare's deploy guide says `wrangler deploy`
uploads and activates the Worker before it processes the containers, and
not as one transaction: an image that fails after the Worker is live leaves
the new Worker beside the old image. The build's log is on the Worker's
page in Cloudflare's dashboard, and nothing in this repository reads it.

By hand, from a clean checkout of `main`, with Docker running and a
Cloudflare login that can edit Workers and Containers on formancy.ai's
account and zone:

```bash
npx --yes wrangler@4.146.0 login     # once per machine
pnpm live-demo:deploy
```

`node scripts/live-demo.mjs --dry-run`, after `pnpm build`, does everything
but the upload and the refusal of uncommitted changes. Wrangler 4.146.0
builds the image in a dry run too and pushes nothing, and asks for no login
for one, as its published code reads; that was read, not run, on
2026-10-16.

A start that fails says why in the Worker's live log -- the step that
failed and what Cloudflare said, or how the wait for its server ended --
and a start that answers how long it took and how often Cloudflare had no
instance for it (0087), which nothing keeps; watch it while a sign-in is
made, after the Wrangler login
([0086](docs/decisions/0086-a-failed-start-of-the-live-demo-says-why-in-the-workers-live-log.md)):

```bash
npx --yes wrangler@4.146.0 tail formancy-data-demo
```

What nothing here can measure, read by hand once after the first deploy,
and the result recorded in 0070, as 0069's were:

1. Open https://formancy.ai/data/demo/, sign in as each person, page through
   the orders, open one with its lines and deliveries, and create, change
   and delete an order. How long the first sign-in took is the start on
   Cloudflare, which was measured only locally.
2. `curl -sI` the page, a file under `assets/`, `THIRD-PARTY-NOTICES.txt`, a
   file that is not there and `https://formancy.ai/data/demo`: the page and
   its files with the live policy, the notices as
   `text/plain; charset=utf-8`, the missing file the Worker's 404 with its
   own headers, and the path without its slash a 307 to it.
3. What `max_instances` answers: eleven sign-ins with no cookie, one after
   another within five minutes, each starting a server of its own --
   `curl -s -X POST https://formancy.ai/data/demo/session -H 'Origin: https://formancy.ai' -H 'Content-Type: application/json' -H 'Sec-Fetch-Site: same-origin' -d '{"persona":"vera"}' -o /dev/null -w '%{http_code} %{time_total}\n'`
   (a sign-in without `Sec-Fetch-Site` is refused, 0260)
   -- and what the eleventh answered, and how long it took. Between them
   `curl -s https://formancy.ai/data/demo/session` says how many places are
   `free` by the demo's own count (0221): one fewer with each, and never null.
4. How long a server outlives its visitor, one request a trial: every
   request reaches the visitor's Durable Object, makes it active again and
   starts the countdown again, so a server asked once a minute never
   stops. Sign in with no cookie -- a new private window, or step 3's
   `curl` with `-c` to keep the cookie -- send nothing for N minutes, then
   ask for the forms once with that cookie and token: 200 means the server
   outlived N minutes, and the 503 that says no server is running that it
   did not. Start at the Worker's IDLE_MINUTES and try N + 1, N + 2 and
   N + 3, each with a sign-in of its own, until the answer is the 503.
5. `npx --yes wrangler@4.146.0 containers list` and
   `npx --yes wrangler@4.146.0 containers images list`: the application and
   the images pushed. Every deploy that changes the image pushes one, and
   an account holds 50 GB of them; delete old ones now and then with
   `npx --yes wrangler@4.146.0 containers images delete`.

The browser's console is expected to show one error on every load, as the
examples page's does: the bot-detection script Cloudflare puts into the
page, which the policy refuses (0069). Any other error is not expected.

## Provenance

`npm publish --provenance` under `id-token: write` makes npm record a
[sigstore](https://www.sigstore.dev/) attestation binding each tarball to the
workflow run, the commit and the repository that built it. Anyone can check it:

```bash
npm audit signatures
```

**Requirements**: the repository is public, every manifest carries a
`repository` field matching it, and publishing happens from GitHub Actions.

## npm's trust

`npm publish` offers npm the `publish` job's GitHub identity before it reads the
token. Where npm has been told that a package trusts a run of `release.yml`, in
this repository, in the `npm` environment, npm takes it for a short-lived
credential of that one package
([npm's documentation](https://docs.npmjs.com/trusted-publishers),
[0230](docs/decisions/0230-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md)).
Renaming any of the three makes the release a stranger to npm. Where npm
refuses, the package is published with the token.

**Set it on the day of the tag.** npm drops a trust whose first publish has not
succeeded within two days; one a release has used stays. It takes an owner's npm
login with two-factor authentication, npm 11.15 or later, and a terminal: npm
prints a link for the second factor, for each package, and waits.

```bash
npm login
for name in data-client data-core data-identity data-postgres data-server data-sqlserver; do
  npm trust github "@formancy/${name}" --file release.yml --repo sharkysan/formancy.ai-data --env npm --allow-publish
  npm trust list "@formancy/${name}"
done
```

npm checks none of it when it is set. The first to ask is `npm-identity`, on the
tag, and it cannot see whether npm lets the workflow publish or only stage a
release for a person to approve: `--allow-publish` is what allows it. A trust
that expired, or names the wrong thing, is not changed but replaced:
`npm trust revoke "@formancy/<name>" --id <the id npm trust list gives>`, then the
command above.

**After a release, read who npm says published it**, for each of the packages:
`npm view @formancy/data-core@<version> _npmUser`. For 0.9.0 that is a person's
account, by the token; for a release npm took from the workflow it is
`GitHub Actions`. Once it is that for every package, the token goes, by a pull
request that takes out the `npm-token` job, the token in `publish` and
`--token-stands-in`. Then delete `NPM_TOKEN` from the `npm` environment, and
revoke it on npm if no other repository publishes with it.

**A new package** is not on npm, and npm trusts a workflow only with a package it
holds. Its first version is published with a token, and its trust set after.

## Secrets

`NPM_TOKEN` must be an Automation or Granular Access token. A classic token on
an account that enforces 2FA on writes demands a one-time password at publish
time, and the `npm-token` job checks for that beside the gates. A rehearsal
does not read it. A Granular Access token limited to the packages it names
may not create one it does not name, and the `npm-token` job does not check
for that: 0.3.0 publishes `@formancy/data-identity` for the first time
([0091](docs/decisions/0091-the-host-identity-verifier-is-a-package-of-its-own-which-the-server-re-exports.md)),
so before that tag such a token must name it too, or the whole scope.

It is a secret of the `npm` environment, not of the repository: the two jobs
that read it, `npm-token` and `publish`, name that environment, and its
deployment policy admits only `v*` tags, so a workflow pushed to any other
branch or tag cannot read it. Whoever may push can push such a tag, on any
commit and with that commit's own workflow: the release refuses one that is
not on `main`
([0226](docs/decisions/0226-a-release-runs-actions-pinned-to-commits-from-a-commit-main-has-and-no-checkout-keeps-its-token.md)),
which is a guard against a mistake, and a rule of the repository on who may
create `v*` tags is what holds against anybody else. A repository secret could be read by a workflow
on any branch a collaborator pushes. The environment and its policy are
repository settings ([REPO-METADATA.md](.github/REPO-METADATA.md)); that the
jobs name the environment is held by
`scripts/release-report/workflows.test.mjs`, and that the policy is set is
held by nothing here.
