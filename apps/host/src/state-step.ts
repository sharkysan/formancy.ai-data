import type { PublishedForm } from '@formancy/data-client'
import type { FormSchema } from '@formancy/spec'
import { labelOf, reachedFrom, stateOf } from './moves.js'

/*
 * A record's next step beside its state (0213): a button for each move the
 * person may make from where the record is, "Mark as shipped", so that a
 * state is moved in one deliberate act and not by opening the select,
 * choosing, and going to Save. Which steps there are, which of them can be
 * moved straight back -- those are taken at once, and the rest ask first
 * (0220) -- and every word of them are decided here, once, for both
 * renderers; step-region.tsx draws them, and pane.tsx sends one as Save would.
 *
 * Pure, and presentation only, as the choice of moves is (moves.ts): the
 * server checks every move again (0112).
 */

/** The most steps a state offers: with more, a row of buttons would be the select again, always open, and the select is the one way. */
export const MOST_STEPS = 2

export interface StateStep {
  /** The state it moves the record to, as its column holds it. */
  to: string
  /** What the field answers for it: its text, or a number in a whole number's box, which keeps its box (0127). */
  answer: string | number
  /** What a person reads for it (`labelOf`). */
  label: string
  /** Whether this person may move it straight back: taken at once then, since the save has an Undo (0217); else its question comes first (0220). */
  returns: boolean
}

/** The steps a record offers: the state field, what a person reads for the state the record is stored in, and one or two moves from it. */
export interface StateSteps {
  field: string
  from: string
  steps: StateStep[]
}

/**
 * Where a renderer draws the steps: under `field`, in the place it gives a
 * host there (formancy.ai 0233), an empty element handed to `at` while the
 * field is drawn, and null once it is not. The page draws into it. It is
 * there while `shown` says so, asked again whenever `watch` tells: an empty
 * place is a gap under the field, so there is none before the form offers
 * its first step (0220).
 */
export interface StepPlace {
  field: string
  at: (place: HTMLElement | null) => void
  shown: () => boolean
  watch: (listener: () => void) => () => void
}

/**
 * The steps of a record `stored` as it is, whose form is `drawn` so: each
 * move `moves` names from its state, in the policy's order, that the drawn
 * field can answer -- with something typed since a save the form still
 * draws the state it was in before it (0220). Null where there is none, or
 * more than `MOST_STEPS`.
 */
export function stepsFrom(moves: PublishedForm['moves'], drawn: FormSchema, stored: Readonly<Record<string, unknown>>): StateSteps | null {
  const from = stateOf(moves, stored)
  if (moves === null || from === null || from === undefined) return null
  const field = drawn.model.fields.find(({ key }) => key === moves.field)
  const reached = reachedFrom(moves, [from]).filter((state) => state !== from)
  if (field === undefined || reached.length > MOST_STEPS) return null
  const answerFor = (state: string): string | number | null => {
    if (field.type === 'number') return String(Number(state)) === state ? Number(state) : null
    return field.type === 'select' && field.options?.some(({ value }) => value === state) === true ? state : null
  }
  const steps = reached.flatMap((to) => {
    const answer = answerFor(to)
    return answer === null ? [] : [{ to, answer, label: labelOf(moves, to), returns: reachedFrom(moves, [to]).includes(from) }]
  })
  return steps.length === 0 ? null : { field: moves.field, from: labelOf(moves, from), steps }
}

/** A label in the middle of a sentence: its first letter small where the next one is, so an abbreviation -- "QA passed" -- keeps its own. */
export const inSentence = (label: string): string => label.replace(/^\p{Lu}(?=\p{Ll})/u, (letter) => letter.toLowerCase())

/** `carries`: the press saves other work of the person's too, which the button says before it is pressed. */
const marks = (carries: boolean): string => (carries ? 'Save and mark' : 'Mark')

/** The step's button. */
export const stepLabel = (label: string, carries: boolean): string => `${marks(carries)} as ${inSentence(label)}`

/** The question its press asks. */
export const stepQuestion = (label: string, carries: boolean): string => `${stepLabel(label, carries)}?`

/** The answer that takes the step: worded apart from the button that asked, which stays on the page beside it. */
export const stepAnswer = (label: string, carries: boolean): string => `${marks(carries)} it as ${inSentence(label)}`

/** What is said where the step was, once the record is stored in the state it moved to (0220). */
export const stepSaid = (label: string): string => `Marked as ${inSentence(label)}.`

/** What is at stake, under the question: the field by its heading, from where to where, that there is no way back where there is none, and what goes with it. */
export function stepLead(field: string, from: string, to: Pick<StateStep, 'label' | 'returns'>, carries: boolean): string {
  const moved = `${field} goes from ${from} to ${to.label}, and the record is saved at once.${to.returns ? '' : ' You cannot move it straight back.'}`
  return carries ? `${moved} Your other changes to the record are saved with it.` : moved
}
