# 0200 — CI and the release run Node 26, and the install gate the lowest major the workspace's floor admits

- **Status:** accepted; what `.github/node-version` holds is narrowed by
  [0204](0204-ci-names-the-lowest-node-26-it-may-run-and-not-the-major-alone.md)
- **Date:** 2026-12-23
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/node-floor.test.mjs`, "the Node each job runs (0200)", in
  `pnpm test:repo`: every job of every workflow that runs Node, npm or pnpm sets Node up from
  `.github/node-version`, and the install gate from `.node-version`, which names the lowest
  major the workspace's floor admits; and every job that runs pnpm installs it before, by the
  one line that reads its version from the root `package.json`. Watched failing on the
  workflows as they were; with the install gate on `.github/node-version`; with
  `.node-version` at 24; and with `--ignore-scripts` in the `verify` job's line.
  `scripts/demo.test.mjs`, "Cloudflare builds the demo on the Node the install gate builds on".
  That each job passes on its Node is the job's own run, on every pull request; the release's
  own jobs are not run by one.

## Context

[0190](0190-every-image-runs-an-exact-node-26-the-active-lts-and-the-packages-suites-run-on-it.md)
moved every image and the packages' suites to Node 26, and left the other jobs, the release's
among them, on 22, whose corepack started pnpm: a change of its own, it said, before 22 ends on
2027-04-30. formancy.ai, Formancy Report and Formancy Health made that change on 2026-12-22
(formancy.ai 0285, formancy.ai-report 0107, formancy.ai-health 0031).

## Decision

- **`.github/node-version` holds 26, and every job that runs Node reads it,** but one. It is not
  at the root, where a hosting service takes a `.node-version` for its own.
- **The install gate runs `.node-version`, 22.** What a host installs is packed, installed,
  typechecked and run there, so what 26 has and 22 has not fails a pull request. It builds
  everything first, the examples page and the live demo's Worker among it, on the file
  Cloudflare's Workers Builds reads for both.
- **npm installs pnpm in every job, at the version the root `package.json` pins,** read from it
  rather than written beside it. Its install script is let run, by name, since npm 12 runs none
  unasked. The images keep their own line, which 0190's test holds to the pin.
- **The floor stays** `^22.22.3 || ^24.15.0 || >=26.0.0`.

The release's `tag` job set up no Node and read the version with whichever the runner's image
had; it reads the file now. The `npm-token` job checks out the repository for that file, and
asks npm for errors alone, since npm 11 warns of keys in the `.npmrc` setup-node writes.

## Consequences

**What it buys.**
- **One Node in CI, and one place that names it,** maintained until 2029-04-30, by Node's
  release schedule, and the other three repositories'.
- **What starts a server in a gate starts it on the images' major:** the host's and the
  studio's browser gates ran it on 22.

**What it costs.**
- **Only the install gate runs on 22 now.** It reaches what its consumers call and not every
  branch a suite does, and nothing at all runs on 24, which the floor admits too.
- **Two files name a Node.** The guard holds which job reads which.
- **The first release on 26 is the first time its own jobs run there:** the token's check, the
  SBOM's install and the publish.
- **npm checks pnpm by the integrity the registry states,** where corepack compared a signature
  with keys it carried.
- **`26` is the newest 26 the runner has, or setup-node finds,** not the images' exact release:
  jobs of 0.7.1's release run ran 26.15.0 while its image ran 26.15.1.

## Alternatives considered

- **Every job on 26, the install gate too.** Nothing would then run on the lowest Node the floor
  admits, nor build the demos as Cloudflare does.
- **`.node-version` at 26 as well.** Cloudflare would build on 26, but a contributor on 22 or 24,
  whom the floor admits, would be told to change by a file that means only what CI runs.
- **Wait until 22 is nearly over.** The tools leave its older releases behind before then, and
  the move would be made when one of them stops a gate.
- **The floor raised to 26.** A host on 22 or 24 would lose packages that run there (0148).
