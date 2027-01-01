import type { FieldBinding, FormBindings } from '../generate/types.js'
import type { StateLabel } from '../presentation/types.js'
import type { StateMoves } from '../runtime.js'
import { sentence, sentenceOf } from '../sentence.js'
import type { Sentence } from '../sentence.js'
import { byCodepoint, OPERATIONS, type ParsedFieldPolicy, type ParsedPolicy, readContext, readPolicy, type TrustedContext } from './inputs.js'
import type {
  FormPolicy,
  ForcedValues,
  PolicyContext,
  PolicyDecision,
  PolicyOperation,
  PolicyRefusal,
  PolicyRefusalCode,
  ReadableFields,
  RowFilter,
  RowFilterResult,
  RowFilterRule,
  ThroughFilters,
} from './types.js'
import { fitPolicy } from './validate.js'

/*
 * Access decisions for one published form, each pure and each fail-closed:
 * every function reads the context and the policy before deciding anything,
 * and answers with a refusal rather than a weaker answer.
 *
 * Every function that returns data — fields, a filter, values — authorises
 * and scopes the operation it serves before returning any, as the write check
 * does. `authorizeOperation` is the gate a caller is meant to pass first, but
 * a field grant does not imply an operation grant, and a caller that skipped
 * the gate must not be handed a WHERE clause and a column list regardless.
 *
 * Nothing here reads the form document. A hidden or disabled field is
 * presentation, not authorisation (plan section 11): the browser decides what
 * it shows, and a request can carry any key it likes, so every decision is
 * taken from the policy and the bindings alone.
 */

function refuse(code: PolicyRefusalCode, said: string | Sentence): PolicyRefusal {
  return { ok: false, code, ...(typeof said === 'string' ? { message: said } : sentenceOf(said)) }
}

/** What an actor granted no such operation is told, one whole sentence for each, since no two languages put the operation where English does (0243). */
const NOT_GRANTED: Readonly<Record<PolicyOperation, Sentence>> = {
  read: sentence('no role of this actor may read with this form'),
  create: sentence('no role of this actor may create with this form'),
  update: sentence('no role of this actor may update with this form'),
  delete: sentence('no role of this actor may delete with this form'),
}

/** Whether the actor holds any of the roles granted. Exact strings: no case folding, no prefix, no wildcard. */
function holds(granted: ReadonlySet<string>, actor: TrustedContext): boolean {
  for (const role of actor.roles) if (granted.has(role)) return true
  return false
}

type Prepared = { ok: true; policy: ParsedPolicy; actor: TrustedContext } | PolicyRefusal

/** The context and the policy, both read — and fitted to the form when there is one — or the refusal that says which was wrong. */
function prepare(policy: FormPolicy, context: PolicyContext, bindings?: FormBindings): Prepared {
  const trusted = readContext(context)
  if (!trusted.ok) return trusted
  const read = bindings === undefined ? readPolicy(policy) : fitPolicy(policy, bindings)
  if (read.parsed === null) return refuse('invalid-policy', read.problems.join('; '))
  return { ok: true, policy: read.parsed, actor: trusted.trusted }
}

/**
 * Each rule's column paired with the context's value for its attribute, or a
 * refusal. Never a shorter filter: dropping a rule whose attribute is missing
 * would return an empty filter, and an empty filter is every tenant's rows.
 */
function resolve(rules: readonly RowFilterRule[], actor: TrustedContext, where: string): RowFilterResult {
  const filter: Array<{ column: string; value: string }> = []
  for (const rule of rules) {
    const value = actor.attributes.get(rule.attribute)
    if (value === undefined || value === '') {
      return refuse(
        'missing-attribute',
        `${where}: ${rule.column} must equal the context's ${rule.attribute}, and the context has ${value === undefined ? 'none' : 'an empty one'}; refusing rather than filtering nothing`,
      )
    }
    filter.push({ column: rule.column, value })
  }
  return { ok: true, filter }
}

/**
 * The root's filter for an operation the actor may perform, or why they may
 * not: no role of theirs is granted it, or the context cannot scope it.
 */
function authorise(policy: ParsedPolicy, actor: TrustedContext, operation: PolicyOperation): RowFilterResult {
  // `operation` is typed, but a host may pass it on from a route name; a
  // string that is not an operation must not reach a property lookup.
  if (!OPERATIONS.includes(operation)) return refuse('operation-denied', `${String(operation)} is not an operation this release has`)
  if (!holds(policy.operations[operation], actor)) return refuse('operation-denied', NOT_GRANTED[operation])
  // An update names the version its person read (0255). Decided per person:
  // one of their roles may read, and another may update (0257).
  if (operation === 'update' && !holds(policy.operations.read, actor)) return refuse('operation-denied', NOT_GRANTED.read)
  return resolve(policy.rowFilters, actor, 'rowFilters')
}

