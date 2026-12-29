import { fieldHeading, recordKey } from '@formancy/data-client'
import type { PublishedForm } from '@formancy/data-client'
import type { FieldDef, FormSchema } from '@formancy/spec'
import { CANNOT_OPEN } from './grid-datasource.js'
import type { GridRow } from './grid-datasource.js'
import type { Said } from './leave.js'
import { listed, t, tSaid } from './say.js'
import type { SaveResult } from './session.js'

/*
 * Editing a record in its row (0179), decided once here and asked by the
 * page (use-grid-edit.ts, and grid-cells.ts of a cell): which of a row's
 * cells a person edits there, which in the record's form and which never,
 * and why; the open row's states and its mark; when leaving a row saves
 * it; where Tab goes in an editor; and what the grid's line says of a
 * save. Framework-neutral, so a test reads the whole decision without a
 * grid or a server.
 *
 * - **The copy decides, and nothing else.** A cell is edited where the copy
 *   a pane draws its record with (drawn-copies.ts) has its field enabled:
 *   on the open row the engine's snapshot of it, its conditions evaluated;
 *   on another row the copy's own rules, which F2 there checks against the
 *   engine once the record is read. So a grid and a form cannot disagree.
 * - **In the cell** what a cell holds whole: text, a number as its text, a
 *   date as its canonical text, a checkbox, and a select of the options the
 *   copy draws -- an enum's labels, a check's list (0152, 0170), the state
 *   field as its moves (0127) -- and a lookup the form draws as a typeahead,
 *   by a combobox over the form's own source (0181, lookup-cell.ts). **In
 *   the record's form** a textarea, a time, a timestamp and a lookup drawn
 *   as a list of its first page, which has no search a cell could offer --
 *   F2 there says so.
 * - **Never** a row that cannot be opened, a column of the page's own, or a
 *   field the copy draws disabled, read-only or hidden -- each said in the
 *   words of why it is drawn so.
 * - **One draft.** The open row is the record's draft: edited by the grid
 *   since it was opened or saved, it is saved when it is left; a save out
 *   -- the row's, or the form's Save of the row the grid edited -- holds
 *   the next row until its answer; a row a save did not store is left
 *   through the guard, as the form's draft always is.
 * - **A new record is a row pinned under the page** (0180), where the
 *   detail holds one and a create from the grid can be made: its cells the
 *   create copy's, though it has no token or version yet; each record
 *   created there pinned above it, Created and its key, until the page is
 *   read again; and Tab past a row's last cell going on to the next row
 *   drawn -- the page's, then those under it, then the new row.
 */

/** Where a row is drawn: on the page, or pinned under it (0180). A row's index alone reaches the page's row of that index, never a pinned one. */
export interface RowPlace {
  rowIndex: number
  rowPinned: 'bottom' | null
}

/** Whether two places are one row's. */
export const samePlace = (a: RowPlace, b: RowPlace): boolean => a.rowIndex === b.rowIndex && a.rowPinned === b.rowPinned

/** A cell's editor: a native control the page draws in the cell (cell-editors.tsx), or a lookup's combobox over it (lookup-editor.tsx, 0181). */
export type CellEditor = 'text' | 'number' | 'date' | 'checkbox' | 'select' | 'lookup'

/** How a row's cell is edited: in the cell, in the record's form -- and why, where F2 says it -- or never, and why, where there are words for it. */
export type CellEdit = { kind: 'cell'; editor: CellEditor } | { kind: 'form'; why?: string } | { kind: 'never'; why: string | null }

/** A field as a record's copy draws it: its definition there -- the state field as its moves -- and whether it is drawn disabled, read-only or hidden. */
export interface DrawnField {
  def: FieldDef
  disabled: boolean
  readOnly: boolean
  visible: boolean
}

/** What a cell asks: the form as published, the row, the field its column shows -- null for a box or a Delete -- and the field as the row's copy draws it. */
export interface CellAsk {
  definition: Pick<PublishedForm, 'form' | 'operations' | 'writable' | 'moves' | 'versions'>
  row: { record: string | null; version: string | null; answers: Readonly<Record<string, unknown>> }
  field: string | null
  drawn: DrawnField | undefined
  /** The row is the new record the detail holds (0180): drawn with the create's copy, it has no token or version yet. */
  fresh?: boolean
}

/** What F2 says on a row with a token and no version: a save could not be guarded (0015). */
export const NO_VERSION = 'This row cannot be edited: it holds no version a save is checked against.'

/** What F2 says where this person may not update the form's records. */
export const READ_ONLY = 'You may read these records, not change them.'

