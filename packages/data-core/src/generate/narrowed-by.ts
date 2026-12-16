import { isLookupKeyType } from '../lookup/values.js'
import type { ColumnMeta, ObjectMeta } from '../metadata.js'
import type { FieldBinding, GenerationNote, LookupChoice, NarrowingBinding, StampBinding } from './types.js'

/*
 * A lookup narrowed by its record (0190): a lookup the request gives
 * `narrowedBy` offers only the rows of its table whose column equals the
 * value the record holds in a column of its own. Each pair is checked
 * against the snapshot and the form's other fields before anything is
 * published, so a narrowing is never bound that a search would fail on,
 * that no value of the record could ever meet, or that no field gives a
 * value. What a search and a save make of the binding is
 * `records/narrowing.ts`'s.
 */

type LookupBinding = Extract<FieldBinding, { kind: 'lookup' }>

/** A lookup the request chose, with the table its foreign key references. */
interface Narrowed {
  choice: LookupChoice
  target: ObjectMeta
}

/** The root columns a field writes. */
const columnsOf = (binding: FieldBinding): readonly string[] => (binding.kind === 'lookup' ? binding.columns : [binding.column])

/** The pairs as a sentence joins them: `whose a equals the record's x and whose b equals the record's y`. */
function whose(narrowing: readonly NarrowingBinding[]): string {
  const parts = narrowing.map((pair) => `whose ${pair.column} equals the record's ${pair.by.column}`)
  return parts.length === 1 ? (parts[0] as string) : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) as string}`
}

/**
 * Why `target`'s column and `root`'s cannot be compared as one value, or
 * `null`: a narrowing binds the record's value as the target column's type
 * (0028), so both are of one kind, and two decimals of one scale, since a
 * decimal is spelled with every digit of its scale and no value of one
 * scale is spelled as a value of another.
 */
function kindProblem(target: ColumnMeta, root: ColumnMeta): string | null {
  if (target.type.kind !== root.type.kind) return `${root.name} is ${root.databaseType} and ${target.name} ${target.databaseType}, which compare no value alike`
  if (target.type.kind === 'decimal' && root.type.kind === 'decimal' && target.type.scale !== root.type.scale)
    return `${root.name} and ${target.name} are decimals of different scales, which spell no value alike`
  return null
}

/**
 * One choice's narrowing, bound, or the reason the generator refuses it:
 * a column `target` lacks, its account may not read (0027), of a kind a
 * filter does not compare (0028), or named twice; a root column no field
 * writes, or one written by the lookup it narrows or by a lookup saved
 * with its record (0155), whose value the save supplies from another
 * record, or one the server stamps (0153), whose value a form never
 * holds; two columns of different kinds.
 */
function bound(
  choice: LookupChoice,
  target: ObjectMeta,
  root: ObjectMeta,
  field: string,
  { fields, stamped }: { fields: readonly FieldBinding[]; stamped: ReadonlySet<string> },
): NarrowingBinding[] {
  const where = choice.foreignKey
  const pairs = choice.narrowedBy ?? []
  if (pairs.length === 0) throw new Error(`${where}: narrowedBy names no column; leave it out to offer rows whatever the record holds`)
  if (choice.together !== undefined)
    throw new Error(`${where} is saved with its record, which the save fills and nobody picks: no field of its record narrows it`)
  const seen = new Set<string>()
  return pairs.map((pair): NarrowingBinding => {
    const column = target.columns.find((candidate) => candidate.name === pair.column)
    if (column === undefined) throw new Error(`${where}: ${target.ref.name} has no column ${pair.column} to narrow it by`)
    if (!column.access.select) throw new Error(`${where}: this connection's account may not read ${target.ref.name}.${column.name}, so it cannot narrow by it`)
    const type = column.type
    if (!isLookupKeyType(type))
      throw new Error(`${where}: ${column.name} is ${column.databaseType}; a lookup is narrowed by text, a whole number, a decimal, a uuid, a date or an enum`)
    if (seen.has(column.name)) throw new Error(`${where}: ${column.name} is named twice`)
    seen.add(column.name)
    const by = root.columns.find((candidate) => candidate.name === pair.by)
    if (by === undefined) throw new Error(`${where}: ${root.ref.name} has no column ${pair.by} to narrow it by`)
    const writer = fields.find((binding) => columnsOf(binding).includes(by.name))
    if (writer === undefined) throw new Error(`${where}: no field of this form holds ${by.name}, so nothing gives the value it is narrowed by`)
    if (writer.field === field) throw new Error(`${where}: ${by.name} is its own column; a lookup is narrowed by another field of its record`)
    if (writer.kind === 'lookup' && writer.together !== undefined)
      throw new Error(`${where}: ${by.name} names the record ${writer.field} is saved with, whose value the save supplies; a row is not narrowed by its record`)
    if (stamped.has(by.name))
      throw new Error(
        `${where}: the server stamps ${by.name}, which the form never writes, so a new record's list is told nothing while its save is checked against the stamp`,
      )
    const problem = kindProblem(column, by)
    if (problem !== null) throw new Error(`${where}: ${problem}`)
    return { column: column.name, type, by: { column: by.name, field: writer.field } }
  })
}

