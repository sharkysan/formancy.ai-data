# 0254 — A delete is refused when a table it reaches has row security the snapshot records

- **Status:** accepted; amended by [0256](0256-a-stored-form-whose-delete-row-security-refuses-stays-served-and-a-stale-key-set-does-not-take-health-down.md): a stored form whose delete this record refuses stays served, and only delete is not offered; amends [0051](0051-a-delete-reaches-other-tables-only-through-foreign-keys-the-policy-names.md): a cascade or a cleared reference still ignores row security in the database, and a grant of delete is refused when the snapshot says that security applies or cannot be established on a table past the root
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/data-core/src/policy/cascades.test.ts`: a cascade or a SET NULL onto a table whose `rowSecurity` is `applies` or `unknown` refuses the grant, and the root's own row security does not; `packages/data-core/src/drift/referrers.test.ts`: row security that appears on a reached table stops delete. Watched failing with the grant accepted.

## Context

0051 measured that a cascade deletes the rows it reaches whatever the account's row security says. The database cascade cannot be intercepted. Publish and every read of a bundle already refuse a delete the snapshot cannot vouch for.

## Decision

**`deleteProblems` and `deleteReview` refuse a grant of delete** when a table past the root that the delete removes rows of, or whose reference it clears, has `rowSecurity` `applies` or `unknown`. The root's own row security does not refuse: the delete statement meets it on the row it names. A policy that grants nobody delete is unchanged.

**Drift stops delete** when that row security appears, or can no longer be told, on such a table after publication, where the policy lets somebody delete.

The adapter suites still characterise the database: they turn row security on after the snapshot, so the publish check does not see it. The residual is that window, until drift is reviewed.

## Consequences

**What it buys.** A policy cannot grant delete that would cascade, or clear a reference, into rows the snapshot says the account's row security hides or cannot tell.

**What it costs.**

- A form whose reached table has row security cannot offer delete until that security is gone from the snapshot, or nobody is granted delete.
- Row security turned on after the snapshot still lets the database cascade until drift is reviewed. The adapter characterisation stays.
- The fixture's sales tables that cascade have `rowSecurity: 'none'`. The customer's SQL Server row security does not refuse an order delete: that key is NO ACTION.

## Alternatives considered

- **Refuse at delete time by reading the reached rows.** The cascade runs as the table's owner; the deleting account may see none of those rows, so a read cannot decide.
- **Intercept the database cascade.** Neither engine offers that.
- **Leave 0051 as it was.** The grant would still be accepted over a snapshot that already says the security applies.
