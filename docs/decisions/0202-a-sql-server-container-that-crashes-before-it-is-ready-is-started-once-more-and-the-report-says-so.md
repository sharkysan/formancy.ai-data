# 0202 — A SQL Server container that crashes before it is ready is started once more, and the release report says so

- **Status:** accepted; narrows [0082](0082-a-sql-server-container-that-never-becomes-ready-says-how-it-ended-and-is-given-no-memory-bound.md), which refused every second start
- **Date:** 2026-12-23
- **Deciders:** Daniel Bacher
- **Verified by:**
  `packages/data-fixtures/src/unready.integration.test.ts`, on the run's
  image of the matrix (0067): a SQL Server container whose server process is
  sent SIGABRT while it starts crashes as SQL Server crashes, is started once
  more, and the server that answers records the crash, its exit code and
  SQL Server's own account of it.
  `packages/data-fixtures/src/unready.test.ts`, "startedOnceMore": one more
  start and not two, a second crash failing with both, and none for a
  container the OOM killer, a kill or a stop ended, one that ended without an
  error, one that still runs, and one Docker does not know; and "the lines a
  report quotes": from the crash where SQL Server wrote one.
  `scripts/release-report/collect.test.mjs` and `render.test.mjs`: a server
  record without its crash is refused, and the report names every server
  started once more, and counts apart those a test crashed. Watched failing on 2026-12-23 with each undone.

## Context

SQL Server 2025 sometimes crashes in its first seconds on GitHub's runners.
0082 counted two such starts on 17 October 2026 and made the next one say how
it ended. Three did, on 22 and 23 December 2026 (runs 51127533518,
51296664369 and 51322837550), each the server of data-server's
`src/routes/entra.integration.test.ts`: exit code 1, not the OOM killer, and
a core dump SQL Server's own crash handler took. Each made a run red in which
every other suite was green, twice on `main`; the one whose failed jobs were
run again passed.

The reason was not in the report. SQL Server writes it, the signal and the
stack, and then its crash handler writes some three hundred lines more; 0082
quotes the last forty.

0082 turned a second start down: "CI would be green and nothing would be
learned". What it feared is the silence, not the start.

## Decision

**A SQL Server container that crashed before it said it was ready is started
once more, and the run says so.**

- **Crashed means it ended by itself with an error:** Docker says it stopped,
  not by the OOM killer, with an exit code between 1 and 128. A kill or a
  stop from outside, memory that ran out, a server too slow for its two
  minutes and a container somebody removed fail the start as before: each
  says something about the machine that a second start would hide.
- **Once.** A second crash fails the start with both accounts.
- **The run says it three times.** The job's log as it happens; the server's
  record, with the exit code, the moments and the lines; and the release
  report's *Tested on*, which names the image, the file and the job of every
  server started once more, or says that none was. The ones data-fixtures'
  own test crashes on purpose, on every image in every run, are counted
  there and not listed: a real one would be lost among them.
- **A report quotes a crash from where it begins:** forty lines from SQL
  Server's "This program has encountered a fatal error", and the last forty
  of a container that wrote none.

## Consequences

**What it buys.** A crash of SQL Server's is no longer a red run about
something else, and the next one names its signal and its stack.

**What it costs.**
- **A green run may hold a crash.** Whoever reads only the colour does not
  see it; it is in the report, and nothing fails when it comes more often.
- **A server that crashes every other start would pass three runs in four.**
  That is the price of any second start, and the report is where it shows.
- **A mistake that ends the container with an error is made twice** before it
  fails: a certificate that cannot be made, a password refused. Some seconds.
- **The cause is still not known.** Nothing here looks for it. All five were
  2025, four with a certificate of their own, and no crash was seen on a
  workstation.
- **Only the starts data-fixtures makes.** A SQL Server compose starts, in
  the getting-started journey, and one that crashes after it was ready, fail
  as before.
- **One more SQL Server start in data-fixtures' suite**, on every image of
  the matrix, crashed and started again: 21 s on 2019, 32 s on 2022 and 25 s
  on 2025, on a workstation, 2026-12-23.

## Alternatives considered

- **Running the failed jobs again by hand**, as until now. Nobody learns
  more from it, and a release waits for the person who does it.
- **Every failed start once more**, whatever ended it. A runner out of memory
  would then look like a slow one.
- **vitest's `retry`.** It repeats a test, not the hook that starts the
  server, and says nothing of it in the report.
- **SQL Server 2022 for the Entra file.** It resets a connection that opens
  with TLS on Linux, which is what the file is about (0074).
- **A SQL Server that is always there**, on a machine of its own. Every run
  would share one state, and a database on the network is one more thing to
  keep, pay for and lock.