/**
 * The field a lookup's narrowing reaches back to itself through, or
 * `null`: City narrowed by District, narrowed by City. Each narrowing
 * reads a value another field holds, and a loop of them has no field to
 * fill first -- the list of each would wait on the other's.
 */
function cycleOf(narrowed: ReadonlyMap<string, readonly NarrowingBinding[]>): string[] | null {
  const visit = (field: string, path: readonly string[]): string[] | null => {
    if (path.includes(field)) return [...path.slice(path.indexOf(field)), field]
    for (const pair of narrowed.get(field) ?? []) {
      const found = visit(pair.by.field, [...path, field])
      if (found !== null) return found
    }
    return null
  }
  for (const field of narrowed.keys()) {
    const found = visit(field, [])
    if (found !== null) return found
  }
  return null
}

/**
 * The form's fields, as `planned`, with each lookup the request narrows
 * bound with its narrowing, and a note on it saying what it offers; every
 * other field as it is, so a form that narrows nothing generates byte for
 * byte as it did before 0190. Asked once every field is planned, since a
 * narrowing names a column another field writes, with the columns the
 * server stamps. It throws, as the generator does on any request it
 * cannot honour (`bound`), and on a loop of narrowings (`cycleOf`).
 */
export function narrowedFields(
  root: ObjectMeta,
  lookups: readonly Narrowed[],
  notes: GenerationNote[],
  planned: ReadonlyArray<{ binding: FieldBinding }>,
  stamps: readonly StampBinding[],
): FieldBinding[] {
  const fields = planned.map((entry) => entry.binding)
  const stamped = new Set(stamps.map((stamp) => stamp.column))
  const narrowed = new Map<string, NarrowingBinding[]>()
  const result = fields.map((binding): FieldBinding => {
    if (binding.kind !== 'lookup') return binding
    const lookup = lookups.find((entry) => entry.choice.foreignKey === binding.foreignKey)
    if (lookup?.choice.narrowedBy === undefined) return binding
    const narrowedBy = bound(lookup.choice, lookup.target, root, binding.field, { fields, stamped })
    narrowed.set(binding.field, narrowedBy)
    notes.push({
      subject: binding.field,
      kind: 'inferred',
      message: `Offers only the ${lookup.target.ref.name} rows ${whose(narrowedBy)} to pick, and none while the record holds nothing there; a save checks a pick against the value the record will hold.`,
    })
    return { ...binding, narrowedBy } satisfies LookupBinding
  })
  const cycle = cycleOf(narrowed)
  if (cycle !== null) throw new Error(`${cycle.join(' is narrowed by ')}: a loop of narrowings has no field to fill first`)
  return result
}
