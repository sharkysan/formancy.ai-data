# 0023 — The audit trail is operational, never holds a value, and is not evidence

- **Status:** accepted; extended by [0031](0031-an-answer-lost-after-a-write-is-unknown.md): an unknown create is named by the record it would have made, and a write answered from an earlier sending is `repeated`; extended by [0033](0033-the-administrator-plane-is-audited.md): the administrator's plane is audited too, every event names its plane, and a path that is not a form id is recorded as no form; extended by [0044](0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md): a list of records is audited as `list`, with no record and never its search, sort or parent; extended by [0045](0045-the-runtime-plane-lists-the-forms-a-person-may-read-and-nothing-about-the-others.md): the menu of forms is audited as `form-list`, naming no form, version or record; extended by [0050](0050-a-record-is-deleted-one-at-a-time-by-its-token-and-the-version-its-person-read.md): a delete is audited as `delete`, by the record's keyed hash, the only trace of which record went; extended by [0079](0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md): the runtime operation `export`, and `rows` on every runtime event: for an export the records its file holds, or held when it was refused, and `null` for every other operation; extended by [0112](0112-a-policy-holds-a-state-field-to-the-moves-it-lists.md): `moved` on every runtime event, whether a create or an update moved its policy's state field, never from where or to where; extended by [0113](0113-a-form-over-versions-changes-the-open-one-from-a-date.md): the runtime operation `supersede`, a change from a date, naming the version addressed; extended by [0155](0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md): a save is one event, `operation: 'save'`, naming its record by its keyed hash, its `rows` counting its row changes and never naming one, nor any child form, token or ref; extended by [0161](0161-the-runtime-plane-runs-an-action-once-per-write-id-under-a-deadline-and-never-queues-it.md): a run of an action is audited as `action`, naming the action once the form binds it and the record by its keyed hash, and never an answer; extended by [0165](0165-an-action-runs-over-a-selection-of-up-to-a-page-of-records-in-one-transaction-locked-in-key-order-all-or-nothing.md): a run over a selection names every record by its keyed hash in `records`, `null` without an audit key, their count in `rows`, and no `record`; extended by [0173](0173-chosen-records-are-deleted-each-on-its-own-with-one-answer-per-record.md): a delete of chosen records is one event, `operation: 'delete-chosen'`, naming every record by its keyed hash in `records`, their count in `rows`, no `record`, and what became of each by its code in `outcomes`; extended by [0175](0175-chosen-records-are-changed-each-on-its-own-to-the-values-given-in-fields-a-policy-names.md): a change of chosen records is one event, `operation: 'update-chosen'`, shaped as a delete of them is, with no `moved`; extended by [0183](0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md): a check of a file's lines is one event counting its lines in `rows`; a create of them one event, `operation: 'create-lines'`, naming each record created by its keyed hash in `records` and what became of each line by its code in `outcomes`; a read of a lost answer one event, `repeated` or `not-kept`; never a cell, a header or a line's number; extended by [0228](0228-what-a-server-is-given-is-read-strictly-and-what-it-leaves-unprotected-is-said-at-its-start.md): the audit key is 32 bytes at least
- **Date:** 2026-10-09
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/data-server/src/routes/runtime.test.ts`, "the
  operational audit trail" — one event per request with actor, operation, form,
  published version, status and outcome, and none of the submitted answers or
  the record token (watched failing with the raw token recorded); refusals by
  the code their response carried, and an unauthenticated request with no
  actor; a record named only by a keyed hash, and not at all without a key; a
  sink that throws does not fail the request. `src/audit.test.ts` — the default
  sink writes one structured line per event.

## Context

Plan section 12 asks for operational audit events — actor, form and binding
version, operation, time, result, redacted record reference — and for complete
business records never to be copied into logs. It also says the honest part: a
separate audit sink and the customer's database are not one transaction, and
the first release must not be marketed as tamper-proof or regulated-system
compliant.

A record token spells its key: `k1:1,7` is tenant 1, customer 7. Hashing it
does not hide it, because a key is usually small enough to try every value.

## Decision

The runtime plane emits one `AuditEvent` per request, from an `onResponse`
hook, so every ending — success, refusal, a database out of reach — is recorded
without each branch remembering to. An event carries the actor, the operation,
the form, the published version it was served from, the HTTP status and the
stable outcome code. **Never a value**: no answers, no fields, no record.

A record is named by HMAC-SHA-256 of its token under an audit key the operator
supplies, truncated to 32 hex characters. Without a key, the record is `null`:
nothing rather than a reference that only looks redacted.

Where events go is a port, `AuditSink`. The default writes a structured log
line. A sink that throws is logged and does not fail the request: by then the
write it describes has committed or not, and refusing to answer would hide which.

## Consequences

**What it buys.** An operator can answer who did what to which form version,
when, and how it ended, and correlate repeated operations on one record when a
key is configured — without the trail becoming a second, unpermissioned copy of
the customer's data.

**What it costs.** It is not evidence. The event is written after the database
commits, by a different system, so a crash between the two loses the event, and
nothing stops a privileged operator editing the log. Customers needing atomic,
tamper-evident audit need a transactional outbox in their own database or their
own service (plan section 12), and this record says so in as many words. Without
an audit key, two events about one record cannot be told to be about the same
record.

**What it forecloses.** Logging submitted values for debugging. A deployment
that wants them writes its own sink, knowingly.

## Alternatives considered

**A plain SHA-256 of the record token.** Rejected: reversible by trying keys.

**Fail the request when the sink fails.** Rejected: the write has already
happened or not; the person would be told something failed that did not.

**Write the event in the customer's database transaction.** The right answer for
evidence, and out of scope for the first release, which cannot write tables the
customer did not approve.
