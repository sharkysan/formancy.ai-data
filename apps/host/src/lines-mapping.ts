import { fieldHeading } from '@formancy/data-client'
import type { LinesColumn, LinesMap, LinesTarget, PublishedForm } from '@formancy/data-client'
import { listed, t } from './say.js'

/*
 * The mapping step of creating a form's records from a CSV file (0185):
 * each column of the file given the field it fills, or none, before the
 * check. Pure, so the page only draws it: one native select per column,
 * named by the column's header, over the same choices.
 *
 * - **The choices** are the published form's: every field the person may
 *   write on create (`writable.create`), in the form's order, by its
 *   heading -- the export's own word for it (0079) -- and a lookup twice,
 *   by the label its options show and by its key (0182, 0184). Nothing
 *   is typed per form and nothing is guessed from a header.
 * - **What a column starts at** is the server's default map, as the
 *   check's `columns` answered it for the file's headers (`linesMap`):
 *   the export's own header row column by column, else by heading or key.
 *   A column the server gave a field this person may read but not write --
 *   the key the database numbers, a stamp -- starts at Not written, which
 *   then sends that field as the server gave it, so the server says why
 *   in its own words and the map of an untouched step is exactly its
 *   default. Where the server could give the columns nothing, each starts
 *   at Not written.
 * - **A field given two columns** is said at each select that gives it,
 *   and the check is not sent; a lookup's label and its key are two
 *   choices, as the server reads them (the key wins).
 * - **The map** every request of the run carries is the step's: one entry
 *   per column, its choice's field, or Not written's.
 */

/** The page's own last column, on a file of lines not created (lines-file.ts): never a field's, so choosing such a file again asks for no step; the same in every language, since the file is read back by it. */
export const NOT_CREATED_HEADER = '(not created)'

/** The choice that gives a column no field. */
export const NOT_WRITTEN = 'Not written'

/** One choice a column's select offers: its option's value, what the option says, and the field and holding it gives the column, or none. */
export interface LinesChoice {
  id: string
  label: string
  target: LinesTarget | null
}

/** One column of the file in the step: its header, the select's name, the choice made, and what Not written sends for it. */
export interface MappedColumn {
  header: string
  /** The header; "Column 3" where it is empty; "Name (column 3)" where the file repeats it, so no two selects share a name. */
  name: string
  /** The id of the choice made, `''` for Not written. */
  chosen: string
  /** What Not written sends: the field the server's default gave the column where the step offers no choice of it, otherwise null. */
  unwritten: LinesTarget | null
}

/** The step as it stands: the choices every column offers, and each column's. */
export interface LinesMapping {
  choices: readonly LinesChoice[]
  columns: readonly MappedColumn[]
}

const idOf = (target: LinesTarget): string => `${target.holds}:${target.field}`

/** Not written, then every field the person may write on create, in the form's order, by its heading: a lookup by its label and by its key. */
export function choicesOf(definition: Pick<PublishedForm, 'form' | 'writable'>): LinesChoice[] {
  const writable = new Set(definition.writable.create ?? [])
  const choices = definition.form.model.fields
    .filter((field) => writable.has(field.key))
    .flatMap((field): LinesChoice[] => {
      const heading = fieldHeading(field)
      const at = (holds: LinesTarget['holds'], label: string): LinesChoice => {
        const target = { field: field.key, holds }
        return { id: idOf(target), label, target }
      }
      return field.optionsSource === undefined
        ? [at('value', heading)]
        : [at('label', t('{field} (label)', { field: heading })), at('key', t('{field} (key)', { field: heading }))]
    })
  return [{ id: '', label: t(NOT_WRITTEN), target: null }, ...choices]
}

/** Each select's name: the header, told apart by its place where it is empty or repeated. */
function namesOf(headers: readonly string[]): string[] {
  const seen = new Map<string, number>()
  for (const header of headers) seen.set(header, (seen.get(header) ?? 0) + 1)
  return headers.map((header, index) => {
    const place = index + 1
    if (header === '') return t('Column {place}', { place })
    return (seen.get(header) ?? 0) > 1 ? t('{header} (column {place})', { header, place }) : header
  })
}

/**
 * The step for a file headed `headers`, each column at the choice the
 * server's default map gave it (`columns`, the check's answer to the
 * headers alone), or at Not written where the server gave none.
 */
export function mappingOf(
  definition: Pick<PublishedForm, 'form' | 'writable'>,
  headers: readonly string[],
  columns: readonly LinesColumn[] | null,
): LinesMapping {
  const choices = choicesOf(definition)
  const offered = new Set(choices.map((choice) => choice.id))
  const names = namesOf(headers)
  return {
    choices,
    columns: headers.map((header, index): MappedColumn => {
      const target = columns?.[index]?.target ?? null
      const id = target === null ? '' : idOf(target)
      const name = names[index] as string
      return offered.has(id) ? { header, name, chosen: id, unwritten: null } : { header, name, chosen: '', unwritten: target }
    }),
  }
}

/** Column `index` given the choice `id`; a choice the step does not offer, or a column it does not have, changes nothing. */
export function pick(mapping: LinesMapping, index: number, id: string): LinesMapping {
  const column = mapping.columns[index]
  if (column === undefined || !mapping.choices.some((choice) => choice.id === id) || column.chosen === id) return mapping
  return { ...mapping, columns: mapping.columns.map((each, at) => (at === index ? { ...each, chosen: id } : each)) }
}

/** What each column that gives a field another column gives too says, by the column's place: the field, and the other columns by their headers. */
export function twice(mapping: LinesMapping): ReadonlyMap<number, string> {
  const byChoice = new Map<string, number[]>()
  for (const [index, column] of mapping.columns.entries()) {
    if (column.chosen === '') continue
    byChoice.set(column.chosen, [...(byChoice.get(column.chosen) ?? []), index])
  }
  const said = new Map<number, string>()
  for (const [id, indexes] of byChoice) {
    if (indexes.length < 2) continue
    const label = mapping.choices.find((choice) => choice.id === id)?.label ?? id
    for (const index of indexes) {
      const others = indexes.filter((other) => other !== index).map((other) => t('“{column}”', { column: mapping.columns[other]?.name ?? '' }))
      said.set(index, t('{field} is chosen for {columns} too: choose it for one column.', { field: label, columns: listed(others) }))
    }
  }
  return new Map([...said].sort(([a], [b]) => a - b))
}

/** The map every request of the run carries: each column's choice, or what Not written sends for it. */
export function mapOf(mapping: LinesMapping): LinesMap {
  const byId = new Map(mapping.choices.map((choice) => [choice.id, choice.target]))
  return mapping.columns.map((column) => (column.chosen === '' ? column.unwritten : (byId.get(column.chosen) ?? null)))
}

/** Whether the server matched every column by its header -- a file Download CSV made, or one headed alike -- so the step is not shown: no column no field answers, but the page's own. */
export function columnsMatched(columns: readonly LinesColumn[]): boolean {
  return columns.every((column) => column.written || column.reason !== 'unmatched' || column.header === NOT_CREATED_HEADER)
}
