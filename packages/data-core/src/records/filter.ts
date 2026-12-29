import { canonicalize } from '@formancy/spec'
import { checkSearch, MAX_SEARCH_LENGTH } from '../lookup/search.js'
import { isKeyValue } from '../lookup/values.js'
import type { ColumnMeta, NormalizedTypeKind } from '../metadata.js'
import type { FilterCondition, FilterOffer, FilterOp, ViewFilterTerm } from '../runtime.js'
import { sentence } from '../sentence.js'
import type { Sentence } from '../sentence.js'
import type { EqualsFilterType, RangeFilterType, RecordFilter } from './types.js'

/*
 * A person's own conditions on a list's columns (0104): what a column
 * offers, what a request carries, and the `RecordFilter` an adapter
 * compares. One decision for a form's list and its export (`list.ts`) and
 * for a browse (`browse.ts`), so a condition one of them offers is one each
 * of them accepts, and means the same in each.
 *
 * Structured, never SQL: a condition names a column the server's own
 * snapshot holds, an operator from a closed set, and values as text, each
 * checked and spelled as its column holds it before anything is bound
 * (0011). Every condition must hold, and none permits: the policy's filters
 * and throughs still decide which rows exist.
 *
 * Pure and isomorphic, as the other planners are (plan.ts).
 */

/**
 * What each kind offers besides `null` and `not-null`. A kind missing here
 * offers only those: a float is not equal to the decimal a person types, a
 * time is read cut to the minute, and binary, a rowversion or an
 * unsupported column has no text to compare. A timestamp offers no
 * equality, since a page shows it cut to the second (0040) and a person
 * would type what the page shows: its range is whole days. An enum offers
 * equality with one of its labels, typed as text, and nothing else (0170):
 * the engine compares its labels in the type's own order, which a range
 * typed as text would not say, and has no LIKE for `contains`.
 *
 * `any-of` (0206) stands beside every `equals` but a boolean's: a yes or no
 * has two values, one of them is `equals`, and both are `not-null`.
 */
const OWN: Partial<Record<NormalizedTypeKind, Omit<FilterOffer, 'days'>>> = {
  text: { operators: ['equals', 'any-of', 'contains'], input: 'text' },
  enum: { operators: ['equals', 'any-of'], input: 'text' },
  integer: { operators: ['equals', 'any-of', 'range'], input: 'integer' },
  decimal: { operators: ['equals', 'any-of', 'range'], input: 'decimal' },
  date: { operators: ['equals', 'any-of', 'range'], input: 'date' },
  timestamp: { operators: ['range'], input: 'date' },
  uuid: { operators: ['equals', 'any-of'], input: 'uuid' },
  boolean: { operators: ['equals'], input: 'boolean' },
}

/**
 * How many values the `any-of` conditions of one filter name, all together
 * (0206). SQL Server takes 2100 parameters in one request; a value binds
 * one, and a lookup's record one per column of its key, of which a SQL
 * Server foreign key has at most 16. A hundred records of the widest key
 * bind 1600, and the rest is the statement's own: the policy's filters, the
 * search, the page. Counted over the filter, since two conditions bind what
 * both name.
 */
export const ANY_OF_MAX_VALUES = 100

/**
 * What a column offers a filter, from its type and whether it holds NULLs:
 * its kind's own operators, then `null` and `not-null` where the snapshot
 * says it holds NULLs -- or `null` when it offers nothing. A timestamp's
 * offer says whose clock its days are on, which only its type knows. A
 * form's list (`listColumns`), its planner, a browse's planner and the
 * studio ask this one function.
 */
export function filterOffer(column: Pick<ColumnMeta, 'type' | 'nullable'>): FilterOffer | null {
  const own = OWN[column.type.kind]
  const nulls: FilterOp[] = column.nullable ? ['null', 'not-null'] : []
  if (own === undefined) return nulls.length === 0 ? null : { operators: nulls, input: null, days: null }
  const days = column.type.kind !== 'timestamp' ? null : column.type.withTimeZone ? 'utc' : 'wall'
  return { operators: [...own.operators, ...nulls], input: own.input, days }
}

/*
 * Each pattern matches its text one way only, and the zeros a number may
 * lead or trail with are cut by `withoutZeros` rather than by a pattern
 * that could match them twice: a value is the body's, as long as the body,
 * and a run of zeros a pattern backtracks over is time squared.
 */
