import type { ColumnMeta, NormalizedType } from '../metadata.js'
import { sentence } from '../sentence.js'
import type { Sentence } from '../sentence.js'
import { canonicalFloat32, parseDecimal, parseInteger } from './numbers.js'
import { isDate, isInstant, isTime } from './temporal.js'
import { parseText } from './text.js'

/** A value as the API carries it: JSON, with exact numbers as strings. */
export type ApiValue = string | number | boolean | null

export type CodecOutcome = { ok: true; value: ApiValue } | ({ ok: false; code: string } & Sentence)

/**
 * How one column's values are checked on their way to the database.
 *
 * `parse` validates and canonicalises a value arriving from the API. It works
 * from the column's metadata alone, never from a driver, so both adapters
 * receive the same canonical value and differ only in how they bind it.
 */
export interface Codec {
  status: 'editable' | 'read-only' | 'unsupported'
  /** Why a column is not editable, as part of a note; `null` when it is. */
  reason: string | null
  /** `reason` as the sentence a person is told, of a file's column that is not written (0182); `null` when it is. */
  because: Sentence | null
  parse(value: unknown): CodecOutcome
}

const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/

function refuse(code: string, message: string): CodecOutcome {
  return { ok: false, code, message }
}

/** `text` with its first letter as `cased` makes it. */
const led = (text: string, cased: (letter: string) => string): string => `${cased(text.charAt(0))}${text.slice(1)}`
const capital = (letter: string): string => letter.toUpperCase()
const small = (letter: string): string => letter.toLowerCase()

/**
 * A codec that writes nothing, and why, as a whole sentence. A note says
 * it without its capital and its full stop. One that begins with a type's
 * name has the name as the catalog spells it in the note, and with a
 * capital where it begins the sentence.
 */
function notWritable(status: 'read-only' | 'unsupported', why: Sentence): Codec {
  const [, name] = /^\{(\w+)\}/.exec(why.said?.text ?? '') ?? []
  const reason = (name === undefined ? led(why.message, small) : why.message).slice(0, -1)
  const because =
    why.said === undefined || name === undefined
      ? why
      : {
          message: led(why.message, capital),
          said: { text: why.said.text, values: { ...why.said.values, [name]: led(why.said.values[name] as string, capital) } },
        }
  return { status, reason, because, parse: () => refuse(status, reason) }
}

/**
 * A 32-bit float, after the finite check: refused where a real would store
 * infinity or a zero nobody wrote — SQL Server stores 1e-50 as 0 silently,
 * where PostgreSQL refuses it — and otherwise the shortest decimal naming the
 * float the column stores, which is what both adapters read back (0026).
 */
function parseFloat32(value: number): CodecOutcome {
  const stored = Math.fround(value)
  if (!Number.isFinite(stored)) {
    return refuse('out-of-range', 'Too large for a 32-bit floating-point number, which holds up to about 3.4e38.')
  }
  if (stored === 0 && value !== 0) {
    return refuse('out-of-range', 'Too close to zero for a 32-bit floating-point number, which would store it as 0.')
  }
  return { ok: true, value: canonicalFloat32(value) }
}

/**
 * An enum's value is one of its labels, exactly: the engine refuses any
 * other text with 22P02 (0170). Its field is a select of them, which an
 * empty label cannot be one of -- a select cannot tell it from no answer
 * -- and an enum of no labels holds nothing a field could write; either is
 * shown, never written. The refusal is the person's field error, so it
 * names no type, as no other codec's does; the generator's note names it.
 */
function enumParser(type: Extract<NormalizedType, { kind: 'enum' }>): ((value: unknown) => CodecOutcome) | Sentence {
  const name = `${type.name.schema}.${type.name.name}`
  if (type.labels.length === 0) return sentence('{name} has no labels, so nothing but NULL can be written.', { name })
  if (type.labels.includes('')) return sentence('{name} has an empty label, which a select cannot tell from no answer.', { name })
  const labels = new Set(type.labels)
  return (value) =>
    typeof value === 'string' && labels.has(value) ? { ok: true, value } : refuse('not-a-label', 'Expected one of the options this field offers.')
}

