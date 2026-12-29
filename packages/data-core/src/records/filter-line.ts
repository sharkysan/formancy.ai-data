import type { FilterInput, FilterOp, ListFilterTerm, RangeExclusive } from '../runtime.js'
import { sentence } from '../sentence.js'
import type { Sentence } from '../sentence.js'
import { pointed, withPoint } from './filter-line-numbers.js'

/*
 * A grid's filter as a line a person types: `status = placed and amount >
 * 1000`. The line is read here, in the browser, into the terms a list
 * request carries (0104), and written back from them; the server never
 * sees it, so it can say nothing the terms could not.
 *
 *   line      := condition ("and" condition)*
 *   condition := name "=" value ("or" value)*
 *              | name (">" | ">=" | "<" | "<=" | "contains") value
 *              | name "is" ["not"] "empty"
 *   value     := a run of characters with no space, quote, <, > or =,
 *                or a "quoted" one, \" and \\ escaped
 *
 * Words and names are read in any case. `=` is an equality, `contains`
 * a contains, `is empty` NULL and `is not empty` not; a comparison bounds
 * a range, `>` and `<` leaving their own value out (0130), and a lower and
 * an upper comparison on one field are one range, since a field is named
 * once in a filter. `or` joins the values of one `=` and nothing else
 * (0206): `status = placed or shipped` is one condition, any-of. Between
 * conditions there is no `or`, no `not` and no parenthesis: a filter's
 * conditions all hold.
 */

/** A field the line may name: the server's offer for it, its label, and the values it says: a state field's (0129), or a lookup's records the page has heard of (0135). */
export interface LineField {
  field: string
  label: string
  operators: FilterOp[]
  input: FilterInput | null
  values?: ReadonlyArray<{ value: string; label: string }>
}

/** The line read: its terms, or why not, with the characters `at` and `length` mark. */
export type FilterLineRead = { ok: true; filter: ListFilterTerm[] } | LineRefusal

export interface LineRefusal extends Sentence {
  ok: false
  at: number
  length: number
}

/** A word, a quoted value or an operator, and where in the line it stands; `open`, a quote nothing closes. */
export interface LineToken {
  kind: 'word' | 'quoted' | 'operator'
  text: string
  value: string
  at: number
  end: number
  open?: true
}

/** The `=` a further value may follow by `or` (0206), and the values it has. */
export interface LineEquals {
  field: LineField
  name: LineToken
  operator: LineToken
  given: readonly string[]
}

/** What may come next where the reading stands, and for which field: after a value, `and`, and after one of `=` an `or` too. */
export type LineState =
  | { want: 'name'; after: LineToken | null }
  | { want: 'operator'; field: LineField; name: LineToken }
  | { want: 'is' | 'is-not'; field: LineField; name: LineToken; is: LineToken }
  | { want: 'value'; field: LineField; name: LineToken; operator: LineToken }
  | { want: 'or-value'; equals: LineEquals; or: LineToken }
  | { want: 'and'; equals?: LineEquals }

export interface Bound {
  value: string
  exclusive: boolean
}

/** A field's condition as it is read: one term, or a range whose bounds may come in two conditions. */
export type LineEntry = { kind: 'term'; field: string; term: ListFilterTerm } | { kind: 'range'; field: string; lower: Bound | null; upper: Bound | null }

/** Longest first, so `>=` is never read as `>` and a value. */
const OPERATORS = ['>=', '<=', '!=', '=', '>', '<'] as const

/** What each operator a value follows asks for. */
const ASKS: Readonly<Record<string, FilterOp>> = { '=': 'equals', '>': 'range', '>=': 'range', '<': 'range', '<=': 'range', contains: 'contains' }

/** What the line writes for each operator a field may be offered; nothing of its own for `any-of`, which is `=` and an `or` after its value. */
export const LINE_OPERATORS: Readonly<Record<FilterOp, readonly string[]>> = {
  equals: ['='],
  'any-of': [],
  range: ['>', '>=', '<', '<='],
  contains: ['contains'],
  null: ['is empty'],
  'not-null': ['is not empty'],
}

const refuse = (token: { at: number; end: number }, said: string | Sentence): LineRefusal => ({
  ok: false,
  at: token.at,
  length: token.end - token.at,
  ...(typeof said === 'string' ? { message: said } : said),
})

