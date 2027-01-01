# 0255 — A role that may update must be able to read

- **Status:** accepted; amends [0224](0224-a-write-decided-from-a-record-read-at-another-version-is-stale-and-nothing-is-sent.md): a grant of update without read is refused, where 0224 accepted it
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/data-core/src/policy/validate.test.ts`: update granted to a role that may not read is refused; `apps/studio/src/delete-reach.test.tsx`: the Policy step says a role that may update or delete must also be able to read. Watched failing with the grant accepted.

## Context

0224 accepted update without read: the write was decided from what was sent, and only the version guarded it. A version column's values are small integers. Delete already required read (0050) for the same reason.

## Decision

**`validatePolicy` refuses** `operations.update` granted to a role that `operations.read` does not name. Publish and every read of a bundle ask `validatePolicy`, so a form that had such a grant is not served until it is republished with read. The studio's Policy step says so, and its check names the problem. A field a person may write and not read stays allowed: that is a blind field, and the person still reads the record.

The planner fits the policy before it plans, so a caller of `planUpdate` is refused the same way.

## Consequences

**What it buys.** An update names a version its person read. A role that cannot read cannot update.

**What it costs.**

- A published form that granted update without read is not served until it is republished with read for every updating role.
- The studio cannot grant update without read.
- A form published with such a grant is not served, and a save of it is refused `invalid-policy`.

## Alternatives considered

- **Keep 0224.** The version alone would still guard the write.
- **Refuse in the planner alone.** Publish would still store the policy, and the studio would still offer the grant.
