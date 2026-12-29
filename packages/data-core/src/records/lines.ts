import type { FormSchema } from '@formancy/spec'
import type { ApiValue } from '../codecs/codec.js'
import { codecFor } from '../codecs/codec.js'
import { offeredFor } from '../generate/offers.js'
import type { FieldBinding, FormBindings } from '../generate/types.js'
import type { ColumnMeta, MetadataSnapshot } from '../metadata.js'
import { authorizeOperation, readableFields, writableFields } from '../policy/evaluate.js'
import type { FormPolicy, PolicyContext } from '../policy/types.js'
import { formValue } from './answers.js'
import { NUMBER } from './csv.js'
import type { CsvCell } from './csv.js'
import { exportColumns } from './export.js'
import { fieldHeading } from './heading.js'
import { labelMatch } from './lines-labels.js'
import type { LinesLabelled } from './lines-labels.js'
import { requiredOnCreate, unoffered } from './plan.js'
import type { PlanRefusal } from './plan-types.js'
import { columnsOf, prepare, type Prepared } from './prepare.js'

/*
 * A file's lines as the answers a create of each takes (0182): which field
 * each column fills, and each line's cells read into those fields' answers
 * through the create's own codecs, as the export's cells came out of them
 * (0079). Pure and isomorphic, as the planners are; `csv-read.ts` reads
 * the text, `planCreate` plans each line.
 *
 * A column is given a field by a map, one entry per column: the field and
 * what the column holds of it -- a column field's value, or a lookup's key
 * or its label -- or nothing. The default map is the export's own header
 * row: matched column by column where the file's headers are exactly the
 * export's for this person, so a form whose labels repeat reads back;
 * otherwise each header by the heading of a field the person knows of, or
 * else by its key, and a header two fields answer refuses the file. A
 * caller's map stands in for the default whole. The headings are those of
 * one language, the file's own (`headedIn`, 0242).
 *
 * Every column not written is said, with why: no field, the database's,
 * the context's, the server's stamp, the policy's, or a lookup's label
 * beside the column holding its key, which wins. A label column alone
 * fills its lookup with the one option bearing each cell's label (0184,
 * `lines-labels.ts`). A single create refuses a
 * value in a field it does not write as tampering (0022); a file holds
 * every field its person may read, so here such a column is not written,
 * and named, never dropped in silence.
 */

/** What a column holds of the field it fills: a column field's value, or a lookup's key -- its token -- or its label. */
export type LinesHolding = 'value' | 'key' | 'label'

/** The field a column fills, and what it holds of it. */
export interface LinesTarget {
  field: string
  holds: LinesHolding
}

/** One entry per column of a file, in its order: what the column fills, or `null` for none. */
export type LinesMap = ReadonlyArray<LinesTarget | null>

/**
 * Why a column is not written: `unmatched`, no field the person knows of
 * is headed so; `left-out`, a caller's map gives it none; `never-written`,
 * the form never writes the field on create -- the database does, no codec
 * writes it faithfully, or the account may not; `pinned`, its value is the
 * context's; `stamped`, the server's; `not-writable`, the policy's;
 * `label`, a lookup's label beside the column holding its key, which is
 * what is written. A label column with no key column beside it is written
 * (0184).
 */
export type UnwrittenReason = 'unmatched' | 'left-out' | 'never-written' | 'pinned' | 'stamped' | 'not-writable' | 'label'

/** One column of a file: its header, and the field it fills -- or why its cells are not written, in a sentence for the person. */
export type LinesColumn =
  | { header: string; target: LinesTarget; written: true }
  | { header: string; target: LinesTarget | null; written: false; reason: UnwrittenReason; message: string }

/** A file's columns, each given its field or its reason, in the file's order. */
export interface LinesColumns {
  ok: true
  columns: LinesColumn[]
}

/** A file whose columns cannot be given to the form's fields, once for the file: every problem, each naming a header or a field. */
export interface LinesRefusal {
  ok: false
  code: 'file-columns'
  message: string
  problems: string[]
}

function refusal(problems: string[]): LinesRefusal {
  return { ok: false, code: 'file-columns', message: 'The file’s columns cannot be given to this form’s fields.', problems }
}

/** The fields a person knows of: those they may read, and those they may write on create. A header naming any other reads as one no field answers. */
function knownFields(bindings: FormBindings, policy: FormPolicy, context: PolicyContext): FieldBinding[] {
  const readable = readableFields(policy, context, bindings)
  const known = new Set([...(readable.ok ? readable.fields : []), ...writableFields(policy, context, bindings, 'create')])
  return bindings.fields.filter((binding) => known.has(binding.field))
}