/**
 * Each through's lookup filter resolved from the context (0043), in the
 * policy's order: what `throughFilters` scopes a read or an update with, and
 * what `authorizeOperation` asks of every operation. A missing attribute is
 * a refusal, never a shorter scope. A through over a lookup with no entry
 * resolves no rule here; fitting the policy to its form refuses it first.
 */
function resolveThrough(policy: ParsedPolicy, actor: TrustedContext): ThroughFilters {
  const through: Array<{ field: string; filter: RowFilter }> = []
  for (const field of policy.through) {
    const resolved = resolve(policy.lookups.get(field) ?? [], actor, `lookups.${field}`)
    if (!resolved.ok) return resolved
    through.push({ field, filter: resolved.filter })
  }
  return { ok: true, through }
}

/**
 * Whether the actor may read, create, update or delete records of this form.
 *
 * An operation that cannot be scoped is not authorised either: when a row
 * filter names an attribute the context lacks, this refuses, so a caller that
 * checked only this would not go on to query without the filter. So does a
 * through's filter (0043), for every operation: a read and an update carry
 * it, and a create's parent is checked under it, so a context without its
 * attribute can do none of them, and a form that offered them would refuse
 * every request.
 */
export function authorizeOperation(policy: FormPolicy, context: PolicyContext, operation: PolicyOperation): PolicyDecision {
  const prepared = prepare(policy, context)
  if (!prepared.ok) return prepared
  const scoped = authorise(prepared.policy, prepared.actor, operation)
  if (!scoped.ok) return scoped
  const through = resolveThrough(prepared.policy, prepared.actor)
  return through.ok ? { ok: true } : through
}

/**
 * Whether the actor may run the action `name` of this form (0159): a role
 * of theirs is granted it, and the run can be scoped -- the root's row
 * filter and every through resolve from the context, as for every
 * operation. Asked before any statement, as `authorizeOperation` is; the
 * policy is fitted to the form, so an action the bindings do not bind is
 * refused as the policy that names it is. Read is not asked here: every
 * role an action names is one that may read, or the policy is refused.
 */
export function authorizeAction(policy: FormPolicy, context: PolicyContext, bindings: FormBindings, name: string): PolicyDecision {
  const prepared = prepare(policy, context, bindings)
  if (!prepared.ok) return prepared
  const roles = prepared.policy.actions.get(name)
  if (roles === undefined || !holds(roles, prepared.actor))
    return refuse('operation-denied', sentence('no role of this actor may run {action} with this form', { action: name }))
  const scoped = resolve(prepared.policy.rowFilters, prepared.actor, 'rowFilters')
  if (!scoped.ok) return scoped
  const through = resolveThrough(prepared.policy, prepared.actor)
  return through.ok ? { ok: true } : through
}

/** `NOT_GRANTED` for each operation over many records. */
const BULK_NOT_GRANTED: Readonly<Record<'delete' | 'update' | 'create', Sentence>> = {
  delete: sentence('no role of this actor may delete chosen records together with this form'),
  update: sentence('no role of this actor may change chosen records together with this form'),
  create: sentence('no role of this actor may create records from a file with this form'),
}

/**
 * Whether the actor may delete (0173) or change (0175) the chosen records
 * of a page in one request, or create records from a page of a file's
 * lines (0183): a role of theirs is in the policy's `bulk.delete`,
 * `bulk.update`'s roles or `bulk.create`, and the operation is theirs and
 * can be scoped -- `operations.delete`, `operations.update` or
 * `operations.create`, the root's row filter and every through, as
 * `authorizeOperation` asks of it. Asked before any statement. The policy
 * is fitted to the form, so a grant on a form that offers no such write
 * alone, or to a role the operation's grant does not name, is refused as
 * the policy that holds it is. Each record or line is then authorised
 * again as a write of it alone, which this answers the same for. Which
 * fields a change may set is `bulkAnswers`' to hold.
 */
export function authorizeBulk(policy: FormPolicy, context: PolicyContext, bindings: FormBindings, operation: 'delete' | 'update' | 'create'): PolicyDecision {
  const prepared = prepare(policy, context, bindings)
  if (!prepared.ok) return prepared
  const bulk = prepared.policy.bulk
  const roles = operation === 'delete' ? bulk?.delete : operation === 'update' ? bulk?.update?.roles : bulk?.create
  if (roles === undefined || roles === null || !holds(roles, prepared.actor)) {
    return refuse('operation-denied', BULK_NOT_GRANTED[operation])
  }
  const scoped = authorise(prepared.policy, prepared.actor, operation)
  if (!scoped.ok) return scoped
  const through = resolveThrough(prepared.policy, prepared.actor)
  return through.ok ? { ok: true } : through
}

