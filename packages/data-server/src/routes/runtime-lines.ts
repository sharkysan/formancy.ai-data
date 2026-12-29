import {
  authorizeBulk,
  driftRefusal,
  headedIn,
  intendedRecord,
  labelledFields,
  lineAnswers,
  lineLabelErrors,
  linesColumns,
  readLinesBody,
  sentenceOf,
  withLabelErrors,
} from '@formancy/data-core'
import type {
  ChosenOutcome,
  DescribedTable,
  FormBindings,
  FormRecord,
  LineCheck,
  LineOutcome,
  LinesBody,
  LinesChecked,
  LinesColumn,
  LinesCreated,
  LinesKept,
  MembershipCheck,
  ObjectRef,
  RuntimeRefusal,
} from '@formancy/data-core'
import { canonicalize } from '@formancy/spec'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { PublishedBundle } from '../bundle.js'
import type { OpenConnection } from '../connections.js'
import { headings } from './asked-language.js'
import { aboutTheForm, codeOf, eachAlone } from './each-alone.js'
import type { EachSteps } from './each-alone.js'
import { pageLabelled } from './lines-labels.js'
import { planRefusal } from './runtime-errors.js'
import { createdWithRows, createOne, createRefused, notAnOption, plannedCreate, rejectedOf, UNCHECKED, vouchedAs } from './runtime-writes.js'
import type { WriteRouteSteps } from './runtime-writes.js'
import { INVALID_WRITE_ID, KEEP_MS, writeId } from './write-once.js'
import type { WriteAnswer } from './write-once.js'

/*
 * A file's lines, a page at a time, each line a create of its own (0183):
 *
 * - `POST /v1/forms/:id/records/check-lines` says what each column and
 *   each line would do, and writes nothing;
 * - `POST /v1/forms/:id/records/create-lines` creates each line, each by
 *   `createOne`, the body of `POST …/records/create`, in its own
 *   transaction, in the order sent;
 * - `POST /v1/forms/:id/records/create-lines-answer` answers what this
 *   process kept of a `create-lines` sending whose answer was lost on its
 *   way, 200 `{ status, body }` (`LinesKept`) -- each line's outcome, or
 *   the page's refusal, told apart from the route's own `not-kept` -- and
 *   never sends it.
 *
 * Each body is `{ headers, map?, lines: [{ line, cells }] }` (`LinesBody`):
 * the cells as the file holds them, never answers, so the one reading of a
 * line into the answers its create takes is the server's -- `linesColumns`
 * and `lineAnswers`, through the create's own codecs -- and a client
 * cannot send answers that reading would not make.
 *
 * In this order, each step answering alone:
 *
 * 1. the body's shape (400), one to a page of lines (`readLinesBody`),
 *    before the write id is read; the trail counts the lines from here;
 * 2. the write id (`create-lines`; 400 for one that is not one);
 * 3. the published form, which validates (0019), and its connection;
 * 4. who may send one (`authorizeBulk`, which asks the create's grant
 *    too), 403 before any statement; and a record a together child
 *    requires rows of (`createdWithRows`), 403 in a create's words, or 503
 *    where the store cannot list the forms;
 * 5. which field each column fills (`linesColumns`, the person's map or
 *    the headers' default, by the words of the language the file is headed
 *    in, `headedIn`, 0242): a map it cannot read, a header two fields
 *    answer, or a field every create needs with no column, 422
 *    `file-columns` naming each problem -- the file's refusal, once;
 * 6. the root described, once for the request, and a form drift stops
 *    refused once, nothing sent: every line is planned over that one
 *    description, and each insert carries its definition, which the
 *    database refuses `schema-changed` if the table changed since (0041);
 * 7. each lookup a column of labels fills, its labels on the page asked in
 *    one statement under the create's lookup filter (`pageLabelled`,
 *    0184), each bounded by the lookup deadline: a lookup that could not
 *    answer 503, nothing written; then every line's answers
 *    (`lineAnswers`, a label the token of the one option bearing it) and
 *    plan, by the create's own planning (`plannedCreate`): a line's field
 *    errors are that line's 422, every error of it at once -- a label
 *    naming none or several among them (`lineLabelErrors`) -- and its
 *    other refusals that line's, in a create's words;
 * 8. each lookup field's tokens of the page checked in one statement, under
 *    the create's lookup filter, which is the same for every line: a
 *    token rejected refuses the lines that named it, as a create alone is
 *    refused -- but on a lookup onto the form's own table, after a line
 *    that is sent, it is left to that line's create, since an earlier line
 *    may make the row; every token accepted is vouched for (`vouchedAs`),
 *    so no create asks it again; nor is a token a label found asked again,
 *    since it was found under that filter. A check that fails or passes its
 *    deadline answers the request 503, nothing written.
 *
 * `check-lines` answers 200 with each column's fate and each line's
 * check. `create-lines` runs 4 to 8 and then each line not refused, in the
 * order sent, through the loop every request over many records runs
 * (`eachAlone`): the deadline before each line, a refusal and the request
 * goes on, a lost answer and it stops, a first line refused for what the
 * form is and that is the request's answer, once (`aboutTheForm`, which a
 * create's `permission-denied` is not: row security refuses one row). 4 on
 * run once per sending of the write id (0031). 200 with `{ lines }` in the
 * order sent. The trail names the records created by their keyed hashes
 * and what became of each line by its code; never a cell, a header or a
 * line's number.
 */

