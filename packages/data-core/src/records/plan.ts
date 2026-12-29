import type { ApiValue } from '../codecs/codec.js'
import { codecFor } from '../codecs/codec.js'
import { decodeRowversion } from '../codecs/rowversion.js'
import { readsCutToShape } from '../codecs/temporal.js'
import { offeredFor, offers, type OfferedOperation, type WriteScope } from '../generate/offers.js'
import { togetherOf } from '../generate/together.js'
import type { FormBindings } from '../generate/types.js'
import { scopeRowFilters } from '../lookup/filters.js'
import { isKeyValue, isLookupKeyType } from '../lookup/values.js'
import type { ColumnMeta, MetadataSnapshot, ObjectMeta } from '../metadata.js'
import { checkSubmittedFields, forcedValues, readableFields } from '../policy/evaluate.js'
import type { FormPolicy, PolicyContext } from '../policy/types.js'
import { sentence } from '../sentence.js'
import type { Sentence } from '../sentence.js'
import { columnAnswer, lookupAnswer } from './answers.js'
import { driftRefusal } from './drift.js'
import { createHeld, holding, updateHeld } from './narrowing.js'
import type { FieldError, FormRecord, InvalidValues, PlannedInsert, PlannedRead, PlannedUpdate, PlanRefusal } from './plan-types.js'
import { columnsOf, prepare, type Prepared, readBehind, refuse, unaddressable } from './prepare.js'
import { filtersFor, readColumns, throughFields, throughFor } from './scope.js'
import { EVERY_PICK, membershipChecks } from './selections.js'
import { decodeRecordKey } from './token.js'
import { clockOf, type Stamped, stampedColumns, stampsOf } from './stamps.js'
import { planMove } from './transition.js'
import type { DescribedTable, RecordColumn, RecordValue } from './types.js'

/*
 * The one place a request for one record from a browser becomes a request
 * to an adapter -- a page of records is `list.ts`'s, from the same scope
 * (0044): where the policy, the codecs, the tokens and the bindings meet, so
 * both adapters receive the same typed request for the same answers, and
 * neither decides anything this file decides.
 *
 * Each planner checks, in this order: the bindings against their snapshot,
 * whether the form offers the operation, the shape of the answers, the
 * policy, whether the database as the request described it still fits the
 * form (0041), the record token and the version, and then every answer
 * through its column's codec. A refusal at any step is the answer; nothing is
 * planned from a partial check. Who may act is decided before whether the
 * database fits, and both before what was sent: a drifted form refuses an
 * invalid answer as drift, and an actor the policy refuses is refused by the
 * policy whatever the database says.
 *
 * The policy is asked for the root's filter first, which authorises the
 * operation and scopes it to the tenant, and then for the fields — which also
 * fits the policy to the form, and refuses over-posting. Each of those
 * functions authorises on its own (0011), so whichever ran second could never
 * refuse for a reason the first had not; in this order each guards something.
 *
 * Pure and isomorphic: no I/O and no clock. What cannot be decided without the
 * database — whether a selected row is one this actor may reference — is
 * returned as a membership check for the caller to run before it writes.
 */

/** The answers by field key, own properties only, so `constructor` is never found on a prototype. */
export function readAnswers(answers: unknown): { ok: true; answers: ReadonlyMap<string, unknown> } | PlanRefusal {
  if (typeof answers !== 'object' || answers === null || Array.isArray(answers)) {
    return refuse('invalid-request', 'The answers are an object of field keys and values.')
  }
  return { ok: true, answers: new Map(Object.entries(answers)) }
}

/** The one sentence over the field errors of a write, or of every part of a save: which fields. */
export function unwritable(fields: readonly string[]): Sentence {
  return sentence('{fields} cannot be written', { fields: fields.join(', ') })
}

export function invalid(errors: FieldError[]): InvalidValues {
  return { ok: false, code: 'invalid-values', ...unwritable(errors.map((error) => error.field)), fieldErrors: errors }
}

/** Values in the root's catalog order, however they were assembled. */
export function inCatalogValues(root: ObjectMeta, values: readonly RecordValue[]): RecordValue[] {
  const position = new Map(root.columns.map((column, index) => [column.name, index]))
  return [...values].sort((left, right) => (position.get(left.name) as number) - (position.get(right.name) as number))
}

