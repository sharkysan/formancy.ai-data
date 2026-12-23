# 0203 — Dependabot is asked for at most three open pull requests an ecosystem

- **Status:** accepted; extends [0197](0197-dependabot-opens-the-pull-request-for-a-dependencys-advisory-and-merges-nothing.md)
- **Date:** 2026-12-23
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/dependabot.test.mjs`, in `pnpm test:repo`: every
  entry of `.github/dependabot.yml` asks for three. Watched failing with no
  limit set. That Dependabot keeps to it is GitHub's, and no test here holds
  it.

## Context

Dependabot opens an ecosystem's pull requests all at once, and without a
limit of its own an entry has GitHub's, five. On 23 December 2026, the
morning Dependabot was switched on, it opened twelve pull requests here
within six minutes. Each runs every gate, about forty jobs, every engine's
suites among them, on runners the four repositories share. The runs of
people's pull requests waited behind them until the bot's were cancelled by
hand.

## Decision

**Each entry asks for at most three open pull requests:**
`open-pull-requests-limit: 3`, for the packages, the GitHub Actions and the
images alike.

A security fix is not counted and not held back. GitHub keeps those to a
limit of their own, ten, which this setting does not reach
([Dependabot options reference](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference#open-pull-requests-limit)).

## Consequences

**What it buys.** A Monday brings what can be read and run in a morning, and
the rest comes as that is merged or closed.

**What it costs.**
- **What is over the limit is not seen.** Dependabot opens nothing further
  while three stand open, so an update may wait behind three that nobody
  decides on, and only Dependabot's own log on GitHub says so. To close one
  is an answer too, and makes room.
- **The order is Dependabot's.** Which three come first is not chosen here.
- **The number is a request.** Under GitHub's default of five, six stood open
  for Formancy Data's GitHub Actions on 23 December 2026.
- **What was open before stays open.** The limit closes nothing.

## Alternatives considered

- **Majors in one pull request**, so that there are fewer. A major is read
  alone (0197); one that needs work would hold the others up.
- **Another day or hour for each repository.** The four would no longer meet,
  and one repository's twelve would still take every runner.
- **Fewer gates for the bot's pull requests.** They change what every gate
  is run on.
- **One at a time.** A red one, waiting for its follow-up, would stop every
  update behind it.
