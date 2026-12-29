import { sentenceOf } from '@formancy/data-core'
import type { FieldError, LineCheck, LinesChecked, LinesColumn, RuntimeRefusal, Said, SavePart, Sentence } from '@formancy/data-core'
import { isRecord } from './shapes.js'

/*
 * The one place the sentences of an outcome become the page's (0243). A
 * refusal is a sentence in English, the server's or the client's own, and a
 * page in another language is given each of them to say -- by its English,
 * or, where it has a gap, by what it is made of -- before the outcome is
 * handed on. So whatever shows a refusal shows it in the page's language,
 * and nothing that shows one has to know there is another.
 *
 * An outcome is handed on without what its sentences are made of: it holds
 * one sentence for each, the page's, and no second one to choose from.
 */

/** Says a sentence in the page's language: found by `said.text` where it has gaps, else by its `message`. What it has no words for it answers with `message`. */
export type Say = (sentence: Sentence) => string

/** What a refusal may carry besides its own sentence: field errors, a save's by part (0155), and a file's columns' problems (0182). */
type Worded = Sentence & {
  code: string
  fieldErrors?: FieldError[]
  parts?: Array<{ at: SavePart; fieldErrors: FieldError[] }>
  problems?: string[]
  problemsSaid?: unknown
}

/** Whether `said` is what a sentence is made of, and not whatever else a server sent under that name. */
const isSaid = (said: unknown): said is Said =>
  isRecord(said) && typeof said['text'] === 'string' && isRecord(said['values']) && Object.values(said['values']).every((value) => typeof value === 'string')

const saying = (message: string, said: unknown): Sentence => sentenceOf(isSaid(said) ? { message, said } : { message })

/**
 * One sentence under a code, in the page's words -- but a write the
 * deployment declined (0156), whose sentence is the deployment's own reason
 * as it is worded in the database: it is nobody's to translate, and may be
 * spelled as a sentence that is.
 */
const wordsOf = ({ code, message, said }: { code: string } & Sentence, say: Say): string => (code === 'declined' ? message : say(saying(message, said)))

const fieldErrorsIn = (errors: readonly FieldError[], say: Say): FieldError[] =>
  errors.map(({ field, code, message, said }) => ({ field, code, message: wordsOf({ code, ...saying(message, said) }, say) }))

/** A refusal, or a write nobody can say happened, with every sentence of it in the page's words. */
export function inWords<T extends Worded>(refusal: T, say: Say): T {
  const { said: _said, problemsSaid, ...rest } = refusal
  const { fieldErrors, parts, problems } = refusal
  const made: unknown[] = Array.isArray(problemsSaid) ? problemsSaid : []
  return {
    ...rest,
    message: wordsOf(refusal, say),
    ...(fieldErrors === undefined ? {} : { fieldErrors: fieldErrorsIn(fieldErrors, say) }),
    ...(parts === undefined ? {} : { parts: parts.map((part) => ({ at: part.at, fieldErrors: fieldErrorsIn(part.fieldErrors, say) })) }),
    ...(problems === undefined ? {} : { problems: problems.map((problem, index) => say(saying(problem, made[index]))) }),
  } as T
}

/** What came of a call, handed on in the page's words: a success as it is. */
export type HandOn = <T extends { ok: true } | ({ ok: false } & Worded)>(outcome: T) => T

export const handingOn =
  (say: Say): HandOn =>
  (outcome) =>
    outcome.ok ? outcome : (inWords(outcome, say) as typeof outcome)

/** What a check says of each column and each line of a file (0183), in the page's words: why a column is not written, and why a line would be refused. */
export function checkedInWords(checked: LinesChecked, say: Say): LinesChecked {
  const column = (one: LinesColumn): LinesColumn => {
    if (one.written) return one
    const { said, ...rest } = one
    return { ...rest, message: say(saying(one.message, said)) }
  }
  const line = (one: LineCheck): LineCheck => ('body' in one ? { ...one, body: inWords<RuntimeRefusal>(one.body, say) } : one)
  return { columns: checked.columns.map(column), lines: checked.lines.map(line) }
}