/** What a write reads back, and the fields `toFormAnswers` may show: nothing but the key for an actor who may not read. */
export function readBack(
  prepared: Prepared,
  bindings: FormBindings,
  policy: FormPolicy,
  context: PolicyContext,
): { fields: string[]; returning: RecordColumn[] } {
  const readable = readableFields(policy, context, bindings)
  const fields = readable.ok ? readable.fields : []
  return { fields, returning: readColumns(prepared, bindings, fields) }
}

interface DecodedAnswers {
  values: RecordValue[]
  errors: FieldError[]
  /** Each lookup answered with a token, by field key: what `rejects` is asked about. */
  selections: Array<[string, string]>
}

const REQUIRED = { code: 'required', message: 'A value is required.' } as const

/**
 * Every answer through its column's codec, in the form's order, collecting
 * every error rather than stopping at the first. On create, a field left out
 * whose column the database would refuse to leave NULL is an error too: NOT
 * NULL, no default, not generated and not pinned. One with a default is left
 * out of the request, which is how the default applies. A field a through
 * names (`scoping`) is required on create and may not be cleared, whatever
 * its column allows (0043). A column the write takes from elsewhere
 * (`supplied`) -- a chain's key, copied from the version a change from a
 * date ends (0113) -- is not required of the answers.
 */
export function decodeAnswers(
  prepared: Prepared,
  bindings: FormBindings,
  answers: ReadonlyMap<string, unknown>,
  fixed: ReadonlyMap<string, ApiValue>,
  operation: 'create' | 'update',
  scoping: ReadonlySet<string>,
  supplied: ReadonlySet<string> = new Set(),
): DecodedAnswers {
  const decoded: DecodedAnswers = { values: [], errors: [], selections: [] }
  for (const binding of bindings.fields) {
    const columns = columnsOf(binding).map((name) => prepared.columns.get(name) as ColumnMeta)
    if (!answers.has(binding.field)) {
      const required =
        scoping.has(binding.field) ||
        columns.some((column) => !fixed.has(column.name) && !supplied.has(column.name) && !column.nullable && !column.hasDefault && column.generated === 'none')
      if (operation === 'create' && required) decoded.errors.push({ field: binding.field, ...REQUIRED })
      continue
    }
    const answer = answers.get(binding.field)
    if (answer === null && scoping.has(binding.field)) {
      decoded.errors.push({ field: binding.field, ...REQUIRED })
      continue
    }
    const outcome = binding.kind === 'column' ? columnAnswer(binding, columns[0] as ColumnMeta, answer, fixed) : lookupAnswer(binding, columns, answer, fixed)
    if (!outcome.ok) {
      decoded.errors.push(outcome.error)
      continue
    }
    decoded.values.push(...outcome.values)
    if (binding.kind === 'lookup' && typeof answer === 'string') decoded.selections.push([binding.field, answer])
  }
  return decoded
}

/**
 * The record a token names, for the columns this actor may read, under the
 * actor's filters — or why not. `fields` is what `toFormAnswers` shows.
 *
 * The key is always read, even when its field is not readable: the record
 * token is the address the actor already holds, and the next one is made from it.
 */
export function planRead(snapshot: MetadataSnapshot, bindings: FormBindings, policy: FormPolicy, context: PolicyContext, recordToken: string): PlannedRead {
  const ready = prepare(snapshot, bindings)
  if (!ready.ok) return ready
  const { prepared } = ready
  if (!prepared.addressable) return unaddressable(prepared)
  const filters = filtersFor(prepared, policy, context, 'read')
  if (!filters.ok) return filters
  const through = throughFor(snapshot, bindings, prepared, policy, context, 'read')
  if (!through.ok) return through
  const readable = readableFields(policy, context, bindings)
  if (!readable.ok) return readable
  const key = decodeRecordKey(prepared.target.identity, recordToken)
  if (!key.ok) return refuse('invalid-record-token', key.message)
  return {
    ok: true,
    request: {
      target: prepared.target,
      key: key.key,
      columns: readColumns(prepared, bindings, readable.fields),
      filters: filters.filters,
      through: through.through,
    },
    fields: readable.fields,
  }
}