/** Each field's heading, as the export heads its column. */
function headingsOf(form: FormSchema): Map<string, string> {
  return new Map(form.model.fields.map((field) => [field.key, fieldHeading(field)]))
}

/** The targets `name` gives `header`: a column field's value, a lookup's label under its name and its key under `<name> (key)`. */
function answering(known: readonly FieldBinding[], name: (binding: FieldBinding) => string, header: string): LinesTarget[] {
  const found: LinesTarget[] = []
  for (const binding of known) {
    const named = name(binding)
    if (binding.kind === 'column' && named === header) found.push({ field: binding.field, holds: 'value' })
    if (binding.kind === 'lookup' && named === header) found.push({ field: binding.field, holds: 'label' })
    if (binding.kind === 'lookup' && `${named} (key)` === header) found.push({ field: binding.field, holds: 'key' })
  }
  return found
}

const listed = (keys: readonly string[]): string => (keys.length === 1 ? (keys[0] as string) : `${keys.slice(0, -1).join(', ')} and ${keys.at(-1) as string}`)
const counted = (count: number): string => (count === 2 ? 'two' : String(count))

/**
 * The one of `forms` a file headed `headers` is headed in (0242): the form
 * as published, or in one of the further languages it has words in
 * (`formInEach`), whichever heads the most of the file's columns, and the
 * first of those that head as many. An export's header is in the language
 * its person reads (0079), and the file goes to somebody who may read
 * another: so a file is read by the language it is in, and nobody has to
 * say which. Its sentences name the fields as the file does.
 */
export function headedIn(forms: readonly [FormSchema, ...FormSchema[]], bindings: FormBindings, headers: readonly string[]): FormSchema {
  const heads = (form: FormSchema): number => {
    const headings = headingsOf(form)
    const named = new Set(
      bindings.fields.flatMap((binding) => {
        const heading = headings.get(binding.field) ?? binding.field
        return binding.kind === 'lookup' ? [heading, `${heading} (key)`] : [heading]
      }),
    )
    return headers.filter((header) => named.has(header)).length
  }
  return forms.reduce((best, form) => (heads(form) > heads(best) ? form : best), forms[0])
}

/**
 * The default map of a file headed `headers`: the export's own column by
 * column, where the headers are exactly what the export heads this
 * person's file with; otherwise each header by a field's heading, or else
 * by its key -- refused where two fields answer one header at the same
 * rank, naming it and both fields' keys, so each column can be headed by
 * the key of the one it fills.
 */
export function linesMap(
  form: FormSchema,
  bindings: FormBindings,
  policy: FormPolicy,
  context: PolicyContext,
  headers: readonly string[],
): { ok: true; map: Array<LinesTarget | null> } | LinesRefusal {
  const readable = readableFields(policy, context, bindings)
  if (readable.ok) {
    const exported = exportColumns(form, bindings, readable.fields)
    if (exported.headers.length === headers.length && exported.headers.every((header, index) => header === headers[index])) {
      const map = exported.fields.flatMap(({ binding }): LinesTarget[] =>
        binding.kind === 'lookup'
          ? [
              { field: binding.field, holds: 'label' },
              { field: binding.field, holds: 'key' },
            ]
          : [{ field: binding.field, holds: 'value' }],
      )
      return { ok: true, map }
    }
  }
  const known = knownFields(bindings, policy, context)
  const headings = headingsOf(form)
  // A set: a header the file repeats is one problem, said once.
  const problems = new Set<string>()
  const map = headers.map((header): LinesTarget | null => {
    const byHeading = answering(known, (binding) => headings.get(binding.field) ?? binding.field, header)
    if (byHeading.length > 1) {
      const keys = [...new Set(byHeading.map((target) => target.field))].sort()
      problems.add(`“${header}” is the heading of ${counted(keys.length)} fields, ${listed(keys)}: head its column by the key of the one it fills.`)
      return null
    }
    return byHeading[0] ?? answering(known, (binding) => binding.field, header)[0] ?? null
  })
  return problems.size > 0 ? refusal([...problems]) : { ok: true, map }
}

/**
 * An entry of a caller's map as the target it names, or why a map cannot
 * hold it: neither null nor a field, or a holding that is none of the
 * three. The map's type holds at compile time alone, and a map is a
 * caller's, one day a request's; a holding misspelt would otherwise be
 * read as a lookup's key.
 */
function targetOf(entry: unknown, at: string): LinesTarget | string {
  if (typeof entry !== 'object' || entry === null || !('field' in entry) || typeof entry.field !== 'string') return `${at} is given neither a field nor null.`
  const holds = 'holds' in entry ? entry.holds : undefined
  if (holds !== 'value' && holds !== 'key' && holds !== 'label') return `${at} is given ${entry.field} as neither a value, a key nor a label.`
  return { field: entry.field, holds }
}