const INTEGER = /^([+-]?)([0-9]+)$/
const DECIMAL = /^([+-]?)([0-9]*)(?:\.([0-9]*))?$/

/** `digits` without the zeros it leads with (`start`) or trails with (`end`), in one pass. */
function withoutZeros(digits: string, from: 'start' | 'end'): string {
  if (from === 'start') {
    let first = 0
    while (first < digits.length && digits[first] === '0') first += 1
    return digits.slice(first)
  }
  let last = digits.length
  while (last > 0 && digits[last - 1] === '0') last -= 1
  return digits.slice(0, last)
}

/** An integer as a column reads it back: no plus, no leading zero, no negative zero. */
function integerText(given: string): string | null {
  const match = INTEGER.exec(given)
  if (match === null) return null
  const [, sign = '', typed = ''] = match
  const digits = withoutZeros(typed, 'start') || '0'
  return digits === '0' || sign !== '-' ? digits : `-${digits}`
}

/**
 * A decimal as a column of this scale reads it back: no plus, no leading
 * zero, the fraction padded to the scale, and no negative zero. Zeros past
 * the scale change nothing and are dropped; any other digit there is a
 * value the column cannot hold, and the decimal is refused rather than
 * rounded, as each engine would round it its own way. With no scale --
 * PostgreSQL's unconstrained numeric -- the fraction stays as typed: `12.5`
 * and `12.50` are two of its values (0028).
 */
function decimalText(given: string, scale: number | null): string | null {
  const match = DECIMAL.exec(given)
  if (match === null) return null
  const [, sign = '', whole = '', typed = ''] = match
  if (whole === '' && typed === '') return null
  let fraction = typed
  if (scale !== null) {
    fraction = withoutZeros(fraction, 'end')
    if (fraction.length > scale) return null
    fraction = fraction.padEnd(scale, '0')
  }
  const digits = withoutZeros(whole, 'start') || '0'
  const zero = digits === '0' && withoutZeros(fraction, 'start') === ''
  return `${sign === '-' && !zero ? '-' : ''}${digits}${fraction === '' ? '' : `.${fraction}`}`
}

/**
 * `given` spelled as a column of this type holds it, or `null` when no value
 * of the column is spelled so. Text is taken exactly as it is; anything
 * else is trimmed first, a uuid lowercased, and a number spelled without a
 * plus or a leading zero, so a person need not type the canonical form.
 * What is left must be a value the column can hold (`isKeyValue`): a
 * number outside its range or precision is refused, never clamped. An
 * enum's value is one of its labels exactly, untrimmed, as text is (0170).
 */
