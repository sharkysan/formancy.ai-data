import type { ApiValue } from '../codecs/codec.js'
import type { FieldBinding, FormBindings, NarrowingBinding } from '../generate/types.js'
import type { RowFilterTerm } from '../lookup/types.js'
import { isKeyValue } from '../lookup/values.js'
import type { ColumnMeta, MetadataSnapshot } from '../metadata.js'
import { findObject } from '../snapshot.js'
import { columnAnswer, lookupAnswer } from './answers.js'
import type { FormRecord } from './plan-types.js'
import type { RecordValue } from './types.js'

/*
 * The value a lookup narrowed by its record is narrowed by (0190): the
 * value of a root column, read through the decoder of the field that
 * writes it, as a save would write it, and the term that compares the
 * lookup's own column with it. A search reads it from the answers the
 * form holds now, which only ever narrow what the policy already lets the
 * person see (`answeredNarrowing`); a save from the record it writes
 * (`Held`), never from what a search was told.
 */

type LookupBinding = Extract<FieldBinding, { kind: 'lookup' }>

/** Nothing fixed: a decoder asked only to translate an answer into its columns' values. */
const NOTHING_FIXED: ReadonlyMap<string, ApiValue> = new Map()

/**
 * The value `answer`, given for `binding`, writes into the root column
 * `column`, through the field's own decoder -- a lookup's token's part, a
 * column's codec -- or `undefined` where the decoder refuses it.
 */
function answered(binding: FieldBinding, columns: ReadonlyMap<string, ColumnMeta>, column: string, answer: unknown): ApiValue | undefined {
  const metas = (binding.kind === 'lookup' ? binding.columns : [binding.column]).map((name) => columns.get(name))
  if (metas.some((meta) => meta === undefined)) return undefined
  const known = metas as ColumnMeta[]
  const decoded =
    binding.kind === 'column' ? columnAnswer(binding, known[0] as ColumnMeta, answer, NOTHING_FIXED) : lookupAnswer(binding, known, answer, NOTHING_FIXED)
  return decoded.ok ? decoded.values.find((value) => value.name === column)?.value : undefined
}

/**
 * The term `pair` compares, the record holding `value` in its root column:
 * the target's column exactly that value, bound as the target's type
 * (0028). `null` where the value is empty, or no value the target's column
 * holds -- too long for it, or ending in the padding a fixed-length column
 * never reads back -- so no row could be offered.
 */
export function narrowingTerm(pair: NarrowingBinding, value: ApiValue | undefined): RowFilterTerm | null {
  return typeof value === 'string' && isKeyValue(pair.type, value) ? { column: pair.column, type: pair.type, value } : null
}

/** The root's columns by name, as the snapshot the bindings were generated from has them; empty where it lacks the root. */
function rootColumns(snapshot: MetadataSnapshot, bindings: FormBindings): ReadonlyMap<string, ColumnMeta> {
  return new Map((findObject(snapshot, bindings.root)?.columns ?? []).map((column) => [column.name, column]))
}

/**
 * What a search to pick `lookup` is narrowed by (0190): for each pair, the
 * answer `answers` holds for the field that writes its root column -- and
 * nothing else of them -- through that field's own decoder, as a save
 * would write it, compared with the lookup's column. `null` where an
 * answer is left out, empty, or one the field or the target's column
 * cannot hold: the search offers nothing (fail closed), without a
 * statement. The terms are only ever appended to the actor's filters
 * (`pickFilters`), so whatever the answers say, a search offers a part of
 * what the policy lets this person see.
 */
export function answeredNarrowing(snapshot: MetadataSnapshot, bindings: FormBindings, lookup: LookupBinding, answers: unknown): RowFilterTerm[] | null {
  const pairs = lookup.narrowedBy ?? []
  if (pairs.length === 0) return []
  if (typeof answers !== 'object' || answers === null || Array.isArray(answers)) return null
  const columns = rootColumns(snapshot, bindings)
  const terms: RowFilterTerm[] = []
  for (const pair of pairs) {
    const writer = bindings.fields.find((binding) => binding.field === pair.by.field)
    if (writer === undefined || !Object.hasOwn(answers, pair.by.field)) return null
    const term = narrowingTerm(pair, answered(writer, columns, pair.by.column, (answers as Record<string, unknown>)[pair.by.field]))
    if (term === null) return null
    terms.push(term)
  }
  return terms
}

/**
 * What a record will hold once a write is done, as its planner knows it
 * (0190): what the write gives the root's columns, what it holds fixed,
 * which other columns keep the value the record held, and the record as
 * read for this actor, those values' only source.
 */
export interface Held {
  /** The values the write gives the root's columns: a create's insert, its pins and stamps included; an update's patch and its stamps. */
  readonly set: ReadonlyMap<string, ApiValue>
  /** The columns an update holds as they are, with their values: the key, from its token, and a column a row filter pins, from the context. */
  readonly fixed: ReadonlyMap<string, ApiValue>
  /** The other columns the record keeps: every one for an update; a chain's for the version a change from a date starts (0113); none for a create. */
  readonly keeps: 'every' | ReadonlySet<string>
  /** The record as read, the record the write addresses and the version it is guarded by; `null` for a create, which reads none. */
  readonly read: { readonly asRead: FormRecord | undefined; readonly record: string; readonly version: string } | null
}

