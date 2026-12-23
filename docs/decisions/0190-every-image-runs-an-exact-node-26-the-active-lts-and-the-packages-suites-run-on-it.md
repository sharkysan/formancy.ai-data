# 0190 — Every image runs an exact Node 26, the active LTS, and the packages' suites run on it

- **Status:** accepted; the pin moved to 26.15.1 on 2026-12-22, under "Moved since"; the Node of
  the other jobs, how a job installs pnpm and the tests that held both superseded by
  [0200](0200-ci-and-the-release-run-node-26-and-the-install-gate-the-lowest-major-the-workspaces-floor-admits.md)
- **Date:** 2026-12-16
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/node-floor.test.mjs`, in `pnpm test:repo`, "every image builds and
  runs on one exact Node at its digest, inside the floor, of the major the suites' jobs run" --
  every stage built `FROM` a `node` image in the four Dockerfiles names one image, an exact Node
  on an exact Alpine at its `sha256` digest, inside the workspace's floor, whose major is the
  `node-version` of every job whose results are a package's suite, as `suiteJobs` in
  `scripts/release-report/workflows.mjs` reads them from what each job's collect step keeps:
  the `test` job and `test-images`; and every other `node-version` a workflow asks for is a
  bare major the floor admits. Watched failing with the images on Node 26 and the `test` job's
  legs on 22; with `test-images`' legs alone on 22; and with the `verify` job on Node 23. "pnpm
  starts by the corepack its Node bundles, or by npm at the version the root pins" -- watched
  failing with the images on Node 26 and corepack left in their build stages; with the `test`
  job on Node 26 and corepack left; with pnpm 12.4.1 in the server image; and with
  `--ignore-scripts` on each npm install, as this change's first push had them.
  `scripts/demo.test.mjs`, "Cloudflare builds the demo on the Node the gates build on and the
  release runs on", watched failing with `verify` on Node 24; and
  `scripts/release-report/workflows.test.mjs`, which holds `suiteJobs`. The `test` and
  `test-images` jobs' runs on 26, every package's suite against each engine's images included,
  and the jobs that build the images and start them: `container`, `getting-started`,
  `cloudflare` and `live-demo`.

## Context

[0188](0188-every-image-runs-one-exact-node-22-at-its-digest-the-newest-when-it-was-pinned.md)
pinned every image to Node 22.24.0 at its digest on 2026-12-13 and held it to the major every
CI job asks for, 22. By Node's release schedule, 22 ends on 2027-04-30; 24 has been in
maintenance since 2026-10-20 and ends on 2028-04-30; 26 became the active LTS on 2026-10-28 and
is supported until 2029-04-30. formancy.ai's server image moved to 26.15.0 on 2026-12-14
(formancy.ai 0259), and Formancy Report's already ran 26 (formancy.ai-report 0046).

Node 25 and later ship no corepack: the Windows archive of 26.15.0 holds npm and nothing else
beside Node, checked on 2026-12-14. Every image and every CI job here started pnpm with the
corepack Node 22 bundles.

On 2026-12-16, on Windows, on Node 26.15.0, the suites that start no database passed:
data-core's 1445 tests, data-identity's 85, data-client's 205 and the studio's 405. The
workspace's floor, `^22.22.3 || ^24.15.0 || >=26.0.0`, admits 26, and every package the
lockfile installs accepts it, by
[0148](0148-the-workspaces-node-is-one-every-package-it-installs-accepts-and-so-is-the-server-images.md)'s
test.

The tag `node:26.15.0-alpine3.25` was built again on 2026-12-16 at 02:46 UTC, on Alpine 3.25.1
where its build of 2026-12-09 had 3.25.0, by each build's own configuration in the registry.
`postgres:17-alpine`, which the live demo copies Node into, was built again that morning on
Alpine 3.25.1 too.

## Decision

**Every Node stage of every image builds on `node:26.15.0-alpine3.25` at the digest of the
tag's multi-platform index**, `sha256:df75aada…`, read from the registry's
`Docker-Content-Digest` on 2026-12-16, where `26-alpine` pointed too, and installs pnpm with
npm at the version the root `package.json` pins, pnpm's own install script putting its native
binary in place. The live demo's runtime stage adds `libatomic` beside `libstdc++`, the two the
Node image itself installs. **The jobs whose
results are a package's suite run 26 too**, the `test` job and its image legs, `test-images`,
installing pnpm the same way, and the test holds the images' major to theirs, read from what
each job keeps, rather than to every job's. Every other job stays on 22, whose corepack starts
pnpm: `verify`, the browser gates, the pictures, the install gate, the getting-started journey,
the Cloudflare and live demo builds, the report, the release and the CLA check; and so does
`.node-version`, which Workers Builds builds both demos on. The workspace's floor stays as it
is.

### Moved since

**2026-12-22, `node:26.15.1-alpine3.25`, `sha256:5f34ae84…`,** read from the registry's
`Docker-Content-Digest` that day. Every Node 26 before 26.15.1 has a use-after-free in V8's
`JSON.parse` ([CVE-2026-143945](https://github.com/advisories/GHSA-x786-6gw9-p85p), critical,
published 2026-12-17): malformed, deeply nested JSON from anyone who can send a request crashes
the process, and the Node project was shown code run by it. Node 22 and 24 do not have it. The
published server image of 0.7.0 is on 26.15.0; those of 0.1.0 to 0.6.0 are on 22.12.0. Node's
release index does not mark 26.15.1 as a security release, so a watch of that mark alone misses
it.

## Consequences

- **The published server image and the live demo run on a Node two majors later.** What changed
  in Node between 22 and 26 is not listed here. Every package's suite passes on 26 in the `test`
  job, against each engine's default image and the matrix's, and the `container` job starts the
  image; what a deployment reaches that no suite does meets 26's defaults untested here.
- **No package's suite runs on 22 any more.** A host that installs the packages from npm on 22
  or 24, which the floor admits, runs code whose suites ran on 26. The install gate still runs
  the packed packages under 22, and the host's and the studio's browser gates start the server
  in their own process on 22, but no suite runs there.
- **An image built `FROM` the server's finds no corepack in it.** Node 25 and later ship none, so
  a Dockerfile that ran `corepack` on top of it installs it first.
- **pnpm's install script runs.** pnpm 12's npm package is a placeholder `pnpm`, with no shebang,
  that its install script replaces with the native binary of an optional dependency,
  `@pnpm/exe.<platform>`. Under `--ignore-scripts` the placeholder stays: a shell runs it, handing
  over through Node to that same binary, but turbo spawns `pnpm` directly and the kernel refuses
  it, which stopped every leg of the first run with "Exec format error". The flag kept no code
  of pnpm's from running, only its native binary from its place, and the test refuses it.
- **The live demo needs one more library from its base.** Node 26 links `libatomic`, which
  `postgres:17-alpine` does not hold and 22 did not need; the first run's `live-demo` job stopped
  on it, so the stage installs it, as the Node image does.
- **pnpm's version is written beside the root's pin** in each image's build stage and each job
  on 26; the test holds every one of them to the pin, so nothing builds or tests with a pnpm the
  lockfile was not written by.
- **Two Nodes in one run.** A job on 22 builds what a job on 26 tests, each building its own
  `dist/`; the report already holds two builds of one package to the same bytes, and fails a run
  where a published package's differ.
- **Nothing moves the pin**, as 0188 said: a Node security release leaves every image behind
  until a change here takes it. The `test` job asks for `26`, which setup-node resolves to a
  recent release, so once Node moves on the suites run on one the images have not taken.
- **The toolchain's Node 22 still ends on 2027-04-30.** Moving the other jobs and
  `.node-version` to 26, each job then installing pnpm from the network, Angular's build, Vite,
  Playwright and ESLint with them, is a change of its own before then.
- **Nothing was measured on the new base.** The image sizes, start times and disk figures
  earlier records give stay measured on `node:22.12-alpine`; Docker did not run on the machine
  this change was made on.
- **The live demo changes when this merges.** Workers Builds deploys it from `main` without
  waiting for CI, which is why the `live-demo` job builds the image on the pull request first.

## Alternatives considered

- **Stay on 22.24.0 until 22 ends.** A line in maintenance, and a forced move within five
  months.
- **Node 24.** In maintenance since 2026-10-20 and ending on 2028-04-30: a smaller jump, and a
  move to 26 again before then.
- **Move every job to 26, as 0188 tied them.** Every job, the release's among them, would
  install pnpm or corepack from the network, and the whole toolchain would move with the server
  at once. The suites alone need the images' line.
- **A second run of the server's suite on 26, beside 22's.** It keeps 22 tested, as formancy.ai's
  `node` job does. But the report keeps a package's legs in one row unless a leg is one of
  `test-images`', so a second run of one package on another Node would count its tests into the
  first's twice; it needs a dimension of its own in the report, its collect step and its readers.
- **Raise the floor to 26.** Hosts on 22 or 24 would lose packages that run there; the floor is
  what the packages need (0148), not what the images run.