/**
 * What this actor may do to many records in one request, as
 * `GET /v1/forms/:id` says it before the database's own narrowing:
 * `delete` exactly where `authorizeBulk` lets them through (0173);
 * `update`, where it lets them through a change (0175), the fields of the
 * grant this actor may write on update, in the bindings' order -- each one
 * the over-posting check accepts alone, as `writableFields` lists them, so
 * a page offers no field each record would refuse -- or `null` where they
 * may change none; and `create` exactly where it lets them through a
 * create of a file's lines (0183). What a page offers is these checks'
 * answers and not a second list of them (0117).
 */
export function bulkOffered(policy: FormPolicy, context: PolicyContext, bindings: FormBindings): { delete: boolean; update: string[] | null; create: boolean } {
  const granted = readPolicy(policy).parsed?.bulk?.update?.fields ?? []
  const fields = authorizeBulk(policy, context, bindings, 'update').ok
    ? writableFields(policy, context, bindings, 'update').filter((field) => granted.includes(field))
    : []
  return {
    delete: authorizeBulk(policy, context, bindings, 'delete').ok,
    update: fields.length === 0 ? null : fields,
    create: authorizeBulk(policy, context, bindings, 'create').ok,
  }
}

/**
 * The actions this actor may run, in the bindings' order: each one
 * `authorizeAction` lets through alone, so what a page offers is that
 * check's answer and not a second list of it (0117).
 */
export function runnableActions(policy: FormPolicy, context: PolicyContext, bindings: FormBindings): string[] {
  return (bindings.actions ?? []).filter((action) => authorizeAction(policy, context, bindings, action.name).ok).map((action) => action.name)
}

/**
 * The field keys whose values the actor may see, in the form's order.
 *
 * Deny by default: a field the policy has no entry for is readable by nobody.
 * An actor who may not read — whatever fields their roles are granted — is
 * refused rather than given a column list to query with.
 */
export function readableFields(policy: FormPolicy, context: PolicyContext, bindings: FormBindings): ReadableFields {
  const prepared = prepare(policy, context, bindings)
  if (!prepared.ok) return prepared
  const { policy: parsed, actor } = prepared
  const scoped = authorise(parsed, actor, 'read')
  if (!scoped.ok) return scoped
  const fields = bindings.fields.filter((binding) => {
    const entry = parsed.fields.get(binding.field)
    return entry !== undefined && holds(entry.read, actor)
  })
  return { ok: true, fields: fields.map((binding) => binding.field) }
}

/** The field of a form a page wrote that this form never writes on each operation. */
const NEVER_WRITTEN = {
  create: '{field} is never written by this form on create',
  update: '{field} is never written by this form on update',
} as const

/**
 * Why one submitted key is over-posting, or `null` when the actor may write it.
 * A field is written per operation (0027): one the account may INSERT and not
 * UPDATE is over-posting on update, however the renderer showed it.
 */
function overPosted(
  field: string,
  binding: FieldBinding | undefined,
  entry: ParsedFieldPolicy | undefined,
  actor: TrustedContext,
  pinned: ReadonlySet<string>,
  stamped: ReadonlySet<string>,
  operation: 'create' | 'update',
): Sentence | null {
  if (binding === undefined) return sentence('{field} is not a field of this form', { field })
  // Who wrote a record, and when, is the server's to say (0153), on every operation.
  if (binding.kind === 'column' && stamped.has(binding.column))
    return sentence('{field} is stamped by the server: who wrote the record, and when, never comes from the request', { field })
  if (!binding.writes[operation]) return sentence(NEVER_WRITTEN[operation], { field })
  // On create the column is written from the context; on update a new value
  // would move the record into another tenant. Neither is the request's.
  if (binding.kind === 'column' && pinned.has(binding.column)) {
    return sentence('{field} is pinned by a row filter: its value comes from the trusted context, never from the request', { field })
  }
  if (entry === undefined || !holds(entry.write, actor)) return sentence('{field} is not writable for this actor', { field })
  return null
}