/** What F2 says on a version that has ended (0113). */
export const ENDED = 'This version has ended: it is history, and nothing in it changes.'

/** What F2 says on a row whose save is out. */
export const SAVE_WAITED = 'The row is being saved: F2 waits for its answer.'

/** What the line adds to a stale save's sentence: nothing is lost, and where it is discarded. */
export const STALE_KEPT = 'Its changes are kept in the row and its form; Load the saved record in its notice discards them.'

/** What the line adds to a save whose answer was lost (0031). */
export const CHECK_IT = "Check it in the record's notice."

/** A field's copy as its own rules draw it: a rule that holds whatever the answers -- `true` -- and a computed rule, which makes a field read-only (formancy.ai 0181). */
export function drawnOf(copy: FormSchema, key: string): DrawnField | undefined {
  const def = copy.model.fields.find((candidate) => candidate.key === key)
  if (def === undefined) return undefined
  const rules = (copy.logic?.rules ?? []).filter((rule) => rule.target === key)
  return {
    def,
    disabled: rules.some((rule) => rule.kind === 'disabled' && rule.cel === 'true'),
    readOnly: rules.some((rule) => rule.kind === 'computed'),
    visible: !rules.some((rule) => rule.kind === 'visible' && rule.cel === 'false'),
  }
}

/** What F2 says on a lookup the form draws as a list of its first page (0066): its keyboard goes to the form's list, which a cell cannot search. */
export const LISTED_LOOKUP = (label: string): string =>
  t("{field} is chosen from its list in the record's form: a cell searches, and this list cannot be searched.", { field: label })

/** The editor a cell holds `def` in, or null where the record's form edits it: a lookup only where the form searches it (0181). */
export function editorOf(def: FieldDef): CellEditor | null {
  if (def.optionsSource !== undefined) return def.type === 'select' && def.widget === 'typeahead' ? 'lookup' : null
  switch (def.type) {
    case 'text':
      return 'text'
    case 'number':
      return 'number'
    case 'date':
      return 'date'
    case 'checkbox':
      return 'checkbox'
    case 'select':
      return def.options === undefined ? null : 'select'
    default:
      return null
  }
}

/** How a row's cell is edited, and why not, by the rules above. */
export function cellEdit({ definition, row, field, drawn, fresh = false }: CellAsk): CellEdit {
  if (field === null) return { kind: 'never', why: null }
  if (!fresh && row.record === null) return { kind: 'never', why: t(CANNOT_OPEN) }
  if (!fresh && row.version === null) return { kind: 'never', why: t(NO_VERSION) }
  if (drawn === undefined) return { kind: 'never', why: null }
  if (drawn.disabled || drawn.readOnly || !drawn.visible) return { kind: 'never', why: whyNot(definition, row.answers, field, drawn, fresh) }
  const editor = editorOf(drawn.def)
  if (editor !== null) return { kind: 'cell', editor }
  return drawn.def.optionsSource === undefined ? { kind: 'form' } : { kind: 'form', why: LISTED_LOOKUP(fieldHeading(drawn.def)) }
}

/** Why a record's copy -- the update's, or a new record's the create's (`fresh`) -- draws `field` as nothing to write, in the words of the rule that drew it so. */
function whyNot(definition: CellAsk['definition'], answers: CellAsk['row']['answers'], field: string, drawn: DrawnField, fresh: boolean): string {
  const named = { field: fieldHeading(drawn.def) }
  if (!fresh && !definition.operations.includes('update')) return t(READ_ONLY)
  const { versions, moves, writable } = definition
  if (!fresh && versions !== null && (answers[versions.to] ?? null) !== null) return t(ENDED)
  if (drawn.readOnly) return t("{field} is worked out by the record's form.", named)
  const published = (definition.form.logic?.rules ?? []).some((rule) => rule.target === field && rule.kind === 'disabled' && rule.cel === 'true')
  if (published) return t('{field} is not written from this form.', named)
  const update = writable.update ?? []
  const create = writable.create ?? []
  if (fresh && !create.includes(field))
    return update.includes(field) ? t('{field} is changed once the record is created.', named) : t('You may read {field}, not change it.', named)
  if (!fresh && !update.includes(field))
    return create.includes(field) ? t('{field} is given when the record is created.', named) : t('You may read {field}, not change it.', named)
  if (!drawn.visible) return t("{field} is hidden in the record's form now.", named)
  if (moves !== null && moves.field === field && drawn.disabled) {
    // A state as the policy spells it: text, or a whole number's digits (0127).
    const held = answers[field]
    const state = typeof held === 'string' || typeof held === 'number' ? String(held) : null
    if (state === null) return t('{field} has nowhere to move to.', named)
    return t('{field} cannot move from {state}.', { ...named, state: moves.labels.find((entry) => entry.state === state)?.label ?? state })
  }
  return t("{field} cannot be changed now: the record's form holds it disabled.", named)
}