/** What the routes borrow from the runtime plane: a create's steps, the loop's, and what a write id kept. */
export interface LinesRouteSteps extends Omit<WriteRouteSteps, 'sendOnce'>, EachSteps {
  /** Runs `perform` once per sending of a write id, and answers a later sending with its answer (0031). */
  sendOnce(
    request: FastifyRequest<{ Params: { id: string } }>,
    operation: 'create-lines',
    id: string | undefined,
    perform: () => Promise<WriteAnswer>,
  ): Promise<WriteAnswer & { repeated?: boolean }>
  /** The answer an earlier sending of this write id and body was given, or undefined: never performs it (`write-once.ts`'s `kept`). */
  kept(request: FastifyRequest<{ Params: { id: string } }>, operation: 'create-lines', id: string): Promise<(WriteAnswer & { repeated: true }) | undefined>
}

type Request = FastifyRequest<{ Params: { id: string } }>

/** A line as planned: its answers, the selections it makes and the record it would make, ready to send -- or what it is refused with, nothing sent. */
type Planned = { line: number; answers: Record<string, unknown>; checks: MembershipCheck[]; record: string | null } | { line: number; refused: WriteAnswer }

type Ready = Extract<Planned, { answers: unknown }>

/** Steps 4 to 8, both routes': the columns, the one description, every line as planned and checked, and the checks vouched for -- or the request's answer. */
type Checked = { ok: true; columns: LinesColumn[]; lines: Planned[]; described: DescribedTable; vouched: Set<string> } | { ok: false; answer: WriteAnswer }

/** No write id with `create-lines-answer`: no sending can be found without one, since none was kept. */
const NO_WRITE_ID: WriteAnswer = {
  status: 400,
  body: { code: 'invalid-request', message: 'Ask with the write id of the sending whose answer was lost: an answer is kept only by its write id.' },
}

/** No answer kept for that write id and body, in this process (0031): it never arrived, or it is gone. */
const NOT_KEPT: WriteAnswer = {
  status: 404,
  body: {
    code: 'not-kept',
    message: `This server holds no answer for that request: it keeps one for ${String(KEEP_MS / 60_000)} minutes, in the process that answered it.`,
  },
}

/** A refusal's status and body, as a line's. */
const asLine = (answer: WriteAnswer): { status: number; body: RuntimeRefusal } => ({ status: answer.status, body: answer.body as RuntimeRefusal })

/** A membership check's field and filter, the same for every line of a page: whose tokens one statement checks together. */
const groupOf = (check: MembershipCheck): string => canonicalize([check.field, check.filters])

