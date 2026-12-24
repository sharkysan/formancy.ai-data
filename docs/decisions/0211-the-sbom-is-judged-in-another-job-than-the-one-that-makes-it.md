# 0211 — The SBOM is judged in another job than the one that makes it

- **Status:** accepted; splits the `check` job of
  [0035](0035-a-release-report-is-derived-from-the-run-that-gated-it.md) in
  three, and has the install
  [0092](0092-the-sbom-describes-what-a-consumer-installs-and-is-held-to-that-install.md)
  holds the SBOM to written where cdxgen never ran
- **Date:** 2026-12-24
- **Deciders:** Daniel Bacher
- **Verified by:**
  - **`scripts/release-report/workflows.test.mjs`.** cdxgen, and anything
    else npx fetches, runs in `sbom` alone; that job has no output, and only
    `check-sbom` waits for it; `check-sbom` holds the report and the tarballs
    to `check`'s pin first, and has npm write the lockfile it holds the SBOM
    to.
  - **`scripts/release-report/verify-publish.test.mjs`**, "the stages over a
    job's downloads". An artefact of two files or none is refused, one that is
    no JSON, a tarball written again, an SBOM nobody pinned, and one that
    names what the install does not hold.

  Each was watched failing before the change. On 24 December 2026 the scripts
  of `check`, `check-sbom` and `publish`'s first step were run by hand on
  0.7.1's released report, tarballs and SBOM, which passed, and on four of them
  tampered with, which were refused. No runner of GitHub's had run the three
  jobs by then.

## Context

[0035](0035-a-release-report-is-derived-from-the-run-that-gated-it.md)'s
`check` job pinned the report and the tarballs, ran cdxgen, and then checked
the SBOM cdxgen had made, against npm's lockfile of the install cdxgen had
read ([0092](0092-the-sbom-describes-what-a-consumer-installs-and-is-held-to-that-install.md)).
cdxgen comes from npm at an exact version, but nothing locks what it depends
on, so a release takes whatever npm serves that day. It ran in the same
workspace as what judged it, and could have replaced
`scripts/release-report/verify-publish.mjs`, or written the lockfile again:
0.7.1's SBOM with a package added that nothing installs passes, once the
lockfile beside it names that package too. Nothing suggests that this has
happened: 0.7.1's names nothing its install does not hold.

[formancy.ai-health 0037](https://github.com/sharkysan/formancy.ai-health/blob/main/docs/decisions/0037-the-sbom-is-judged-in-another-job-than-the-one-that-makes-it.md)
split the same job there first.

## Decision

**Three jobs take the place of `check`, one after the other**, each with
`contents: read` and no secret.

| Job | Does | Runs that nothing locks |
|---|---|---|
| `check` | holds the report and the tarballs to this run, and pins them | nothing |
| `sbom` | installs the tarballs, and makes the SBOM | cdxgen |
| `check-sbom` | holds the SBOM to the report and to an install, and pins it | nothing |

**Nothing rests on `sbom`'s word.** It has no output. It hands on one artefact,
which `check-sbom` reads whole and refuses unless it is one file.

**`check-sbom` trusts what `check` pinned, and nothing the job between them
could have written.** `sbom` can write every artefact of the run again, as any
job can, so the report and the tarballs are held to the pin first. The lockfile
is npm's own, written in `check-sbom` for the same tarballs with
`--package-lock-only`, which unpacks no package.

## Consequences

**What it buys.**

- A cdxgen gone bad can make an SBOM that is refused, and no more: it runs on a
  runner nothing else runs on, after the tarballs are pinned.
- An SBOM that names a package the release does not bring, or leaves one out,
  does not reach a signature or the server image's attestation, whoever made it.

**What it costs.**

- **Two more jobs**, and a second question to npm. A dependency published
  within a range between the two makes the lockfile and the SBOM differ, and
  the release stops until `sbom` is run again
  ([RELEASING.md](../../RELEASING.md#if-check-sbom-refuses-the-sbom)). A day
  after 0.7.1, npm resolved two packages of its install to later versions.
- **What the SBOM says of a package beyond its name, its version and what it
  depends on is still cdxgen's word**: a licence or a hash in it is held to
  nothing.
- **npm itself is taken as it comes with Node**, and what it resolves is the
  registry's answer.

## Alternatives considered

- **cdxgen before `check`, whose one job then checks everything.** One job
  fewer. It could write the report and the tarballs again before anything
  pinned them, and a report agrees with whatever it was written with.
- **cdxgen as a locked dependency of the workspace.** What it depends on would
  be held to the lockfile, and what runs would still share a workspace with its
  judge. It would also bring those dependencies into every install, and into
  Dependabot's pull requests.
- **The lockfile `sbom` wrote, handed on beside the SBOM.** It would agree with
  any SBOM made by whoever could write both.
