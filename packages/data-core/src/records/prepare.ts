import { canonicalize } from '@formancy/spec'
import { versionColumnProblem } from '../generate/generate.js'
import { isStampChoice, stampedOn, stampProblem, stampRoleProblem } from '../generate/stamps.js'
import { togetherProblem, touchColumnProblem } from '../generate/together.js'
import type { FieldBinding, FormBindings, StampBinding } from '../generate/types.js'
import { bindingsVersionProblem } from '../generate/version.js'
import { isLookupKeyType } from '../lookup/values.js'
import type { ColumnMeta, MetadataSnapshot, ObjectMeta } from '../metadata.js'
import { sentenceOf } from '../sentence.js'
import type { Sentence } from '../sentence.js'
import { findObject } from '../snapshot.js'
import type { FormRecord, PlanRefusal, PlanRefusalCode } from './plan-types.js'
import type { RecordColumn, RecordConcurrency, RecordTarget } from './types.js'

/*
 * The bindings, read against the snapshot they name, before any request is
 * planned from them.
 *
 * The fingerprint proves the snapshot is the one the bindings were generated
 * from; it does not cover the bindings themselves, which are a stored file.
 * So every column a binding names is looked up in that snapshot and must say
 * what the snapshot says, and every type a request carries is the snapshot's.
 */

/** A refusal under `code`, in the sentence given: one with a gap as `sentence` made it, or as another planner refused with, so that it keeps what it is made of (0243). */
export function refuse(code: PlanRefusalCode, said: string | Sentence): PlanRefusal {
  return { ok: false, code, ...(typeof said === 'string' ? { message: said } : sentenceOf(said)) }
}

/**
 * The refusal of a write whose record was read at another version than the
 * one the write names, or undefined where the two agree or nothing was read.
 *
 * What a plan decides -- the move a state makes, which selection is a pick,
 * what a narrowed lookup is held to, whether a next version starts after the
 * open one -- it decides from the record as read, and that holds for the
 * row the statement finds only where both are at one version. The read and
 * the statement are two: a record read at another version may be at the one
 * named by the time the statement runs, so a decision left to the
 * statement's guard would be made by nobody. Answered here, as the guard
 * answers it, and nothing is sent.
 */
export function readBehind(asRead: FormRecord | undefined, expectedVersion: string): PlanRefusal | undefined {
  return asRead === undefined || asRead.version === expectedVersion ? undefined : refuse('stale', 'The record as read is not at the version this write names.')
}

/** The refusal of a record operation on a form whose records have no address a token can carry. */
export function unaddressable(prepared: Prepared): PlanRefusal {
  return refuse(
    'operation-unavailable',
    prepared.target.identity.length === 0
      ? 'This form identifies no record: the table has no primary or unique key.'
      : 'This form cannot address a record: a key column has no settled spelling for a token.',
  )
}

/** The root, its columns by name, and the target every request of this form names. */
export interface Prepared {
  root: ObjectMeta
  columns: ReadonlyMap<string, ColumnMeta>
  target: RecordTarget
  /** Whether a record of this form has a key a token can carry, so it can be read and updated at all. */
  addressable: boolean
}

function sameList(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((entry, index) => entry === right[index])
}

/** The root columns a field writes: its own, or a lookup's foreign-key columns. */
export function columnsOf(binding: FieldBinding): readonly string[] {
  return binding.kind === 'lookup' ? binding.columns : [binding.column]
}

/**
 * Why a field's columns claim more than the account may do with them, or
 * `null` (0027): each must be readable, and each written on an operation must
 * be one the account may INSERT, or UPDATE. The generator never writes such a
 * file; a hand edit can, and the database would refuse what it plans.
 */
function accessProblem(columns: ReadonlyMap<string, ColumnMeta>, binding: FieldBinding): string | null {
  for (const name of columnsOf(binding)) {
    const access = (columns.get(name) as ColumnMeta).access
    if (!access.select) return `${binding.field} is bound to ${name}, which this connection's account may not read`
    if (binding.writes.create && !access.insert) return `${binding.field} is written on create, and this connection's account may not INSERT ${name}`
    if (binding.writes.update && !access.update) return `${binding.field} is written on update, and this connection's account may not UPDATE ${name}`
  }
  return null
}

/** Why a field binding does not fit the root, or `null`. A lookup's target is checked when a selection of it is planned. */
function fieldProblem(root: ObjectMeta, columns: ReadonlyMap<string, ColumnMeta>, binding: FieldBinding): string | null {
  for (const name of columnsOf(binding)) if (!columns.has(name)) return `${binding.field} is bound to ${name}, which the table does not have`
  const access = accessProblem(columns, binding)
  if (access !== null) return access
  if (binding.kind === 'lookup') {
    const foreignKey = root.foreignKeys.find((candidate) => candidate.name === binding.foreignKey)
    if (foreignKey === undefined || !sameList(foreignKey.columns, binding.columns)) {
      return `${binding.field} names columns that are not those of a foreign key ${binding.foreignKey}`
    }
    return null
  }
  const column = columns.get(binding.column) as ColumnMeta
  if (canonicalize(column.type) !== canonicalize(binding.type) || column.nullable !== binding.nullable) {
    return `${binding.field} describes ${binding.column} as something other than what the snapshot says it is`
  }
  return null
}

