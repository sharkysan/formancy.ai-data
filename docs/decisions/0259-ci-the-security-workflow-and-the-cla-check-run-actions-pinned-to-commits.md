# 0259 — CI, the security workflow and the CLA check run actions pinned to commits

- **Status:** accepted; amends [0226](0226-a-release-runs-actions-pinned-to-commits-from-a-commit-main-has-and-no-checkout-keeps-its-token.md): GitHub's own actions are pinned to a commit in `gates.yml`, `ci.yml`, `security.yml` and `cla.yml` as they are in `release.yml`
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/release-report/workflows.test.mjs`: every action `ci.yml`, `gates.yml`, `security.yml`, `cla.yml` and `release.yml` uses is named by a commit, with its tag in a comment; no checkout in any workflow leaves its token behind. Watched failing with `actions/checkout` by its tag in `gates.yml`.

## Context

0226 pinned every action of the release, GitHub's own among them, and left `gates.yml` on GitHub's tags because a release runs those gates with no secret. A moved tag of `actions/checkout` or `actions/cache` still runs on every pull request, with the coverage token CI passes the gates, and in the security workflow that can write CodeQL results. The CLA check runs on the pull request's commits.

## Decision

**Every action of `gates.yml`, `ci.yml`, `security.yml` and `cla.yml` is pinned to a commit**, with its tag in a comment, as `release.yml` already is. Dependabot's weekly `github-actions` updates move the commit and the comment. Every checkout still sets `persist-credentials: false`.

## Consequences

**What it buys.** Moving a tag of an action CI, CodeQL or the CLA check runs reaches no pull request until the pin moves.

**What it costs.**

- A pull request more now and then, for an action's commit. Dependabot opens it.
- Updating a pin by hand means reading what changed and writing a new hash.

## Alternatives considered

- **Keep 0226's split.** The release stayed pinned; a pull request did not. A moved tag on CI is still a supply-chain path.
- **Pin without a tag comment.** Dependabot and a reader would not see which release the hash was.
