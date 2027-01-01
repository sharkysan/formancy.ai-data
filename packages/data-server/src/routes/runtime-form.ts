import {
  authorizeOperation,
  copiedFields,
  deleteEffects,
  driftRefusal,
  grantedOperations,
  lookupOpens,
  NOTHING_LEFT,
  offeredFor,
  READ_REFUSED,
  readableFields,
  runtimeOperations,
  sentenceOf,
  startingDefaults,
  stateMoves,
  togetherOf,
  versionFields,
  writableFields,
} from '@formancy/data-core'
import type { DescribedTable, DriftChange, ListColumns, ListView, PolicyContext, PublishedForm, RelatedField } from '@formancy/data-core'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { PublishedBundle } from '../bundle.js'
import type { ConfigurationStore } from '../config-store.js'
import type { OpenConnection } from '../connections.js'
import { queriedLanguage, spoken } from './asked-language.js'
import { formActions } from './runtime-actions.js'
import { bulkServed } from './runtime-bulk.js'
import { planRefusal } from './runtime-errors.js'
import { createOffered } from './runtime-menu.js'
import type { ServedForm } from './runtime-menu.js'
import { ownViewsOf } from './runtime-own-views.js'
import type { WriteAnswer } from './write-once.js'

/** What the form route borrows from the runtime plane. */
export interface FormRouteSteps {
  /** The store this person's own views are read from (0126). */
  store: ConfigurationStore
  /** The published bundle, or a reply already sent. */
  published(id: string, reply: FastifyReply): Promise<PublishedBundle | undefined>
  /** The form's connection, or a reply already sent. */
  connection(bundle: PublishedBundle, reply: FastifyReply): Promise<OpenConnection | undefined>
  context(request: FastifyRequest): PolicyContext
  /** Every published form as served, with this person's menu entry in `language`, or `null` when the store cannot list them (`servedForms`). */
  served(request: FastifyRequest, language: string | undefined): Promise<ServedForm[] | null>
  /** The root as the catalog describes it now, or the answer when it cannot be described. */
  describedRoot(bundle: PublishedBundle, open: OpenConnection): Promise<{ ok: true; described: DescribedTable } | { ok: false; answer: WriteAnswer }>
  /** A drift refusal of the database as it is now, said in the log with what blocks and never a value, and answered with the planner's sentence (0041). */
  driftAnswer(request: FastifyRequest<{ Params: { id: string } }>, operation: 'form', changes: readonly DriftChange[] | undefined, message: string): WriteAnswer
  /** What this person's list of `bundle` offers them, `own` fitted, and the fields through its lookups it offers them (0139) -- or the refusal a list would be answered with. */
  columns(
    bundle: PublishedBundle,
    context: PolicyContext,
    own: readonly ListView[],
  ): { ok: true; columns: ListColumns; related: RelatedField[] } | { ok: false; answer: WriteAnswer }
  /** A refusal, sent, with what the audit names. */
  answered(reply: FastifyReply, answer: WriteAnswer): Promise<FastifyReply>
}

/**
 * `GET /v1/forms/:id`: the form, what this person may do with it now, and
 * which fields they may see. The policy first, before any statement; then
 * the root is described, and only what the database as it is now still
 * allows is offered (0041): a form whose records it can no longer show
 * faithfully is refused, and so is one that leaves this person nothing.
 * Opening a form therefore asks the database, and one that cannot be
 * reached is 503. The form is served with the defaults this person's
 * create would take, and no other (0149), and with the lookup its rows are
 * saved with their record through, if any (0155).
 *
 * With `?language=de-CH`, every word of the form -- its title, labels, help
 * text, options and sections, its views' names, its states' labels, its
 * actions' words, and the titles of the forms its lookups open in -- is in
 * that language where the form has it, each as published otherwise; one
 * that is no language tag is a 400 (0242). Read once, of the bundle as the
 * store held it: what is offered and allowed is the same in every language.
 */