/**
 * The open row's state: opened or saved and not edited by the grid since
 * (`clean`); edited by it (`edited`); its save out (`saving`); a save that
 * did not store, with the session's outcome and words (`refused`) -- or a
 * submit the engine refused, which sent nothing (`engine`); and a save
 * whose answer was lost (`unknown`).
 */
export type RowState =
  | { kind: 'clean' }
  | { kind: 'edited' }
  | { kind: 'saving' }
  | { kind: 'refused'; outcome: Exclude<SaveResult['kind'], 'saved' | 'created' | 'unknown'> | 'engine'; message: string }
  | { kind: 'unknown'; message: string }

/** What the new row's first cell says while nothing of its save is to say (0180). */
export const NEW_MARK = 'New record'

/**
 * What a row's first cell says after its value: the open row's state, where
 * its save is out or did not store; otherwise, on a row pinned under the
 * page (0180), what it is -- the new record, or one created there and its
 * key -- since the accessibility tree names a row by its cells' text
 * alone and AG Grid's live region says nothing of a pinned row.
 */
export function rowMark(kind: 'listed' | 'new' | 'created', token: string | null, state: RowState | null): string {
  const said = state === null ? '' : markOf(state)
  if (said !== '' || kind === 'listed') return said
  return kind === 'new' ? t(NEW_MARK) : t('Created {record}', { record: recordKey(token ?? '') })
}

/** What the row's first cell says after its value: text, read with the row. */
export function markOf(state: RowState): string {
  switch (state.kind) {
    case 'saving':
      return t('Saving…')
    case 'refused':
      return t('Not saved')
    case 'unknown':
      return t('May have been saved')
    default:
      return ''
  }
}

/** The form a row's state or a wait was set in: its session, its record -- null while it is a new one (0180) -- and the generation of its form. */
export interface FormAt<S = unknown> {
  session: S
  token: string | null
  generation: number
}

/** The form `open` is, alone. */
export const formAt = <S>({ session, token, generation }: FormAt<S>): FormAt<S> => ({ session, token, generation })

/**
 * Whether `held` was set in the form open now. Neither a generation nor a
 * record says which session: two renderers' forms of one record are opened
 * together, so their generations are the same number, and showing the
 * other renderer, its draft discarded, is a form of its own. A new record's
 * form keeps its generation once it has created its record (0180), so what
 * was set while it had no token is that record's.
 */
export function isHere<S, T extends FormAt<S>>(held: T | null, open: FormAt<S> | null): held is T {
  if (held === null || open === null) return false
  return held.session === open.session && held.generation === open.generation && (held.token === open.token || held.token === null)
}

/** The row's state once a save has answered: null where the engine refused the submit and nothing was sent. */
export function settled(result: SaveResult | null): RowState {
  if (result === null) return { kind: 'refused', outcome: 'engine', message: '' }
  if (result.kind === 'saved' || result.kind === 'created') return { kind: 'clean' }
  if (result.kind === 'unknown') return { kind: 'unknown', message: result.message }
  return { kind: 'refused', outcome: result.kind, message: result.message }
}

/**
 * What leaving the open row does: save it first, wait for its save's answer, or go -- through the guard, as today, where it holds work.
 * `formSaving`: the form's own Save is out, which is the row's save too, so a row the grid edited waits for its answer.
 */
export function leaving(state: RowState, changed: boolean, formSaving = false): 'save' | 'wait' | 'go' {
  if (state.kind === 'saving') return 'wait'
  if (state.kind !== 'edited' || !changed) return 'go'
  return formSaving ? 'wait' : 'save'
}

/** Where Tab past a row's last editable cell goes on to: a row drawn, the new row -- its create first, where it is the row left (0180) -- or nowhere, the edit ending there. */
export type Onward = { kind: 'row'; place: RowPlace } | { kind: 'new' } | { kind: 'end' }

/**
 * Where Tab past the last editable cell of the row at `place` goes on to
 * (0179, 0180): the next row drawn -- the page's, then each record created
 * under it -- and past those the new row, where the grid offers one, else
 * nowhere. `last` is the index of the page's last row, `created` how many
 * created records are pinned, above the new row's place.
 */
