# 0204 — CI names the lowest Node 26 it may run, and not the major alone

- **Status:** accepted; narrows [0200](0200-ci-and-the-release-run-node-26-and-the-install-gate-the-lowest-major-the-workspaces-floor-admits.md)
- **Date:** 2026-12-23
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/node-floor.test.mjs`, "the Node each job runs (0200)",
  in `pnpm test:repo`: `.github/node-version` names a lowest release and none
  below 26.15.1. Watched failing with `26` and with `^26.15.0`. Which Node a
  job then ran is in its log and in the release report.

## Context

[0200](0200-ci-and-the-release-run-node-26-and-the-install-gate-the-lowest-major-the-workspaces-floor-admits.md)
put `26` in `.github/node-version`. `actions/setup-node` takes a release
that fits from what the runner's image has cached, and fetches a newer one only
where none does. On 23 December 2026 that was 26.15.0, in every job of
the four repositories that reads the file, six days after 26.15.1 mended a
critical flaw in `JSON.parse`
([CVE-2026-143945](https://github.com/advisories/GHSA-x786-6gw9-p85p)), and
26.15.1 was there to be fetched.

Nothing was released from it: Formancy Data 0.7.1 was released from Node
22.24.0. The next release would have been, by the jobs that hold npm's token
and sign. Every image names its release exactly and was on 26.15.1 already.

## Decision

**`.github/node-version` holds `^26.15.1`:** at least that release, a later 26
by itself, and never 27. The guard refuses a bare major, and any release below
the one that mended the last critical flaw. The next flaw raises both by hand.

The install gate's `.node-version` stays a bare `22`: no Node 22 has the flaw,
and Cloudflare reads the file.

## Consequences

**What it buys.** No job runs a Node known to be open, whatever the runner's
image holds.

**What it costs.**
- **Two places name the release,** the file and the guard, and a person moves
  them. Nobody is told by this repository when Node mends the next flaw:
  Dependabot offers it for the image, a day after its release, and that pull
  request is the sign to raise this too.
- **A download in each job,** until the runner's image holds 26.15.1 or later,
  and until then of the newest 26 there is: a release of that day is not kept
  out.

## Alternatives considered

- **`check-latest` on each setup step.** The newest 26 every time, with
  nothing to raise. A release is then what every job runs within the hour it
  is published, one taken back the next day among them; and it is asked for in
  a dozen places, where a job added without it is quietly back on the cache.
- **The exact release, as an image has it.** Every later 26 would be a change
  by hand, the harmless ones too.
- **Waiting for the runner's image.** It is made anew about once a week, and a
  release does not wait for it.
