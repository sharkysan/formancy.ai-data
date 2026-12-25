import {
  authorizeOperation,
  checkSubmittedFields,
  intendedRecord,
  planCreate,
  planRead,
  planUpdate,
  rejectedSelection,
  toFormAnswers,
} from '@formancy/data-core'
import type { DescribedTable, FormRecord, MembershipCheck, PlanRefusal, PolicyContext, RecordFailure } from '@formancy/data-core'
import { canonicalize } from '@formancy/spec'
import type { FastifyBaseLogger, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { PublishedBundle } from '../bundle.js'
import type { OpenConnection } from '../connections.js'
import { lookupDeadline } from '../lookup-deadline.js'
import { NOT_FOUND, planRefusal, recordFailure } from './runtime-errors.js'
import { requiredOf } from './runtime-menu.js'
import type { ServedForm } from './runtime-menu.js'
import { INVALID_WRITE_ID, writeId } from './write-once.js'
import type { WriteAnswer } from './write-once.js'

/** A plain create of a record a together child requires rows of (0155): it is created with them, in one save. Names no child, which the person may not read. */
export const CREATED_WITH_ROWS = 'A record of this form is created with the rows saved with it, in one save.'

/** The store could not list the forms a plain create must be checked against (0155), so nothing was sent. */
export const FORMS_UNREAD: WriteAnswer = {
  status: 503,
  body: { code: 'unavailable', message: 'The forms this one is saved with cannot be read now. Nothing was saved.' },
}

/** What the create and update routes borrow from the runtime plane, so they decide each step as the read route and the delete route do. */
export interface WriteRouteSteps {
  /** The published bundle, or a reply already sent. */
  published(id: string, reply: FastifyReply): Promise<PublishedBundle | undefined>
  /** The form's connection, or a reply already sent. */
  connection(bundle: PublishedBundle, reply: FastifyReply): Promise<OpenConnection | undefined>
  context(request: FastifyRequest): PolicyContext
  /** Runs `perform` once per sending of a write id, and answers a later sending with its answer (0031). */
  sendOnce(
    request: FastifyRequest<{ Params: { id: string } }>,
    operation: 'create' | 'update',
    id: string | undefined,
    perform: () => Promise<WriteAnswer>,
  ): Promise<WriteAnswer & { repeated?: boolean }>
  /** A write sent whose answer was lost: said in the log, answered 502 with what was addressed, never sent again. */
  lost(
    request: FastifyRequest<{ Params: { id: string } }>,
    operation: 'create' | 'update',
    record: string | null,
    version: string | null,
    failure: string,
  ): WriteAnswer
  /** A planner's refusal as the answer, its drift said in the log first. */
  refusal(request: FastifyRequest<{ Params: { id: string } }>, operation: 'create' | 'update', plan: PlanRefusal): WriteAnswer
  /** The root as the catalog describes it now, or the answer when it cannot be described. */
  describedRoot(bundle: PublishedBundle, open: OpenConnection): Promise<{ ok: true; described: DescribedTable } | { ok: false; answer: WriteAnswer }>
  /** A write's answer, sent, with what the audit names: its record, and whether it was a repeat. */
  answered(reply: FastifyReply, answer: WriteAnswer & { repeated?: boolean }): Promise<FastifyReply>
  /** How long each membership check may run before the server stops it (0061). */
  lookupDeadlineMs: number
  /** Every published form as served, with this person's menu entry, or `null` when the store cannot list them (`servedForms`). */
  served(request: FastifyRequest): Promise<ServedForm[] | null>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * The answers a renderer submits, minus the fields it echoed back that this
 * actor may not write.
 *
 * A formancy renderer submits every field, disabled ones included, and the
 * policy calls a submitted field the actor may not write over-posting (0011).
 * Whether the actor may write a field is the policy's decision, so it is asked
 * — one key at a time, through `checkSubmittedFields` — rather than restated
 * here: a defaulted column the generator left writable can still be one the
 * policy grants nobody. The echo is removed on create when it is empty, and on
 * update when it equals what the record holds. Anything else in such a field
 * still reaches the planner and is refused: a changed value there is
 * tampering, and is not saved (0022). Unless the record has moved on since
 * the version the person sent (`behind`): then the echo is what they read
 * before another write moved the field -- a computed total, a stamp a trigger
 * sets -- so it is removed too, and the guarded statement answers the save as
 * the stale one it is (0098). An unedited instant or time the actor may write
 * is the planner's to remove, against the same read (0040).
 */
export function withoutEchoes(
  bundle: Pick<PublishedBundle, 'bindings' | 'policy'>,
  actor: PolicyContext,
  operation: 'create' | 'update',
  answers: unknown,
  current?: Readonly<Record<string, unknown>>,
  behind = false,
): unknown {
  if (!isRecord(answers)) return answers
  const kept: Record<string, unknown> = { ...answers }
  for (const binding of bundle.bindings.fields) {
    if (!Object.hasOwn(kept, binding.field)) continue
    if (checkSubmittedFields(bundle.policy, actor, bundle.bindings, operation, [binding.field]).ok) continue
    const value = kept[binding.field]
    const echo =
      behind ||
      (current === undefined
        ? value === null || value === undefined || value === ''
        : Object.hasOwn(current, binding.field) && canonicalize(value ?? null) === canonicalize(current[binding.field] ?? null))
    if (echo) delete kept[binding.field]
  }
  return kept
}

/** A selection no lookup could vouch for, as every failed check is answered: nothing saved (formancy.ai 0077). */
export const UNCHECKED: WriteAnswer = { status: 503, body: { code: 'unavailable', message: 'A selection could not be checked. Nothing was saved.' } }

/** Selections that are not among their options, each its field's error, in the order checked. */
export function notAnOption(fields: readonly string[]): WriteAnswer {
  return { status: 422, body: { code: 'invalid-values', message: 'A selection is not one of the options.', fieldErrors: fields.map(rejectedSelection) } }
}

/**
 * The tokens of one check the lookup rejects -- or undefined, said in the
 * log, where it could not vouch for them: it failed, or passed its
 * deadline. Fails closed, as formancy's own membership port does
 * (formancy.ai 0077). A check of a page of a file's lines (0183) asks the
 * tokens of every line at once, which a check of one write never does.
 *
 * Each check has a lookup deadline of its own, counted from when the
 * adapter is asked for it, and nothing else (0061): a write goes on after
 * its client leaves (0031), so no abandonment stops it.
 */
export async function rejectedOf(
  open: OpenConnection,
  check: Pick<MembershipCheck, 'field' | 'config' | 'filters'> & { tokens: readonly string[] },
  log: FastifyBaseLogger,
  lookupDeadlineMs: number,
): Promise<string[] | undefined> {
  const deadline = lookupDeadline(lookupDeadlineMs)
  try {
    return await open.lookups.rejects(check.config, check.tokens, check.filters, deadline.signal)
  } catch (error) {
    if (deadline.signal.aborted && error === deadline.signal.reason)
      log.warn(
        { field: check.field, deadlineMs: lookupDeadlineMs },
        'a lookup could not vouch for a selection: it passed its deadline, and the database was told to stop it',
      )
    else log.warn({ field: check.field, error: (error as Error).message }, 'a lookup could not vouch for a selection')
    return undefined
  } finally {
    deadline.clear()
  }
}

/**
 * Runs every membership check: undefined when every selection is a member,
 * otherwise the refusal to answer. Answered rather than sent, so an
 * update's checks run inside the sending they belong to (0031). A check
 * past its deadline keeps the answer every failed check has, nothing
 * saved, and the log says the deadline passed.
 */
export async function memberships(
  open: OpenConnection,
  checks: readonly MembershipCheck[],
  log: FastifyBaseLogger,
  lookupDeadlineMs: number,
): Promise<WriteAnswer | undefined> {
  const rejected: string[] = []
  for (const check of checks) {
    const tokens = await rejectedOf(open, check, log, lookupDeadlineMs)
    if (tokens === undefined) return UNCHECKED
    if (tokens.length > 0) rejected.push(check.field)
  }
  return rejected.length === 0 ? undefined : notAnOption(rejected)
}

/**
 * A create of a record a together child requires rows of (0155) -- found
 * among every served form, whoever asks, since a bound applies to
 * everyone -- refused: it is created with its rows, in one save; and a
 * store that cannot list the forms refuses too, since nothing can tell.
 * Undefined where neither holds. Asked before any statement, once for a
 * create and once for a page of a file's lines (0183).
 */
export async function createdWithRows(
  steps: Pick<WriteRouteSteps, 'served'>,
  request: FastifyRequest,
  bundle: PublishedBundle,
): Promise<WriteAnswer | undefined> {
  const required = requiredOf(bundle, await steps.served(request))
  if (required === null) return FORMS_UNREAD
  return required.length > 0 ? planRefusal('operation-unavailable', CREATED_WITH_ROWS) : undefined
}

/** A create's answers planned over the description it is decided over, its echoes removed first (0022): a create's, and each line's of a file (0183). */
export function plannedCreate(bundle: PublishedBundle, actor: PolicyContext, answers: unknown, described: DescribedTable): ReturnType<typeof planCreate> {
  return planCreate(bundle.snapshot, bundle.bindings, bundle.policy, actor, withoutEchoes(bundle, actor, 'create', answers), described)
}

/** A create's plan refused, as the create route answers it: every field's error at once, 422, or the planner's refusal, its drift said in the log first. */
export function createRefused(
  steps: Pick<WriteRouteSteps, 'refusal'>,
  request: FastifyRequest<{ Params: { id: string } }>,
  plan: Exclude<ReturnType<typeof planCreate>, { ok: true }>,
): WriteAnswer {
  if (plan.code === 'invalid-values') return { status: 422, body: { code: plan.code, message: plan.message, fieldErrors: plan.fieldErrors } }
  return steps.refusal(request, 'create', plan)
}

/** What one create asks of the runtime plane: who is asking, how a lost answer and a planner's refusal are said, and the lookups' deadline. */
export type CreateSteps = Pick<WriteRouteSteps, 'context' | 'lost' | 'refusal' | 'lookupDeadlineMs'>

/**
 * One create, from its plan over `described` to the insert, answered
 * rather than sent: the create route runs it once per sending, so a write
 * id that arrives again is answered with this answer and asks the
 * database nothing (0031). Each line of a page of a file (0183,
 * `runtime-lines.ts`) is this, called once for it, so one line of such a
 * request is a single create and the two cannot answer it apart. The
 * mirror of `updateOne`.
 *
 * The policy is asked first, before any statement (0041). The insert
 * carries the definition of the description it was decided over, which
 * the caller read -- for a page of lines once, for all of them -- and the
 * database refuses it `schema-changed` if the table changed since. `planned`
 * hears whether the create, as planned, moves the policy's state field
 * (0112), before any check or statement, which the create route's trail
 * names. Every selection is checked before the insert is sent -- but one
 * in `vouched` (`vouchedAs`), which the request it belongs to has checked
 * already, under the same filter.
 */
export async function createOne(
  steps: CreateSteps,
  request: FastifyRequest<{ Params: { id: string } }>,
  bundle: PublishedBundle,
  open: OpenConnection,
  answers: unknown,
  { described, vouched = new Set(), planned }: { described: DescribedTable; vouched?: ReadonlySet<string>; planned?: (moved: boolean | null) => void },
): Promise<WriteAnswer> {
  const actor = steps.context(request)
  const authorized = authorizeOperation(bundle.policy, actor, 'create')
  if (!authorized.ok) return planRefusal(authorized.code, authorized.message)
  const plan = plannedCreate(bundle, actor, answers, described)
  if (!plan.ok) return createRefused(steps, request, plan)
  planned?.(plan.moved)
  const unchecked = plan.memberships.filter((check) => !vouched.has(vouchedAs(check)))
  const refused = await memberships(open, unchecked, request.log, steps.lookupDeadlineMs)
  if (refused !== undefined) return refused
  const outcome = await open.records.insert(plan.request)
  if (!outcome.ok && outcome.code === 'unknown-outcome') return steps.lost(request, 'create', intendedRecord(plan.request), null, outcome.message)
  if (!outcome.ok) return recordFailure(bundle.bindings, outcome)
  const done = toFormAnswers(bundle.bindings, plan.fields, outcome)
  return { status: 201, body: done, record: done.record ?? undefined }
}

/**
 * The create route's write, answered rather than sent: the policy before
 * any statement, so an actor it refuses reaches none (0041); then a record
 * a together child requires rows of (`createdWithRows`); then the root is
 * described, the one statement before the planner -- a create the
 * description stops is refused there, with no membership check and no
 * insert sent -- and `createOne` plans and sends it over that description.
 */
async function created(
  steps: WriteRouteSteps,
  request: FastifyRequest<{ Params: { id: string } }>,
  bundle: PublishedBundle,
  open: OpenConnection,
  answers: Record<string, unknown>,
): Promise<WriteAnswer> {
  const authorized = authorizeOperation(bundle.policy, steps.context(request), 'create')
  if (!authorized.ok) return planRefusal(authorized.code, authorized.message)
  const rows = await createdWithRows(steps, request, bundle)
  if (rows !== undefined) return rows
  const root = await steps.describedRoot(bundle, open)
  if (!root.ok) return root.answer
  const planned = (moved: boolean | null): void => {
    if (request.auditTrail !== undefined) request.auditTrail.moved = moved
  }
  return createOne(steps, request, bundle, open, answers, { described: root.described, planned })
}

/** What one update asks of the runtime plane: who is asking, how a lost answer and a planner's refusal are said, the root's description, and the lookups' deadline. */
export type UpdateSteps = Pick<WriteRouteSteps, 'context' | 'lost' | 'refusal' | 'describedRoot' | 'lookupDeadlineMs'>

/** A membership check as one of a request's, by what it asks: its field, its tokens and the filter they are checked under. */
export function vouchedAs(check: MembershipCheck): string {
  return canonicalize([check.field, check.tokens, check.filters])
}

/**
 * One update, from the read that tells an echo from a change to the write,
 * answered rather than sent: the update route runs it once per sending, so
 * a write id that arrives again is answered with this answer and asks the
 * database nothing, its read included (0031). Each chosen record of a
 * request that changes several (0175, `runtime-bulk.ts`) is this, called
 * once for it, so one record of such a request is a single update and the
 * two cannot answer it apart. `planned` hears whether the update, as
 * planned, moves the policy's state field (0112) -- `null` where the policy
 * names none -- which the update route's trail names, as soon as the plan
 * is made and before any check or statement, so an update that throws
 * after it is named as the move it was sent as; it is not called for one
 * refused before it was planned.
 *
 * The policy is asked first, before any statement (0041). The record as it
 * stands is read next, and the read carries the table's description, which
 * the update is decided over. Against the record 0022 removes an unchanged
 * echo of a field the actor may not write, and the planner one of an
 * instant or a time they may (0040). An actor who may update and not read
 * gets no echo removed, and the planner needs no read for them: the table
 * is described for them in a statement of its own, as it is after a read
 * that failed. When the planner cannot tell an echo from a change because
 * the read failed, whatever the failure, that failure is the answer: sent
 * anyway, a read that failed and a write that did not would store the cut
 * value.
 *
 * Every selection is checked before the update is sent -- but one in
 * `vouched` (`vouchedAs`), which the request it belongs to has checked
 * already, under the same filter, and which a request over chosen records
 * checks once for all of them. A selection that differs from the record as
 * read is a pick, checked under its lookup's condition too (0189); with
 * `allPicked` every one is, as a request over chosen records sets one
 * value on each of them and has checked it so, once.
 */
export async function updateOne(
  steps: UpdateSteps,
  request: FastifyRequest<{ Params: { id: string } }>,
  bundle: PublishedBundle,
  open: OpenConnection,
  change: { record: string; version: string; answers: Record<string, unknown> },
  { vouched = new Set(), planned, allPicked = false }: { vouched?: ReadonlySet<string>; planned?: (moved: boolean | null) => void; allPicked?: boolean } = {},
): Promise<WriteAnswer> {
  const { record, version, answers } = change
  const actor = steps.context(request)
  const authorized = authorizeOperation(bundle.policy, actor, 'update')
  if (!authorized.ok) return planRefusal(authorized.code, authorized.message)
  const read = await readForWrite(steps, bundle, open, actor, record)
  if (!read.ok) return read.answer
  const { current, unread, described } = read
  // The record as read now is at another version than the one the person saved
  // over: the planner answers stale (`readBehind`), and an echo the change moved is not theirs.
  const behind = current !== undefined && current.version !== null && current.version !== version
  const plan = planUpdate(
    bundle.snapshot,
    bundle.bindings,
    bundle.policy,
    actor,
    record,
    version,
    withoutEchoes(bundle, actor, 'update', answers, current?.answers, behind),
    current,
    described,
    { allPicked },
  )
  if (!plan.ok) {
    if (plan.code === 'invalid-values') return { status: 422, body: { code: plan.code, message: plan.message, fieldErrors: plan.fieldErrors } }
    if (plan.code === 'record-not-read' && unread !== undefined) return recordFailure(bundle.bindings, unread)
    return steps.refusal(request, 'update', plan)
  }
  planned?.(plan.moved)
  const unchecked = plan.memberships.filter((check) => !vouched.has(vouchedAs(check)))
  const refused = await memberships(open, unchecked, request.log, steps.lookupDeadlineMs)
  if (refused !== undefined) return refused
  const outcome = await open.records.update(plan.request)
  if (!outcome.ok && outcome.code === 'unknown-outcome') return steps.lost(request, 'update', record, version, outcome.message)
  if (!outcome.ok) return recordFailure(bundle.bindings, outcome)
  return { status: 200, body: toFormAnswers(bundle.bindings, plan.fields, outcome) }
}

/**
 * The record a write decides over, as this actor reads it, and the root's
 * description that read carried -- or, for an actor who may not read, or
 * after a read that failed, the root described in a statement of its own.
 * `unread` is the read's failure, which the caller answers where only the
 * read could tell an echo from a change (0040). An update's, and a change
 * from a date's (0113).
 */
export async function readForWrite(
  steps: Pick<WriteRouteSteps, 'describedRoot'>,
  bundle: PublishedBundle,
  open: OpenConnection,
  actor: PolicyContext,
  record: string,
): Promise<{ ok: true; current: FormRecord | undefined; unread: RecordFailure | undefined; described: DescribedTable } | { ok: false; answer: WriteAnswer }> {
  let current: FormRecord | undefined
  let unread: RecordFailure | undefined
  let described: DescribedTable | undefined
  const reading = planRead(bundle.snapshot, bundle.bindings, bundle.policy, actor, record)
  if (reading.ok) {
    const stored = await open.records.read(reading.request)
    if (!stored.ok) unread = stored
    else {
      described = stored.described
      if (stored.record === null) unread = NOT_FOUND
      else current = toFormAnswers(bundle.bindings, reading.fields, { ok: true, ...stored.record })
    }
  }
  if (described === undefined) {
    const root = await steps.describedRoot(bundle, open)
    if (!root.ok) return { ok: false, answer: root.answer }
    described = root.described
  }
  return { ok: true, current, unread, described }
}

/**
 * `POST /v1/forms/:id/records/create` and `POST /v1/forms/:id/records/update`:
 * a record's answers written under the form's policy, each once per sending
 * of its write id (0031). The body is checked first, and an update's audit
 * trail names its record; then the write id, the published form and its
 * connection, and the write itself, `created` or `updated`.
 */
export function registerWriteRoutes(app: FastifyInstance, steps: WriteRouteSteps): void {
  app.post<{ Params: { id: string } }>('/v1/forms/:id/records/create', async (request, reply) => {
    const body = request.body
    if (!isRecord(body) || !isRecord(body['answers'])) return reply.code(400).send({ code: 'invalid-request', message: 'Expected { answers }.' })
    const id = writeId(request)
    if (id === null) return steps.answered(reply, INVALID_WRITE_ID)
    const bundle = await steps.published(request.params.id, reply)
    if (bundle === undefined) return reply
    const open = await steps.connection(bundle, reply)
    if (open === undefined) return reply
    const answers = body['answers']
    return steps.answered(reply, await steps.sendOnce(request, 'create', id, () => created(steps, request, bundle, open, answers)))
  })

  app.post<{ Params: { id: string } }>('/v1/forms/:id/records/update', async (request, reply) => {
    const body = request.body
    if (!isRecord(body) || typeof body['record'] !== 'string' || typeof body['version'] !== 'string' || !isRecord(body['answers'])) {
      return reply.code(400).send({ code: 'invalid-request', message: 'Expected { record, version, answers }.' })
    }
    if (request.auditTrail !== undefined) request.auditTrail.record = body['record']
    const id = writeId(request)
    if (id === null) return steps.answered(reply, INVALID_WRITE_ID)
    const bundle = await steps.published(request.params.id, reply)
    if (bundle === undefined) return reply
    const open = await steps.connection(bundle, reply)
    if (open === undefined) return reply
    const { record, version, answers } = body
    // Whether the update, as planned, moves the state field (0112), named once it is planned; a write refused before then names none.
    const planned = (moved: boolean | null): void => {
      if (request.auditTrail !== undefined) request.auditTrail.moved = moved
    }
    const updated = () => updateOne(steps, request, bundle, open, { record, version, answers }, { planned })
    return steps.answered(reply, await steps.sendOnce(request, 'update', id, updated))
  })
}