/** What is wrong with `map` for a file headed `headers`: its length, an entry no map holds, a field the person does not know of, a holding its field cannot have, and a field given twice. */
function mapProblems(map: LinesMap, headers: readonly string[], known: readonly FieldBinding[]): string[] {
  if (map.length !== headers.length) return [`The map gives ${String(map.length)} columns where the file has ${String(headers.length)}.`]
  const byField = new Map(known.map((binding) => [binding.field, binding]))
  const problems: string[] = []
  const given = new Map<string, number>()
  for (const [index, entry] of map.entries()) {
    if (entry === null) continue
    const at = `Column ${String(index + 1)}, “${headers[index] as string}”,`
    const target = targetOf(entry, at)
    if (typeof target === 'string') {
      problems.push(target)
      continue
    }
    const binding = byField.get(target.field)
    if (binding === undefined) {
      problems.push(`${at} is given ${target.field}, which is not a field of this form.`)
      continue
    }
    if (binding.kind === 'lookup' && target.holds === 'value') {
      problems.push(`${at} is given ${target.field} as a value: ${target.field} is a lookup, whose column holds its key or its label.`)
      continue
    }
    if (binding.kind === 'column' && target.holds !== 'value') {
      problems.push(`${at} is given ${target.field} as a ${target.holds}: ${target.field} is not a lookup, and its column holds its value.`)
      continue
    }
    const holding = `${target.field}\u0000${target.holds}`
    const before = given.get(holding)
    if (before === undefined) given.set(holding, index)
    else {
      const what = target.holds === 'value' ? target.field : `the ${target.holds} of ${target.field}`
      problems.push(`${what} is given two columns, “${headers[before] as string}” and “${headers[index] as string}”.`)
    }
  }
  return problems
}

/** A sentence from a codec's or the generator's lower-case reason. */
const sentence = (reason: string): string => `${reason.charAt(0).toUpperCase()}${reason.slice(1)}.`

/** Why the form never writes a field's columns on create, said from the database's side: the codec's reason, the account's privilege, or a key the database fills. */
function neverWritten(prepared: Prepared, bindings: FormBindings, binding: FieldBinding): string {
  const columns = columnsOf(binding).map((name) => prepared.columns.get(name) as ColumnMeta)
  for (const column of columns) {
    const reason = codecFor(column).reason
    if (reason !== null) return sentence(reason)
  }
  if (columns.some((column) => !column.access.insert)) return 'This connection’s account may not insert it.'
  const identity = bindings.identity ?? []
  if (columns.some((column) => identity.includes(column.name) && column.hasDefault)) return 'The database fills this key by its default.'
  return 'This form never writes it on create.'
}

/** What a column of a file does not write, and why: the first of these that holds, the person's reason last. */
function unwritten(prepared: Prepared, bindings: FormBindings, policy: FormPolicy, binding: FieldBinding): { reason: UnwrittenReason; message: string } {
  const column = binding.kind === 'column' ? binding.column : null
  if (column !== null && (bindings.stamps ?? []).some((stamp) => stamp.column === column))
    return { reason: 'stamped', message: 'The server stamps it: who wrote a record, and when, never comes from a file.' }
  if (column !== null && policy.rowFilters.some((rule) => rule.column === column))
    return { reason: 'pinned', message: 'Its value comes from the trusted context, never from a file.' }
  if (!binding.writes.create) return { reason: 'never-written', message: neverWritten(prepared, bindings, binding) }
  return { reason: 'not-writable', message: 'You may not write it.' }
}

/**
 * The fields a file's columns fill, for this person creating with this
 * form: each column written, or why not. `map` is the caller's, one entry
 * per column; left out, `linesMap`'s default.
 *
 * Refused as a create alone is where the form offers none or the person
 * may not create, before any column is read; refused once for the file
 * where the map cannot be read -- a header two fields answer, an entry
 * that is neither null nor a field held as a value, a key or a label, a
 * field given twice, a field the person does not know of -- and where a
 * field every create needs has no column that writes it, which would
 * refuse every line alike.
 */
