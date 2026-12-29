import { canonicalize } from '@formancy/spec'
import type { ApiValue } from '../codecs/codec.js'
import { offeredFor } from '../generate/offers.js'
import type { FormBindings, ValidityBinding } from '../generate/types.js'
import type { ColumnMeta, MetadataSnapshot } from '../metadata.js'
import { authorizeOperation, checkSubmittedFields } from '../policy/evaluate.js'
import type { FormPolicy, PolicyContext } from '../policy/types.js'
import { sentence } from '../sentence.js'
import { driftRefusal } from './drift.js'
import { decodeAnswers, inCatalogValues, invalid, pinnedValues, readAnswers, readBack, versionFits } from './plan.js'
import { holding, supersedeHeld } from './narrowing.js'
import { membershipChecks } from './selections.js'
import type { FormRecord, PlannedSupersede, PlanRefusal } from './plan-types.js'
import { columnsOf, prepare, readBehind, refuse, unaddressable } from './prepare.js'
import { filtersFor, throughFields, throughFor } from './scope.js'
import { clockOf, stampedColumns, stampsOf } from './stamps.js'
import { decodeRecordKey } from './token.js'
import { planMove } from './transition.js'
import type { DescribedTable, RecordColumn } from './types.js'

/*
 * A change from a date (0113): the open version of a chain ends where the
 * person says the next one starts, and the next one is inserted -- an update
 * of one row and a create of another, planned as each is and sent as one
 * request the adapter runs as one write.
 */

/**
 * The fields a version starts and ends at, and those of the chain's key,
 * where the form offers a change from a date (0113), or `null`: what a
 * page needs to offer one, and to draw a next version (0115). Whether
 * this person may is the policy's -- create and update -- asked by the
 * caller with the rest of the operations.
 */
export function versionFields(bindings: FormBindings): { from: string; to: string; key: string[] } | null {
  const validity = bindings.validity
  if (validity === undefined || !offeredFor(bindings, 'supersede', null)) return null
  const from = fieldOf(bindings, validity.from)
  const to = fieldOf(bindings, validity.to)
  // The chain's key by the fields that hold it, each once: a lookup holds several of its columns.
  const key = [...new Set(validity.key.flatMap((column) => fieldOf(bindings, column) ?? []))]
  return from === undefined || to === undefined ? null : { from, to, key }
}

/** The field that stands for a column, if the form has one. */
function fieldOf(bindings: FormBindings, column: string): string | undefined {
  return bindings.fields.find((binding) => columnsOf(binding).includes(column))?.field
}

/**
 * The change for a person's answers -- the next version's, its start in
 * `from`'s field -- to the open version `recordToken` names at
 * `expectedVersion`, or why not, or which fields are wrong.
 *
 * Both update and create are asked of the policy: one version ends and
 * another starts. The open version is located as an update locates its
 * record, under the update's filters and throughs; the next version's
 * values are decoded as a create's, its pinned columns from the context,
 * less the chain's key, which is copied from the row ended, so the next
 * version is of the same thing whatever was sent. An answer for the key or
 * for the end is over-posting.
 *
 * `asRead` is the open version as read for this actor just before: its
 * start and whether it is open decide the change, so without it, or without
 * either answer in it, nothing is planned. Read at the version named, an
 * ended version is refused and a start not after the open one's is a field
 * error; read at another version, the person's read is older than the row,
 * and the guarded write answers it stale instead.
 */