/** The pinned columns a create writes from the context, through their columns' codecs. */
export function pinnedValues(prepared: Prepared, policy: FormPolicy, context: PolicyContext): { ok: true; values: RecordValue[] } | PlanRefusal {
  const forced = forcedValues(policy, context)
  if (!forced.ok) return forced
  const scoped = scopeRowFilters(prepared.root, forced.values, 'rowFilters')
  if (!scoped.ok) return scoped
  const values: RecordValue[] = []
  for (const { column: name, value } of forced.values) {
    const column = prepared.columns.get(name) as ColumnMeta
    const parsed = codecFor(column).parse(value)
    if (!parsed.ok) return refuse('invalid-policy', `rowFilters: ${name} cannot be written from the context: ${parsed.message}`)
    values.push({ name, type: column.type, value: parsed.value })
  }
  return { ok: true, values }
}

/** What a form that offers no such write is said to offer none of, a whole sentence for each: alone, and in a save of `field`'s record. */
const NOT_OFFERED = {
  create: ['This form does not offer create.', 'This form does not offer create in a save of {field}.'],
  update: ['This form does not offer update.', 'This form does not offer update in a save of {field}.'],
  supersede: ['This form does not offer supersede.', 'This form does not offer supersede in a save of {field}.'],
  delete: ['This form does not offer delete.', 'This form does not offer delete in a save of {field}.'],
} as const

/** That the form does not offer `operation` in `scope`: the planners' refusal, and the route's over a save's body before anything is read (0155). */
export function notOffered(operation: OfferedOperation, scope: WriteScope): Sentence {
  const [alone, inSave] = NOT_OFFERED[operation]
  return scope === null ? sentence(alone) : sentence(inSave, { field: scope.save })
}

/**
 * Why the form does not offer `operation` in `scope`, in words: a together
 * child's rows are added and removed with their record (0155), which is
 * not the same as a form that offers no such write at all.
 */
export function unoffered(bindings: FormBindings, operation: OfferedOperation, scope: WriteScope): PlanRefusal {
  if (scope === null && offers(bindings, operation) && togetherOf(bindings) !== null) {
    return refuse('operation-unavailable', "This form's rows are created and deleted with the record they belong to, in one save.")
  }
  return refuse('operation-unavailable', notOffered(operation, scope))
}

/**
 * In a save (0155), the field that names the record a row is saved with,
 * and its columns: the save supplies them from the record, so the answers
 * never carry the field and nothing requires it. `null` for a write alone.
 */
function savedWith(bindings: FormBindings, scope: WriteScope): { field: string; columns: ReadonlySet<string> } | null {
  if (scope === null) return null
  const binding = bindings.fields.find((candidate) => candidate.field === scope.save)
  return { field: scope.save, columns: new Set(binding === undefined ? [] : columnsOf(binding)) }
}

/**
 * What a create's answers are held to besides themselves: the columns the
 * context pins, with their values; the fields a through scopes it by, less
 * the one a save supplies; and the columns the write fills from elsewhere
 * -- a stamp, or in a save the record's key. One assembly for
 * `planCreate` and `requiredOnCreate`, so a file's columns are held to the
 * rule each of its lines' creates is (0182).
 */
function createGivens(
  bindings: FormBindings,
  pinned: readonly RecordValue[],
  through: ReadonlySet<string>,
  saved: { field: string; columns: ReadonlySet<string> } | null,
): { fixed: ReadonlyMap<string, ApiValue>; scoping: ReadonlySet<string>; supplied: ReadonlySet<string> } {
  return {
    fixed: new Map(pinned.map((entry) => [entry.name, entry.value])),
    scoping: new Set([...through].filter((field) => field !== saved?.field)),
    supplied: new Set([...stampedColumns(bindings, 'create'), ...(saved?.columns ?? [])]),
  }
}

/**
 * The fields every create of this form alone needs an answer for, whatever
 * else it answers: `decodeAnswers`' own rule over what `planCreate` gives
 * it -- NOT NULL, no default, not generated, not pinned, not stamped, or a
 * through (0043). A file whose columns fill none of one is refused once,
 * rather than every line alike (0182).
 */
export function requiredOnCreate(
  snapshot: MetadataSnapshot,
  bindings: FormBindings,
  policy: FormPolicy,
  context: PolicyContext,
): { ok: true; fields: string[] } | PlanRefusal {
  const ready = prepare(snapshot, bindings)
  if (!ready.ok) return ready
  const pinned = pinnedValues(ready.prepared, policy, context)
  if (!pinned.ok) return pinned
  const through = throughFields(bindings, policy, context, 'create')
  if (!through.ok) return through
  const givens = createGivens(bindings, pinned.values, through.fields, null)
  const decoded = decodeAnswers(ready.prepared, bindings, new Map(), givens.fixed, 'create', givens.scoping, givens.supplied)
  return { ok: true, fields: decoded.errors.map((error) => error.field) }
}

