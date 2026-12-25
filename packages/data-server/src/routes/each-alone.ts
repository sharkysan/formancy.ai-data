import type { ChosenOutcome, RuntimeRefusal } from '@formancy/data-core'
import type { FastifyRequest } from 'fastify'
import { faultForLog } from '../fault.js'
import type { WriteAnswer } from './write-once.js'

/*
 * The one loop every request over many records runs (0173, 0175, 0183):
 * a page's chosen records deleted or changed, or a page of a file's lines
 * created -- each item a write of its own, exactly the one its own route
 * makes, in its own transaction, in the order sent, and answered with what
 * became of each. One loop, so a deletion, a change and a file's lines
 * cannot stop, or answer a first item, apart.
 *
 * For each item in the order sent, the deadline first -- past it, that
 * item and every one after it is `{ sent: false }` -- then the single
 * write's code, whose status and body are that item's outcome. A refusal
 * about the item -- stale, not found, referenced, declined, a key already
 * stored, a move its state does not allow -- and the request goes on; a
 * lost answer or a database out of reach, and it stops, every item after
 * it `{ sent: false }`, since the connection is then in doubt. A write
 * that throws stops it too, that item answered 500 in the server's own
 * words, which a client reads as its write unknown, and the error said in
 * the log. A first item refused for what the form or its connection is
 * rather than what the item is -- drift or the table changed (409), a
 * configuration the server cannot apply (500), a connection the database
 * will not let write (403) -- is the request's answer, once: every other
 * would be refused the same way, and nothing was written. A file's first
 * line is held to that rule without the connection's 403: a create's
 * `permission-denied` is as often the line's own row (`aboutTheForm`).
 */

/** A request over many records, by the write id's and the trail's name for it. */
export type EachOperation = 'delete-chosen' | 'update-chosen' | 'create-lines'

/** What the loop borrows from the runtime plane: how one item's answer is said in the log, and how long a request may go on sending. */
export interface EachSteps {
  /** One item's answer said in the log as a single write's is: a declined one by its code and the form, never its words (0156). */
  noted(request: FastifyRequest, answer: WriteAnswer): void
  /** How long a request may go on sending its items (`bulk-deadline.ts`). */
  bulkDeadlineMs: number
}

/** An item's outcome after which nothing more is sent: its answer lost, or the database out of reach -- the connection is then in doubt. */
export const STOPS: ReadonlySet<string> = new Set(['unknown-outcome', 'unavailable'])

/**
 * A refusal of the first item that is about the form or its connection,
 * not the item, so every other would be refused the same way: drift, a
 * configuration the server cannot apply, the table gone or changed under
 * the form, and a connection the database will not let write. Nothing was
 * written by any of them.
 */
const ABOUT_THE_FORM: ReadonlySet<string> = new Set(['drift', 'invalid-policy', 'invalid-bindings', 'schema-changed', 'permission-denied'])

/**
 * A create's refusals that are about the form, for a file's lines (0183):
 * the same, but `permission-denied`. On a create that is as often row
 * security refusing the row the line's own values would store -- a
 * PostgreSQL policy's WITH CHECK, a SQL Server block predicate -- as a
 * connection that may not insert, whose revoked grant the request's one
 * description finds as drift before any line; so a first line refused so
 * is that line's, and the lines after it are sent, as each alone would be.
 */
const ABOUT_THE_FORM_OF_A_CREATE: ReadonlySet<string> = new Set([...ABOUT_THE_FORM].filter((code) => code !== 'permission-denied'))

/** The refusals of a request's first item that are the request's answer, once, by what the request does. */
export function aboutTheForm(operation: EachOperation): ReadonlySet<string> {
  return operation === 'create-lines' ? ABOUT_THE_FORM_OF_A_CREATE : ABOUT_THE_FORM
}

/** How each request's write is said where it threw -- the item's answer, in the server's own words and never the error's, and the log's sentence -- and where it passed its deadline. */
const SAID: Readonly<Record<EachOperation, { thrown: { status: number; body: RuntimeRefusal }; threw: string; passed: string }>> = {
  'delete-chosen': {
    thrown: {
      status: 500,
      body: { code: 'internal', message: "This record's delete failed in the server, and it may have been deleted; the operator's log says why." },
    },
    threw: 'a delete of a chosen record failed in the server; the records after it were not sent',
    passed: 'a request over chosen records passed its deadline; the records after it were not sent',
  },
  'update-chosen': {
    thrown: {
      status: 500,
      body: { code: 'internal', message: "This record's change failed in the server, and it may have been changed; the operator's log says why." },
    },
    threw: 'a change of a chosen record failed in the server; the records after it were not sent',
    passed: 'a request over chosen records passed its deadline; the records after it were not sent',
  },
  'create-lines': {
    thrown: {
      status: 500,
      body: { code: 'internal', message: "This line's create failed in the server, and it may have been created; the operator's log says why." },
    },
    threw: "a create of a file's line failed in the server; the lines after it were not sent",
    passed: "a request creating a file's lines passed its deadline; the lines after it were not sent",
  },
}

/** The stable code of an answer's body, where it has one. */
export function codeOf(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null) return undefined
  const code = (body as { code?: unknown }).code
  return typeof code === 'string' ? code : undefined
}

/**
 * Each item's write alone (`one`), in the order given, under the deadline
 * (`until`), the stop rule and the first item's rule above, a throw its
 * item's 500: every item's outcome, in the same order -- or, where the
 * first was refused for what the form or its connection is, that refusal,
 * which is the request's answer.
 */
export async function eachAlone<T>(
  steps: EachSteps,
  request: FastifyRequest<{ Params: { id: string } }>,
  operation: EachOperation,
  items: readonly T[],
  until: number,
  one: (item: T) => Promise<WriteAnswer>,
): Promise<{ ok: true; outcomes: Array<ChosenOutcome<unknown>> } | { ok: false; answer: WriteAnswer }> {
  const outcomes: Array<ChosenOutcome<unknown>> = []
  let stopped: 'deadline' | 'doubt' | null = null
  for (const [index, item] of items.entries()) {
    if (stopped === null && Date.now() >= until) stopped = 'deadline'
    if (stopped !== null) {
      outcomes.push({ sent: false })
      continue
    }
    let answer: WriteAnswer
    try {
      answer = await one(item)
    } catch (error) {
      // Whatever it had sent, nobody here can say, so nothing more is; the
      // items before it keep their outcomes, in the answer and the trail.
      request.log.error({ form: request.params.id, err: faultForLog(error) }, SAID[operation].threw)
      outcomes.push({ sent: true, ...SAID[operation].thrown })
      stopped = 'doubt'
      continue
    }
    const code = codeOf(answer.body)
    if (index === 0 && code !== undefined && aboutTheForm(operation).has(code)) return { ok: false, answer }
    steps.noted(request, answer)
    outcomes.push({ sent: true, status: answer.status, body: answer.body })
    if (code !== undefined && STOPS.has(code)) stopped = 'doubt'
  }
  if (stopped === 'deadline') {
    const unsent = outcomes.filter((outcome) => !outcome.sent).length
    request.log.warn({ form: request.params.id, sent: outcomes.length - unsent, unsent, deadlineMs: steps.bulkDeadlineMs }, SAID[operation].passed)
  }
  return { ok: true, outcomes }
}
