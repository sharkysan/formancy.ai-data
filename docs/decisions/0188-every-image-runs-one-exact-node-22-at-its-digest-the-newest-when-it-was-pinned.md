# 0188 — Every image runs one exact Node 22 at its digest, the newest when it was pinned

- **Status:** accepted; the Node, 22, and its tie to every CI job's major superseded by
  [0189](0189-every-image-runs-an-exact-node-26-the-active-lts-and-the-packages-suites-run-on-it.md)
- **Date:** 2026-12-13
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/node-floor.test.mjs`, in `pnpm test:repo`, "every image builds and
  runs on one exact Node at its digest, inside the floor, of the major CI runs" -- every stage
  built `FROM` a `node` image in `packages/data-server/Dockerfile`, `deploy/demo/Dockerfile`,
  `deploy/web/Dockerfile` and `deploy/cloudflare/Dockerfile` names one image, an exact Node on
  an exact Alpine at its `sha256` digest, whose Node the workspace's floor admits, read by the
  guard's own reader, and whose major is every `node-version` a workflow's `actions/setup-node`
  step asks for. Watched failing on `main` as it was, `node:22.12-alpine` being no exact
  release at a digest; with the web image's build stage alone on `node:22.12-alpine`; with every
  stage on Node 22.20.0, which the floor refuses; and with every stage on Node 24, which no
  workflow runs. `apps/live-demo/src/image/dockerfile.test.ts`, which holds the demo's stages to
  the server image's base; and the CI jobs that build the images -- `container`,
  `getting-started`, `cloudflare` and `live-demo`.

## Context

Every image here ran Node 22.12.0: the server's, which each release publishes, the live demo's,
which each visitor's Cloudflare Container runs, the composed stack's web front and the
Cloudflare tools. Each Dockerfile named `node:22.12-alpine`, a tag nothing here moved, and
22.12.0 was the only 22.12. Node has published ten security releases of 22 since, from 22.13.1
on 2025-01-21 to 22.24.0 on 2026-12-07, by nodejs.org's release index, and no image had one.

[0148](0148-the-workspaces-node-is-one-every-package-it-installs-accepts-and-so-is-the-server-images.md)
kept the server image's runtime on 22.12, because every package its production deploy installs
accepts it, and left the build stages there with tools that ask for 22.22, which nothing held.
What a package declares is a floor; the Node an image runs is this repository's own choice, and
the newest release is the one with every fix. formancy.ai moved its server image the same way
on the same day (formancy.ai 0257).

Node 22.24.0 bundles corepack 0.37.0, which starts pnpm 12.4.2, measured on Windows on
2026-12-13; 22.12's failed on npm's signing keys, so every image installed `corepack@latest`
from the network first, at whatever release npm served that day.

## Decision

**Every Node stage of every image builds on `node:22.24.0-alpine3.25` at the digest of the
tag's multi-platform index**, `sha256:2dcba0c1…`, read from the registry's
`Docker-Content-Digest` on 2026-12-13, and starts pnpm with the corepack it bundles. A test
holds them to one exact release at its digest, inside the workspace's floor, of the major CI
runs. A newer Node is a change of one string in four files, made by hand.

## Consequences

- **A release's image runs a Node CI built.** The digest is what is pulled, so the image a
  release builds has the base the `container` job built, whatever the tag points at by then.
- **The build stages are held now.** 22.24.0 is inside the workspace's floor, so the tools the
  images install to build with accept the Node they run on, which 0148 left unheld. The server
  image's runtime is still held to what its production deploy declares, by 0148's test.
- **Nothing moves the pin.** A Node security release leaves every image behind until somebody
  changes it, as 22.12 stayed; the test cannot see a newer release, which needs the network. CI
  asks setup-node for `22`, which resolves to a recent release, so once Node moves on the suites
  run on a release the images have not taken yet.
- **Node 22 ends on 2027-04-30**, by Node's release schedule. Before then the images move to
  24, a change of its own.
- **The live demo copies this Node into `postgres:17-alpine`**, a tag that names no Alpine and
  pointed at Alpine 3.25 on 2026-12-13, by the registry. A Node built for Alpine 3.25 needs its
  libraries there, so the two move together; the `live-demo` job builds the image and starts it,
  and would stop on a pair that does not run.
- **What was measured on 22.12 stays measured on 22.12.** The getting-started guide's disk
  figures, the demo image's sizes and times, and 0037's, 0059's and 0070's measurements name
  `node:22.12-alpine` or Node 22.12 and their date; none was taken again, because the machine
  this change was made on ran no Docker.
- **The live demo changes when this merges.** Workers Builds deploys it from `main` without
  waiting for CI, which is why the `live-demo` job builds the image on the pull request first.

## Alternatives considered

- **Leave the runtime on 22.12, as 0148 did.** Every package the server deploys accepts it, and
  ten security releases of Node are not in it; the published image and the internet-facing demo
  run it.
- **A floating tag, `node:22-alpine`.** Every build takes the newest 22 with no change here. But
  a release builds on whatever the tag names that day, which no pull request built, and a tag
  can be pointed elsewhere, where a digest cannot.
- **Node 24.** The longer line, to 2028-04-30. But no workflow here runs it, so nothing would
  have run the server on the Node its image ships; that move is its own, which 22's end forces.
- **Dependabot's updates for the Dockerfiles.** They would open the bump as a pull request;
  every commit in one would be a bot's, which the CLA check refuses.