export function onwardFrom(place: RowPlace, { last, created, offersNew }: { last: number; created: number; offersNew: boolean }): Onward {
  const next =
    place.rowPinned === null
      ? place.rowIndex < last
        ? { rowIndex: place.rowIndex + 1, rowPinned: null }
        : { rowIndex: 0, rowPinned: 'bottom' as const }
      : { rowIndex: place.rowIndex + 1, rowPinned: 'bottom' as const }
  if (next.rowPinned === null || next.rowIndex < created) return { kind: 'row', place: next }
  return offersNew ? { kind: 'new' } : { kind: 'end' }
}

/**
 * Whether a grid draws a new record as a row under its page (0180): where
 * this person may create, and no together child requires rows of a new
 * record (0155) -- the grid cannot add those rows, so a create from it
 * would be refused at the bound every time.
 */
export function offersNewRow(operations: readonly string[], together: ReadonlyArray<{ min: number } | undefined>): boolean {
  return operations.includes('create') && !together.some((child) => (child?.min ?? 0) >= 1)
}

/**
 * The rows pinned under the page (0180): each record created there, in the
 * order made, then the new record's row, where the detail holds one -- at
 * most `room` of them, the oldest created leaving first, so the new row is
 * never cut off by the well's cap (grid-sizing.ts's `pinnedRoom`).
 */
export function pinnedRows(created: readonly GridRow[], fresh: GridRow | null, room: number): GridRow[] {
  const kept = Math.max(0, room - (fresh === null ? 0 : 1))
  return [...(kept === 0 ? [] : created.slice(-kept)), ...(fresh === null ? [] : [fresh])]
}

/** What the grid's line says when the keyboard reaches the new row (0180), where AG Grid's live region says nothing of a pinned row. */
export const NEW_ROW_SAID = 'New record, under the page. F2 edits it; Tab past its last cell creates it and opens the next, and Enter creates it.'

/** What the line says when the keyboard reaches a record created under the page: what it is, and what the keys do there. */
export function createdSaid(noun: string, token: string): Said {
  return tSaid('{title} {record}, created under the page, where it stays until the page is read again. Space opens it, and F2 edits it.', {
    title: noun,
    record: { record: token },
  })
}

/** What the line adds to a create whose answer was lost: the row is held, and the entry goes no further until it is checked. */
export const HELD_ROW = 'No new row opens under it until it is checked.'

/** Where Tab -- or Shift+Tab, `backwards` -- goes from the cell of `at` among the row's editable cells shown, in their order: another, or past either end. */
export function stepFrom(cells: readonly string[], at: string, backwards: boolean): { kind: 'cell'; field: string } | { kind: 'past' } {
  const next = cells[cells.indexOf(at) + (backwards ? -1 : 1)]
  return next === undefined ? { kind: 'past' } : { kind: 'cell', field: next }
}

/**
 * What the grid's line says of a save of the row: in the room's teal where
 * it stored (0146), a create by the key it was given (0180), else as a
 * refusal, in the session's words; `fresh`, a create's, whose loss holds
 * the row.
 */
export function outcomeSaid(
  result: SaveResult,
  { noun, token, declinedBy, fresh = false }: { noun: string; token: string; declinedBy: string; fresh?: boolean },
): { said: Said; kind: 'stored' | 'refused' } {
  switch (result.kind) {
    case 'saved':
      return { said: tSaid('Saved {title} {record}.', { title: noun, record: { record: token } }), kind: 'stored' }
    case 'created':
      return { said: tSaid('Created {title} {record}.', { title: noun, record: { record: token } }), kind: 'stored' }
    case 'stale':
      return { said: [`${result.message} `, t(STALE_KEPT)], kind: 'refused' }
    case 'declined':
      return { said: [`${result.message} ${declinedBy}`], kind: 'refused' }
    case 'invalid':
      return { said: [`${t('Not saved.')} ${result.message}${result.declined === true ? ` ${declinedBy}` : ''}`], kind: 'refused' }
    case 'unknown':
      return { said: [`${result.message} ${t(CHECK_IT)}${fresh ? ` ${t(HELD_ROW)}` : ''}`], kind: 'refused' }
    default:
      return { said: [result.message], kind: 'refused' }
  }
}

/** What the line says of an invalid save: the field whose cell takes the keyboard, if one is shown, and the rest, which the record's form shows. */
export function invalidSaid(first: string | null, rest: readonly string[]): string {
  const fields = listed(rest)
  if (first !== null && rest.length === 0) return t('Not saved: {field} is to fix.', { field: first })
  if (first !== null) return t("Not saved: {field} is to fix, and {fields} in the record's form.", { field: first, fields })
  return rest.length === 1
    ? t("Not saved: {field} is to fix in the record's form.", { field: fields })
    : t("Not saved: {fields} are to fix in the record's form.", { fields })
}
