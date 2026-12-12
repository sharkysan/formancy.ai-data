# 0022 — The runtime plane asks the policy on every request, and removes only the echo it can prove

- **Status:** accepted; narrowed by [0031](0031-an-answer-lost-after-a-write-is-unknown.md): a lost write's 502 names the record and version it addressed, a read never answers one, and a write that arrives again with its write id is answered with the first sending's answer; narrowed by [0040](0040-instants-and-times-are-read-to-the-shape-and-an-unedited-one-is-never-written.md): the planner removes an unedited instant or time the actor may write too, when it equals the record as read at the version the update names, and an update carrying one is refused with the read's own answer when that read failed; extended by [0041](0041-the-runtime-refuses-what-drift-blocks.md): drift is asked on every record request and when a form is opened, which asks the database, and the policy before any statement; a lookup asks neither; extended by [0044](0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md): a list of records asks the policy on every request as a read does, and is decided over the description its own statement carries; extended by [0045](0045-the-runtime-plane-lists-the-forms-a-person-may-read-and-nothing-about-the-others.md): the menu of forms asks the policy of every form on every request and asks no database, and `GET /v1/forms/:id` starts from the same `grantedOperations`; extended by [0050](0050-a-record-is-deleted-one-at-a-time-by-its-token-and-the-version-its-person-read.md): the delete route asks the policy before any statement, and `GET` offers an operation by `offers()`, where an absent flag is not offered, no longer by `!== false`; narrowed by [0098](0098-an-echo-the-record-moved-since-it-was-read-is-a-stale-save.md): an echo of a field the actor may not write, sent with a version the record no longer holds, is removed whatever its value, and the guarded statement answers the save stale; extended by [0112](0112-a-policy-holds-a-state-field-to-the-moves-it-lists.md): a create or an update that changes a policy's state field is a listed move for one of the actor's roles, from the record as read at the version the update names, or 403 `transition-denied` before any statement; extended by [0117](0117-a-form-names-what-each-write-accepts-and-a-host-page-sends-nothing-none-accepts.md): `GET /v1/forms/:id` names the fields each write it offers accepts from this person, by the over-posting check, and the host page sends no field in neither list, so its echo is never this page's to remove; narrowed by [0156](0156-a-trigger-can-refuse-a-write-in-words-the-person-reads.md): one database refusal reaches the person in words the server did not write -- a write a trigger refuses with a message starting `formancy: refused: ` is 422 `declined` with the rest of that message, which no log line or audit event holds; narrowed by [0183](0183-a-files-lines-are-checked-then-created-each-on-its-own-a-page-at-a-time-with-one-answer-per-line.md): a file's line is read into a create's answers by the server, and a column of it the person may not write is said as not written rather than refused as over-posting; the routes of a file's lines ask the policy, the grant and the create's, before any statement
- **Date:** 2026-10-09
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/data-server/src/routes/runtime.test.ts` — no token
  is 401 and an actor the policy grants nothing is 403; a read returns the
  answers the generated form holds, integers as numbers; a create removes the
  empty echo of fields the actor may not write, takes the tenant from the token
  and checks a lookup selection against the database before writing; a
  submitted tenant is over-posting and nothing is written; a rejected selection
  is a field error and a lookup that cannot answer refuses the save; codec
  errors and database refusals reach the person by field, never repeating a
  value; an ambiguous write is 502 saying it may have been saved; an update
  removes an unchanged echo and refuses a changed one; a stale version is 409;
  lookups are searched and resolved under the policy for the operation the form
  is open for. Watched failing with every echo removed regardless of value.

## Context

formancy's renderers submit every field, disabled ones included. The policy
(0011) calls a submitted field the actor may not write over-posting, and the
planner (0018) refuses it. So a form saved exactly as a renderer submits it
would be refused every time — the tenant, a creation timestamp, a key — unless
something removes the echo. Removing it blindly would turn over-posting into
something silently ignored, which is the failure the policy exists to stop.

## Decision

Every runtime route verifies the host token, loads the published bundle
re-validated (0019), and asks the policy and the planner what this actor may do
— on every request; nothing is cached per actor.

**Only a provable echo is removed.** For each submitted field, the policy is
asked whether this actor may write it (`checkSubmittedFields`, one key at a
time, so the rule is the policy's and not restated). If not: on create, the
field is removed when it is empty; on update, when it equals what the record
holds now, read first. Any other value reaches the planner and is refused.

**A selection is checked against the database before any write**, and a lookup
that cannot answer refuses the save — closed, as formancy's own membership
port is (formancy.ai 0077).

**Database refusals are translated**, by field where the engine names a column
the form binds, with the server's own words: SQL Server's messages repeat what
the person typed (0017), and none of that reaches the response. An ambiguous
write is 502 and says it may have been saved; nothing retries it.

**Lookups take the operation the form is open for**, because the policy's row
filter for a lookup depends on it (0011).

## Consequences

**What it buys.** A form saves exactly as formancy's renderers submit it, and a
changed read-only value — tampering, or a client that read an old version — is
refused rather than ignored.

**What it costs.** Every update reads the record first, one extra query, to
tell an echo from a change; an actor who may update and not read gets no echo
removed and must send only writable fields. The policy is evaluated per
submitted key to decide echoes, which is linear in the form's size per request.
A lookup query must say which operation the form is open for, which a client
has to know.

**What it forecloses.** Silently dropping fields a person was not allowed to
change.

## Alternatives considered

**Ask the renderers to omit disabled fields.** Rejected: formancy's renderers
are not this project's to change, and a host's own client might not use them.

**Strip every field the actor may not write.** Rejected: a changed value there
would be ignored silently. The mutation that does exactly this fails the tests.

**Cache the policy decision per actor.** Rejected for now: a role revoked at the
host would keep working until the cache expired.