/** Whether a lookup's target is the form's own table, whose rows a page's lines create. */
const sameTable = (left: ObjectRef, right: ObjectRef): boolean => left.schema === right.schema && left.name === right.name

/**
 * Step 8: each lookup field's tokens of the page, each once, checked in
 * one statement under the filter every line's check of that field holds,
 * one after another, each bounded by the lookup deadline (0061). A line
 * naming a token rejected is refused as a create of it alone is, every
 * field it names so at once; every token accepted is vouched for.
 *
 * But a token rejected on a lookup onto the form's own table, on a line
 * after one that is sent: that row may be the one an earlier line of the
 * page creates, which the check, run before any line, cannot see. Such a
 * line is left to its own create, its rejected tokens unvouched, so
 * `createOne` checks them just before its insert -- every field at once,
 * as a create of it alone after the lines before it would be. A check of
 * the page answers it as one it cannot refuse.
 *
 * A lookup in `labelVouched` is not checked: each token was found by its
 * label under the very filter a check would ask, and is vouched for.
 *
 * Undefined where a check failed or passed its deadline, said in the log.
 */
async function pageChecked(
  steps: LinesRouteSteps,
  request: Request,
  open: OpenConnection,
  root: ObjectRef,
  lines: readonly Planned[],
  labelVouched: ReadonlySet<string>,
): Promise<{ lines: Planned[]; vouched: Set<string> } | undefined> {
  const groups = new Map<string, { check: MembershipCheck; tokens: Set<string> }>()
  for (const planned of lines) {
    if (!('checks' in planned)) continue
    for (const check of planned.checks) {
      if (labelVouched.has(check.field)) continue
      const group = groups.get(groupOf(check)) ?? { check, tokens: new Set<string>() }
      group.tokens.add(check.tokens[0])
      groups.set(groupOf(check), group)
    }
  }
  const rejected = new Map<string, ReadonlySet<string>>()
  for (const [key, { check, tokens }] of groups) {
    const refused = await rejectedOf(
      open,
      { field: check.field, config: check.config, filters: check.filters, tokens: [...tokens] },
      request.log,
      steps.lookupDeadlineMs,
    )
    if (refused === undefined) return undefined
    rejected.set(key, new Set(refused))
  }
  const vouched = new Set<string>()
  // Whether a line before this one is sent, and so may create a row of the form's own table first.
  let after = false
  const checked = lines.map((planned): Planned => {
    if (!('checks' in planned)) return planned
    const refused = planned.checks.filter((check) => !labelVouched.has(check.field) && rejected.get(groupOf(check))?.has(check.tokens[0]) === true)
    for (const check of planned.checks) if (!refused.includes(check)) vouched.add(vouchedAs(check))
    if (refused.length > 0 && !(after && refused.some((check) => sameTable(check.config.target, root))))
      return { line: planned.line, refused: notAnOption(refused.map((check) => check.field)) }
    after = true
    return planned
  })
  return { lines: checked, vouched }
}

/**
 * The lookups a file fills from labels whose tokens their labels vouch
 * for: each, but one narrowed by its record (0191). Its labels were looked
 * up under the actor's filter alone, never the values a line writes, so
 * each line's token is checked with the page's, under that line's own
 * narrowing -- one statement for each value of it the page holds.
 */
function labelVouched(bindings: FormBindings, columns: readonly LinesColumn[]): Set<string> {
  const narrowed = new Set(bindings.fields.flatMap((binding) => (binding.kind === 'lookup' && binding.narrowedBy !== undefined ? [binding.field] : [])))
  return new Set(labelledFields(columns).filter((field) => !narrowed.has(field)))
}

