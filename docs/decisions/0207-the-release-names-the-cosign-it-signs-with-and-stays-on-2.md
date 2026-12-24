# 0207 — The release names the Cosign it signs with, and stays on 2

- **Status:** accepted
- **Date:** 2026-12-24
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/release-report/workflows.test.mjs`, "signs with a
  Cosign named by its version, and not whichever the installer takes by
  default": the one step that installs Cosign names a version of its second
  major. Watched failing with the version left out and with v3.1.5. That the
  release then signs is seen at a release alone.

## Context

The release signs the SBOM, its report and the server image with Cosign, and
attaches the SBOM to the image. `sigstore/cosign-installer` fetches it. Its
v3.9.1 installed Cosign 2.5.2 unless told otherwise, and its v4 installs
Cosign 3. Dependabot offered the newer installer as one line, and every check
of that pull request was green: no pull request signs anything, and nor does
the rehearsal.

The two majors keep an image's signature in different places: 2 beside the
image as tags, 3 as a bundle the registry lists as a referrer. formancy.ai
tried both on 22 December 2026 with a key, each verifying what the other had
signed, and stayed on 2 because signing without a key, by the workflow's own
identity, was not tried
([formancy.ai 0286](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0286-the-release-signs-with-a-cosign-it-names-and-stays-on-2-until-3-has-signed-without-a-key.md)).

## Decision

**The installer moves to v4.1.4 and is told which Cosign to install: 2.6.6,**
the newest of the major every image here was signed with. It moves to 3 by a
change of its own.

## Consequences

**What it buys.** What signs changes when somebody decides it, not with the
tool that fetches it, and whoever checks an image's signature today does it
the same way after the next release.

**What it costs.**
- **Dependabot does not see this version.** It moves the installer, not what
  the installer is told to fetch, so a Cosign 2.6.7 is somebody's to notice.
- **Cosign 2 ends some day,** and the move then has less choice of when.
- **The next release is this installer's first run here.**

## Alternatives considered

- **Cosign 3 now,** as Formancy Health took it, which publishes no image and
  signs its files in a job before anything is published. Here the image is
  pushed before it is signed, so a signature that fails leaves an image
  without one.
- **The old installer.** It keeps Cosign 2.5.2.