/** A table's keys and its columns' nullability: as the snapshot has the root, or as a request's description of it says (0041). */
export type KeyedTable = Pick<ObjectMeta, 'primaryKey' | 'uniqueKeys'> & { columns: ReadonlyArray<Pick<ColumnMeta, 'name' | 'nullable'>> }

/** Whether the table's primary key or one of its unique keys is over exactly these columns, in this order. */
function isKey(table: KeyedTable, columns: readonly string[]): boolean {
  return [...(table.primaryKey === null ? [] : [table.primaryKey]), ...table.uniqueKeys].some((key) => sameList(key.columns, columns))
}

/**
 * The identity is a key of the root: its primary key or one of its unique
 * keys, column for column. Anything else could name more than one row, and
 * an update guarded by it would change all of them.
 */
function identityProblem(root: ObjectMeta, identity: readonly string[] | null): string | null {
  if (identity === null) return null
  return isKey(root, identity) ? null : `the identity (${identity.join(', ')}) is not a key of the table`
}

/**
 * Why the table does not order the form's records totally by its identity,
 * or `null` (0044): `nullable` when an identity column can hold NULL -- a
 * nullable unique key, which PostgreSQL lets hold many NULLs, or a column
 * the table no longer has -- and `not-unique` when no primary or unique key
 * is over exactly the identity's columns, so two rows can share one. Either
 * way rows tied on a page's sort have no order the engine defines, and
 * offset paging repeats or skips them.
 */
export function keyOrderProblem(table: KeyedTable, identity: readonly string[]): 'nullable' | 'not-unique' | null {
  if (identity.some((name) => table.columns.find((column) => column.name === name)?.nullable !== false)) return 'nullable'
  return isKey(table, identity) ? null : 'not-unique'
}

/**
 * A rowversion is the engine's. A version column is one every writer through
 * this module increments, held to the rule the generator confirms one by —
 * never the key, a field's column or a generated one — so an update cannot
 * move the record's address or its tenant. `bound` is every column a field is
 * bound to. A touch column is a rowversion's alone, held to
 * `touchColumnProblem` (0155): a save of rows alone sets it to itself.
 */
function concurrencyProblem(root: ObjectMeta, columns: ReadonlyMap<string, ColumnMeta>, bindings: FormBindings, bound: ReadonlySet<string>): string | null {
  const concurrency = bindings.concurrency
  if (concurrency === null) return null
  const column = columns.get(concurrency.column)
  let problem: string | null
  if (column === undefined) problem = 'the table does not have it'
  else if (concurrency.kind === 'rowversion') {
    if (column.type.kind !== 'rowversion') problem = `it is ${column.databaseType}`
    else problem = column.access.select ? null : "this connection's account may not read it"
  } else problem = versionColumnProblem(column, bindings.identity ?? [], bound)
  if (problem !== null) return `${concurrency.column} cannot be a ${concurrency.kind}: ${problem}`
  if (!Object.hasOwn(concurrency, 'touch')) return null
  if (concurrency.kind !== 'rowversion')
    return `${concurrency.column} is a version column, which a save of rows moves itself, and a touch column is a rowversion's`
  return touchColumnProblem(root, bindings.identity ?? [], concurrency.touch)
}

function bindingsProblem(root: ObjectMeta, columns: ReadonlyMap<string, ColumnMeta>, bindings: FormBindings): string | null {
  if (root.kind !== bindings.rootKind) return `the bindings call ${root.ref.name} a ${bindings.rootKind}, and it is a ${root.kind}`
  const bound = new Set<string>()
  for (const binding of bindings.fields) {
    const problem = fieldProblem(root, columns, binding)
    if (problem !== null) return problem
    for (const name of columnsOf(binding)) {
      // Two fields writing one column would give a create two values for it.
      if (bound.has(name)) return `${name} is bound by two fields`
      bound.add(name)
    }
  }
  for (const name of bindings.identity ?? []) {
    const column = columns.get(name)
    if (column === undefined) return `the identity names ${name}, which the table does not have`
    // A key the account cannot read cannot be read back into a token: it addresses nothing.
    if (!column.access.select) return `the identity names ${name}, which this connection's account may not read`
  }
  return (
    identityProblem(root, bindings.identity) ??
    concurrencyProblem(root, columns, bindings, bound) ??
    stampsProblem(columns, bindings) ??
    togetherProblem(root, bindings)
  )
}

