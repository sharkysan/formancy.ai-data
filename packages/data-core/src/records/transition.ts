import type { FormBindings } from '../generate/types.js'
import { checkTransition, stateField } from '../policy/evaluate.js'
import type { FormPolicy, PolicyContext } from '../policy/types.js'
import { sentence } from '../sentence.js'
import type { FormRecord, PlanRefusal } from './plan-types.js'
import { refuse } from './prepare.js'
import type { RecordValue } from './types.js'

/*
 * The move a create or an update makes of a policy's state field (0112),
 * decided from what the planner is about to write: the field's column
 * among the values, against the record as read at the version the update
 * names, which the planner holds the read to before it asks this
 * (`readBehind`) and the statement holds the row to: the state the move
 * starts from is the state the write finds, or the write is stale.
 */

/** Whether a planned write moves the state field: `null` when its policy names no moves. */
export type PlannedMove = { ok: true; moved: boolean | null } | PlanRefusal

/**
 * The move writing `values` makes of the state field, or why it is no
 * move this actor may make. No move without a rule (`moved: null`), with
 * the field not written, or written with the value the record already
 * holds (`false`). No move ends at NULL, so emptying the field is refused;
 * a create that writes NULL starts nowhere, as one that leaves the field
 * to its default starts where the schema puts it. `asRead` is the record
 * as read before an update, `undefined` when it could not be, and `null`
 * on create, whose move starts from nothing; a stored NULL starts from
 * nothing too. An update whose record could not be read cannot say where
 * the field moves from, and is refused, as the move could not be checked.
 */
export function planMove(
  policy: FormPolicy,
  context: PolicyContext,
  bindings: FormBindings,
  values: readonly RecordValue[],
  asRead: FormRecord | null | undefined,
): PlannedMove {
  const field = stateField(policy)
  if (field === null) return { ok: true, moved: null }
  const binding = bindings.fields.find((candidate) => candidate.field === field)
  if (binding === undefined || binding.kind !== 'column') return { ok: true, moved: null }
  const written = values.find((value) => value.name === binding.column)
  if (written === undefined) return { ok: true, moved: false }
  if (asRead === undefined)
    return refuse('transition-denied', sentence('{field} moves only from where the record is, and this record could not be read to say.', { field }))
  const held = asRead === null ? null : asRead.answers[field]
  const from = held === null || held === undefined ? null : String(held)
  const to = written.value === null ? null : String(written.value)
  if (from === to) return { ok: true, moved: false }
  if (to === null) return refuse('transition-denied', sentence('{field} may not move from where it is to no value: every move ends at one.', { field }))
  const decision = checkTransition(policy, context, bindings, from, to)
  return decision.ok ? { ok: true, moved: true } : refuse(decision.code, decision)
}
