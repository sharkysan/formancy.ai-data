# 0253 — The PostgreSQL through-parent race stays, because locking the parent needs UPDATE

- **Status:** accepted; records the residual [0043](0043-a-child-forms-rows-are-reached-only-through-a-parent-its-policy-admits.md) and [0050](0050-a-record-is-deleted-one-at-a-time-by-its-token-and-the-version-its-person-read.md) already measured
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** the through suites' `moved-parent` case, which still expects PostgreSQL to write and SQL Server to answer not-found. This record changes no statement. A change that closed the race would fail that case until the expectation moved with it.

## Context

On PostgreSQL an update or a delete that waits for its row while another transaction moves the row's parent out of the through scope is carried out, where SQL Server answers not found. The locating WHERE already has an EXISTS for the parent. The parent is read from the statement's snapshot; EvalPlanQual does not re-check the EXISTS after the wait. A JOIN would use the same snapshot. `for share of "p"` closes the race, measured, and needs UPDATE on the parent and locks the parent's row on every child write. 0043 declined that. A second statement after the wait would be a second decision, which 0043 also declined.

## Decision

**The race stays.** No half-lock is shipped. The EXISTS stays in the statement. FOR SHARE is not added. The parity case stays as it is.

## Consequences

**What it buys.** A child write still needs no UPDATE on the parent, and does not lock the parent on every write.

**What it costs.** On PostgreSQL, under READ COMMITTED and REPEATABLE READ, an update or a delete that waits while the parent is moved out of scope can still land. SQL Server answers not-found. The through suites hold that difference.

## Alternatives considered

- **`for share of "p"`.** Closes the race; needs UPDATE on the parent; locks the parent on every child write. Declined in 0043 and again here.
- **A JOIN in place of EXISTS.** Same snapshot, same race.
- **A second statement after the wait.** Two decisions, and a window between them.
