# 0224 — A write decided from a record read at another version is stale, and nothing is sent

- **Status:** accepted; amended by [0255](0255-a-role-that-may-update-must-be-able-to-read.md): a grant of update without read is refused at publish, and by [0257](0257-a-stored-form-that-grants-update-without-read-stays-served-and-update-is-refused-of-a-person-who-may-not-read.md): a stored form with that grant stays served; amends [0112](0112-a-policy-holds-a-state-field-to-the-moves-it-lists.md): a move over a record read at another version than the update names is answered stale before any statement, no longer left to the statement's version guard; amends [0098](0098-an-echo-the-record-moved-since-it-was-read-is-a-stale-save.md), [0113](0113-a-form-over-versions-changes-the-open-one-from-a-date.md), [0189](0189-a-lookup-offers-a-person-only-the-rows-its-condition-admits-and-a-value-already-chosen-stays-and-shows-its-label.md) and [0191](0191-a-lookup-may-be-narrowed-by-another-field-of-its-record-and-a-save-checks-the-value-the-record-will-hold.md) alike: an echo, a change from a date, a pick and a narrowed pair over such a read are not decided, and nothing is sent
- **Date:** 2026-12-25
- **Deciders:** Daniel Bacher
- **Verified by:** without a database, each watched failing with the write planned
  and left to the statement, as it was until this record:
  - `packages/data-core/src/records/transition.test.ts` -- a move over a record
    read at a newer version than the update names, and over one read at an older,
    is `stale`, one its person may make and one they may not alike;
    `supersede.test.ts`, `narrowing.test.ts`, `selections.test.ts` and
    `plan-update-echo.test.ts` hold a change from a date, a narrowed pair, a pick
    and an echo to the same, and `save.test.ts` a record and each row saved with
    it, the other reasons first.
  - `packages/data-server/src/routes/runtime-transitions.test.ts` -- a move whose
    record comes to the version named between the read and the statement is 409
    `stale`, and no update is sent: it was 200, the state set by a person whose
    roles may not set it. `runtime.test.ts`, `runtime-temporal.test.ts` and
    `runtime-bulk-update.test.ts` hold the update route and a change of chosen
    records to sending nothing.

## Context

An update is decided from the record as read and written by a statement guarded
by the version the update names ([0022](0022-the-runtime-plane-asks-the-policy-every-time.md)).
The read and the statement are two. What the planner decides from the read -- the
move a state makes, whether an answer is an echo, whether a selection is a pick,
what a narrowed lookup is held to, whether a next version starts after the open one
-- holds for the row the statement finds where both are at one version.

Where the read was at another version, five records said the same thing in turn:
not decided, since the person never saw that record, and left to the statement,
whose guard answers stale. That was true of a record that had moved on past the
version named. It was not true of a version the record had yet to reach. A version
column goes up by one, so the next one is known. An update that named it, sent
beside an ordinary update of the same person's, could be read before that update
and written after it. The guard then found the version it was told, and what had
been left to it had been decided by nobody. For a state field that was a move the
policy does not let the person make
([0112](0112-a-policy-holds-a-state-field-to-the-moves-it-lists.md)).

It needed a person signed in, with update on the form and write on its state
field, and took nothing of another tenant or of a record they may not change: row
filters are in the statement. It is in every release from 0.4.0 to 0.8.0. A review
of the code found it on 2026-12-25; no use of it is known.

## Decision

**A record read at another version than the write names is stale, and the planner
says so.** `readBehind` (`packages/data-core/src/records/prepare.ts`) is asked by
`planUpdate` and `planSupersede` before anything is decided from the read, and so
holds the update route, each record of a change of chosen records, a save of a
record and each of its rows, and a change from a date. The answer is the one the
guard gives, 409 `stale` with the same sentence. Nothing is sent.

**What the answers themselves are refused for comes first**, as it did: a field the
person may not write, a value no codec takes. Those do not depend on the read.
In a save of a record with its rows `stale` comes last of all parts' reasons, as
the guard's did: a row somebody deleted moves the record too, and it is the row
the person is to be shown.

**The statement keeps its guard.** The record may move between the read and the
statement, and then the guard is what says stale. The two together leave no write
decided from one state and made over another.

**Without a read there is nothing to compare.** A person who may update and not
read gets no read; a move of theirs is refused, as 0112 says, and the rest is as
the records it amends say.

## Consequences

**What it buys.** A move is made by who may make it, whatever is sent and when. One
rule, asked in one place, where five records each left the same case to the
statement.

**What it costs.**
- A write that was stale is now told so after one read and no statement; whoever
  counts statements in the database sees fewer.
- The audit event of such an update names no move: `moved` is `null`, where it was
  `true` for one that was then stale.
- A person who may update and not read is not covered by the read, and a deployment
  that gives such a grant should know that a version is a small number.

## Alternatives considered

- **The state's old value in the statement's WHERE as well.** It would hold the move
  even with no read to compare, and only the move: an echo, a pick and a narrowed
  pair would still be decided from another record's state.
- **The read and the statement in one transaction, the row locked by the read.** It
  would hold everything, and take a lock for as long as the checks between them
  run, lookups among them, on every update.
- **Versions nobody can guess.** SQL Server's `rowversion` is close to it and is the
  database's; a column that counts is the deployment's own, and every form that has
  one would have to change.
