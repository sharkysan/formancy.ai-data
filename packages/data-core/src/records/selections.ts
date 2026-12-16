import type { FieldBinding, FormBindings } from '../generate/types.js'
import { buildLookupConfig } from '../lookup/config.js'
import { scopeRowFilters } from '../lookup/filters.js'
import { pickFilters, pickTerms } from '../lookup/pick.js'
import type { LookupConfig, RowFilters, RowFilterTerm } from '../lookup/types.js'
import type { MetadataSnapshot, ObjectMeta } from '../metadata.js'
import { lookupRowFilter } from '../policy/evaluate.js'
import type { FormPolicy, PolicyContext } from '../policy/types.js'
import { findObject } from '../snapshot.js'
import { rejectedSelection } from './answers.js'
import { type Holding, keptToken, narrowingChanges, narrowingTerm, willHold } from './narrowing.js'
import type { FormRecord, InvalidValues, MembershipCheck, PlanRefusal } from './plan-types.js'
import { refuse } from './prepare.js'

type LookupBinding = Extract<FieldBinding, { kind: 'lookup' }>

/*
 * What a write's selections are rechecked under before it is sent: each
 * lookup answered with a token, under its lookup's scope, as a membership
 * check the caller runs (0018). A pick is held to the lookup's condition
 * as well (0189); a value the record already holds is held to the actor's
 * filters alone, so a customer since made inactive is kept by a save that
 * does not change it, and still shows its label. A lookup narrowed by its
 * record (0190) is held to the value the record will hold where it is
 * picked or what narrows it changed, and the town an update keeps is
 * rechecked where only the region changed.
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
 * configured offers no options, so the write is refused. `narrowing` is
 * the record's terms (0190), appended after the condition's: what a check
 * of one record asks, never a file's label, whose token each line's check
 * then holds to that line's own terms.
 */
export function selectionScope(
  snapshot: MetadataSnapshot,
  bindings: FormBindings,
  policy: FormPolicy,
  context: PolicyContext,
  operation: 'create' | 'update',
  field: string,
  picked: boolean,
  narrowing: readonly RowFilterTerm[] = [],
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
  const binding = bindings.fields.find((candidate) => candidate.field === field) as LookupBinding
  return { ok: true, config, filters: pickFilters(scoped.filters, [...(picked ? pickTerms(binding) : []), ...narrowing]) }
}

/** A selection no value of the record admits (0190): refused as a token outside the lookup is, on its field, in the one sentence. */
function notAnOption(fields: readonly string[]): InvalidValues {
  return { ok: false, code: 'invalid-values', message: 'A selection is not one of the options.', fieldErrors: fields.map(rejectedSelection) }
}

/** Why an update cannot recheck a lookup its narrowing field changes under: only the record as read says what it holds. */
function unread(field: string): PlanRefusal {
  return refuse(
    'record-not-read',
    `${field} is narrowed by a field this write changes, and only the record as read says what it holds: plan the write with it.`,
  )
}

/**
 * The terms `binding`'s narrowing compares, for the values the record will
 * hold (0190); `null` where one of them is empty or no value the target
 * holds, which no row is offered for; unread where only a read the
 * planner lacks could say.
 */
function narrowed(holding: Holding, binding: LookupBinding): RowFilterTerm[] | null | 'unread' {
  const terms: RowFilterTerm[] = []
  for (const pair of binding.narrowedBy ?? []) {
    const will = willHold(holding, pair)
    if (!will.known) return 'unread'
    const term = narrowingTerm(pair, will.value)
    if (term === null) return null
    terms.push(term)
  }
  return terms
}

/**
 * What the caller asks `rejects` before writing: each selection, under
 * its lookup's `selectionScope`, a pick or not as `picks` says -- and
 * where the lookup is narrowed by its record (0190), under the values the
 * record will hold (`holding`), when the selection is picked or a field
 * narrowing it changes. A narrowed lookup the write does not send, whose
 * narrowing changes under it, is checked with the token the record keeps.
 * A selection whose lookup cannot be scoped cannot be rechecked, and the
 * request is refused; one whose narrowing has no value is not one of the
 * options, and is refused with no statement.
 */
export function membershipChecks(
  snapshot: MetadataSnapshot,
  bindings: FormBindings,
  policy: FormPolicy,
  context: PolicyContext,
  operation: 'create' | 'update',
  selections: ReadonlyArray<[string, string]>,
  picks: Picks,
  holding: Holding,
): { ok: true; checks: MembershipCheck[] } | PlanRefusal | InvalidValues {
  const selected = new Map(selections)
  const checks: MembershipCheck[] = []
  const refused: string[] = []
  for (const binding of bindings.fields) {
    if (binding.kind !== 'lookup') continue
    const { field } = binding
    const sent = selected.get(field)
    const narrows = (binding.narrowedBy ?? []).some((pair) => narrowingChanges(holding, pair))
    // A selection sent is checked as before, narrowed where it is picked or its narrowing changes; one kept, only where its narrowing changes.
    const kept = sent === undefined && narrows ? keptToken(holding, binding) : undefined
    if (kept !== undefined && !kept.known) return unread(field)
    const token = sent ?? (kept?.known === true ? kept.token : null)
    if (token === null) continue
    const pick = sent !== undefined && picked(picks, field, sent)
    const terms = pick || narrows ? narrowed(holding, binding) : []
    if (terms === 'unread') return unread(field)
    if (terms === null) {
      refused.push(field)
      continue
    }
    const scope = selectionScope(snapshot, bindings, policy, context, operation, field, pick, terms)
    if (!scope.ok) return scope
    checks.push({ field, config: scope.config, tokens: [token], filters: scope.filters })
  }
  return refused.length > 0 ? notAnOption(refused) : { ok: true, checks }
}