/**
 * The insert for a person's answers — or why not, or which fields are wrong.
 *
 * Over-posting is refused before any value is read. The tenant is written
 * from the context; an omitted field is left out so the database's default
 * applies; every selection is returned in `memberships`, to be rechecked
 * under the actor's filters before the insert runs.
 *
 * `described` is the root as the catalog described it in this request
 * (0041): a create it stops is refused `drift`, and the insert carries its
 * definition, so it runs only while the table still has it.
 *
 * In a save (`scope`, 0155), a row of the together lookup's form: the
 * field that names the record is the save's, so an answer for it is
 * over-posting, and its columns are neither required, nor scoping, nor in
 * the insert -- not even a pinned one -- since the save supplies them from
 * the record, whose row it checks under this lookup's filter (`within`).
 */
export function planCreate(
  snapshot: MetadataSnapshot,
  bindings: FormBindings,
  policy: FormPolicy,
  context: PolicyContext,
  answers: unknown,
  described: DescribedTable,
  scope: WriteScope = null,
): PlannedInsert {
  const ready = prepare(snapshot, bindings)
  if (!ready.ok) return ready
  const { prepared } = ready
  if (!offeredFor(bindings, 'create', scope)) return unoffered(bindings, 'create', scope)
  const submitted = readAnswers(answers)
  if (!submitted.ok) return submitted
  const pinned = pinnedValues(prepared, policy, context)
  if (!pinned.ok) return pinned
  const allowed = checkSubmittedFields(policy, context, bindings, 'create', [...submitted.answers.keys()])
  if (!allowed.ok) return allowed
  const saved = savedWith(bindings, scope)
  if (saved !== null && submitted.answers.has(saved.field)) {
    return refuse(
      'over-posting',
      sentence('{field} names the record this row is saved with, which the save supplies and the request never does', { field: saved.field }),
    )
  }
  const through = throughFields(bindings, policy, context, 'create')
  if (!through.ok) return through
  const givens = createGivens(bindings, pinned.values, through.fields, saved)
  const drifted = driftRefusal(snapshot, bindings, policy, described, 'create')
  if (drifted !== undefined) return drifted
  const stamps = stampsOf(prepared, bindings, context, 'create')
  if (!stamps.ok) return stamps

  const decoded = decodeAnswers(prepared, bindings, submitted.answers, givens.fixed, 'create', givens.scoping, givens.supplied)
  if (decoded.errors.length > 0) return invalid(decoded.errors)
  const pins = pinned.values.filter((entry) => saved?.columns.has(entry.name) !== true)
  const values = inCatalogValues(prepared.root, [...pins, ...decoded.values, ...stamps.stamped.values])
  // A narrowed lookup is checked against what the insert writes (0191), a pinned or stamped value included.
  const held = holding(snapshot, bindings, createHeld(values))
  const memberships = membershipChecks(snapshot, bindings, policy, context, 'create', decoded.selections, EVERY_PICK, held)
  if (!memberships.ok) return memberships
  const move = planMove(policy, context, bindings, decoded.values, null)
  if (!move.ok) return move

  const { fields, returning } = readBack(prepared, bindings, policy, context)
  // A create of a chain's first version holds only where the chain has none
  // (0113), asked of the key's values it writes. A key part the database
  // fills is not compared: a part of the key alone would match other chains.
  const chain = bindings.validity?.key ?? []
  const fresh = chain.length > 0 && chain.every((name) => values.some((value) => value.name === name)) ? { fresh: [...chain] } : {}
  return {
    ok: true,
    request: { target: prepared.target, values, ...clockOf(stamps.stamped), returning, definition: described.definition, ...fresh },
    fields,
    memberships: memberships.checks,
    moved: move.moved,
  }
}

/** Whether a version is one this target's concurrency could have returned: a rowversion's hex, or a canonical integer in the column's range. The delete planner asks it too. */
export function versionFits(prepared: Prepared, kind: 'rowversion' | 'version-column', column: string, version: unknown): boolean {
  if (typeof version !== 'string') return false
  if (kind === 'rowversion') return decodeRowversion(version) !== undefined
  const type = (prepared.columns.get(column) as ColumnMeta).type
  return isLookupKeyType(type) && isKeyValue(type, version)
}

