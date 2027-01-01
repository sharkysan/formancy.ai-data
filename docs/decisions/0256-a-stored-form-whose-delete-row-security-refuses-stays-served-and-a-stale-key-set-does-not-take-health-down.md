# 0256 — A stored form whose delete row security refuses stays served, and a stale key set does not take `/health` down

- **Status:** accepted; amends [0254](0254-a-delete-is-refused-when-a-table-it-reaches-has-row-security-the-snapshot-records.md): publishing, importing and approving still refuse the grant, and a stored form stays served without delete; amends [0251](0251-a-failed-key-set-reload-keeps-the-previous-set-and-health-says-the-keys-are-stale.md): a failed reload still keeps the previous set and `/health` still says the keys are stale, and answers 200
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `packages/data-server/src/routes/runtime-deletes.test.ts`: a snapshot with unknown row security and a `row-security` gap, a form with cascades, is refused at publish, and once stored `GET /v1/forms/:id` is 200 without delete, delete is refused, and the form is in the menu; `packages/data-core/src/records/menu.test.ts`: `grantedOperations` leaves delete out and keeps read, create and update; `packages/data-server/src/app.test.ts`: `/health` stays 200 with `identityKeysStale: true` while the getter is true. The `container` job checks the same 200 after a malformed file. Watched failing with `deleteProblems` left in every read of a bundle, and with `/health` answering 503.

## Context

0254 put its row-security refusals in `deleteProblems`, and `policyProblems` asked `deleteProblems` on every read of a bundle. A form already stored with such a grant then failed validation: `GET /v1/forms/:id` answered 500 `corrupt-bundle`, and the menu left the form out. Read, create and update of that form are still ones the snapshot can vouch for.

0251 made `/health` answer 503 while a key set was stale. The image `HEALTHCHECK` and an orchestrator treat 503 as down. A restart with the same bad key file fails to start. The previous set still verifies tokens, so the process is still serving.

0255 still refuses the grant at publish. A stored form that grants update without read stays served ([0257](0257-a-stored-form-that-grants-update-without-read-stays-served-and-update-is-refused-of-a-person-who-may-not-read.md)).

## Decision

**Publishing, importing and approving still refuse** a form whose delete reaches a table whose row security is unknown or applies. **A stored form stays served.** Read, create and update remain. Only delete is not offered, and `planDelete` refuses it, as it already asks `deleteProblems`.

**`/health` stays 200** while the server answers requests, and includes `identityKeysStale: true` after a failed key reload. The failure is logged. A later successful read clears the mark.

## Consequences

**What it buys.** A form already published is not taken off the air because its delete cannot run. A failed key reload is visible on `/health` without a probe treating the server as dead.

**What it costs.**

- A stored form can still grant delete in its policy while the snapshot says a reached table's row security applies or cannot be told. Delete is not offered and is refused until the form is republished without that grant, or the snapshot no longer says so.
- After a failed reload the previous set, a revoked key included, still verifies tokens until the file is fixed and read again. `/health` says so and stays 200, so a probe that reads only the status does not restart the process.
- A one-key setting has no reload, so `/health` stays ok.

## Alternatives considered

- **Keep 0254's check on every read.** A stored form would answer 500 and leave the menu. Read, create and update of that form would go with it.
- **Keep 0251's 503.** The image and an orchestrator would restart a server that is still serving, and a restart with the same bad file would fail to start.
- **Refuse every token after a failed reload.** That is the outage 0059 refused.
- **Change 0255.** Publishing still refuses update without read. A stored form with that grant is 0257's.
