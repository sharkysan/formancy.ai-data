import type { FormSchema } from '@formancy/spec'
import type { FormBindings } from '../generate/types.js'
import type { LabelMatch } from '../lookup/types.js'
import { sentence } from '../sentence.js'
import { rejectedSelection } from './answers.js'
import type { CsvCell } from './csv.js'
import { fieldHeading } from './heading.js'
import type { LinesColumn } from './lines.js'
import { invalid } from './plan.js'
import type { FieldError, PlannedInsert } from './plan-types.js'

/*
 * A file's lookup column of labels (0184). Where no column of the file
 * holds a lookup's key, its column of labels fills it: each cell the token
 * of the one option that bears that label exactly, under the filters a
 * create's selection of it is checked under (`selectionScope`), as the
 * lookup port's `byLabel` answers for a page's labels in one statement per
 * field. A cell naming no option is refused as a token naming none is, in
 * its one sentence; one naming several, in words that say so and name the
 * key's column, which tells them apart. Where a column holds the key, the
 * key is written, and the label beside it is said and never read.
 *
 * Pure and isomorphic, as `lines.ts` is: the server asks the port, and
 * these decide what each line's answers and refusals are.
 */

/** What the lookup port answered for a page's labels, by the field each lookup fills: `byLabel`'s matches. */
export type LinesLabelled = ReadonlyMap<string, readonly LabelMatch[]>

/** Whether a column is a lookup's labels, written: no column holds that lookup's key (`linesColumns`). */
const isLabels = (column: LinesColumn): column is Extract<LinesColumn, { written: true }> => column.written && column.target.holds === 'label'

/** The lookups a file fills from a column of labels, in the file's order. */
export function labelledFields(columns: readonly LinesColumn[]): string[] {
  return columns.filter(isLabels).map((column) => column.target.field)
}

/**
 * Each lookup a file fills from labels, with its labels on a page's lines,
 * each once, in the order met: what one statement per field asks of the
 * port. A NULL cell is an empty lookup, as an emptied select is, and asks
 * nothing.
 */
export function linesLabels(columns: readonly LinesColumn[], lines: ReadonlyArray<readonly CsvCell[]>): Map<string, string[]> {
  const labels = new Map<string, string[]>()
  for (const [index, column] of columns.entries()) {
    if (!isLabels(column)) continue
    const found = new Set<string>()
    for (const cells of lines) {
      const cell = cells[index]
      if (typeof cell === 'string') found.add(cell)
    }
    labels.set(column.target.field, [...found])
  }
  return labels
}

/** What the port answered for one label of `field`. Throws where it was not asked: a caller that skipped the port would otherwise read an empty lookup. */
export function labelMatch(labelled: LinesLabelled, field: string, label: string): LabelMatch {
  const match = labelled.get(field)?.find((entry) => entry.label === label)
  if (match === undefined) throw new Error(`A label of ${field} was not looked up: ask the lookup's byLabel for the page's labels first.`)
  return match
}

/** The key's column of a lookup, as the export heads it: what tells two options with one label apart. */
function keyColumn(form: FormSchema, field: string): string {
  const found = form.model.fields.find((entry) => entry.key === field)
  return `${found === undefined ? field : fieldHeading(found)} (key)`
}

/**
 * Each label of a line that fills nothing, as its field's error: none as
 * `not-an-option`, the sentence a token naming no option is refused with,
 * so a probe cannot tell another tenant's label from an invented one;
 * several as `several-options`; and `too-many-options` where more rows
 * are labelled much like it than one statement reads. Each names the
 * key's column, and none echoes the cell.
 */
export function lineLabelErrors(form: FormSchema, columns: readonly LinesColumn[], cells: readonly CsvCell[], labelled: LinesLabelled): FieldError[] {
  const errors: FieldError[] = []
  for (const [index, column] of columns.entries()) {
    const cell = cells[index]
    if (!isLabels(column) || typeof cell !== 'string') continue
    const { field } = column.target
    const match = labelMatch(labelled, field, cell)
    if (match.found === 'none') errors.push(rejectedSelection(field))
    else if (match.found === 'several')
      errors.push({
        field,
        code: 'several-options',
        ...sentence('More than one option is labelled so: a “{column}” column says which one is meant.', { column: keyColumn(form, field) }),
      })
    else if (match.found === 'too-many')
      errors.push({
        field,
        code: 'too-many-options',
        ...sentence('Too many options are labelled much like this to tell which one bears it: a “{column}” column says which one is meant.', {
          column: keyColumn(form, field),
        }),
      })
  }
  return errors
}

/**
 * A line's plan with its labels' errors: refused with every error at once,
 * as a create answers every field's, each in its field's place in the form
 * -- the label's beside the codecs', and never a `required` of the lookup
 * the label left empty. A plan refused otherwise -- a move, a stamp -- is
 * kept, as a create's refusal is answered before its selections are
 * checked, and so is a plan with no label error.
 */
export function withLabelErrors(bindings: FormBindings, plan: PlannedInsert, errors: readonly FieldError[]): PlannedInsert {
  if (errors.length === 0 || (!plan.ok && !('fieldErrors' in plan))) return plan
  const labelled = new Set(errors.map((error) => error.field))
  const others = plan.ok ? [] : plan.fieldErrors.filter((error) => !labelled.has(error.field))
  const order = new Map(bindings.fields.map((binding, index) => [binding.field, index]))
  const at = (error: FieldError): number => order.get(error.field) ?? bindings.fields.length
  return invalid([...others, ...errors].sort((left, right) => at(left) - at(right)))
}
