import { fieldProblems } from '@formancy/data-client'
import type { PublishedForm, Reconciliation, Refusal, SaveBody } from '@formancy/data-client'
import { headingOf } from './heading.js'
import type { Said } from './leave.js'
import { stateOf } from './moves.js'
import { DECLINED_BY } from './words.js'

/*
 * What a save can take back (0217), decided here, once, for both renderers
 * and both pages: from what the form held before the save and what the
 * server says the record holds after it, the answers an ordinary second
 * save puts it back with -- or that it cannot be put back, and then nothing
 * is offered. All or nothing: a save half of which could go back offers no
 * Undo, since the button could not say which half.
 *
 * Pure, and presentation only, as the moves drawn are (moves.ts): the
 * server decides the second save as it decides any other, and refuses what
 * only it can know -- a customer no longer offered (0189), a record changed
 * since. What the line says of each answer is here too; what holds the
 * offer and sends it is last-save.ts's.
 */

export type Answers = Readonly<Record<string, unknown>>

/** What one save changed, as the form that made it knows: session.ts's `change`. */
export interface SavedChange {
  record: string
  /** The version it was saved over. */
  over: string | undefined
  /** The version the save left the record at, which an Undo is sent at. */
  version: string
  /** The answers as the form was opened or last saved before it. */
  before: Answers
  /** What the record holds since, in the spelling stored. */
  after: Answers
  /** The rows saved with it (0155), each as the update that puts it back; `[]` where none went with it, and null where one cannot go back. */
  rows: SaveBody['rows'] | null
}

/** What an Undo sends: the record's answers to put back, none where only its rows changed, and its rows. */
export interface TakesBack {
  answers: Answers
  rows: SaveBody['rows']
}

/** Whether two answers are the same value, none being one: answers are JSON, so their JSON is. */
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** Whether this person may move the state straight back to where it was: a state they do not read, or none, is none to go to. */
function movesBack(moves: NonNullable<PublishedForm['moves']>, before: Answers, after: Answers): boolean {
  const to = stateOf(moves, before)
  return moves.moves.some((move) => move.from === stateOf(moves, after) && move.to === to)
}

/**
 * The answers that put a record of `definition` back from `after` to
 * `before`, null for each it held nothing in -- or null, where one of them
 * cannot go: a field this person writes and may not read, whose earlier
 * value the page never saw; a state the policy lists no move back to for
 * them (0112); or a version the save ended, which takes no update (0113).
 *
 * A field this person writes in no update is not their change: the database
 * made it with the save -- a stamp, a total -- and makes it again with the
 * Undo.
 */
export function answersBack(
  { form, readable, writable, moves, versions }: Pick<PublishedForm, 'form' | 'readable' | 'writable' | 'moves' | 'versions'>,
  before: Answers,
  after: Answers,
): Record<string, unknown> | null {
  if (versions !== null && (after[versions.to] ?? null) !== null) return null
  const back: Record<string, unknown> = {}
  for (const { key } of form.model.fields) {
    if (same(before[key], after[key]) || writable.update?.includes(key) !== true) continue
    if (!readable.includes(key) || (moves?.field === key && !movesBack(moves, before, after))) return null
    back[key] = before[key] ?? null
  }
  return back
}

/** What an Undo of `change` sends: `nothing`, where the save changed nothing this person writes; null, where something of it cannot go back. */
export function takesBack(definition: Parameters<typeof answersBack>[0], { before, after, rows }: SavedChange): TakesBack | 'nothing' | null {
  const answers = answersBack(definition, before, after)
  if (answers === null || rows === null) return null
  return Object.keys(answers).length === 0 && rows.length === 0 ? 'nothing' : { answers, rows }
}

/** What the line says of a save: the record by its form's title and its token. */
export const savedSaid = (noun: string, token: string): Said => [`Saved ${noun} `, { code: token }, '.']

/** While the Undo is out. */
export const TAKING_BACK = 'Taking it back…'

/** Once it is stored. */
export const TAKEN_BACK = 'Taken back.'

/** What that adds where the form holds what was typed since the save, which an Undo leaves (session.ts). */
export const TYPED_SINCE = 'What was typed since is still in the form, not saved.'

/** A stale answer: somebody, or something, has moved the record on, and nothing of it is overwritten (0015). */
export const CHANGED_SINCE = 'Not taken back: this record has changed since.'

/** An answer lost on the way (0031): it may have been stored. */
export const MAY_HAVE_GONE = 'It may have been taken back: the answer was lost.'

/** The way to find out, beside it: one read, and nothing sent again. */
export const CHECK_IT_WENT = 'Check whether it was taken back'

/** Why Undo waits, while another write of the page's has not been answered. */
export const UNDO_WAITS = 'Undo waits for the answer to what was sent last.'

/**
 * What the line says of an Undo the server refused: stale in the page's own
 * words, since the server's are about a form to reload; otherwise in the
 * server's, at each field it names, or the deployment's own (0156).
 */
export function refusedSaid(definition: PublishedForm, refusal: Refusal): string {
  if (refusal.status === 409 && refusal.code === 'stale') return CHANGED_SINCE
  const problems = Object.entries(fieldProblems(refusal)).map(([field, said]) => `${headingOf(definition, field)}: ${said.join(' ')}`)
  const why = problems.length === 0 ? refusal.message : problems.join(' ')
  return `Not taken back. ${why}${refusal.code === 'declined' ? ` ${DECLINED_BY}` : ''}`
}

/** What a check of a lost Undo found, in words: only what the read showed, as a save's check says (unknown-notice.tsx). */
export function checkedSaid(found: Reconciliation): string {
  if (!found.ok) return `It could not be checked: ${found.message} Whether it was taken back is still unknown.`
  return found.state === 'unchanged'
    ? 'Not in the record yet. Undo is safe to press again: it is stored at most once.'
    : 'The record has changed since, by this Undo or by someone else.'
}