/**
 * The check for one value of this column's type, with null already handled.
 *
 * Text is counted in the column's own `lengthUnit` (0026, `parseText`): the
 * browser's `maxLength` counts UTF-16 code units, which is the server's rule
 * for nvarchar only, and the generator says per field how the two relate.
 */
function valueParser(type: NormalizedType): ((value: unknown) => CodecOutcome) | Sentence {
  switch (type.kind) {
    case 'text':
      return (value) => (typeof value === 'string' ? parseText(type, value) : refuse('type', 'Expected text.'))

    case 'boolean':
      return (value) => (typeof value === 'boolean' ? { ok: true, value } : refuse('type', 'Expected true or false.'))

    case 'integer':
      return (value) =>
        typeof value === 'number' || typeof value === 'string' ? parseInteger(value, type.min, type.max) : refuse('type', 'Expected a whole number.')

    case 'decimal':
      return (value) =>
        typeof value === 'string'
          ? parseDecimal(value, type.precision, type.scale)
          : // A JSON number has already been through a double by the time it
            // arrives, so its digits past the fifteenth are not the client's.
            refuse('type', 'Send an exact decimal as a string, such as "1234.56".')

    case 'float':
      return (value) => {
        if (typeof value !== 'number' || !Number.isFinite(value)) return refuse('not-finite', 'Expected a finite number.')
        return type.bits === 32 ? parseFloat32(value) : { ok: true, value }
      }

    case 'date':
      return (value) => (typeof value === 'string' && isDate(value) ? { ok: true, value } : refuse('not-a-date', 'Expected a real date as YYYY-MM-DD.'))

    case 'time':
      return (value) => (typeof value === 'string' && isTime(value) ? { ok: true, value } : refuse('not-a-time', 'Expected a time of day as HH:MM.'))

    case 'timestamp':
      if (!type.withTimeZone) {
        return sentence('A timestamp without a time zone has no formancy field: formancy datetime is an instant, and converting would guess a zone.')
      }
      return (value) =>
        typeof value === 'string' && isInstant(value) ? { ok: true, value } : refuse('not-an-instant', 'Expected an instant as YYYY-MM-DDTHH:MM:SSZ, in UTC.')

    case 'uuid':
      return (value) => (typeof value === 'string' && UUID.test(value) ? { ok: true, value: value.toLowerCase() } : refuse('not-a-uuid', 'Expected a UUID.'))

    case 'rowversion':
      return sentence('A rowversion is a concurrency token the database writes.')

    case 'enum':
      return enumParser(type)

    case 'binary':
    case 'unsupported':
      // codecFor answers these before asking; the switch stays exhaustive so a
      // new kind is a compile error here rather than a silent fall-through.
      return sentence('No tested codec exists for this type.')
  }
}

/**
 * The codec for a column.
 *
 * Read-only when the database writes the value — an identity, a computed
 * column, a rowversion — or when no faithful write exists. Unsupported when no
 * tested codec exists for the type: binary and every type the snapshot could
 * not normalise.
 */
export function codecFor(column: ColumnMeta): Codec {
  if (column.type.kind === 'binary' || column.type.kind === 'unsupported') {
    return notWritable('unsupported', sentence('{type} has no tested codec.', { type: column.databaseType }))
  }
  if (column.generated !== 'none') return notWritable('read-only', sentence('The database writes this column ({generated}).', { generated: column.generated }))
  return codecForType(column.type, column.nullable)
}

/**
 * The codec of a column of `type` that the database does not write,
 * `nullable` or not: `codecFor`'s, where a binding's type and nullability
 * are what is at hand -- which `prepare.ts` holds to the snapshot's column
 * -- and not the column itself. A presentation's starting value is checked
 * through it (0150), against the bindings alone.
 */
export function codecForType(type: NormalizedType, nullable: boolean): Codec {
  const parser = valueParser(type)
  if (typeof parser !== 'function') return notWritable('read-only', parser)

  return {
    status: 'editable',
    reason: null,
    because: null,
    parse(value) {
      if (value === null) return nullable ? { ok: true, value: null } : refuse('required', 'A value is required.')
      // Absent is not null: a patch that leaves a field out leaves it unchanged,
      // and that decision belongs to the caller, not to a codec guessing.
      if (value === undefined) return refuse('type', 'No value was given.')
      return parser(value)
    },
  }
}