/**
 * The answers less every unedited echo of an instant or a time (0040).
 *
 * Both adapters read an instant cut to the second and a time to the minute
 * (`readsCutToShape`), so an answer equal to what was read can stand for a
 * stored value it does not spell, and set, it would replace that value with
 * the cut one. It is removed when the actor may read the field and it equals
 * `asRead`, the record as read for this actor, at the version the update is
 * guarded by: the guard then makes the read and the write one state, or the
 * write stale. Read at another version it is the person's older read, kept,
 * and the update is stale (`readBehind`). A field the actor may not read is never
 * compared: it has no value of theirs to echo, and the comparison would tell
 * them whether they had guessed one. Without the read, nothing here can tell
 * an echo from a change, so the update is refused rather than risk the cut.
 */
function withoutCutEchoes(
  bindings: FormBindings,
  readable: readonly string[],
  answers: ReadonlyMap<string, unknown>,
  recordToken: string,
  expectedVersion: string,
  asRead: FormRecord | undefined,
): { ok: true; answers: ReadonlyMap<string, unknown> } | PlanRefusal {
  const cut = bindings.fields
    .filter((binding) => binding.kind === 'column' && readsCutToShape(binding.type) && answers.has(binding.field) && readable.includes(binding.field))
    .map((binding) => binding.field)
  if (cut.length === 0) return { ok: true, answers }
  if (asRead === undefined) {
    const are = cut.length === 1 ? 'is' : 'are'
    return refuse(
      'record-not-read',
      `${cut.join(', ')} ${are} read cut to the shape, so only the record as read tells an unedited one from a change: plan the update with it.`,
    )
  }
  if (asRead.record !== recordToken) return refuse('record-not-read', 'The record as read is not the record this update addresses.')
  if (asRead.version !== expectedVersion) return { ok: true, answers }
  const kept = new Map(answers)
  for (const field of cut) {
    if (!Object.hasOwn(asRead.answers, field)) return refuse('record-not-read', `The record as read does not hold ${field}, which this actor may read.`)
    // What is read for an instant or a time is text or null, so equal is the same primitive.
    if ((answers.get(field) ?? null) === asRead.answers[field]) kept.delete(field)
  }
  return { ok: true, answers: kept }
}

/**
 * The update for a person's answers, guarded by the key, the actor's filters
 * and the version they read — or why not, or which fields are wrong.
 *
 * A patch: an omitted field is not mentioned, an explicit null clears where
 * the column allows it. The key and the pinned columns are never set: a key
 * field equal to the record's is accepted and dropped, a different one is
 * refused, and a selection that carries the tenant must carry this one.
 *
 * `asRead` is the record as `planRead` and the adapter read it for this
 * actor, just before the update: an instant or a time equal to it at the
 * version named is an unedited echo and is not set, and an update carrying
 * one the actor may read is refused `record-not-read` without it (0040).
 * Undefined for an actor who may not read, or when the read failed.
 *
 * `described` is the root as the catalog described it in this request -- by
 * that read, or by `describe` (0041): an update it stops is refused `drift`,
 * and the update carries its definition, so it runs only while the table
 * still has it.
 *
 * `scope` is where the update is made (0155): alone, or as a row in a
 * save. `touch` is a save's record step: answers that change no column are
 * not refused `nothing-to-update` but planned with nothing to set and no
 * stamp, which `planSave` makes the touch that moves the record's version.
 *
 * A selection that differs from `asRead` is a pick, checked under its
 * lookup's condition as well; one equal to it is the record's, checked
 * under the actor's filters alone (0189). `allPicked` is a change of chosen
 * records' (0175): every value it sets is a pick, on every record, as the
 * request checked it once. A lookup narrowed by its record (0191) is
 * checked under the values the record will hold -- this patch's, else the
 * record as read -- where it is picked or a field narrowing it changes, the
 * token the record keeps where the update does not send it; that token,
 * unread, refuses the update `record-not-read`.
 */