/**
 * Whether every submitted key is one this actor may write with this
 * operation — the over-posting check.
 *
 * It authorises and scopes the operation first, so a write path that calls
 * only this is still closed. A lookup that sets a pinned column is accepted
 * because the policy is refused unless the lookup's target is pinned to the
 * same attribute: a selection rechecked against `lookupRowFilter` — the lookup
 * contract's job on save — is then one of this tenant's rows, and the value it
 * carries is the context's.
 */
export function checkSubmittedFields(
  policy: FormPolicy,
  context: PolicyContext,
  bindings: FormBindings,
  operation: 'create' | 'update',
  submittedKeys: readonly string[],
): PolicyDecision {
  const prepared = prepare(policy, context, bindings)
  if (!prepared.ok) return prepared
  const { policy: parsed, actor } = prepared
  if (operation !== 'create' && operation !== 'update') return refuse('operation-denied', `${String(operation)} submits no values`)
  const scoped = authorise(parsed, actor, operation)
  if (!scoped.ok) return scoped

  const pinned = new Set(parsed.rowFilters.map((rule) => rule.column))
  const stamped = new Set((bindings.stamps ?? []).map((stamp) => stamp.column))
  const reasons: Sentence[] = []
  for (const key of [...new Set(submittedKeys)].sort(byCodepoint)) {
    const binding = bindings.fields.find((candidate) => candidate.field === key)
    const reason = overPosted(key, binding, parsed.fields.get(key), actor, pinned, stamped, operation)
    if (reason !== null) reasons.push(reason)
  }
  const [only, ...more] = reasons
  if (only === undefined) return { ok: true }
  // Several are said in one message, which no one text is the whole of: each has its own, and is said alone.
  return refuse('over-posting', more.length === 0 ? only : reasons.map((reason) => reason.message).join('; '))
}

/**
 * The field keys this actor may write with this operation, in the bindings'
 * order: each one the over-posting check accepts alone, so what a page may
 * offer and send is that check's answer and not a second list of it (0117).
 * Empty when the operation is not this actor's or cannot be scoped.
 */
export function writableFields(policy: FormPolicy, context: PolicyContext, bindings: FormBindings, operation: 'create' | 'update'): string[] {
  return bindings.fields.filter((binding) => checkSubmittedFields(policy, context, bindings, operation, [binding.field]).ok).map((binding) => binding.field)
}

/**
 * The root table's filter for an operation this actor may perform: every
 * pinned column equal to the context's value. On read and update it is the
 * WHERE clause; on create, the values `forcedValues` writes.
 *
 * Empty only when the policy says `rowFilters: []`; a missing attribute is a
 * refusal, never a shorter filter. An actor not granted the operation is
 * refused, so a filter is never the only thing standing between a caller and
 * a query it was not allowed to run.
 */
export function rowFilter(policy: FormPolicy, context: PolicyContext, operation: PolicyOperation): RowFilterResult {
  const prepared = prepare(policy, context)
  if (!prepared.ok) return prepared
  return authorise(prepared.policy, prepared.actor, operation)
}

/**
 * The filter on a lookup's TARGET table, for the operation whose form offers
 * it: the options it lists, and the membership a selection is rechecked
 * against on save. A lookup token is a reference, not a permission (plan
 * section 9).
 *
 * The operation is authorised and the root scoped first. The policy is fitted
 * to the form, as for the write check, because whether a target must be
 * pinned depends on which root columns the lookup sets: the options are
 * listed before anything is saved, and a save refused afterwards would not
 * take back a list of every tenant's rows.
 *
 * A lookup the policy has no entry for offers nothing; `[]` is how a policy
 * says its target is shared. Searching a lookup reads the target's rows, so
 * an actor who may neither read nor write the field is refused.
 */
export function lookupRowFilter(
  policy: FormPolicy,
  context: PolicyContext,
  bindings: FormBindings,
  operation: PolicyOperation,
  lookupField: string,
): RowFilterResult {
  const prepared = prepare(policy, context, bindings)
  if (!prepared.ok) return prepared
  const { policy: parsed, actor } = prepared
  // A delete writes no field and selects nothing (0050): no lookup's options are its to search.
  if (operation === 'delete') return refuse('operation-denied', 'a delete has no lookup to search')
  const scoped = authorise(parsed, actor, operation)
  if (!scoped.ok) return scoped
  const rules = parsed.lookups.get(lookupField)
  if (rules === undefined)
    return refuse('unknown-lookup', sentence('the policy says nothing about which rows {field} may offer, so it offers none', { field: lookupField }))
  const entry = parsed.fields.get(lookupField)
  if (entry === undefined || !(holds(entry.read, actor) || holds(entry.write, actor))) {
    return refuse('field-denied', sentence('this actor may neither read nor write {field}, so its options are not theirs to search', { field: lookupField }))
  }
  return resolve(rules, actor, `lookups.${lookupField}`)
}

