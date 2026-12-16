import type { FieldBinding, FormBindings } from '../generate/types.js'
import { buildLookupConfig } from '../lookup/config.js'
import { scopeRowFilters } from '../lookup/filters.js'
import { pickFilters, pickTerms } from '../lookup/pick.js'
import type { LookupConfig, RowFilters } from '../lookup/types.js'
import type { MetadataSnapshot, ObjectMeta } from '../metadata.js'
import { lookupRowFilter } from '../policy/evaluate.js'
import type { FormPolicy, PolicyContext } from '../policy/types.js'
import { findObject } from '../snapshot.js'
import type { FormRecord, MembershipCheck, PlanRefusal } from './plan-types.js'
import { refuse } from './prepare.js'

/*
 * What a write's selections are rechecked under before it is sent: each
 * lookup answered with a token, under its lookup's scope, as a membership
 * check the caller runs (0018). A pick is held to the lookup's condition
 * as well (0189); a value the record already holds is held to the actor's
 * filters alone, so a customer since made inactive is kept by a save that
 * does not change it, and still shows its label.
 */

/**
 * Which of a write's selections are picks (0189). `every`: a create's,
 * each value it holds chosen now -- a form's, a duplicate's, a file's line
 * -- and a change of chosen records', which sets one value on every
 * record. Otherwise those that differ from `asRead`, the record as read
 * for this actor, at the version `version` the write is guarded by: an
 * update's, and a change from a date's against the version it ends.
 */
export type Picks =
  { readonly every: true } | { readonly every: false; readonly record: string; readonly version: string; readonly asRead: FormRecord | undefined }

/** Every selection a pick: a create's, and a change of chosen records'. */
export const EVERY_PICK: Picks = { every: true }

/**
 * Whether `field`'s selection `token` is a pick. Whatever cannot be
 * compared with the record as read is one -- no read; a read of another
 * record; a read at another version, which the guarded statement will
 * answer stale whatever is checked; a field this actor may not read, whose
 * value comparing would tell them whether they had guessed it -- so the
 * stricter check is made, never the looser.
 */
function picked(picks: Picks, field: string, token: string): boolean {
  if (picks.every) return true
  const { asRead, record, version } = picks
  if (asRead === undefined || asRead.record !== record || asRead.version !== version) return true
  return !Object.hasOwn(asRead.answers, field) || asRead.answers[field] !== token
}

/**
 * A lookup's options as this actor may select them in a write: the config
 * derived from the bindings and their snapshot, and the actor's filters on
 * the lookup's target -- with the lookup's condition appended where the
 * selection is `picked` (0189). What a selection is rechecked under, and
 * what a file's label is looked up under (0184), a pick, so a label never
 * reaches a row the actor could not pick. A lookup that cannot be
 * configured offers no options, so the write is refused.
 */
export function selectionScope(
  snapshot: MetadataSnapshot,
  bindings: FormBindings,
  policy: FormPolicy,
  context: PolicyContext,
  operation: 'create' | 'update',
  field: string,
  picked: boolean,
): { ok: true; config: LookupConfig; filters: RowFilters } | PlanRefusal {
  const filter = lookupRowFilter(policy, context, bindings, operation, field)
  if (!filter.ok) return filter
  let config: LookupConfig
  try {
    config = buildLookupConfig(bindings, field, { snapshot })
  } catch (error) {
    // buildLookupConfig throws an Error naming what it refused, and nothing else.
    return refuse('invalid-bindings', `${field} cannot be rechecked: ${(error as Error).message}`)
  }
  // buildLookupConfig found the target in this snapshot, or it would have thrown.
  const scoped = scopeRowFilters(findObject(snapshot, config.target) as ObjectMeta, filter.filter, `lookups.${field}`)
  if (!scoped.ok) return scoped
  // buildLookupConfig found the field a lookup, or it would have thrown.
  const binding = bindings.fields.find((candidate) => candidate.field === field) as Extract<FieldBinding, { kind: 'lookup' }>
  return { ok: true, config, filters: picked ? pickFilters(scoped.filters, pickTerms(binding)) : scoped.filters }
}

/**
 * What the caller asks `rejects` before writing: each selection, under
 * its lookup's `selectionScope`, a pick or not as `picks` says. A
 * selection whose lookup cannot be scoped cannot be rechecked, and the
 * request is refused.
 */
export function membershipChecks(
  snapshot: MetadataSnapshot,
  bindings: FormBindings,
  policy: FormPolicy,
  context: PolicyContext,
  operation: 'create' | 'update',
  selections: ReadonlyArray<[string, string]>,
  picks: Picks,
): { ok: true; checks: MembershipCheck[] } | PlanRefusal {
  const checks: MembershipCheck[] = []
  for (const [field, token] of selections) {
    const scope = selectionScope(snapshot, bindings, policy, context, operation, field, picked(picks, field, token))
    if (!scope.ok) return scope
    checks.push({ field, config: scope.config, tokens: [token], filters: scope.filters })
  }
  return { ok: true, checks }
}