/** What a field may be compared by, as the line writes it. */
export const offerWords = (field: LineField): string[] => field.operators.flatMap((op) => LINE_OPERATORS[op])

/** What `field` may be compared by, and that `given` is not of it. */
function offersNo(field: LineField, given: string): Sentence {
  const words = offerWords(field)
  const last = words.at(-1) ?? ''
  return words.length < 2
    ? sentence('{field} offers {offer}, not {given}.', { field: field.label, offer: last, given })
    : sentence('{field} offers {offers} and {last}, not {given}.', { field: field.label, offers: words.slice(0, -1).join(', '), last, given })
}

/** What may come after `name`, as the line has `field` there. */
function comesAfter(field: LineField, name: string): Sentence {
  const words = offerWords(field)
  const last = words.at(-1) ?? ''
  return words.length < 2
    ? sentence('After {name} comes {offer}.', { name, offer: last })
    : sentence('After {name} comes {offers} or {last}.', { name, offers: words.slice(0, -1).join(', '), last })
}

/** That a comparison on `field` stops before its value. */
const needsValue = (field: LineField, operator: LineToken): Sentence =>
  sentence('{field} {operator} needs a value.', { field: field.label, operator: operator.text })

/** That an `or` stops before its value. */
const needsAnother = (field: LineField): Sentence => sentence('After or comes another value of {field}.', { field: field.label })

const namedTwice = (field: LineField): Sentence => sentence('{field} is named twice: keep one.', { field: field.label })

/**
 * Each field's name in the line: its label lower-cased, letters of any
 * script and digits kept and every other run one `_` -- `größe_cm` for
 * "Größe (cm)". Its key instead where that name is empty, is another
 * field's name too or is another field's key, so a name says one field.
 * A field through a lookup (0139), keyed `<lookup>.<column's key>`, is
 * named by its lookup's name, or the lookup's key where the line names no
 * such field, then the dot and its column's key: `customer.name`.
 */
function slug(label: string): string {
  // Every run is one `_` by now, so at most one is at either end: trimmed without a second pattern over the label.
  // A letter keeps its marks (\p{M}), and a label typed decomposed reads as one composed.
  const joined = label
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '_')
  const start = joined.startsWith('_') ? 1 : 0
  const end = joined.length > start && joined.endsWith('_') ? joined.length - 1 : joined.length
  return joined.slice(start, end)
}

export function lineNames(fields: readonly LineField[]): Map<string, string> {
  const keys = new Set(fields.map((field) => field.field.toLowerCase()))
  // A key with a dot is a field through a lookup (0139), named after its lookup below; a label's name holds no dot.
  const own = fields.filter((field) => !field.field.includes('.'))
  const candidates = own.map((field) => slug(field.label))
  const names = new Map(
    own.map((field, index) => {
      const name = candidates[index] ?? ''
      const shared = candidates.filter((candidate) => candidate === name).length > 1
      const anothers = keys.has(name) && name !== field.field.toLowerCase()
      return [field.field, name === '' || shared || anothers ? field.field : name]
    }),
  )
  return new Map(
    fields.map((field) => {
      const dot = field.field.indexOf('.')
      if (dot === -1) return [field.field, names.get(field.field) as string]
      const lookup = field.field.slice(0, dot)
      return [field.field, `${names.get(lookup) ?? lookup}${field.field.slice(dot)}`]
    }),
  )
}

/**
 * The fields the line can name, each by one word that reads as it alone:
 * a field's key may be the database's name for a column (0147), two words,
 * or one another's differs from only in case. A field whose name is not one
 * word -- a key of two, where two labels give one name -- or reads as
 * another field, or sounds as another's name does in the line's case, is
 * left out, and the rest are named again over themselves until every one
 * left says its field: completion then offers no name the line refuses.
 */
export function nameableFields(fields: readonly LineField[]): LineField[] {
  const names = lineNames(fields)
  const context: Context = { fields, names, entries: [] }
  const said = (field: LineField): string => (names.get(field.field) ?? field.field).normalize('NFC').toLowerCase()
  const kept = fields.filter((field) => {
    const name = names.get(field.field) ?? field.field
    const [token, ...more] = lineTokens(name)
    const word = token?.kind === 'word' && more.length === 0 && token.value === name
    return word && fieldNamed(name, context) === field && fields.every((other) => other === field || said(other) !== said(field))
  })
  return kept.length === fields.length ? kept : nameableFields(kept)
}

