import { createFormEngine, withDefaults } from '@formancy/core'
import type { FormEngine } from '@formancy/core'
import type { FormRecord, PublishedForm } from '@formancy/data-client'
import type { FormSchema } from '@formancy/spec'
import { drawnCopies } from './drawn-copies.js'
import { engineLocale } from './language.js'
import { liveEngine } from './live-engine.js'
import type { LiveEngine } from './live-engine.js'
import { stateOf } from './moves.js'

/*
 * The engine a session's form is drawn from (0029): made anew each time a
 * record, or nothing, is opened in it, over the copy of the published form
 * that draws it (drawn-copies.ts) -- and, for as long as it is that form,
 * following its record's state (0220). A state field is drawn as the moves
 * from the state the record holds (0127), so a save that moved the record
 * leaves the form offering the moves of a state it has left. It is then
 * drawn from the record as stored: another engine over another copy, behind
 * the one everything on the page holds (live-engine.ts).
 */

/**
 * The browser's clock, as a host supplies it: a generated form carries logic
 * rules, and the engine never reads an ambient clock.
 */
export const CAPABILITIES = {
  now: () => Date.now(),
  today: () => new Date().toISOString().slice(0, 10),
  random: () => Math.random(),
}

export interface DrawnForm {
  /** What this person writes in no operation: sent in no body (0117). */
  unwritten: ReadonlySet<string>
  /**
   * A new form. Over `record`, its answers as handed in -- a record read, a
   * copy, a next version (`following`), a draft discarded back to -- and
   * never a default (formancy.ai 0197). Over nothing, a new record: each
   * field starts at its default (0149), and at `prefill`'s answer where it
   * gives one -- the parent a child's row is under.
   */
  open(record: FormRecord | undefined, following: boolean, prefill?: Record<string, unknown>): FormEngine
  /**
   * The form open now drawn from `record`, its record as stored, where that
   * is in another state than it was drawn for; true where it was. Whoever
   * asks has nothing typed to lose: what the form held is what `record`
   * holds. Never a form its state is not drawn as moves in -- a next version
   * (0115) -- nor one of a record this person may not update: each has its
   * state in another control, which only opening it again gives it.
   */
  follow(record: FormRecord): boolean
}

/** The forms of `definition`, their elements' ids under `formId`, with `fixed`, the fields the page fills in, disabled. */
export function drawnForm({ definition, fixed, formId }: { definition: PublishedForm; fixed: readonly string[]; formId: string }): DrawnForm {
  const copies = drawnCopies(definition, fixed)
  const over = (schema: FormSchema, initialValue: unknown): FormEngine =>
    createFormEngine({ schema, formId, ...(initialValue === undefined ? {} : { initialValue }), ...engineLocale(), capabilities: CAPABILITIES })
  let live: LiveEngine | null = null
  /** The state the form open now is drawn for: null for a record in none, a new one and a copy among them; undefined where it draws no moves. */
  let drawnAt: string | null | undefined
  return {
    unwritten: copies.unwritten,
    open(record, following, prefill) {
      const schema = copies.of(record, following)
      live = liveEngine(over(schema, record !== undefined ? record.answers : prefill === undefined ? undefined : withDefaults(schema, prefill)))
      drawnAt = following ? undefined : record === undefined || record.record === null ? null : stateOf(definition.moves, record.answers)
      return live.engine
    },
    follow(record) {
      const schema = copies.moved(record)
      const state = stateOf(definition.moves, record.answers)
      if (live === null || schema === null || drawnAt === undefined || state === drawnAt) return false
      drawnAt = state
      live.replace(over(schema, record.answers))
      return true
    },
  }
}