export function planSupersede(
  snapshot: MetadataSnapshot,
  bindings: FormBindings,
  policy: FormPolicy,
  context: PolicyContext,
  recordToken: string,
  expectedVersion: string,
  answers: unknown,
  asRead: FormRecord | undefined,
  described: DescribedTable,
): PlannedSupersede {
  const ready = prepare(snapshot, bindings)
  if (!ready.ok) return ready
  const { prepared } = ready
  const validity = bindings.validity
  const concurrency = prepared.target.concurrency
  if (validity === undefined || concurrency === null || !offeredFor(bindings, 'supersede', null))
    return refuse('operation-unavailable', 'This form does not offer a change from a date.')
  if (!prepared.addressable) return unaddressable(prepared)
  for (const operation of ['update', 'create'] as const) {
    const authorized = authorizeOperation(policy, context, operation)
    if (!authorized.ok) return authorized
  }
  const read = readAnswers(answers)
  if (!read.ok) return read
  const fromField = fieldOf(bindings, validity.from)
  const toField = fieldOf(bindings, validity.to)
  if (fromField === undefined || toField === undefined)
    return refuse('invalid-bindings', `A chain's ${validity.from} and ${validity.to} are fields of its form.`)
  const opened = openAsRead(asRead, recordToken, fromField, toField)
  if (!opened.ok) return opened
  const submitted = withoutChainEchoes(bindings, validity, read.answers, opened.asRead)
  if (!submitted.ok) return submitted
  const filters = filtersFor(prepared, policy, context, 'update')
  if (!filters.ok) return filters
  const through = throughFor(snapshot, bindings, prepared, policy, context, 'update')
  if (!through.ok) return through
  const pinned = pinnedValues(prepared, policy, context)
  if (!pinned.ok) return pinned
  const allowed = checkSubmittedFields(policy, context, bindings, 'create', [...submitted.answers.keys()])
  if (!allowed.ok) return allowed
  for (const operation of ['update', 'create'] as const) {
    const drifted = driftRefusal(snapshot, bindings, policy, described, operation)
    if (drifted !== undefined) return drifted
  }
  // The next version is a create, and is stamped as one (0153).
  const stamps = stampsOf(prepared, bindings, context, 'create')
  if (!stamps.ok) return stamps
  const key = decodeRecordKey(prepared.target.identity, recordToken)
  if (!key.ok) return refuse('invalid-record-token', key.message)
  if (!versionFits(prepared, concurrency.kind, concurrency.column, expectedVersion))
    return refuse('invalid-version', `This is not a version a ${concurrency.kind} returns.`)

  const chain = new Set(validity.key)
  const fixed = new Map<string, ApiValue>(pinned.values.filter((entry) => !chain.has(entry.name)).map((entry) => [entry.name, entry.value]))
  const scoping = throughFields(bindings, policy, context, 'create')
  if (!scoping.ok) return scoping
  const supplied = new Set([...chain, ...stampedColumns(bindings, 'create')])
  const decoded = decodeAnswers(prepared, bindings, submitted.answers, fixed, 'create', scoping.fields, supplied)
  if (decoded.errors.length > 0) return invalid(decoded.errors)
  const start = decoded.values.find((value) => value.name === validity.from)
  if (start === undefined || typeof start.value !== 'string') return invalid([{ field: fromField, code: 'required', message: 'A value is required.' }])
  const behind = readBehind(asRead, expectedVersion)
  if (behind !== undefined) return behind
  // Read at the version named: the start as stored, cut to a whole second
  // at most, and both spelled as one shape, so their text orders them.
  if (asRead !== undefined) {
    if (asRead.answers[toField] !== null) return refuse('version-ended', 'This version has ended; only the open version of a chain changes from a date.')
    if (start.value <= String(asRead.answers[fromField]))
      return invalid([{ field: fromField, code: 'not-after', message: 'The next version must start after the open one starts.' }])
  }
  // The next version holds what the version it ends holds but for what the person changed: only a change is a pick (0189).
  const ended = { asRead: opened.asRead, record: recordToken, version: expectedVersion }
  const picks = { every: false as const, ...ended }
  // A narrowed lookup is checked against what the next version will hold (0191): its values, and the chain it keeps.
  const next = [...pinned.values.filter((entry) => !chain.has(entry.name)), ...decoded.values, ...stamps.stamped.values]
  const held = holding(snapshot, bindings, supersedeHeld(next, validity.key, ended))
  const memberships = membershipChecks(snapshot, bindings, policy, context, 'create', decoded.selections, picks, held)
  if (!memberships.ok) return memberships
  const move = planMove(policy, context, bindings, decoded.values, null)
  if (!move.ok) return move

  const { fields, returning } = readBack(prepared, bindings, policy, context)
  const values = [
    ...pinned.values.filter((entry) => !chain.has(entry.name)),
    ...decoded.values.filter((value) => value.name !== validity.from),
    ...stamps.stamped.values,
  ]
  return {
    ok: true,
    request: {
      target: { ...prepared.target, concurrency },
      key: key.key,
      expectedVersion,
      filters: filters.filters,
      through: through.through,
      ends: validity.to,
      start,
      chain: validity.key.map((name): RecordColumn => ({ name, type: (prepared.columns.get(name) as ColumnMeta).type })),
      values: inCatalogValues(prepared.root, values),
      ...clockOf(stamps.stamped),
      returning,
      definition: described.definition,
    },
    fields,
    memberships: memberships.checks,
    moved: move.moved,
  }
}

/** The open version as read, holding its start and its end for this actor, or why a change cannot be planned without them. */
function openAsRead(asRead: FormRecord | undefined, recordToken: string, fromField: string, toField: string): { ok: true; asRead: FormRecord } | PlanRefusal {
  if (asRead === undefined)
    return refuse('record-not-read', 'A change from a date is planned with the version as read: where it starts, and whether it is open.')
  if (asRead.record !== recordToken) return refuse('record-not-read', 'The version as read is not the one this change addresses.')
  if (!Object.hasOwn(asRead.answers, fromField) || !Object.hasOwn(asRead.answers, toField)) {
    return refuse(
      'field-denied',
      sentence('A change from a date needs {from} and {to} read, and this actor may not read both.', { from: fromField, to: toField }),
    )
  }
  return { ok: true, asRead }
}

/** An answer as one value: an empty one is NULL, as a renderer sends an empty date. */
const held = (answer: unknown): string => canonicalize(answer === '' || answer === undefined ? null : answer)

/**
 * The answers less the echoes of what the server gives the next version:
 * the chain's key, copied from the version ended, and the end, which a new
 * version holds open. A renderer submits every field, so a copy of the
 * version sends them as read; equal to it, each is dropped, and the end
 * empty. Anything else is over-posting -- another chain, a version that
 * starts ended -- refused as an update refuses a changed field it may not
 * write (0022).
 */
function withoutChainEchoes(
  bindings: FormBindings,
  validity: ValidityBinding,
  answers: ReadonlyMap<string, unknown>,
  asRead: FormRecord,
): { ok: true; answers: ReadonlyMap<string, unknown> } | PlanRefusal {
  const kept = new Map(answers)
  for (const column of [...validity.key, validity.to]) {
    const field = fieldOf(bindings, column)
    if (field === undefined || !kept.has(field)) continue
    const echoed =
      column === validity.to
        ? held(kept.get(field)) === held(null)
        : Object.hasOwn(asRead.answers, field) && held(kept.get(field)) === held(asRead.answers[field])
    if (!echoed)
      return refuse(
        'over-posting',
        column === validity.to
          ? sentence("{field} is the server's in a change from a date: the next version's end is open.", { field })
          : sentence("{field} is the server's in a change from a date: the next version's chain is the one it follows.", { field }),
      )
    kept.delete(field)
  }
  return { ok: true, answers: kept }
}