/** The line in tokens: spaces separate them, and an operator or a quote ends a word. */
export function lineTokens(text: string): LineToken[] {
  const found: LineToken[] = []
  let at = 0
  while (at < text.length) {
    const char = text.charAt(at)
    const operator = OPERATORS.find((candidate) => text.startsWith(candidate, at))
    if (/\s/u.test(char)) at += 1
    else if (char === '"') {
      const quoted = quotedAt(text, at)
      found.push(quoted)
      at = quoted.end
    } else if (operator !== undefined) {
      found.push({ kind: 'operator', text: operator, value: operator, at, end: at + operator.length })
      at += operator.length
    } else {
      let end = at
      while (end < text.length && !/[\s"<>=]/u.test(text.charAt(end)) && !text.startsWith('!=', end)) end += 1
      found.push({ kind: 'word', text: text.slice(at, end), value: text.slice(at, end), at, end })
      at = end
    }
  }
  return found
}

/** The quoted value that starts at `at`, a backslash taking the next character as it is. */
function quotedAt(text: string, at: number): LineToken {
  let value = ''
  let end = at + 1
  while (end < text.length) {
    const char = text.charAt(end)
    if (char === '"') return { kind: 'quoted', text: text.slice(at, end + 1), value, at, end: end + 1 }
    if (char === '\\' && end + 1 < text.length) {
      value += text.charAt(end + 1)
      end += 2
    } else {
      value += char
      end += 1
    }
  }
  return { kind: 'quoted', text: text.slice(at), value, at, end, open: true }
}

/** A value in quotes, its backslashes and quotes escaped: one value whatever it holds. */
export const quoted = (value: string): string => `"${value.replace(/\\/gu, '\\\\').replace(/"/gu, '\\"')}"`

/** A value as the line writes it: bare where it reads back as one word, and quoted otherwise. */
export function written(value: string): string {
  if (value !== '' && !/[\s"<>=]/u.test(value) && !value.includes('!=')) return value
  return quoted(value)
}

interface Context {
  fields: readonly LineField[]
  names: Map<string, string>
  entries: LineEntry[]
}

/** The field a word names: by its name in the line, or by its key. */
function fieldNamed(word: string, context: Context): LineField | undefined {
  const lower = word.normalize('NFC').toLowerCase()
  return (
    context.fields.find((field) => context.names.get(field.field)?.toLowerCase() === lower) ??
    context.fields.find((field) => field.field.toLowerCase() === lower)
  )
}

/**
 * The line's tokens read as far as they go: where the reading stands and
 * what it has read, or the first thing it cannot read. Where it stands is
 * what completion offers from; an unfinished line is not refused here.
 */
export function readLine(
  found: readonly LineToken[],
  fields: readonly LineField[],
): { ok: true; state: LineState; entries: readonly LineEntry[] } | LineRefusal {
  const context: Context = { fields, names: lineNames(fields), entries: [] }
  let state: LineState = { want: 'name', after: null }
  for (const [index, token] of found.entries()) {
    if (token.open === true) return refuse(token, 'This quote is not closed.')
    const next = step(state, token, context, found.slice(index + 1))
    if ('ok' in next) return next
    state = next
  }
  return { ok: true, state, entries: context.entries }
}

/**
 * The field a person meant by a name the line does not know: the name, or
 * it and the words after it up to an operator, written as a label is --
 * `order-date`, `"Order date"`, `order date` -- and the characters that
 * said it. Undefined where they say no field.
 */
function meantBy(token: LineToken, rest: readonly LineToken[], context: Context): { field: LineField; end: number } | undefined {
  if (token.kind === 'operator') return undefined
  const following = rest.findIndex((next) => next.kind !== 'word')
  const words = [token, ...(following === -1 ? rest : rest.slice(0, following))]
  for (let count = words.length; count > 0; count -= 1) {
    const field = fieldNamed(
      slug(
        words
          .slice(0, count)
          .map((word) => word.value)
          .join(' '),
      ),
      context,
    )
    if (field !== undefined) return { field, end: words[count - 1]?.end ?? token.end }
  }
  return undefined
}

function step(state: LineState, token: LineToken, context: Context, rest: readonly LineToken[]): LineState | LineRefusal {
  const word = token.kind === 'word' ? token.value.toLowerCase() : null
  switch (state.want) {
    case 'name': {
      const field = word === null ? undefined : fieldNamed(token.value, context)
      if (field !== undefined) return { want: 'operator', field, name: token }
      if (word === 'and') return refuse(token, state.after === null ? 'A condition comes before and.' : 'A condition comes after and.')
      const meant = meantBy(token, rest, context)
      if (meant !== undefined) {
        const said = [token, ...rest.filter((next) => next.end <= meant.end)].map((next) => next.text).join(' ')
        return refuse(
          { at: token.at, end: meant.end },
          sentence('No field is called {typed}: it is {name} in the line.', { typed: said, name: context.names.get(meant.field.field) ?? meant.field.field }),
        )
      }
      const names = [...context.names.values()]
      const shown = names.length > 12 ? `${names.slice(0, 12).join(', ')}, …` : names.join(', ')
      return refuse(token, sentence('No field is called {typed}. Fields: {names}.', { typed: token.text, names: shown }))
    }
    case 'operator': {
      if (word === 'is') return { want: 'is', field: state.field, name: state.name, is: token }
      const asks = token.kind === 'quoted' ? undefined : ASKS[token.value.toLowerCase()]
      if (asks !== undefined && state.field.operators.includes(asks)) return { want: 'value', field: state.field, name: state.name, operator: token }
      return refuse(token, offersNo(state.field, token.text))
    }
    case 'is':
      if (word === 'not') return { ...state, want: 'is-not' }
      if (word === 'empty') return added(context, state.field, state.name, { op: 'null' }, { at: state.is.at, end: token.end })
      return refuse(token, 'After is comes empty or not empty.')
    case 'is-not':
      if (word === 'empty') return added(context, state.field, state.name, { op: 'not-null' }, { at: state.is.at, end: token.end })
      return refuse(token, 'After is not comes empty.')
    case 'value':
      return valued(state, token, context)
    case 'or-value':
      return anotherValue(state, token, context, rest[0])
    case 'and':
      if (word === 'and') return { want: 'name', after: token }
      if (word !== 'or') return refuse(token, 'Join conditions with and.')
      if (state.equals === undefined) return refuse(token, 'Only values after = are joined by or: conditions are joined by and, and every one holds.')
      if (!state.equals.field.operators.includes('any-of'))
        return refuse(token, sentence('{field} equals one value: conditions are joined by and, and every one holds.', { field: state.equals.field.label }))
      return { want: 'or-value', equals: state.equals, or: token }
  }
}

type Asked =
  | { op: 'equals'; value: string }
  | { op: 'contains'; text: string }
  | { op: 'null' }
  | { op: 'not-null' }
  | { op: 'lower'; bound: Bound }
  | { op: 'upper'; bound: Bound }

/** The condition a value completes, its operator read by what it bounds. */
function valued(state: Extract<LineState, { want: 'value' }>, token: LineToken, context: Context): LineState | LineRefusal {
  const { field, name, operator } = state
  if (token.kind === 'operator') return refuse(operator, needsValue(field, operator))
  const value = spelled(field, operator.text === '=', token)
  if (typeof value !== 'string') return value
  const span = { at: operator.at, end: token.end }
  switch (operator.value.toLowerCase()) {
    case '=': {
      const next = added(context, field, name, { op: 'equals', value }, span)
      return 'ok' in next ? next : { want: 'and', equals: { field, name, operator, given: [value] } }
    }
    case 'contains':
      // The server finds no text in spaces alone, and refuses it.
      if (value.trim() === '') return refuse(token, sentence('{field} {operator} needs text to find.', { field: field.label, operator: operator.text }))
      return added(context, field, name, { op: 'contains', text: value }, span)
    case '>':
    case '>=':
      return added(context, field, name, { op: 'lower', bound: { value, exclusive: operator.text === '>' } }, span)
    default:
      return added(context, field, name, { op: 'upper', bound: { value, exclusive: operator.text === '<' } }, span)
  }
}

/**
 * One more value of the `=` before the `or` (0206), kept with the others as
 * one condition. A second condition typed there, as SQL joins two --
 * `status = placed or amount > 5` -- is told from a value by the operator
 * after it, and refused with what `or` does.
 */
function anotherValue(
  state: Extract<LineState, { want: 'or-value' }>,
  token: LineToken,
  context: Context,
  next: LineToken | undefined,
): LineState | LineRefusal {
  const { equals, or } = state
  const { field, name, given } = equals
  if (token.kind === 'operator') return refuse(or, needsAnother(field))
  const follows = next?.kind === 'operator' || (next?.kind === 'word' && ['is', 'contains'].includes(next.value.toLowerCase()))
  if (follows && token.kind === 'word' && (next.kind === 'operator' || fieldNamed(token.value, context) !== undefined))
    return refuse(
      { at: or.at, end: token.end },
      sentence('or joins more values of {field}, as in {name} = a or b: conditions are joined by and.', { field: field.label, name: name.text }),
    )
  const value = spelled(field, true, token)
  if (typeof value !== 'string') return value
  if (given.includes(value)) return refuse(token, sentence('{field} names {value} twice: keep one.', { field: field.label, value: token.text }))
  const values = [...given, value]
  const at = context.entries.findIndex((entry) => entry.field === field.field)
  context.entries[at] = { kind: 'term', field: field.field, term: { field: field.field, op: 'any-of', values } }
  return { want: 'and', equals: { ...equals, given: values } }
}

/**
 * A value as the term carries it: a boolean's yes or no as `true` or
 * `false`, a state by its value where its label was typed, a lookup's
 * record by its token (`recordOf`), a decimal's comma as its point, and a
 * number typed with separators refused with the number it is read as.
 */
function spelled(field: LineField, equality: boolean, token: LineToken): string | LineRefusal {
  const typed = field.input === 'decimal' ? withPoint(token.value) : token.value
  if (field.input === 'lookup') return recordOf(field, token)
  if (field.input === 'boolean' && equality) {
    const said = typed.toLowerCase()
    if (said === 'yes' || said === 'true') return 'true'
    if (said === 'no' || said === 'false') return 'false'
    return refuse(token, sentence('{field} is yes or no.', { field: field.label }))
  }
  if ((field.input === 'integer' || field.input === 'decimal') && /['’,]/u.test(typed))
    return refuse(token, sentence('Write numbers with a point and no separators: {number}.', { number: pointed(typed) }))
  if (equality && field.values !== undefined && !field.values.some((entry) => entry.value === typed))
    return field.values.find((entry) => entry.label.toLowerCase() === typed.toLowerCase())?.value ?? typed
  return typed
}

/**
 * A lookup's record (0135) by its token or by the label the page shows for
 * it: one of the records the page knows (`values`), or the line's refusal.
 * A label the page has not shown names no record the line could send, and
 * one two records share names neither.
 */
function recordOf(field: LineField, token: LineToken): string | LineRefusal {
  const known = field.values ?? []
  if (known.some((entry) => entry.value === token.value)) return token.value
  const named = known.filter((entry) => entry.label.toLowerCase() === token.value.toLowerCase())
  if (named.length === 1) return (named[0] as { value: string }).value
  return refuse(
    token,
    sentence(
      named.length === 0
        ? "No record of {field} shown here is called {name}: pick one in its column's filter."
        : "Two records of {field} shown here are called {name}: pick one in its column's filter.",
      { field: field.label, name: token.value },
    ),
  )
}

/**
 * What the line and a box write for `value` on `field`: a lookup's record
 * by its label where that label names it alone (0135) -- no other record
 * has it, and it is no other record's token -- and otherwise by its token,
 * which reads back as the record; anything else as it is.
 */
export function shownValue(field: LineField, value: string): string {
  if (field.input !== 'lookup') return value
  const known = field.values ?? []
  const label = known.find((entry) => entry.value === value)?.label
  if (label === undefined) return value
  const named = label.toLowerCase()
  const alone = known.every((entry) => entry.value === value || (entry.label.toLowerCase() !== named && entry.value !== label))
  return alone ? label : value
}

/** A condition read, kept beside the others: a field once, a range's two bounds from two conditions. */
function added(context: Context, field: LineField, name: LineToken, asked: Asked, span: { at: number; end: number }): LineState | LineRefusal {
  const ask: FilterOp = asked.op === 'lower' || asked.op === 'upper' ? 'range' : asked.op
  if (!field.operators.includes(ask)) return refuse(span, offersNo(field, LINE_OPERATORS[ask][0] ?? ask))
  const existing = context.entries.find((entry) => entry.field === field.field)
  if (asked.op === 'lower' || asked.op === 'upper') {
    if (existing === undefined)
      context.entries.push({
        kind: 'range',
        field: field.field,
        lower: asked.op === 'lower' ? asked.bound : null,
        upper: asked.op === 'upper' ? asked.bound : null,
      })
    else if (existing.kind === 'range' && existing[asked.op] === null) existing[asked.op] = asked.bound
    else if (existing.kind === 'range')
      return refuse(
        name,
        sentence(asked.op === 'lower' ? '{field} has two lower bounds: keep one.' : '{field} has two upper bounds: keep one.', { field: field.label }),
      )
    else return refuse(name, namedTwice(field))
    return { want: 'and' }
  }
  if (existing !== undefined) return refuse(name, namedTwice(field))
  context.entries.push({ kind: 'term', field: field.field, term: { field: field.field, ...asked } })
  return { want: 'and' }
}

/** Why a line that stops where it stands is not whole, or null when it is. */
function unfinished(state: LineState): LineRefusal | null {
  switch (state.want) {
    case 'name':
      return state.after === null ? null : refuse(state.after, 'A condition comes after and.')
    case 'operator':
      return refuse(state.name, comesAfter(state.field, state.name.text))
    case 'is':
      return refuse(state.is, 'After is comes empty or not empty.')
    case 'is-not':
      return refuse(state.is, 'After is not comes empty.')
    case 'value':
      return refuse(state.operator, needsValue(state.field, state.operator))
    case 'or-value':
      return refuse(state.or, needsAnother(state.equals.field))
    case 'and':
      return null
  }
}

/** A line read into the terms a list request carries, or the first thing in it that cannot be read. */
export function parseFilterLine(text: string, fields: readonly LineField[]): FilterLineRead {
  const read = readLine(lineTokens(text), fields)
  if (!read.ok) return read
  const stops = unfinished(read.state)
  if (stops !== null) return stops
  return {
    ok: true,
    filter: read.entries.map((entry): ListFilterTerm => {
      if (entry.kind === 'term') return entry.term
      const exclusive = rangeExclusive(entry.lower?.exclusive === true, entry.upper?.exclusive === true)
      return {
        field: entry.field,
        op: 'range',
        from: entry.lower?.value ?? null,
        to: entry.upper?.value ?? null,
        ...(exclusive === undefined ? {} : { exclusive }),
      }
    }),
  }
}

const rangeExclusive = (lower: boolean, upper: boolean): RangeExclusive | undefined => (lower && upper ? 'both' : lower ? 'from' : upper ? 'to' : undefined)

/**
 * The line that reads as `filter`: each term by its field's name, a range
 * as its comparisons, a value quoted where it must be. A term on a field
 * the line does not offer is left out: the chips show it, and the host
 * keeps it when an edited line is applied.
 */
export function printFilterLine(filter: readonly ListFilterTerm[], fields: readonly LineField[]): string {
  const names = lineNames(fields)
  return filter
    .flatMap((term) => {
      const field = fields.find((entry) => entry.field === term.field)
      const name = names.get(term.field)
      return field === undefined || name === undefined ? [] : conditionsOf(term, name, field)
    })
    .join(' and ')
}

/** A term's conditions as the line writes them, each led by `name`. */
export function conditionsOf(term: ListFilterTerm, name: string, field: LineField): string[] {
  switch (term.op) {
    case 'equals':
      return [
        `${name} = ${field.input === 'boolean' && (term.value === 'true' || term.value === 'false') ? (term.value === 'true' ? 'yes' : 'no') : written(shownValue(field, term.value))}`,
      ]
    case 'any-of':
      return [`${name} = ${term.values.map((value) => written(shownValue(field, value))).join(' or ')}`]
    case 'contains':
      return [`${name} contains ${written(term.text)}`]
    case 'null':
      return [`${name} is empty`]
    case 'not-null':
      return [`${name} is not empty`]
    case 'range': {
      const leaves = (side: 'from' | 'to') => term.exclusive === side || term.exclusive === 'both'
      return [
        ...(term.from === null ? [] : [`${name} ${leaves('from') ? '>' : '>='} ${written(term.from)}`]),
        ...(term.to === null ? [] : [`${name} ${leaves('to') ? '<' : '<='} ${written(term.to)}`]),
      ]
    }
  }
}