export function registerFormRoute(app: FastifyInstance, steps: FormRouteSteps): void {
  app.get<{ Params: { id: string } }>('/v1/forms/:id', async (request, reply) => {
    const asked = queriedLanguage(request)
    if (!asked.ok) return reply.code(400).send({ code: asked.code, ...sentenceOf(asked) })
    const published = await steps.published(request.params.id, reply)
    if (published === undefined) return reply
    const bundle = spoken(published, asked.language)
    const actor = steps.context(request)
    // Every bundle as the menu reads them: for the create a together child narrows, and for the forms each lookup's record opens in (0140, 0155).
    const served = await steps.served(request, asked.language)
    // What the policy grants of what the form offers, as the menu says it (0045), create as the menu narrows it (0155); then what the database allows now.
    const granted = grantedOperations(bundle.bindings, bundle.policy, actor, bundle.snapshot)
    const allowed = createOffered(request.params.id, bundle, served) ? granted : granted.filter((operation) => operation !== 'create')
    if (allowed.length === 0) return reply.code(403).send({ code: 'operation-denied', message: 'This form is not available to you.' })
    const open = await steps.connection(bundle, reply)
    if (open === undefined) return reply
    const root = await steps.describedRoot(bundle, open)
    if (!root.ok) return steps.answered(reply, root.answer)
    const decided = runtimeOperations(bundle.snapshot, bundle.bindings, bundle.policy, root.described)
    if (!decided.ok) return steps.answered(reply, planRefusal(decided))
    const { verdict } = decided
    if (!verdict.readable) return steps.answered(reply, steps.driftAnswer(request, 'form', decided.drift, READ_REFUSED))
    const operations = allowed.filter((operation) => operation === 'read' || verdict.writable[operation])
    if (operations.length === 0) return steps.answered(reply, steps.driftAnswer(request, 'form', decided.drift, NOTHING_LEFT))
    const readable = readableFields(bundle.policy, actor, bundle.bindings)
    // What `planList` will accept, from the function it asks, and what a page
    // over this description would be decided as, so the page never offers a
    // grid it would be refused (0044).
    const listed = steps.columns(bundle, actor, (await ownViewsOf(steps.store, actor, request.params.id)).views)
    const list = listed.ok && driftRefusal(bundle.snapshot, bundle.bindings, bundle.policy, root.described, 'list') === undefined ? listed.columns : null
    // What a delete also does, for a page to word its confirmation by: only where one is offered (0050).
    const deleting = operations.includes('delete') ? deleteEffects(bundle.snapshot, bundle.bindings.root, bundle.policy) : null
    // What a copy of a record carries into a new one: only where a create is offered (0107).
    const copied = operations.includes('create') ? copiedFields(bundle.snapshot, bundle.bindings, bundle.policy, actor) : null
    // Where a version may be changed from a date: it ends one and creates the next (0113).
    const versions = operations.includes('create') && operations.includes('update') ? versionFields(bundle.bindings) : null
    // The lookup this form's rows are saved with their record through (0155); a malformed one, which the bundle check refuses, says none.
    const saved = togetherOf(bundle.bindings)
    const together = saved === null || saved === 'malformed' ? null : { field: saved.binding.field, min: saved.min, max: saved.max }
    // A together child's rows are created in a save of their record alone, which this person may make where the policy grants
    // the create and the database still allows it: what that create takes is what a page draws a new row with (0155).
    const createsInSave =
      together !== null &&
      verdict.writable.create &&
      offeredFor(bundle.bindings, 'create', { save: together.field }) &&
      authorizeOperation(bundle.policy, actor, 'create').ok
    // What each write offered accepts from this person, by the check that refuses the rest (0117).
    const writable = {
      create: operations.includes('create') || createsInSave ? writableFields(bundle.policy, actor, bundle.bindings, 'create') : null,
      update: operations.includes('update') ? writableFields(bundle.policy, actor, bundle.bindings, 'update') : null,
    }
    // The moves this person may make of the state field, where they may write at all (0127), with their states' labels (0129).
    const labels = bundle.format === 2 ? (bundle.presentation.states ?? []) : []
    const moves = writable.create !== null || writable.update !== null ? stateMoves(bundle.policy, actor, bundle.bindings, labels) : null
    // The forms each lookup's record opens in, from every bundle as the menu reads them; none when the store cannot list them (0140).
    const opens =
      served === null
        ? []
        : lookupOpens(
            {
              id: request.params.id,
              title: bundle.form.title,
              connection: bundle.connection,
              snapshot: bundle.snapshot,
              bindings: bundle.bindings,
              policy: bundle.policy,
            },
            actor,
            served.map((entry) => entry.form),
          )
    return {
      // The defaults this person's create would take, and no other (0149): a page draws and submits what it is served.
      form: startingDefaults(bundle.form, writable.create, moves),
      operations,
      readable: readable.ok ? readable.fields : [],
      list,
      deleting,
      copied,
      versions,
      writable,
      moves,
      opens,
      together,
      // The actions this person may run, as the root as described now leaves them runnable (0161).
      actions: formActions(bundle, actor, verdict),
      // What this person may do to a page's chosen records together, where the database still allows the write (0173, 0175).
      bulk: bulkServed(bundle, actor, operations),
    } satisfies PublishedForm
  })
}