export function planUpdate(
  snapshot: MetadataSnapshot,
  bindings: FormBindings,
  policy: FormPolicy,
  context: PolicyContext,
  recordToken: string,
  expectedVersion: string,
  answers: unknown,
  asRead: FormRecord | undefined,
  described: DescribedTable,
  options: { scope?: WriteScope; touch?: boolean; allPicked?: boolean } = {},
): PlannedUpdate {
  const ready = prepare(snapshot, bindings)
  if (!ready.ok) return ready
  const { prepared } = ready
  const scope = options.scope ?? null
  if (!offeredFor(bindings, 'update', scope)) return unoffered(bindings, 'update', scope)
  const concurrency = prepared.target.concurrency
  if (concurrency === null) {
    return refuse('operation-unavailable', 'Update needs a confirmed concurrency token, and this form has none: a stale save could not be detected.')
  }
  if (!prepared.addressable) return unaddressable(prepared)
  const submitted = readAnswers(answers)
  if (!submitted.ok) return submitted
  const filters = filtersFor(prepared, policy, context, 'update')
  if (!filters.ok) return filters
  const through = throughFor(snapshot, bindings, prepared, policy, context, 'update')
  if (!through.ok) return through
  // The update increments its version column under this filter (0015); pinned
  // by it, the record would leave the rows the filter admits — its tenant.
  if (filters.filter.some((term) => term.column === concurrency.column)) {
    return refuse('invalid-policy', `rowFilters: ${concurrency.column} is the version column, which every update changes; a row filter cannot pin it.`)
  }
  const allowed = checkSubmittedFields(policy, context, bindings, 'update', [...submitted.answers.keys()])
  if (!allowed.ok) return allowed
  const drifted = driftRefusal(snapshot, bindings, policy, described, 'update')
  if (drifted !== undefined) return drifted
  const key = decodeRecordKey(prepared.target.identity, recordToken)
  if (!key.ok) return refuse('invalid-record-token', key.message)
  if (!versionFits(prepared, concurrency.kind, concurrency.column, expectedVersion)) {
    return refuse('invalid-version', `This is not a version a ${concurrency.kind} returns.`)
  }

  const { fields, returning } = readBack(prepared, bindings, policy, context)
  // Before any codec: an unedited echo of what no shape names, `infinity` or
  // `24:00`, is the stored value kept, not a spelling to refuse.
  const unechoed = withoutCutEchoes(bindings, fields, submitted.answers, recordToken, expectedVersion, asRead)
  if (!unechoed.ok) return unechoed

  const fixed = new Map<string, ApiValue>(filters.filter.map((term) => [term.column, term.value]))
  for (const part of key.key) if (!fixed.has(part.name)) fixed.set(part.name, part.value)
  const scoping = throughFields(bindings, policy, context, 'update')
  if (!scoping.ok) return scoping
  const decoded = decodeAnswers(prepared, bindings, unechoed.answers, fixed, 'update', scoping.fields)
  if (decoded.errors.length > 0) return invalid(decoded.errors)
  // No statement sets nothing alike on both engines, so an empty patch is
  // refused here, once -- asked before the stamps, which say who changed
  // the record and when, and are no change of their own (0153). A save's
  // touch changes none of the record's columns either, and stamps nothing.
  const touching = decoded.values.length === 0
  if (touching && options.touch !== true) return refuse('nothing-to-update', 'These answers change no column.')
  const stamps: { ok: true; stamped: Stamped } | PlanRefusal = touching
    ? { ok: true, stamped: { values: [], clock: [] } }
    : stampsOf(prepared, bindings, context, 'update')
  if (!stamps.ok) return stamps
  const behind = readBehind(asRead, expectedVersion)
  if (behind !== undefined) return behind
  const picks = options.allPicked === true ? EVERY_PICK : { every: false as const, record: recordToken, version: expectedVersion, asRead }
  // A narrowed lookup is checked against what the record will hold (0191): this patch, else the record as read.
  const held = holding(
    snapshot,
    bindings,
    updateHeld([...decoded.values, ...stamps.stamped.values], fixed, { asRead, record: recordToken, version: expectedVersion }),
  )
  const memberships = membershipChecks(snapshot, bindings, policy, context, 'update', decoded.selections, picks, held)
  if (!memberships.ok) return memberships
  const move = planMove(policy, context, bindings, decoded.values, asRead)
  if (!move.ok) return move

  return {
    ok: true,
    request: {
      target: { ...prepared.target, concurrency },
      key: key.key,
      set: inCatalogValues(prepared.root, [...decoded.values, ...stamps.stamped.values]),
      ...clockOf(stamps.stamped),
      expectedVersion,
      filters: filters.filters,
      through: through.through,
      returning,
      definition: described.definition,
      // An update of a version that has ended matches nothing (0113).
      ...(bindings.validity === undefined ? {} : { open: bindings.validity.to }),
    },
    fields,
    memberships: memberships.checks,
    moved: move.moved,
  }
}
