# 0255 — A role that may update must be able to read

- **Status:** accepted; amended by [0257](0257-a-stored-form-that-grants-update-without-read-stays-served-and-update-is-refused-of-a-person-who-may-not-read.md): publishing, importing and approving still refuse the grant, and a stored form stays served; amends [0224](0224-a-write-decided-from-a-record-read-at-another-version-is-stale-and-nothing-is-sent.md): a grant of update without read is refused, where 0224 accepted it
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/data-core/src/policy/validate.test.ts`: update granted to a role that may not read is refused; `apps/studio/src/delete-reach.test.tsx`: the Policy step says a role that may update or delete must also be able to read. Watched failing with the grant accepted.

## Context

0224 accepted update without read: the write was decided from what was sent, and only the version guarded it. A version column's values are small integers. Delete already required read (0050) for the same reason.

## Decision

**`validatePolicy` refuses** `operations.update` granted to a role that `operations.read` does not name. Publishing, importing and approving ask `validatePolicy`. The studio's Policy step says so, and its check names the problem. A field a person may write and not read stays allowed: that is a blind field, and the person still reads the record.

A stored form with such a grant stays served, and update is refused of a person who may not read ([0257](0257-a-stored-form-that-grants-update-without-read-stays-served-and-update-is-refused-of-a-person-who-may-not-read.md)).

## Consequences

**What it buys.** An update names a version its person read. A role that cannot read cannot update.

**What it costs.**

- A published form that granted update without read stays served. A person who may not read is not offered update, and a save is refused.
- The studio cannot grant update without read.

## Alternatives considered

- **Keep 0224.** The version alone would still guard the write.
- **Refuse in the planner alone.** Publish would still store the policy, and the studio would still offer the grant.
