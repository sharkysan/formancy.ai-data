# 0257 — A stored form that grants update without read stays served, and update is refused of a person who may not read

- **Status:** accepted; amends [0255](0255-a-role-that-may-update-must-be-able-to-read.md): publishing, importing and approving still refuse the grant per role, and a stored form stays served
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/data-server/src/routes/runtime-update-without-read.test.ts`: the grant is refused at publish, and once stored `GET /v1/forms/:id` is 200 without update for a person who may read, that person can read, a person with only update is refused the form and the save, and a person whose roles together read and update can save; `packages/data-core/src/policy/evaluate.test.ts`: `authorizeOperation`, `authorizeBulk` and `checkTransition` refuse update of a person who may not read; `packages/data-core/src/policy/validate.test.ts`: `validatePolicy` still refuses the grant and `fitPolicy` still fits it. Watched failing with the stored form refused as `invalid-policy`, and with update granted to a person who may not read.

## Context

0255 put its refusal in `validatePolicy`, which `fitPolicy` asked on every plan and `validateBundle` asked on every read. A form already stored with update granted to a role that may not read then failed as a whole: `GET /v1/forms/:id` answered 500 `corrupt-bundle`, the menu left the form out, and a save was refused `invalid-policy`. Read of that form is still one the policy can grant.

A person may hold one role that reads and another that updates. 0255 refused that pair at publish, per role.

## Decision

**Publishing, importing and approving still refuse** `operations.update` granted to a role that `operations.read` does not name, and a narrowed field's updater who may not read with the form.

**A stored form stays served.** `fitPolicy` fits it. `validateBundle` on read does not treat the grant as a corrupt bundle. The server logs the form.

**Update is decided per person.** `authorizeOperation` refuses update of a person who may not read with the form. A person with one role that reads and another that updates may do both. The same refusal covers a save, a save with its rows, a change of chosen records, a state move of an existing record, and a change from a date. The menu and `GET /v1/forms/:id` do not offer update to a person who may not read.

## Consequences

**What it buys.** A form already published is not taken off the air because one of its update grants names a role that may not read. Read of that form remains.

**What it costs.**

- A person who was deliberately allowed to update without reading can no longer do so after the update. Their save is refused, and update is not offered.
- A stored form can still grant update to a role that may not read until it is republished with read for that role.
- The studio cannot grant update without read.

## Alternatives considered

- **Keep 0255 on every read.** A stored form would answer 500 and leave the menu. Read of that form would go with it.
- **Decide per role at runtime.** A person with one role that reads and another that updates could not save.
- **Offer update and refuse only the save.** The menu and the form would offer an operation this person cannot complete.
