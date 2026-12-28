import { fieldProblems } from '@formancy/data-client'
import type { PublishedForm, Reconciliation, Refusal, SaveBody } from '@formancy/data-client'
import { headingOf } from './heading.js'
import type { Said } from './leave.js'
import { labelOf, stateOf } from './moves.js'
import { inSentence, t, tCount, tSaid } from './say.js'
import { DECLINED_BY } from './words.js'

/*
 * What a save can take back (0217), decided here, once, for both renderers
 * and both pages: from what the form held before the save and what the
 * server says the record holds after it, the answers an ordinary second
 * save puts it back with -- or why it cannot be put back, and then nothing
 * is offered and the line says why. All or nothing: a save half of which
 * could go back offers no Undo, since the button could not say which half.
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
  /** The answers as the save sent them, in the form's own spelling: what differs in them from `before` is the person's own doing. */
  sent: Answers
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

/** The rows saved with a record, one of which was added, deleted, or typed into while the save was out. */
const ROWS_STAY = 'The rows saved with it cannot be put back.'

/** The fields a save changed that this person writes: any other the database made with it -- a stamp, a total -- and makes again with the Undo. */
const changedKeys = ({ form, writable }: Pick<PublishedForm, 'form' | 'writable'>, before: Answers, after: Answers): string[] =>
  form.model.fields.map(({ key }) => key).filter((key) => !same(before[key], after[key]) && writable.update?.includes(key) === true)

/**
 * The answers that put a record of `definition` back from `after` to
 * `before`, null for each it held nothing in -- or, where one of them cannot
 * go, the sentence that says why: a field this person writes and may not
 * read, whose earlier value the page never saw; a state the policy lists no
 * move back to for them (0112); or a version the save ended, which takes no
 * update (0113).
 */
export function answersBack(
  definition: Pick<PublishedForm, 'form' | 'readable' | 'writable' | 'moves' | 'versions'>,
  before: Answers,
  after: Answers,
): Record<string, unknown> | string {
  const { readable, moves, versions } = definition
  if (versions !== null && (after[versions.to] ?? null) !== null) return t('A version that has ended cannot be put back.')
  const back: Record<string, unknown> = {}
  for (const key of changedKeys(definition, before, after)) {
    if (!readable.includes(key)) return t('You may not read {field}, so it cannot be put back.', { field: headingOf(definition, key) })
    if (moves?.field === key && !movesBack(moves, before, after))
      return t('You cannot move it back from {state}.', { state: inSentence(labelOf(moves, stateOf(moves, after) ?? '')) })
    back[key] = before[key] ?? null
  }
  return back
}

/** What an Undo of `change` sends; why there is none, where something of it cannot go back; null, where the save changed nothing this person writes. */
export function takesBack(definition: Parameters<typeof answersBack>[0], { before, after, rows }: SavedChange): TakesBack | string | null {
  const answers = answersBack(definition, before, after)
  if (typeof answers === 'string') return answers
  if (rows === null) return t(ROWS_STAY)
  return Object.keys(answers).length === 0 && rows.length === 0 ? null : { answers, rows }
}

/** What the line names a save by: the record by its form's title and its token, and what of it changed. */
export interface Named {
  noun: string
  record: string
  what: readonly string[]
}

/** What the person changed with `change`, in the form's own words: each field by its heading, in the form's order, and the rows saved with the record. A field they may write and did not, which the database changed with the save -- a total its lines add up to -- goes back with the rest and is no doing of theirs to name. */
export function changedIn(definition: Pick<PublishedForm, 'form' | 'writable'>, { before, sent, after, rows }: SavedChange): string[] {
  const theirs = changedKeys(definition, before, after).filter((key) => !same(before[key], sent[key]))
  return [...theirs.map((key) => headingOf(definition, key)), ...(rows?.length === 0 ? [] : [t('its rows')])]
}

/** The most fields the line names: past them it says how many more there are, so that it stays a line. */
const NAMED = 2

/** "Order 63 (Order date, Notes)": two saves of one record are told apart by what they changed. */
function namedSaid({ noun, record, what }: Named): Said {
  if (what.length === 0) return tSaid('{title} {record}', { title: noun, record: { record } })
  const more = what.length - NAMED
  const named = what.slice(0, NAMED).join(', ')
  const fields = more > 0 ? tCount(more, '{fields} and {n} more|one', '{fields} and {n} more', { fields: named }) : named
  return tSaid('{title} {record} ({fields})', { title: noun, record: { record }, fields })
}

/** What the line says of a save, and of why it offers no Undo where it offers none. */
export const savedSaid = (saved: Named, stays: string | null): Said => [
  ...tSaid('Saved {record}.', { record: namedSaid(saved) }),
  ...(stays === null ? [] : [` ${stays}`]),
]

/** What it says once the save is taken back: what went back, since another record may be open by then. */
export const takenBackSaid = (saved: Named, typed: boolean): Said => [
  ...tSaid('Taken back: {record}.', { record: namedSaid(saved) }),
  ...(typed ? [` ${t(TYPED_SINCE)}`] : []),
]

/** While the Undo is out. */
export const TAKING_BACK = 'Taking it back…'

/** What the form's owner is told once it is stored: the line itself names what went back. */
export const TAKEN_BACK = 'Taken back.'

/** What the line adds where the form holds what was typed since the save, which an Undo leaves (session.ts). */
export const TYPED_SINCE = 'What was typed since is still in the form, not saved.'

/** A stale answer: somebody, or something, has moved the record on, and nothing of it is overwritten (0015). */
export const CHANGED_SINCE = 'Not taken back: this record has changed since.'

/** What Load the saved record costs, said wherever the line offers it, before it is pressed. */
export const LOADING_DROPS = 'Loading it drops what is typed and not saved.'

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
  if (refusal.status === 409 && refusal.code === 'stale') return t(CHANGED_SINCE)
  const problems = Object.entries(fieldProblems(refusal)).map(([field, said]) =>
    t('{field}: {problems}', { field: headingOf(definition, field), problems: said.join(' ') }),
  )
  const why = problems.length === 0 ? refusal.message : problems.join(' ')
  return `${t('Not taken back.')} ${why}${refusal.code === 'declined' ? ` ${t(DECLINED_BY)}` : ''}`
}

/** What a check of a lost Undo found, in words: only what the read showed, as a save's check says (unknown-notice.tsx). */
export function checkedSaid(found: Reconciliation): string {
  if (!found.ok) return t('It could not be checked: {why} Whether it was taken back is still unknown.', { why: found.message })
  return found.state === 'unchanged'
    ? t('Not in the record yet. You can press Undo again.')
    : t('The record has changed since, by this Undo or by someone else.')
}