/** Steps 4 to 8, answered rather than sent: what each line of the page would do, or why the request is refused as a whole. */
async function checkedLines(steps: LinesRouteSteps, request: Request, bundle: PublishedBundle, open: OpenConnection, body: LinesBody): Promise<Checked> {
  const actor = steps.context(request)
  const allowed = authorizeBulk(bundle.policy, actor, bundle.bindings, 'create')
  if (!allowed.ok) return { ok: false, answer: planRefusal(allowed) }
  const rows = await createdWithRows(steps, request, bundle)
  if (rows !== undefined) return { ok: false, answer: rows }
  const form = headedIn(headings(bundle), bundle.bindings, body.headers)
  const read = linesColumns(bundle.snapshot, form, bundle.bindings, bundle.policy, actor, body.headers, body.map)
  if (!read.ok) {
    if ('problems' in read)
      return { ok: false, answer: { status: 422, body: { code: read.code, ...sentenceOf(read), problems: read.problems, problemsSaid: read.problemsSaid } } }
    return { ok: false, answer: steps.refusal(request, 'create', read) }
  }
  const root = await steps.describedRoot(bundle, open)
  if (!root.ok) return { ok: false, answer: root.answer }
  const drifted = driftRefusal(bundle.snapshot, bundle.bindings, bundle.policy, root.described, 'create')
  if (drifted !== undefined) return { ok: false, answer: steps.refusal(request, 'create', drifted) }
  const found = await pageLabelled(
    steps,
    request,
    bundle,
    open,
    actor,
    read.columns,
    body.lines.map((line) => line.cells),
  )
  if (!found.ok) return { ok: false, answer: found.answer }
  const lines: Planned[] = []
  for (const { line, cells } of body.lines) {
    const answers = lineAnswers(bundle.bindings, read.columns, cells, found.labelled)
    const plan = withLabelErrors(
      bundle.bindings,
      plannedCreate(bundle, actor, answers, root.described),
      lineLabelErrors(form, read.columns, cells, found.labelled),
    )
    if (plan.ok) lines.push({ line, answers, checks: plan.memberships, record: intendedRecord(plan.request) })
    // What the form or its configuration is refuses every line alike: the request's answer, once.
    else if (plan.code !== 'invalid-values' && aboutTheForm('create-lines').has(plan.code)) return { ok: false, answer: steps.refusal(request, 'create', plan) }
    else lines.push({ line, refused: createRefused(steps, request, plan) })
  }
  const checked = await pageChecked(steps, request, open, bundle.bindings.root, lines, labelVouched(bundle.bindings, read.columns))
  if (checked === undefined) return { ok: false, answer: UNCHECKED }
  return { ok: true, columns: read.columns, lines: checked.lines, described: root.described, vouched: checked.vouched }
}

/** A line as `check-lines` answers it: the record its create would make, or its refusal. */
function lineCheck(planned: Planned): LineCheck {
  return 'refused' in planned ? { line: planned.line, ...asLine(planned.refused) } : { line: planned.line, status: 200, record: planned.record }
}

/**
 * `create-lines`' steps 4 on, answered rather than sent: the route runs
 * them once per sending of the write id. The deadline is counted from the
 * start, so the description and the page's checks are counted in it; they
 * run without reading it, each bounded on its own, as a change of chosen
 * records' checks are (0175). A line refused before anything was sent is
 * answered with its refusal wherever the loop stops.
 */
async function createdEach(steps: LinesRouteSteps, request: Request, bundle: PublishedBundle, open: OpenConnection, body: LinesBody): Promise<WriteAnswer> {
  const until = Date.now() + steps.bulkDeadlineMs
  const checked = await checkedLines(steps, request, bundle, open, body)
  if (!checked.ok) return checked.answer
  const { described, vouched } = checked
  const sending = checked.lines.filter((planned): planned is Ready => 'answers' in planned)
  const done = await eachAlone(steps, request, 'create-lines', sending, until, (planned) =>
    createOne(steps, request, bundle, open, planned.answers, { described, vouched }),
  )
  if (!done.ok) return done.answer
  const outcomes = new Map(sending.map((planned, index) => [planned.line, done.outcomes[index] as ChosenOutcome<unknown>]))
  const lines = checked.lines.map((planned): LineOutcome =>
    'refused' in planned
      ? { line: planned.line, sent: true, ...asLine(planned.refused) }
      : ({ line: planned.line, ...(outcomes.get(planned.line) as ChosenOutcome<unknown>) } as LineOutcome),
  )
  return { status: 200, body: { lines } satisfies LinesCreated }
}