function valueOf(type: EqualsFilterType | Exclude<RangeFilterType, { kind: 'timestamp' }>, given: string): string | null {
  const trimmed = given.trim()
  switch (type.kind) {
    case 'boolean':
      return trimmed === 'true' || trimmed === 'false' ? trimmed : null
    case 'text':
    case 'enum':
      return isKeyValue(type, given) ? given : null
    case 'integer': {
      const value = integerText(trimmed)
      return value !== null && isKeyValue(type, value) ? value : null
    }
    case 'decimal': {
      const value = decimalText(trimmed, type.scale)
      return value !== null && isKeyValue(type, value) ? value : null
    }
    case 'uuid':
      return isKeyValue(type, trimmed.toLowerCase()) ? trimmed.toLowerCase() : null
    case 'date':
      return isKeyValue(type, trimmed) ? trimmed : null
  }
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
const pad = (value: number, width: number): string => String(value).padStart(width, '0')

/**
 * The day after a real `YYYY-MM-DD`, or `null` after 9999-12-31, the last
 * day both engines store. Counted by hand: a JavaScript Date reads the
 * years 0 to 99 as 1900 to 1999.
 */
export function dayAfter(day: string): string | null {
  let year = Number(day.slice(0, 4))
  let month = Number(day.slice(5, 7))
  let date = Number(day.slice(8, 10)) + 1
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
  if (date > (month === 2 && leap ? 29 : (DAYS_IN_MONTH[month - 1] as number))) {
    date = 1
    month += 1
  }
  if (month > 12) {
    month = 1
    year += 1
  }
  return year > 9999 ? null : `${pad(year, 4)}-${pad(month, 2)}-${pad(date, 2)}`
}

/** A condition planned for an adapter, or why it cannot be: a sentence naming the field or column, never a value. */
export type FilterPlanning = { ok: true; filter: RecordFilter } | ({ ok: false } & Sentence)

const unheld = (field: string): FilterPlanning => ({ ok: false, ...sentence('A value given for {field} is not one it can hold.', { field }) })

/**
 * A range on a column. A number's or a date's bounds are values the column
 * can hold, inclusive, or strictly above and below where `exclusive` names
 * them (0130). A timestamp's are dates: from the start of `from` to the end
 * of `to`, compared as at least `from`'s midnight and below the next
 * midnight after `to` -- in UTC for an instant, which a page shows in UTC,
 * and on the wall clock for a timestamp in no zone. After a day is from the
 * next midnight on, and before a day below its own midnight, so a row late
 * on the day named is outside either way. A range to 9999-12-31 has no next
 * midnight both engines store, so it has no upper end; with no `from`
 * either it holds every value, and is `not-null`. After 9999-12-31 has no
 * midnight to start from at all, and is said rather than planned as no
 * lower end, which would hold every value.
 */
function rangeOf(
  column: Pick<ColumnMeta, 'name'> & { type: RangeFilterType },
  condition: Extract<FilterCondition, { op: 'range' }>,
  label: string,
): FilterPlanning {
  const { name, type } = column
  const { from, to, exclusive } = condition
  if (from === null && to === null) return { ok: false, ...sentence('A range on {field} has a from, a to or both.', { field: label }) }
  const spell = (given: string): string | null => (type.kind === 'timestamp' ? valueOf({ kind: 'date' }, given) : valueOf(type, given))
  const low = from === null ? null : spell(from)
  const high = to === null ? null : spell(to)
  if ((from !== null && low === null) || (to !== null && high === null)) return unheld(label)
  const above = exclusive === 'from' || exclusive === 'both'
  const below = exclusive === 'to' || exclusive === 'both'
  if (type.kind !== 'timestamp')
    return {
      ok: true,
      filter: { op: 'range', column: name, type, from: above ? null : low, above: above ? low : null, to: below ? null : high, before: below ? high : null },
    }
  const zone = type.withTimeZone ? 'Z' : ''
  const start = low === null || !above ? low : dayAfter(low)
  if (low !== null && start === null)
    return {
      ok: false,
      ...sentence(
        'A range on {field} cannot start after {day}, since the next midnight is past what SQL Server stores. From {day} on finds that day and anything later.',
        { field: label, day: low },
      ),
    }
  const end = high === null || below ? high : dayAfter(high)
  if (start === null && end === null) return { ok: true, filter: { op: 'not-null', column: name } }
  const midnight = (day: string | null): string | null => (day === null ? null : `${day}T00:00:00${zone}`)
  return { ok: true, filter: { op: 'range', column: name, type, from: midnight(start), above: null, to: null, before: midnight(end) } }
}

/**
 * One of several values on a column (0206): each planned as `equals` plans
 * it, two that spell one value -- `7` and `07` -- compared once, and one
 * value left an `equals` like any other. A value the column cannot hold
 * refuses the whole: left out, a person would see fewer rows than they
 * asked for, and not be told.
 */
function anyOf(name: string, type: EqualsFilterType, given: readonly string[], label: string): FilterPlanning {
  const values = given.map((value) => valueOf(type, value))
  if (values.some((value) => value === null)) return unheld(label)
  const matches = [...new Set(values as string[])].map((value) => ({ op: 'equals' as const, column: name, type, value }))
  const [only, ...more] = matches
  if (only === undefined) return { ok: false, ...sentence('An any-of condition on {field} has at least one value.', { field: label }) }
  return { ok: true, filter: more.length === 0 ? only : { op: 'any-of', values: matches.map((match) => [match]) } }
}

/** That `field` offers no condition by `op`: a column's refusal, and a lookup's (0135). */
export const notOfferedOn = (field: string, op: FilterOp): Sentence => sentence('{field} offers no {op} condition.', { field, op })

/**
 * `condition` on `column`, planned for an adapter -- or why not: an
 * operator `filterOffer` does not offer the column, or a value or a bound
 * it cannot hold. `label` is what the message calls the column: a form's
 * field key, or a browsed column's name.
 *
 * The condition is one `readFilter` read, so a `contains` holds trimmed
 * text that is not empty; `listTerms` holds the result to that again.
 */
export function columnFilter(column: Pick<ColumnMeta, 'name' | 'type' | 'nullable'>, condition: FilterCondition, label: string): FilterPlanning {
  const offer = filterOffer(column)
  if (offer === null || !offer.operators.includes(condition.op)) return { ok: false, ...notOfferedOn(label, condition.op) }
  const { name, type } = column
  switch (condition.op) {
    case 'null':
    case 'not-null':
      return { ok: true, filter: { op: condition.op, column: name } }
    case 'contains':
      // filterOffer offers contains on text alone.
      return { ok: true, filter: { op: 'contains', column: name, type: type as Extract<EqualsFilterType, { kind: 'text' }>, text: condition.text } }
    case 'equals': {
      // filterOffer offers equals on these kinds alone.
      const value = valueOf(type as EqualsFilterType, condition.value)
      return value === null ? unheld(label) : { ok: true, filter: { op: 'equals', column: name, type: type as EqualsFilterType, value } }
    }
    case 'any-of':
      // filterOffer offers any-of where it offers equals.
      return anyOf(name, type as EqualsFilterType, condition.values, label)
    case 'range':
      // filterOffer offers a range on these kinds alone.
      return rangeOf({ name, type: type as RangeFilterType }, condition, label)
  }
}

/**
 * A filter as a request carried it, read, or why it is not one: `malformed`
 * for a body not shaped as a filter, `not-filterable` for what `contains`
 * would find that a search could not -- the filter's to correct, not the
 * search's -- and for more values than one filter names (0206).
 */
export type FilterRead<Term> = { ok: true; filter: Term[] } | ({ ok: false; code: 'malformed' | 'not-filterable' } & Sentence)

/** The properties of each condition besides its name and its operator. */
const SHAPES: Readonly<Record<FilterOp, readonly string[]>> = {
  equals: ['value'],
  'any-of': ['values'],
  range: ['from', 'to'],
  contains: ['text'],
  null: [],
  'not-null': [],
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const malformed = (message: string): { ok: false; code: 'malformed'; message: string } => ({ ok: false, code: 'malformed', message })

/** Whether a record has exactly these keys, so a condition carrying anything else is refused rather than half-read. */
function hasExactly(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const present = Object.keys(record)
  return present.length === keys.length && keys.every((key) => Object.hasOwn(record, key))
}

/**
 * Why what a `contains` on `name` finds is no text a search could be, in a
 * sentence of the condition's own: the rules are `checkSearch`'s, and the
 * person typed a condition, not a search.
 */
function unfindable(
  name: string,
  code: 'search-too-long' | 'search-control-character' | 'ill-formed-text',
  length: number,
): { ok: false; code: 'not-filterable' } & Sentence {
  const refused = (said: Sentence) => ({ ok: false, code: 'not-filterable', ...said }) as const
  switch (code) {
    case 'search-too-long':
      return refused(
        sentence('What a contains condition on {field} finds is at most {max} characters, and this has {length}.', {
          field: name,
          max: MAX_SEARCH_LENGTH,
          length,
        }),
      )
    case 'search-control-character':
      return refused(sentence('What a contains condition on {field} finds cannot contain a control character.', { field: name }))
    case 'ill-formed-text':
      return refused(sentence('What a contains condition on {field} finds cannot contain an unpaired UTF-16 surrogate.', { field: name }))
  }
}

/** One condition's own properties, checked: text where text is asked for, a bound or `null`, and a search's own check on what `contains` finds. */
function conditionOf(
  op: FilterOp,
  entry: Record<string, unknown>,
  name: string,
): { ok: true; condition: FilterCondition } | ({ ok: false; code: 'malformed' | 'not-filterable' } & Sentence) {
  switch (op) {
    case 'null':
    case 'not-null':
      return { ok: true, condition: { op } }
    case 'equals': {
      const value = entry['value']
      if (typeof value !== 'string') return malformed(`The value ${name} equals is text.`)
      return { ok: true, condition: { op, value } }
    }
    case 'any-of': {
      const values = entry['values']
      if (!Array.isArray(values) || !(values as unknown[]).every((value) => typeof value === 'string'))
        return malformed(`The values of an any-of condition on ${name} are a list of text.`)
      if (values.length === 0) return malformed(`An any-of condition on ${name} has at least one value.`)
      if (new Set(values).size !== values.length) return malformed(`An any-of condition on ${name} names a value twice.`)
      return { ok: true, condition: { op, values: [...(values as string[])] } }
    }
    case 'range': {
      const { from, to } = entry
      if ((typeof from !== 'string' && from !== null) || (typeof to !== 'string' && to !== null))
        return malformed(`A range on ${name} has bounds of text, or null.`)
      if (from === null && to === null) return malformed(`A range on ${name} has a from, a to or both.`)
      if (!Object.hasOwn(entry, 'exclusive')) return { ok: true, condition: { op, from, to } }
      const exclusive = entry['exclusive']
      if (exclusive !== 'from' && exclusive !== 'to' && exclusive !== 'both') return malformed(`A range on ${name} leaves out its from, its to or both.`)
      if (exclusive !== 'to' && from === null) return malformed(`An exclusive from on ${name} needs a from.`)
      if (exclusive !== 'from' && to === null) return malformed(`An exclusive to on ${name} needs a to.`)
      return { ok: true, condition: { op, from, to, exclusive } }
    }
    case 'contains': {
      const given = entry['text']
      const text = checkSearch(given)
      if (!text.ok)
        return text.code === 'malformed'
          ? malformed(`The text a contains condition on ${name} finds is text.`)
          : unfindable(name, text.code, (given as string).length)
      if (text.search === '') return malformed(`A contains condition on ${name} has text to find.`)
      return { ok: true, condition: { op, text: text.search } }
    }
  }
}

/**
 * A filter from a request's body: a list of conditions, each
 * `{ <key>, op, … }` with exactly the properties its operator has -- a
 * `value` to equal, the `values` one of which it equals (0206), a `from`
 * and a `to` of a range and, where one leaves out its own value,
 * `exclusive` naming it (0130), the `text` a column
 * contains, nothing more for `null` and `not-null` -- and each `key` named
 * once. Left out, it is `[]`. What `contains` finds is read as a search is
 * (`checkSearch`), trimmed; a value or a bound is read as text and checked
 * against its column by `columnFilter`, which only the planner can.
 */
export function readFilter(given: unknown, key: 'field'): FilterRead<{ field: string } & FilterCondition>
export function readFilter(given: unknown, key: 'column'): FilterRead<{ column: string } & FilterCondition>
export function readFilter(given: unknown, key: 'field' | 'column'): FilterRead<Record<string, unknown>> {
  if (given === undefined) return { ok: true, filter: [] }
  if (!Array.isArray(given)) return malformed(`The filter is a list of { ${key}, op, … }.`)
  const seen = new Set<string>()
  const filter: Array<Record<string, unknown>> = []
  let named = 0
  for (const entry of given as unknown[]) {
    if (!isRecord(entry)) return malformed(`Each filter condition is { ${key}, op, … }.`)
    const name = entry[key]
    const op = entry['op']
    if (typeof name !== 'string' || name === '') return malformed(`A filter condition names a ${key}.`)
    if (typeof op !== 'string' || !Object.hasOwn(SHAPES, op)) return malformed(`${name} is filtered by equals, any-of, range, contains, null or not-null.`)
    // A range's `exclusive` is there only where a bound leaves out its own value (0130).
    const shape = [key, 'op', ...SHAPES[op as FilterOp], ...(op === 'range' && Object.hasOwn(entry, 'exclusive') ? ['exclusive'] : [])]
    if (!hasExactly(entry, shape)) return malformed(`A ${op} condition on ${name} is { ${shape.join(', ')} } and nothing else.`)
    if (seen.has(name)) return malformed(`${name} is named twice in the filter.`)
    seen.add(name)
    const condition = conditionOf(op as FilterOp, entry, name)
    if (!condition.ok) return condition
    if (condition.condition.op === 'any-of') named += condition.condition.values.length
    filter.push({ [key]: name, ...condition.condition })
  }
  if (named > ANY_OF_MAX_VALUES)
    return {
      ok: false,
      code: 'not-filterable',
      ...sentence('A filter names at most {max} values in its any-of conditions, and this one names {named}.', { max: ANY_OF_MAX_VALUES, named }),
    }
  return { ok: true, filter }
}

/**
 * A condition as one text, the same for two that ask the same: canonical
 * JSON, with the values of an `any-of` in one order, since a row holds it
 * for any of them (0206). What tells two views apart (`asked`) and what
 * tells a page which view its grid is on, so neither offers as another view
 * what the other calls the same.
 */
export function conditionText(term: ViewFilterTerm): string {
  return canonicalize(term.op === 'any-of' ? { ...term, values: [...term.values].sort() } : term)
}
