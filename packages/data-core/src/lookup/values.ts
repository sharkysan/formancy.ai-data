import { TEMPORAL_SHAPES } from '@formancy/spec'
import { LONE_SURROGATE, textLength } from '../codecs/text.js'
import type { NormalizedType } from '../metadata.js'
import type { LookupKeyType } from './types.js'

/**
 * What one value of a lookup's key looks like, as an adapter reads it back:
 * the only spelling that can be a member, because `rejectedTokens` compares a
 * token with the re-encoded row exactly.
 *
 * A token is checked against this before anything is bound, because a value
 * of any other spelling is read differently by the two engines — `1e3` is a
 * numeric to PostgreSQL and a conversion error to SQL Server, and PostgreSQL
 * refuses a NUL in text that SQL Server binds — and an error would fail the
 * whole query where one token is the problem.
 */

const KEY_KINDS: ReadonlySet<NormalizedType['kind']> = new Set<LookupKeyType['kind']>(['text', 'integer', 'decimal', 'uuid', 'date', 'enum'])

/** Whether a column of this type can be a lookup's key. */
export function isLookupKeyType(type: NormalizedType): type is LookupKeyType {
  return KEY_KINDS.has(type.kind)
}

/** No leading zero, no plus, no exponent, no whitespace. `-0` is refused separately. */
const INTEGER = /^-?(?:0|[1-9][0-9]*)$/
/** As INTEGER, with an optional fraction of at least one digit. */
const DECIMAL = /^(-?)(0|[1-9][0-9]*)(?:\.([0-9]+))?$/
/** Lower case, hyphenated: how a UUID is spelled once it has been through a codec, on either engine. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
/** formancy's own date shape, read from `@formancy/spec` rather than restated (formancy.ai 0067). */
const DATE = new RegExp(TEMPORAL_SHAPES.date)
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

function isInteger(value: string, min: string, max: string): boolean {
  if (!INTEGER.test(value) || value === '-0') return false
  const number = BigInt(value)
  return number >= BigInt(min) && number <= BigInt(max)
}

/**
 * A decimal as both engines return it: the fraction padded to the column's
 * scale, as many whole digits as its precision leaves, and no negative zero.
 * An unconstrained numeric — PostgreSQL only — keeps the scale it was given,
 * so any fraction is a spelling a row can hold.
 */
function isDecimal(value: string, precision: number | null, scale: number | null): boolean {
  const match = DECIMAL.exec(value)
  if (match === null) return false
  const [, sign = '', whole = '', fraction = ''] = match
  if (scale !== null && fraction.length !== scale) return false
  if (sign === '-' && whole === '0' && /^0*$/.test(fraction)) return false
  if (precision === null) return true
  return (whole === '0' ? 0 : whole.length) <= precision - (scale ?? 0)
}

/** `YYYY-MM-DD`, naming a day that exists between 0001-01-01 and 9999-12-31, the range both engines store. */
function isDate(value: string): boolean {
  if (!DATE.test(value)) return false
  const year = Number(value.slice(0, 4))
  const month = Number(value.slice(5, 7))
  const day = Number(value.slice(8, 10))
  // Month 00 and month 13 both fall outside the table.
  const length = DAYS_IN_MONTH[month - 1]
  if (year < 1 || length === undefined || day < 1) return false
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
  return day <= (month === 2 && leap ? 29 : length)
}

/**
 * Whether a decoded token value is one a key column of this type can hold,
 * spelled as an adapter reads it back. Text is taken as it is, without a NUL
 * or an unpaired surrogate, up to the column's length in the column's own
 * unit (0026): a token is measured as the column measures it, the codec's
 * `textLength`. A fixed-length column reads back without its padding on both
 * engines, so a value ending in U+0020 is none it can hold in that spelling
 * (0028); any other trailing character, a no-break space included, is not
 * padding.
 *
 * An unpaired surrogate is refused as the codec refuses it, and for a
 * trusted filter value the reason is sharper: postgres.js sends UTF-8, which
 * turns it into U+FFFD, and tedious sends UTF-16, which keeps it, so one
 * filter would select two different sets of rows (0028).
 */
export function isKeyValue(type: LookupKeyType, value: string): boolean {
  switch (type.kind) {
    case 'text':
      if (type.fixedLength && value.endsWith(' ')) return false
      if (value.includes('\u0000') || LONE_SURROGATE.test(value)) return false
      return type.maxLength === null || textLength(value, type.lengthUnit) <= type.maxLength
    case 'integer':
      return isInteger(value, type.min, type.max)
    case 'decimal':
      return isDecimal(value, type.precision, type.scale)
    case 'uuid':
      return UUID.test(value)
    case 'date':
      return isDate(value)
    case 'enum':
      // One of its labels, exactly: any other text is refused by the engine
      // with 22P02, which would fail the whole statement over one value (0170).
      return type.labels.includes(value)
  }
}

/**
 * Whether `value` is spelled as a column of `type` holds it where a
 * condition compares it -- a section's (0109) and a lookup's (0189): a
 * key's kinds as a token spells them, a yes/no as `true` or `false`. Any
 * other kind has no spelling both engines read alike, and is refused.
 */
export function isConditionValue(type: NormalizedType, value: string): boolean {
  if (type.kind === 'boolean') return value === 'true' || value === 'false'
  return isLookupKeyType(type) && isKeyValue(type, value)
}