/**
 * The filters a policy's `through` puts on the root (0043): for each lookup
 * it names, in the policy's order, that lookup's filter on its target,
 * resolved from the context. A root row exists for the operation only where
 * the row each of these lookups references is one its filter admits.
 *
 * The operation is authorised and the root scoped first, and the policy is
 * fitted to the form, which refuses a through that scopes nothing. Each
 * lookup's rules are resolved as `lookupRowFilter` resolves them: a missing
 * attribute is a refusal, never a shorter scope. Unlike `lookupRowFilter`
 * it asks for no grant on the field. A through is a row filter: it scopes
 * which rows exist, and offers the actor no options to search, so an actor
 * granted nothing on the field is scoped by it like anybody else.
 */
export function throughFilters(policy: FormPolicy, context: PolicyContext, bindings: FormBindings, operation: PolicyOperation): ThroughFilters {
  const prepared = prepare(policy, context, bindings)
  if (!prepared.ok) return prepared
  const { policy: parsed, actor } = prepared
  const scoped = authorise(parsed, actor, operation)
  if (!scoped.ok) return scoped
  // Fitted: a through over a lookup with no entry, or with [], is refused above.
  return resolveThrough(parsed, actor)
}

/**
 * The root columns a create writes from the context: every column a row
 * filter pins, with the context's value. The same rules as `rowFilter`,
 * resolved the same way, so a record a person creates is one they can read.
 * A submitted value for one of these columns is over-posting. An actor who
 * may not create is refused.
 */
export function forcedValues(policy: FormPolicy, context: PolicyContext): ForcedValues {
  const filter = rowFilter(policy, context, 'create')
  return filter.ok ? { ok: true, values: filter.filter } : filter
}

/** The field a policy holds to its moves (0112), or null when it names none. */
export function stateField(policy: FormPolicy): string | null {
  const read = readPolicy(policy)
  return read.parsed?.transitions?.field ?? null
}

/**
 * The state field a policy holds to its moves, and the moves this actor's
 * roles may make (0127), with the labels of the states they name (0129),
 * in the policy's order and without their roles --
 * the moves `checkTransition` lets through and no other, read the same way;
 * `null` where the policy names no state field or cannot be read for this
 * context, which every route refuses before it would offer one.
 */
export function stateMoves(policy: FormPolicy, context: PolicyContext, bindings: FormBindings, labels: readonly StateLabel[] = []): StateMoves | null {
  const prepared = prepare(policy, context, bindings)
  if (!prepared.ok || prepared.policy.transitions === null) return null
  const { field, moves } = prepared.policy.transitions
  const mayRead = holds(prepared.policy.operations.read, prepared.actor)
  const theirs = moves.filter((move) => holds(move.roles, prepared.actor) && (move.from === null || mayRead)).map(({ from, to }) => ({ from, to }))
  // The labels of the states their moves name and no other (0129): a state only others move to stays the policy's.
  const named = new Set(theirs.flatMap((move) => (move.from === null ? [move.to] : [move.from, move.to])))
  return { field, moves: theirs, labels: labels.filter((entry) => named.has(entry.state)).map(({ state, label }) => ({ state, label })) }
}

/**
 * Whether changing the state field from `from` -- `null` on create -- to
 * `to`, both spelled as its column holds them, is a move this actor's
 * roles may make (0112). Asked only where the value changes: a record
 * submitted with the state it already holds moves nothing. Without a rule
 * every change is the field's write grant alone. The refusal names the
 * field, never a state, as every policy sentence names no value.
 */
export function checkTransition(policy: FormPolicy, context: PolicyContext, bindings: FormBindings, from: string | null, to: string): PolicyDecision {
  const prepared = prepare(policy, context, bindings)
  if (!prepared.ok) return prepared
  // An update move of an existing record is an update: a person who may not read is refused (0257).
  if (from !== null) {
    const scoped = authorise(prepared.policy, prepared.actor, 'update')
    if (!scoped.ok) return scoped
  }
  const rule = prepared.policy.transitions
  if (rule === null) return { ok: true }
  const move = rule.moves.find((candidate) => candidate.from === from && candidate.to === to)
  if (move !== undefined && holds(move.roles, prepared.actor)) return { ok: true }
  return refuse(
    'transition-denied',
    from === null
      ? sentence('{field} may not start where this create puts it, for your roles.', { field: rule.field })
      : sentence('{field} may not move from where it is to where this update puts it, for your roles.', { field: rule.field }),
  )
}
