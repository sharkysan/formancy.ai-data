import { cursorRefusal, planList, recordPage, validateListQuery } from '@formancy/data-core'
import type { DescribedTable, PolicyContext, RecordFailure, RecordList } from '@formancy/data-core'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { PublishedBundle } from '../bundle.js'
import type { OpenConnection } from '../connections.js'
import { abandonment, LEFT_REFUSAL, unlessLeft } from './abandoned.js'
import type { Abandonment } from './abandoned.js'
import { planRefusal } from './runtime-errors.js'
import type { WriteAnswer } from './write-once.js'

/** What the list route, and the count's beside it (0236), borrow from the runtime plane, so they decide each step as the read route does. */
export interface ListRouteSteps {
  /** The published bundle, or a reply already sent. */
  published(id: string, reply: FastifyReply): Promise<PublishedBundle | undefined>
  /** The form's connection, or a reply already sent. */
  connection(bundle: PublishedBundle, reply: FastifyReply): Promise<OpenConnection | undefined>
  context(request: FastifyRequest): PolicyContext
  /** A read the database refused, as the read route answers it: a table that moved is decided as drift, over a description asked once more -- for a page, as a list. */
  unread(
    request: FastifyRequest<{ Params: { id: string } }>,
    bundle: PublishedBundle,
    open: OpenConnection,
    failure: RecordFailure,
    operation: 'list' | 'count',
  ): Promise<WriteAnswer>
  /** A read decided over the description its own statement carried, as the read route decides one -- for a page, as a list: a refusal when drift stops reading the form, or the table no longer holds its key to a total order. */
  undecided(
    request: FastifyRequest<{ Params: { id: string } }>,
    bundle: PublishedBundle,
    described: DescribedTable,
    operation: 'list' | 'count',
  ): WriteAnswer | undefined
  /** A refusal, sent, with what the audit names. */
  answered(reply: FastifyReply, answer: WriteAnswer): Promise<FastifyReply>
}

/**
 * `POST /v1/forms/:id/records/list` (0044): one page of the records this
 * person may read, each exactly what `records/read` returns for its token,
 * in a total order, with whether more follow and no total.
 *
 * A POST, so the search and a filter's values never appear in a URL a proxy
 * logs. The body is checked first, as the read route checks its token; then
 * the planner asks the policy -- a list is a read, under the read filter and
 * every through, with no grant of its own -- and plans the person's filter,
 * each condition on a field `GET` offers it on or refused `not-filterable`
 * (0104), before any statement. The filter narrows; the read filter and the
 * throughs still decide which rows exist. The page and the table
 * it was read from come from one statement, and the page is decided over
 * that description after it ran, as a read is (0041), and also refused
 * when the table no longer holds the key to a total order: refused, its
 * rows are discarded and never reach the body, and the log says `list`, as
 * the audit does. A page asked for after a cursor (0108) is then refused
 * `cursor-gone` when its statement found that row gone; otherwise the page
 * gives the cursor its next page is asked for after. The audit names the operation `list` and no record, never
 * the search, the sort, the parent or the filter (0023).
 *
 * A page whose client leaves before its answer -- a grid that moved on
 * aborts the request -- is stopped in the database (0198), and answered 499
 * `abandoned` for the trail alone. This server gives it no deadline: a
 * refusal in place of a slow page would leave a person with no page.
 *
 * An adapter that answered `unknown-outcome` for a list -- which writes
 * nothing -- is a bug, and is answered 500, as for a read (0031).
 */
export function registerListRoute(app: FastifyInstance, steps: ListRouteSteps): void {
  app.post<{ Params: { id: string } }>('/v1/forms/:id/records/list', async (request, reply) => {
    const abandoned = abandonment(request, reply)
    try {
      return await listed(steps, request, reply, abandoned)
    } finally {
      abandoned.settle()
    }
  })
}

/** The page, or its refusal, for a client `abandoned` says is still there. */
async function listed(
  steps: ListRouteSteps,
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply,
  abandoned: Abandonment,
): Promise<RecordList | FastifyReply> {
  const query = validateListQuery(request.body === undefined ? {} : request.body)
  if (!query.ok) return reply.code(400).send({ code: query.code, message: query.message })
  const bundle = await steps.published(request.params.id, reply)
  if (bundle === undefined) return reply
  const plan = planList(bundle.snapshot, bundle.bindings, bundle.policy, steps.context(request), query.query)
  if (!plan.ok) return steps.answered(reply, planRefusal(plan.code, plan.message))
  const open = await steps.connection(bundle, reply)
  if (open === undefined) return reply
  const outcome = await unlessLeft(abandoned, (signal) => open.records.list(plan.request, signal))
  if (outcome === undefined) {
    request.log.info({ form: request.params.id }, 'a page of records was abandoned by its client; the database was told to stop it')
    return steps.answered(reply, { status: 499, body: LEFT_REFUSAL })
  }
  if (!outcome.ok) return steps.answered(reply, await steps.unread(request, bundle, open, outcome, 'list'))
  const drifted = steps.undecided(request, bundle, outcome.described, 'list')
  if (drifted !== undefined) return steps.answered(reply, drifted)
  const gone = cursorRefusal(outcome)
  if (gone !== undefined) return steps.answered(reply, planRefusal(gone.code, gone.message))
  return recordPage(bundle.bindings, plan, outcome.rows)
}