const setOf = (values: readonly RecordValue[]): ReadonlyMap<string, ApiValue> => new Map(values.map((value) => [value.name, value.value]))

/** What a create will hold: its values, and nothing else -- a column it leaves out is the database's default or NULL, which no planner knows. */
export function createHeld(values: readonly RecordValue[]): Held {
  return { set: setOf(values), fixed: new Map(), keeps: new Set(), read: null }
}

/** What an update will hold: what it sets and holds fixed, and every other column as the record holds it; `read` is null for a change of chosen records' answers, decided once for every record (0175). */
export function updateHeld(values: readonly RecordValue[], fixed: ReadonlyMap<string, ApiValue>, read: Held['read']): Held {
  return { set: setOf(values), fixed, keeps: 'every', read }
}

/** What the version a change from a date starts will hold (0113): its values, and the chain's key copied from the version it ends. */
export function supersedeHeld(values: readonly RecordValue[], chain: readonly string[], read: NonNullable<Held['read']>): Held {
  return { set: setOf(values), fixed: new Map(), keeps: new Set(chain), read }
}

/** Whether `held` keeps `column` from the record as it was. */
const keeps = (held: Held, column: string): boolean => held.keeps === 'every' || held.keeps.has(column)

/** A value only the record as read could give, and it does not: no read of this record, or one that does not show the actor the field. */
export type Unread = { known: false }
const UNREAD: Unread = { known: false }

/** A planner's view of what its record will hold (`Held`), with the form's fields and the root's columns, whose decoders read a value from an answer. */
export interface Holding {
  readonly held: Held
  readonly fields: ReadonlyMap<string, FieldBinding>
  readonly columns: ReadonlyMap<string, ColumnMeta>
}

export function holding(snapshot: MetadataSnapshot, bindings: FormBindings, held: Held): Holding {
  return { held, fields: new Map(bindings.fields.map((binding) => [binding.field, binding])), columns: rootColumns(snapshot, bindings) }
}

/** The value the record as read holds in `column`, through `field`'s answer. */
function asReadValue({ held, fields, columns }: Holding, field: string, column: string): { known: true; value: ApiValue | undefined } | Unread {
  const read = held.read
  const writer = fields.get(field)
  if (read?.asRead === undefined || read.asRead.record !== read.record || writer === undefined) return UNREAD
  if (!Object.hasOwn(read.asRead.answers, field)) return UNREAD
  return { known: true, value: answered(writer, columns, column, read.asRead.answers[field]) }
}

/** The value the record will hold in `pair`'s root column: what the write sets or holds fixed, else what it keeps, else nothing. */
export function willHold(holding: Holding, pair: NarrowingBinding): { known: true; value: ApiValue | undefined } | Unread {
  const { held } = holding
  const { column, field } = pair.by
  if (held.set.has(column)) return { known: true, value: held.set.get(column) }
  if (held.fixed.has(column)) return { known: true, value: held.fixed.get(column) }
  if (!keeps(held, column)) return { known: true, value: null }
  return asReadValue(holding, field, column)
}

/**
 * Whether the write changes what the record holds in `pair`'s root
 * column. A column held fixed, or kept, does not change; a create, which
 * keeps none, holds every value anew. One the write gives a value changes
 * unless the record as read, at the version the write is guarded by, held
 * the same: a read of another version, or none, cannot tell, so the
 * stricter check is made.
 */
export function narrowingChanges(holding: Holding, pair: NarrowingBinding): boolean {
  const { held } = holding
  const { column, field } = pair.by
  if (held.fixed.has(column) || (!held.set.has(column) && keeps(held, column))) return false
  if (held.read === null || held.read.asRead?.version !== held.read.version) return true
  const was = asReadValue(holding, field, column)
  const will = willHold(holding, pair)
  return !was.known || !will.known || was.value !== will.value
}

/**
 * The token the record keeps for `lookup`, which the write does not send:
 * `null` where it holds none; unread where only a read it lacks could say.
 * `undefined` where the write gives the lookup's columns values of its
 * own -- clears them, or sends a token it checks as sent -- or the record
 * does not keep them.
 */
export function keptToken(holding: Holding, lookup: LookupBinding): { known: true; token: string | null } | Unread | undefined {
  const { held } = holding
  if (lookup.columns.some((column) => held.set.has(column)) || !lookup.columns.every((column) => keeps(held, column))) return undefined
  const read = held.read
  if (read?.asRead === undefined || read.asRead.record !== read.record || !Object.hasOwn(read.asRead.answers, lookup.field)) return UNREAD
  const token = read.asRead.answers[lookup.field]
  return { known: true, token: typeof token === 'string' ? token : null }
}
