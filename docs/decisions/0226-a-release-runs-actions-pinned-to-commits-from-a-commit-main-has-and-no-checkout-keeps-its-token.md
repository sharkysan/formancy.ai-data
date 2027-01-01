# 0226 — A release runs actions pinned to commits, from a commit main has, and no checkout keeps its token

- **Status:** accepted; amends [0035](0035-a-release-report-is-derived-from-the-run-that-gated-it.md): GitHub's own actions are pinned to a commit in `release.yml` as third-party ones are, and the release refuses a tag on a commit `main` does not have; npm's trusted publishing, which it names as the better end, prepared by [0230](0230-npm-is-asked-to-take-the-releases-own-identity-and-what-signs-pushes-and-publishes-is-a-job-each.md); amended by [0259](0259-ci-the-security-workflow-and-the-cla-check-run-actions-pinned-to-commits.md): GitHub's own actions are pinned in `gates.yml`, `ci.yml`, `security.yml` and `cla.yml` as they are in the release
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/release-report/workflows.test.mjs` -- every action
  `release.yml` uses is named by a commit, with its tag in a comment; no checkout in
  any workflow leaves its token behind; and the job every other one needs asks whether
  `main` has the tagged commit (each watched failing: with checkout by its tag, with a
  hash that said none, with one checkout of `gates.yml` as it was, and with the step
  taken out). That GitHub answers as the step expects was read once for 0.8.1's commit
  and 0.7.0's on 2026-12-25. Not held: the settings named below, which no file has.

## Context

The release holds the npm token and an identity that signs on the project's behalf.
Third-party actions were pinned to commits for it, since a tag can be moved, and
GitHub's own were not: `actions/checkout`, `setup-node` and `download-artifact` ran by
their tags in the job that publishes. A checkout also leaves the job's token in
`.git/config`, where every later step can read it. And a `v*` tag may be pushed on any
commit, with that commit's own `release.yml`.

## Decision

**In `release.yml` every action is pinned to a commit**, with its tag in a comment, in
every one of its jobs. Dependabot moves the commit and the comment, a week after the
action's release. `gates.yml`, which a release runs with no secret and nothing to write
with, keeps GitHub's own by their tags.

**Every checkout, in every workflow, sets `persist-credentials: false`.** Nothing here
fetches or pushes after it.

**A release is of a commit `main` has.** The `tag` job, which every other job needs, asks
GitHub how the tagged commit stands to `main`, and refuses one that is not on it.

## Consequences

**What it buys.** Moving a tag of GitHub's actions reaches no release, a step finds no
token in the checkout, and a tag on a branch nobody merged is refused.

**What it costs.**
- A pull request more a month or so, for the commits.
- The last rule holds against a mistake and not against whoever may push: their tag runs
  their own copy of the workflow. Against them stand two settings of the repository, a
  rule on who may create `v*` tags and a reviewer on the `npm` environment, which are
  its owner's to make.
- A release of an older line, from a branch of its own, is refused until this is changed.

## Alternatives considered

- **npm's trusted publishing**, with no token to hold. It is the better end, is set on
  npm's side for each package, and leaves everything above still wanted.
- **Every action pinned in `gates.yml` too.** It holds nothing a moved tag could take that
  the release does not check afterwards: its artefacts are judged by hash
  ([0211](0211-the-sbom-is-judged-in-another-job-than-the-one-that-makes-it.md)).
