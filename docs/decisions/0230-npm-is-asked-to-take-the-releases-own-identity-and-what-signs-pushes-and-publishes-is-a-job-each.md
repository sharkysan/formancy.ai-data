# 0230 — npm is asked to take the release's own identity, and what signs, pushes and publishes is a job each

- **Status:** accepted; splits the `publish` job of [0035](0035-a-release-report-is-derived-from-the-run-that-gated-it.md) in four
- **Date:** 2026-12-26
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`scripts/release-report/workflows.test.mjs`.** What each job may do; that the
    two whose identity npm takes run nothing but GitHub's own actions and one script;
    the order of the four, what each downloads and refuses before it does anything
    else; and that npm's no is a warning exactly as long as a job reads the token.
  - **`scripts/release-report/trust.test.mjs`.** What is asked of GitHub and npm, that
    every package refused is named and no credential is, and that the command in
    RELEASING.md names every published package, the workflow and the environment.
  - **`scripts/release-report/verify-publish.test.mjs`.** A signature written again
    between the jobs is refused.

  The workflow's cases were watched failing on the workflow as it was, and twenty
  faults planted one at a time in it, the scripts and the command were each caught.
  What no test holds is that npm agrees: only a tag's run can ask, and no release had run these jobs
  by 26 December 2026.

## Context

Every release so far was published with `NPM_TOKEN`, a stored token that skips
two-factor authentication. npm targets 28 February 2027 to end direct publishing with
such tokens
([GitHub's changelog, 14 December 2026](https://github.blog/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/)).
In their place npm takes the identity GitHub gives a job, where a package on npm is set
to trust this workflow in the `npm` environment. [0226](0226-a-release-runs-actions-pinned-to-commits-from-a-commit-main-has-and-no-checkout-keeps-its-token.md)
named that as the better end.

Two things were known of it on 26 December 2026. formancy.ai-health published 0.3.0 that
way that day, on its first attempt, its trust set the same day
([its 0035](https://github.com/sharkysan/formancy.ai-health/blob/main/docs/decisions/0035-a-release-publishes-to-npm-by-its-own-identity-and-stores-no-token.md)).
formancy.ai's 0.13.0, four days after its own was set, was refused for every package and
went out with the token. npm drops a trust no release has used within two days, which is
the likely reason and not a proved one.

`npm publish` offers the identity by itself, before it reads a token. So setting the trust
on npm is all it takes, and two things about that were wrong here. It says nothing when
npm refuses, and goes on with the token. And GitHub gives an identity to a job, so every
step of `publish` could have asked for the one npm takes: the actions that install cosign,
build the image and make the GitHub release among them.

## Decision

**npm is asked beside the gates, for every package it would publish.** `npm-identity`
makes the exchange `npm publish` will make and drops what it gets. Where npm refuses, it
says for which package and in what words, as a warning.

**The token stays until one release has gone without it.** The `npm-token` job still
stops a release whose token does not work. Once npm names `GitHub Actions` as the
publisher of every package of a release, the token, that job and the word
`--token-stands-in` go together, and a no of npm's stops the release.

**Four jobs take the place of `publish`, one after the other.**

| Job | May | Runs of somebody else's |
|---|---|---|
| `sign` | ask for an identity, in no environment | cosign and the action that installs it |
| `image` | the same, and write to the registry of images | those, and Docker's actions |
| `publish` | ask for an identity, in the `npm` environment, and read the token | nothing: GitHub's own actions and `publish.mjs` |
| `github-release` | write to the repository, with no identity | the action that makes the release |

npm trusts this workflow in the `npm` environment alone, so it refuses the identity the
first two can ask for. The signatures cross from `sign` to `github-release` pinned, as what
`check` passes on is.

## Consequences

**What it buys.**
- The next release says whether it still needs the token, before anything is signed.
- No action of somebody else's runs in a job whose identity npm takes, or holds an
  identity and the right to write to the repository.
- A step that fails is run again by itself. Until now a GitHub release that failed meant
  signing and pushing the image again.

**What it costs.**
- **A path no rehearsal runs has changed.** The next release is the first to run these
  four jobs.
- **The trust is set by hand on the day of the tag**, for each package, with a second
  factor each time, and nothing here can read whether it was.
- **A yes from npm is not the whole answer.** A trust that allows staging alone passes
  `npm-identity` and is refused at the publish, with the packages before it published.
  The command in RELEASING.md allows publishing.
- **Four jobs fetch the same files** and hold them to the pins.

## Alternatives considered

- **The trust set on npm, and nothing changed here.** The image's and the GitHub
  release's actions could then have published, and nobody would have known whether a
  release still used the token.
- **No token from the next release on**, as formancy.ai-health did. It had two releases
  behind it and four packages. Here a refusal would stop a release that operators wait
  for, for a reason only npm knows.
- **Signing and the image in one job.** One job fewer, and a failed push would sign the
  SBOM and the report again.
