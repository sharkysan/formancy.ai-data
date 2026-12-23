import type { FilterOp, LineField, ListFilterTerm } from '@formancy/data-client'
import { headerCondition } from '@formancy/data-client'

/*
 * What a column's filter panel holds while it is open (0205), as data: the
 * column's condition as its controls show it (`draftOf`), an edit of one
 * (`edited`), and the condition they make (`termOf`). Drawing them is
 * filter-panel.tsx's.
 *
 * What is typed is read by the filter line's own reader, as a header's box
 * was (0132), so a panel refuses what the line refuses, in its words.
 *
 * Not every condition a filter may hold has a control here: one bound that
 * leaves out its own value (0130), a text or a number exactly, a value no
 * choice names. Those come from the line, a view, or `=` on a cell (0133).
 * Such a condition is `kept`: the panel says it and gives it back as it is,
 * until the person's first edit puts their own in its place.
 */

/** What a panel's controls are: by what the column's values are. `none` is a column that says only whether it has a value. */
export type FilterShape = 'text' | 'range' | 'choice' | 'lookup' | 'none'

export interface FilterDraft {
  /** The column's condition where no control says it, untouched; null once one is edited. */
  kept: ListFilterTerm | null
  /** Whether the column has a value: asked instead of what it is. */
  emptiness: 'null' | 'not-null' | null
  /** A text's part, a uuid, or what is typed to find a lookup's record. */
  text: string
  from: string
  to: string
  /** A choice's value or a lookup's token; null for any. */
  value: string | null
}

/** The condition a draft makes -- null for none -- or the line's refusal, and the control it is about. */
export type DraftRead = { ok: true; term: ListFilterTerm | null } | { ok: false; at: 'text' | 'from' | 'to'; message: string }

const BLANK: FilterDraft = { kept: null, emptiness: null, text: '', from: '', to: '', value: null }

/** A boolean's choices, in the words the line reads them by. */
const YES_NO: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'true', label: 'yes' },
  { value: 'false', label: 'no' },
]

/** The values a column's condition is chosen from: a state's, an enum's, a check's list, a boolean's; none where they are typed. */
export const choicesOf = (field: LineField): ReadonlyArray<{ value: string; label: string }> =>
  field.input === 'boolean' ? YES_NO : field.input === 'lookup' ? [] : (field.values ?? [])

export function shapeOf(field: LineField): FilterShape {
  if (field.input === null) return 'none'
  if (field.input === 'lookup') return 'lookup'
  if (choicesOf(field).length > 0) return 'choice'
  return field.input === 'text' || field.input === 'uuid' ? 'text' : 'range'
}

/** What typed text asks of a column: part of its text where it offers that, and otherwise its value. */
const asks = (field: LineField): Extract<FilterOp, 'contains' | 'equals'> => (field.operators.includes('contains') ? 'contains' : 'equals')

/** `term` in the panel's controls, or null where they do not say it. */
function shown(field: LineField, term: ListFilterTerm): FilterDraft | null {
  if (term.op === 'null' || term.op === 'not-null') return { ...BLANK, emptiness: term.op }
  switch (shapeOf(field)) {
    case 'text':
      if (term.op !== asks(field)) return null
      return { ...BLANK, text: term.op === 'contains' ? term.text : term.value }
    case 'range':
      return term.op === 'range' && term.exclusive === undefined ? { ...BLANK, from: term.from ?? '', to: term.to ?? '' } : null
    case 'choice':
      return term.op === 'equals' && choicesOf(field).some((choice) => choice.value === term.value) ? { ...BLANK, value: term.value } : null
    case 'lookup':
      return term.op === 'equals' ? { ...BLANK, value: term.value } : null
    case 'none':
      return null
  }
}

/** The draft a panel opens with, for the condition its column has. */
export function draftOf(field: LineField, term: ListFilterTerm | undefined): FilterDraft {
  if (term === undefined) return BLANK
  return shown(field, term) ?? { ...BLANK, kept: term }
}

/**
 * A draft after an edit: what the column's value is and whether it has one
 * put each other out, the last touched holding, and a kept condition gives
 * way to either. What is typed to find a lookup's record is no longer the
 * record picked before.
 */
export function edited(draft: FilterDraft, change: Partial<Omit<FilterDraft, 'kept'>>): FilterDraft {
  if (change.emptiness !== undefined && change.emptiness !== null) return { ...BLANK, emptiness: change.emptiness }
  const picked = change.text !== undefined && change.value === undefined ? { value: null } : {}
  return { ...draft, kept: null, emptiness: null, ...picked, ...change }
}

/** A value in quotes, as the line writes one that would not read back as one word: whatever it holds, it is one value. */
const quoted = (value: string): string => `"${value.replace(/\\/gu, '\\\\').replace(/"/gu, '\\"')}"`

function read(field: LineField, operator: string, typed: string, at: 'text' | 'from' | 'to'): DraftRead {
  const given = headerCondition(`${operator} ${quoted(typed)}`, field)
  return given.ok ? given : { ok: false, at, message: given.message }
}

function rangeOf(field: LineField, draft: FilterDraft): DraftRead {
  const typed = { from: draft.from.trim(), to: draft.to.trim() }
  const from = typed.from === '' ? null : read(field, '>=', typed.from, 'from')
  if (from !== null && !from.ok) return from
  const to = typed.to === '' ? null : read(field, '<=', typed.to, 'to')
  if (to !== null && !to.ok) return to
  const bounds = {
    from: from?.term?.op === 'range' ? from.term.from : null,
    to: to?.term?.op === 'range' ? to.term.to : null,
  }
  if (bounds.from === null && bounds.to === null) return { ok: true, term: null }
  return { ok: true, term: { field: field.field, op: 'range', ...bounds } }
}

export function termOf(field: LineField, draft: FilterDraft): DraftRead {
  if (draft.kept !== null) return { ok: true, term: draft.kept }
  if (draft.emptiness !== null) return { ok: true, term: { field: field.field, op: draft.emptiness } }
  const shape = shapeOf(field)
  if (shape === 'range') return rangeOf(field, draft)
  if (draft.value !== null) return { ok: true, term: { field: field.field, op: 'equals', value: draft.value } }
  if (shape === 'choice' || shape === 'none' || draft.text.trim() === '') return { ok: true, term: null }
  // A text's own spaces are searched for; around a uuid or a record's label they are a slip.
  if (field.input === 'text') return read(field, asks(field) === 'contains' ? 'contains' : '=', draft.text, 'text')
  return read(field, '=', draft.text.trim(), 'text')
}
