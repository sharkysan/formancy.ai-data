import { COUNTED_TO, planCount, recordCount, sentence, sentenceOf, validateCountQuery } from '@formancy/data-core'
import type { RecordCount, RuntimeRefusal } from '@formancy/data-core'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { lookupDeadline } from '../lookup-deadline.js'
import { abandonment, LEFT_REFUSAL } from './abandoned.js'
import type { Abandonment } from './abandoned.js'
import { planRefusal } from './runtime-errors.js'
import type { ListRouteSteps } from './runtime-lists.js'

/** What the count route borrows from the runtime plane: a list's steps, and how long a lookup's statement may run (0061), which is how long a count's may. */
export interface CountRouteSteps extends ListRouteSteps {
  lookupDeadlineMs: number
}

/**
 * `POST /v1/forms/:id/records/count` (0236): how many records a list would
 * page through for the same search, parent and filter, exact up to
 * `COUNT_BOUND` and `more` past it.
 *
 * Every step is the list's, in its order: the body checked first, then the
 * planner asked -- a count is a list, under the read filter and every
 * through, so it says nothing of a row this person could not page to --
 * then one statement, whose description of the table decides afterwards
 * whether its number may be said (0041). The audit names the operation
 * `count`, as the log does, and no record, and never the search, the
 * parent, the filter or the number.
 *
 * Unlike a list it has a deadline, the lookups': a filter that few rows
 * match has every row of the person's read before the count can say so, and
 * a page is whole without its count, where a person with no page has
 * nothing. Past it the count is refused `count-timeout`, since the same one
 * would take as long again. One whose client left is stopped as a page is
 * (0198).
 */
export function registerCountRoute(app: FastifyInstance, steps: CountRouteSteps): void {
  app.post<{ Params: { id: string } }>('/v1/forms/:id/records/count', async (request, reply) => {
    const abandoned = abandonment(request, reply)
    try {
      return await counted(steps, request, reply, abandoned)
    } finally {
      abandoned.settle()
    }
  })
}

/** The count, or its refusal, for a client `abandoned` says is still there. */
async function counted(
  steps: CountRouteSteps,
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
  abandoned: Abandonment,
): Promise<RecordCount | FastifyReply> {
  const query = validateCountQuery(request.body === undefined ? {} : request.body)
  if (!query.ok) return reply.code(400).send({ code: query.code, ...sentenceOf(query) })
  const bundle = await steps.published(request.params.id, reply)
  if (bundle === undefined) return reply
  const plan = planCount(bundle.snapshot, bundle.bindings, bundle.policy, steps.context(request), query.query)
  if (!plan.ok) return steps.answered(reply, planRefusal(plan))
  const open = await steps.connection(bundle, reply)
  if (open === undefined) return reply
  // From the moment the adapter is asked, as a lookup's is (0061).
  const deadline = lookupDeadline(steps.lookupDeadlineMs, abandoned.signal)
  const { signal } = deadline
  try {
    const outcome = await open.records.count(plan.request, COUNTED_TO, signal)
    if (!outcome.ok) return await steps.answered(reply, await steps.unread(request, bundle, open, outcome, 'count'))
    const drifted = steps.undecided(request, bundle, outcome.described, 'count')
    if (drifted !== undefined) return await steps.answered(reply, drifted)
    return recordCount(outcome.count)
  } catch (error) {
    if (signal.aborted && error === signal.reason) return stopped(steps, request, reply, signal.reason === abandoned.signal.reason)
    throw error
  } finally {
    deadline.clear()
  }
}

/** A count the adapter stopped at the signal: its client left, or its deadline passed. */
function stopped(steps: CountRouteSteps, request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply, left: boolean): FastifyReply {
  const form = request.params.id
  if (left) {
    request.log.info({ form }, 'a count of records was abandoned by its client; the database was told to stop it')
    return reply.code(499).send(LEFT_REFUSAL satisfies RuntimeRefusal)
  }
  const ms = steps.lookupDeadlineMs
  request.log.warn({ form, deadlineMs: ms }, 'a count of records passed its deadline; the database was told to stop it')
  return reply.code(503).send({
    code: 'count-timeout',
    ...sentence('The count took longer than this server allows ({ms} ms), and the database was told to stop it. The same count will take as long again.', {
      ms,
    }),
  } satisfies RuntimeRefusal)
}