/** Whether a stored stamp is a stamp the generator could have written: a choice, and a type. */
function isStampBinding(stamp: unknown): stamp is StampBinding {
  if (typeof stamp !== 'object' || stamp === null) return false
  const { type, ...choice } = stamp as Record<string, unknown>
  return typeof type === 'object' && type !== null && isStampChoice(choice)
}

/**
 * Why the bindings' stamps (0153) do not fit the root, or `null`: each names
 * a column the table has, once, as the snapshot types it; one that can take
 * what fills it and is nothing else to the form -- the generator's own rules,
 * `stampProblem` and `stampRoleProblem` -- and no field writes; and each
 * write it is stamped on that the form offers is one the account may make
 * on it (0027). A hand edit can break any of these, and the planner would
 * then write what nobody confirmed, or what the database refuses every time.
 * A row filter on a stamped column is the policy's to refuse (`validatePolicy`).
 */
function stampsProblem(columns: ReadonlyMap<string, ColumnMeta>, bindings: FormBindings): string | null {
  const stamps: unknown = bindings.stamps
  if (stamps === undefined) return null
  if (!Array.isArray(stamps)) return 'the stamps are not a list'
  const lookups = new Set(bindings.fields.flatMap((binding) => (binding.kind === 'lookup' ? binding.columns : [])))
  const written = new Set(bindings.fields.flatMap((binding) => (binding.writes.create || binding.writes.update ? columnsOf(binding) : [])))
  const validity = bindings.validity
  const roles = {
    identity: bindings.identity ?? [],
    versionColumn: bindings.concurrency?.column,
    pinned: new Set<string>(),
    lookupColumns: lookups,
    chain: validity === undefined ? [] : [validity.from, validity.to, ...validity.key],
  }
  const seen = new Set<string>()
  for (const stamp of stamps as unknown[]) {
    if (!isStampBinding(stamp)) return 'a stamp is not { column, value, on, type }'
    const column = columns.get(stamp.column)
    if (column === undefined) return `the server stamps ${stamp.column}, which the table does not have`
    if (seen.has(stamp.column)) return `${stamp.column} is stamped twice`
    seen.add(stamp.column)
    if (canonicalize(column.type) !== canonicalize(stamp.type))
      return `the stamp of ${stamp.column} describes it as something other than what the snapshot says it is`
    const problem = stampProblem(column, stamp.value) ?? stampRoleProblem(stamp.column, roles)
    if (problem !== null) return `${stamp.column} cannot be stamped: ${problem}`
    if (written.has(stamp.column)) return `${stamp.column} is stamped by the server, and a field writes it`
    for (const operation of ['create', 'update'] as const) {
      const privilege = operation === 'create' ? 'insert' : 'update'
      if (bindings.operations[operation] && stampedOn([stamp], operation).length > 0 && !column.access[privilege])
        return `${stamp.column} is stamped on ${operation}, and this connection's account may not ${privilege.toUpperCase()} it`
    }
  }
  return null
}

/**
 * The bindings as a request is planned from them, or the refusal that says
 * why they cannot be trusted: another snapshot's (`drift`), or a file that
 * says something its own snapshot does not (`invalid-bindings`).
 */
export function prepare(snapshot: MetadataSnapshot, bindings: FormBindings): { ok: true; prepared: Prepared } | PlanRefusal {
  const version = bindingsVersionProblem(bindings.version)
  if (version !== null) return refuse('invalid-bindings', `${version}.`)
  if (snapshot.fingerprint !== bindings.snapshotFingerprint) {
    return refuse('drift', 'These bindings were generated from a different snapshot; review the drift before planning a request from them.')
  }
  const root = findObject(snapshot, bindings.root)
  if (root === undefined) return refuse('invalid-bindings', `${bindings.root.schema}.${bindings.root.name} is not in the snapshot.`)
  const columns = new Map(root.columns.map((column) => [column.name, column]))
  const problem = bindingsProblem(root, columns, bindings)
  if (problem !== null) return refuse('invalid-bindings', `The bindings do not fit their snapshot: ${problem}.`)

  const identity = (bindings.identity ?? []).map((name): RecordColumn => ({ name, type: (columns.get(name) as ColumnMeta).type }))
  // An inferred version column is a suggestion, never a guard (0009).
  const concurrency: RecordConcurrency | null =
    bindings.concurrency?.confirmed === true ? { kind: bindings.concurrency.kind, column: bindings.concurrency.column } : null
  return {
    ok: true,
    prepared: {
      root,
      columns,
      target: { table: { ...root.ref }, identity, concurrency },
      addressable: identity.length > 0 && identity.every((column) => isLookupKeyType(column.type)),
    },
  }
}

/** The named columns of the root, in catalog order: one order for every column list a request carries, however it was assembled. */
export function inCatalogOrder(root: ObjectMeta, names: ReadonlySet<string>): RecordColumn[] {
  return root.columns.filter((column) => names.has(column.name)).map((column) => ({ name: column.name, type: column.type }))
}