export function linesColumns(
  snapshot: MetadataSnapshot,
  form: FormSchema,
  bindings: FormBindings,
  policy: FormPolicy,
  context: PolicyContext,
  headers: readonly string[],
  map?: LinesMap,
): LinesColumns | LinesRefusal | PlanRefusal {
  if (!offeredFor(bindings, 'create', null)) return unoffered(bindings, 'create', null)
  const authorized = authorizeOperation(policy, context, 'create')
  if (!authorized.ok) return authorized
  const ready = prepare(snapshot, bindings)
  if (!ready.ok) return ready
  const given = map === undefined ? linesMap(form, bindings, policy, context, headers) : { ok: true as const, map }
  if (!given.ok) return given
  const problems = mapProblems(given.map, headers, knownFields(bindings, policy, context))
  if (problems.length > 0) return refusal(problems)

  const writable = new Set(writableFields(policy, context, bindings, 'create'))
  const headings = headingsOf(form)
  const keyHeader = new Map(given.map.flatMap((target, index) => (target?.holds === 'key' ? [[target.field, headers[index] as string] as const] : [])))
  const columns = headers.map((header, index): LinesColumn => {
    const target = given.map[index] ?? null
    if (target === null) {
      return map === undefined
        ? { header, target, written: false, reason: 'unmatched', message: 'No field of this form is headed so.' }
        : { header, target, written: false, reason: 'left-out', message: 'The map gives this column no field.' }
    }
    // The key's column wins: beside it, a label is for recognising a row (0184).
    const keyed = target.holds === 'label' ? keyHeader.get(target.field) : undefined
    if (keyed !== undefined)
      return {
        header,
        target,
        written: false,
        reason: 'label',
        message: `The “${keyed}” column is the one this lookup is read from: a label is for recognising a row.`,
      }
    if (writable.has(target.field)) return { header, target, written: true }
    const binding = bindings.fields.find((candidate) => candidate.field === target.field) as FieldBinding
    return { header, target, written: false, ...unwritten(ready.prepared, bindings, policy, binding) }
  })

  const required = requiredOnCreate(snapshot, bindings, policy, context)
  if (!required.ok) return required
  const filled = new Set(columns.flatMap((column) => (column.written ? [column.target.field] : [])))
  const missing = required.fields.filter((field) => !filled.has(field))
  if (missing.length > 0) {
    return refusal(
      missing.map((field) => `${headings.get(field) ?? field} (${field}): every record this form creates needs it, and no column of the file writes it.`),
    )
  }
  return { ok: true, columns }
}

/**
 * A cell as its column field's control holds it, for the create's codec:
 * NULL as null; a boolean's `true` or `false`, in any case, as the
 * checkbox's boolean or the three-state select's text; a float's number
 * where the cell is one by csv.ts's own pattern -- never `parseFloat`'s,
 * which reads `12.5kg` as 12.5; and any other cell as its text, which the
 * codec takes or refuses as it does a form's -- a whole number's digits
 * included, which the integer codec takes whatever its control.
 */
function cellAnswer(binding: Extract<FieldBinding, { kind: 'column' }>, cell: CsvCell): ApiValue {
  if (cell === null || binding.listed !== undefined) return cell
  if (binding.type.kind === 'boolean') {
    const folded = cell.toLowerCase()
    return folded === 'true' || folded === 'false' ? formValue(binding, folded === 'true') : cell
  }
  if (binding.type.kind === 'float') return NUMBER.test(cell) ? Number(cell) : cell
  return cell
}

/**
 * One line's answers, for `planCreate`: every written column's cell as
 * its field's answer -- a lookup's key cell as its token, null for NULL --
 * and nothing for a column not written. A lookup's column of labels
 * answers the token of the one option its cell's label names, as
 * `labelled` -- what the port's `byLabel` answered for the page -- says
 * (0184); NULL is null; a label naming none or several answers nothing,
 * and `lineLabelErrors` refuses the line. Throws for cells of another
 * number than the columns, since a line the reader refused is the
 * caller's to leave out, and for a label nobody looked up.
 */
export function lineAnswers(
  bindings: FormBindings,
  columns: readonly LinesColumn[],
  cells: readonly CsvCell[],
  labelled: LinesLabelled = new Map(),
): Record<string, ApiValue> {
  if (cells.length !== columns.length) throw new Error(`A line of ${String(cells.length)} cells under ${String(columns.length)} columns.`)
  const byField = new Map(bindings.fields.map((binding) => [binding.field, binding]))
  const answers: Array<[string, ApiValue]> = []
  for (const [index, column] of columns.entries()) {
    if (!column.written) continue
    const binding = byField.get(column.target.field)
    if (binding === undefined) throw new Error(`${column.target.field} is not a field of these bindings.`)
    const cell = cells[index] as CsvCell
    if (column.target.holds === 'label') {
      const match = cell === null ? null : labelMatch(labelled, binding.field, cell)
      if (match === null || match.found === 'one') answers.push([binding.field, match === null ? null : match.token])
      continue
    }
    answers.push([binding.field, binding.kind === 'lookup' ? cell : cellAnswer(binding, cell)])
  }
  // fromEntries defines own properties, so a field called __proto__ is an answer and not a prototype.
  return Object.fromEntries(answers)
}
