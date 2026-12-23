# 0197 — Dependabot opens the pull request for a dependency's advisory, and merges nothing

- **Status:** accepted; how many of its pull requests stand open at once is
  bounded by [0203](0203-dependabot-is-asked-for-at-most-three-open-pull-requests-an-ecosystem.md)
- **Date:** 2026-12-22
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/dependabot.test.mjs`, in `pnpm test:repo`: the
  bot's commits pass the CLA check and a stranger's beside them do not; no
  step a pull request starts needs a secret without skipping itself where
  there is none; the directories the configuration names hold the lockfile
  and every Dockerfile; a release waits a week, and an image's Node a day; a range that
  admits a release is not raised; nothing is ignored whole; upstream and
  TypeScript are left where they are; and nothing a published package pins
  exactly comes in the weekly pull request. Each watched failing with the
  thing it holds undone. That the repository's setting is on, and what
  GitHub opens, are GitHub's, and no test here holds them.

## Context

GitHub told this repository of vulnerable dependencies and nothing followed
from it: an alert is a line on a page somebody has to open. On 22 December
2026 five stood open, one of them critical, and `pnpm audit` knew of more.
The same day the images were found on a Node with a critical flaw five days
old ([0190](0190-every-image-runs-an-exact-node-26-the-active-lts-and-the-packages-suites-run-on-it.md)),
since nothing moved their pin. No bot had ever opened a pull request here.

formancy.ai decided the same day to have Dependabot open one
([formancy.ai 0284](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0284-dependabot-opens-the-pull-request-for-a-dependencys-advisory-and-merges-nothing.md)),
and the four repositories keep one way of working. Its commits are a bot's,
which the CLA check here refuses unless the bot is on record as a machine,
with a reason
([formancy.ai 0098](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0098-the-cla-is-checked-in-the-repository.md)).

## Decision

**Dependabot opens the pull request, and what is merged is decided as
before.**

- **A security fix comes at once,** by the repository's setting. Nothing in
  `.github/dependabot.yml` delays one or keeps one back.
- **Ordinary updates come on Mondays,** of releases that have been out a
  week: the minor and patch ones in one pull request, Angular's together,
  the lint tools' together, and each other major alone. For the packages,
  the GitHub Actions.
- **An image's Node is offered every day,** a day after its release: GitHub's
  security updates reach no image, and the critical flaw in Node 26 of 17
  December 2026 stood in every one here for five days. Their Node stages name
  one string, and so move in one pull request.
- **What a published package pins exactly comes alone,** as `@azure/identity`
  does, for a person to read by itself.
- **Upstream is not offered.** `@formancy/*` is adopted by hand, at an exact
  release, with a line that says why
  ([0002](0002-depend-on-upstream-never-copy-it.md)). Nor is a TypeScript
  past 6.0, a major of Node's types, or a major of what an image is built
  from: Node, or the live demo's PostgreSQL. Each is ignored by the kind of
  update, which leaves a security fix alone; ignored by name, that would be
  held back too, in silence.
- **The bot is exempt from the CLA by its own address,** and nobody else is.
  Whoever adds a commit to its pull request under an address of their own is
  checked as anybody is.

## Consequences

**What it buys.** An advisory becomes a pull request with every gate run on
it, and not a page to remember.

**What it costs.**
- **A pull request a week that somebody reads,** and a run of every gate for
  it, every engine's suites among them.
- **Its pull requests can be right and red.** One that moves tedious or an
  image leaves the tested-on table stale until it is written again. That is
  the intent: the follow-up is part of the change.
- **A security fix is red on the day it is published.** pnpm refuses a
  lockfile that holds a release less than 24 hours old, and Dependabot
  offers a fix without waiting for that. The gates pass when they are run
  again the next day, and nothing runs them again by itself.
- **It may not reach what a parent pins.** GitHub's documentation does not
  say what it does for pnpm where a dependency pins the vulnerable version,
  as `@angular/build` pinned vite here, so an alert with no pull request is
  still a page to open.
- **The CLA check believes a commit about its author,** as before: one made
  in the bot's name passes. What is merged is still read by a person.

## Alternatives considered

- **Renovate.** As much, and more finely. A second app with write access to
  the code, where Dependabot is GitHub's own and has the alerts already;
  with both, every pull request comes twice.
- **Merging a green one by itself.** Nothing on GitHub requires the gates
  here, and a dependency is somebody else's code arriving with the
  project's name on it.
- **Exempting whoever opens the pull request.** A commit anybody pushed onto
  the bot's branch would come in under its name.
- **Everything in one weekly pull request.** One pin whose review is not
  done would hold every other update up.
