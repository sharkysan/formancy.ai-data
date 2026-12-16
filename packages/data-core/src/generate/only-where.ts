import { isConditionValue, isLookupKeyType } from '../lookup/values.js'
import type { ObjectMeta } from '../metadata.js'
import type { GenerationNote, LookupChoice, PickConditionBinding } from './types.js'

/*
 * The rows a lookup offers to pick (0189): a lookup the request gives
 * `onlyWhere`, each condition checked against the table the lookup
 * references before anything is generated, so a form is never published
 * with a condition a search would fail on, or one that could match nothing
 * the column reads back. A value already stored outside the condition is
 * not this file's: resolve never applies it (`lookup/pick.ts`).
 */

/** A condition's value as a sentence says it: a yes/no as yes or no, anything else quoted. */
const said = (condition: PickConditionBinding): string =>
  'empty' in condition ? 'empty' : condition.type.kind === 'boolean' ? (condition.value === 'true' ? 'yes' : 'no') : `“${condition.value}”`

/** The conditions as a sentence joins them: `whose a is yes, whose b is empty and whose c is “x”`. */
function whose(conditions: readonly PickConditionBinding[]): string {
  const parts = conditions.map((condition) => `whose ${condition.column} is ${said(condition)}`)
  return parts.length === 1 ? (parts[0] as string) : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) as string}`
}

/**
 * The binding of `choice`'s `onlyWhere`, or `undefined` where it gives
 * none, with a note on `field` saying what the lookup offers. It throws, as
 * the generator does on any request it cannot honour, when:
 *
 * - the list names no condition, which would be read as every row;
 * - the lookup is saved with its record (0155): the save fills it from the
 *   record, and nobody picks it;
 * - a column is not one of `target`'s, the account may not read it (0027),
 *   or it is named twice;
 * - a value's column is of a kind whose values have more than one
 *   spelling -- a lookup offers rows by text, a whole number, a decimal, a
 *   uuid, a date, an enum's label or a yes/no -- or the value is not
 *   spelled as the column holds it, so it would match nothing;
 * - an empty condition is on a NOT NULL column, so the lookup would offer
 *   nothing. Its kind does not matter: NULL is NULL on both engines.
 */
export function onlyWhereFor(choice: LookupChoice, target: ObjectMeta, field: string, notes: GenerationNote[]): PickConditionBinding[] | undefined {
  const conditions = choice.onlyWhere
  if (conditions === undefined) return undefined
  const where = choice.foreignKey
  if (conditions.length === 0) throw new Error(`${where}: onlyWhere names no condition; leave it out to offer every row`)
  if (choice.together !== undefined) throw new Error(`${where} is saved with its record, which the save fills and nobody picks: it offers no rows to pick`)
  const seen = new Set<string>()
  const bound = conditions.map((condition): PickConditionBinding => {
    const column = target.columns.find((candidate) => candidate.name === condition.column)
    if (column === undefined) throw new Error(`${where}: ${target.ref.name} has no column ${condition.column} to offer rows by`)
    if (!column.access.select)
      throw new Error(`${where}: this connection's account may not read ${target.ref.name}.${column.name}, so it cannot offer rows by it`)
    if (seen.has(column.name)) throw new Error(`${where}: ${column.name} is named twice`)
    seen.add(column.name)
    if ('empty' in condition) {
      if (!column.nullable) throw new Error(`${where}: ${target.ref.name}.${column.name} is never empty, so the lookup would offer nothing`)
      return { column: column.name, empty: true }
    }
    const type = column.type
    if (type.kind !== 'boolean' && !isLookupKeyType(type))
      throw new Error(
        `${where}: ${column.name} is ${column.databaseType}; a lookup offers rows by text, a whole number, a decimal, a uuid, a date, an enum or a yes/no`,
      )
    if (!isConditionValue(type, condition.value))
      throw new Error(`${where}: the value for ${column.name} is not spelled as ${target.ref.name}.${column.name} holds it`)
    return { column: column.name, type, value: condition.value }
  })
  notes.push({
    subject: field,
    kind: 'inferred',
    message: `Offers only the ${target.ref.name} rows ${whose(bound)} to pick; a value already chosen outside them keeps its label, and a save that does not change it keeps it.`,
  })
  return bound
}