/**
 * What the trail names of a `create-lines` sending (0183): each record it
 * created by its token, in line order, and what became of each line by its
 * code -- `done`, the code its create was refused with, `unknown-outcome`,
 * `not-sent` -- or no outcomes where the request was answered as a whole.
 * Never a cell, a header or a line's number.
 */
function linesTrail(answer: WriteAnswer): { records: string[]; outcomes: string[] | null } {
  if (answer.status !== 200) return { records: [], outcomes: null }
  const lines = (answer.body as LinesCreated).lines
  return {
    records: lines.flatMap((outcome) => (outcome.sent && outcome.status === 201 ? ((outcome.body as FormRecord).record ?? []) : [])),
    outcomes: lines.map((outcome) => (!outcome.sent ? 'not-sent' : outcome.status === 201 ? 'done' : (codeOf(outcome.body) ?? 'refused'))),
  }
}

/** Registers `check-lines`, `create-lines` and `create-lines-answer` (0183). */
export function registerLinesRoutes(app: FastifyInstance, steps: LinesRouteSteps): void {
  app.post<{ Params: { id: string } }>('/v1/forms/:id/records/check-lines', async (request, reply) => {
    const read = readLinesBody(request.body)
    if (!read.ok) return reply.code(400).send({ code: read.code, ...sentenceOf(read) })
    if (request.auditTrail !== undefined) request.auditTrail.rows = read.body.lines.length
    const bundle = await steps.published(request.params.id, reply)
    if (bundle === undefined) return reply
    const open = await steps.connection(bundle, reply)
    if (open === undefined) return reply
    const checked = await checkedLines(steps, request, bundle, open, read.body)
    if (!checked.ok) return steps.answered(reply, checked.answer)
    return { columns: checked.columns, lines: checked.lines.map(lineCheck) } satisfies LinesChecked
  })

  app.post<{ Params: { id: string } }>('/v1/forms/:id/records/create-lines', async (request, reply) => {
    const read = readLinesBody(request.body)
    if (!read.ok) return reply.code(400).send({ code: read.code, ...sentenceOf(read) })
    const trail = request.auditTrail
    // The lines counted from here, and no record named until one is created: a refused request names none.
    if (trail !== undefined) Object.assign(trail, { rows: read.body.lines.length, records: [], outcomes: null })
    const id = writeId(request)
    if (id === null) return steps.answered(reply, INVALID_WRITE_ID)
    const bundle = await steps.published(request.params.id, reply)
    if (bundle === undefined) return reply
    const open = await steps.connection(bundle, reply)
    if (open === undefined) return reply
    const answer = await steps.sendOnce(request, 'create-lines', id, () => createdEach(steps, request, bundle, open, read.body))
    // What became of each line, said by the sending that sent them; one answered again says it was (0031).
    if (trail !== undefined && answer.repeated !== true) Object.assign(trail, linesTrail(answer))
    return steps.answered(reply, answer)
  })

  // The kept answer of a sending whose answer was lost, by its write id and body, and nothing sent: no form read, no statement.
  app.post<{ Params: { id: string } }>('/v1/forms/:id/records/create-lines-answer', async (request, reply) => {
    const read = readLinesBody(request.body)
    if (!read.ok) return reply.code(400).send({ code: read.code, ...sentenceOf(read) })
    if (request.auditTrail !== undefined) request.auditTrail.rows = read.body.lines.length
    const id = writeId(request)
    if (id === null || id === undefined) return steps.answered(reply, id === null ? INVALID_WRITE_ID : NO_WRITE_ID)
    const kept = await steps.kept(request, 'create-lines', id)
    if (kept === undefined) return steps.answered(reply, NOT_KEPT)
    // Wrapped, so a page refused whole when it was sent -- nothing created -- is never read as this route's own refusal.
    const said: LinesKept = { status: kept.status, body: kept.body as LinesKept['body'] }
    return steps.answered(reply, { status: 200, body: said, repeated: true })
  })
}
