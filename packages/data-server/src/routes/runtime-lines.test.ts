import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSnapshot, describedOf, generateForm, LIST_PAGE_SIZE, WRITE_REFUSED } from '@formancy/data-core'
import type {
  ActionAdapter,
  ColumnMeta,
  DatabaseAdapter,
  Described,
  DescribedTable,
  FormPolicy,
  InsertRequest,
  LabelMatch,
  LookupAdapter,
  NormalizedType,
  ObjectMeta,
  ObjectRef,
  RecordAdapter,
  RecordOutcome,
} from '@formancy/data-core'
import type { IdentityVerifier } from '@formancy/data-identity'
import type { FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { createDataServer } from '../app.js'
import type { AuditSink, RuntimeAuditEvent } from '../audit.js'
import { recordReference } from '../audit.js'
import type { PublishedBundle } from '../bundle.js'
import { createFileConfigurationStore } from '../config-store.js'
import type { ConfigurationStore } from '../config-store.js'
import type { ConnectionRegistry } from '../connections.js'
import { english } from '@formancy/data-fixtures'

/*
 * `POST /v1/forms/:id/records/check-lines`, `…/create-lines` and
 * `…/create-lines-answer`, and what `GET /v1/forms/:id` says of them
 * (0183), over fake ports. What the database does with each insert is the
 * adapter suites' business and e2e-lines', against real servers (0003);
 * what is under test here is what the routes decide around the single
 * create they run for each line: who may send one, what is decided once
 * for the request -- the columns, the description, each lookup field's
 * check -- what reaches the port and in which order, what each line's
 * answer is, when it stops sending, what a write id does, what a lost
 * answer is read back from, and what the trail and the log say.
 */
const INT32: NormalizedType = { kind: 'integer', min: '-2147483648', max: '2147483647' }
const text = (maxLength: number): NormalizedType => ({ kind: 'text', maxLength, lengthUnit: 'utf16-code-units', fixedLength: false })
const ROWVERSION: NormalizedType = { kind: 'rowversion' }
const col = (name: string, ordinal: number, type: NormalizedType, extra: Partial<ColumnMeta> = {}): ColumnMeta => ({
  name,
  ordinal,
  databaseType: type.kind,
  type,
  nullable: false,
  hasDefault: false,
  defaultExpression: null,
  generated: 'none',
  comment: null,
  access: { select: true, insert: true, update: true },
  ...extra,
})
const ref = (name: string): ObjectRef => ({ schema: 'sales', name })
const table = (name: string, columns: ColumnMeta[], extra: Partial<ObjectMeta> = {}): ObjectMeta => ({
  ref: ref(name),
  kind: 'table',
  comment: null,
  columns,
  primaryKey: { name: `pk_${name}`, columns: ['id'] },
  uniqueKeys: [],
  foreignKeys: [],
  checks: [],
  rowSecurity: 'none',
  ...extra,
})

/** A ticket: a key the database numbers, a tenant, a title, a status, a note, the person it is assigned to, and a rowversion. */
const TICKET = table(
  'ticket',
  [
    col('id', 1, INT32, { generated: 'identity-always' }),
    col('tenant_id', 2, INT32),
    col('title', 3, text(100), { nullable: true }),
    col('status', 4, text(20)),
    col('note', 5, text(200), { nullable: true }),
    col('assignee_id', 6, INT32, { nullable: true }),
    col('row_version', 7, ROWVERSION, { generated: 'rowversion' }),
  ],
  {
    foreignKeys: [
      {
        name: 'fk_ticket_assignee',
        columns: ['assignee_id'],
        references: { table: ref('assignee'), columns: ['id'] },
        onDelete: 'no-action',
        onUpdate: 'no-action',
        enforced: true,
        validated: true,
      },
    ],
  },
)
const ASSIGNEE = table('assignee', [col('id', 1, INT32), col('tenant_id', 2, INT32), col('name', 3, text(100))])
/** A task: a key the file gives, a tenant, a title, the task it belongs under -- a lookup onto its own table -- and a rowversion. */
const TASK = table(
  'task',
  [
    col('id', 1, INT32),
    col('tenant_id', 2, INT32),
    col('title', 3, text(100)),
    col('parent_id', 4, INT32, { nullable: true }),
    col('row_version', 5, ROWVERSION, { generated: 'rowversion' }),
  ],
  {
    foreignKeys: [
      {
        name: 'fk_task_parent',
        columns: ['parent_id'],
        references: { table: ref('task'), columns: ['id'] },
        onDelete: 'no-action',
        onUpdate: 'no-action',
        enforced: true,
        validated: true,
      },
    ],
  },
)
const SNAPSHOT = createSnapshot({
  kind: 'sqlserver',
  serverVersion: '16.0',
  account: { user: 'dbo', login: 'sa' },
  scope: { schemas: ['sales'] },
  gaps: [],
  objects: [TICKET, ASSIGNEE, TASK],
})

const ALL = ['clerk', 'sweeper', 'auditor']
const READS = { read: ALL, write: [] }
const WRITES = { read: ALL, write: ['clerk', 'sweeper'] }
const TENANT = [{ column: 'tenant_id', attribute: 'tenant' }]
/** The assignees the fake lookup finds by their labels: `Bob` twice, and `Eve` another tenant's. */
const ASSIGNEES = [
  { token: 'k1:5', label: 'Ann', tenant: '1' },
  { token: 'k1:6', label: 'Bob', tenant: '1' },
  { token: 'k1:7', label: 'Bob', tenant: '1' },
  { token: 'k1:8', label: 'Eve', tenant: '2' },
]
/** Clerks and a sweeper create tickets of their tenant one at a time, opened and never closed on create; an auditor reads them. No grant over a file. */
const ONE_AT_A_TIME: FormPolicy = {
  version: 1,
  operations: { read: ALL, create: ['clerk', 'sweeper'], update: [] },
  fields: { id: READS, tenant_id: READS, title: WRITES, status: WRITES, note: WRITES, assignee: WRITES },
  rowFilters: TENANT,
  lookups: { assignee: TENANT },
  transitions: { field: 'status', moves: [{ from: null, to: 'open', roles: ['clerk', 'sweeper'] }] },
}
/** The same, and clerks alone create tickets from a file. */
const POLICY: FormPolicy = { ...ONE_AT_A_TIME, bulk: { create: { roles: ['clerk'] } } }
/** Clerks create tasks of their tenant, one at a time or from a file, each under a task of their tenant. */
const TASKS: FormPolicy = {
  version: 1,
  operations: { read: ALL, create: ['clerk'], update: [] },
  fields: { id: WRITES, tenant_id: READS, title: WRITES, task: WRITES },
  rowFilters: TENANT,
  lookups: { task: TENANT },
  bulk: { create: { roles: ['clerk'] } },
}

const identities: Record<string, { roles: string[]; attributes: Record<string, string> }> = {
  clerk: { roles: ['clerk'], attributes: { tenant: '1' } },
  sweeper: { roles: ['sweeper'], attributes: { tenant: '1' } },
  auditor: { roles: ['auditor'], attributes: { tenant: '1' } },
}
const verifyIdentity: IdentityVerifier = async (token) => {
  const found = identities[token]
  return found === undefined ? { ok: false, reason: 'bad' } : { ok: true, identity: { actor: { id: token, roles: found.roles }, attributes: found.attributes } }
}

const VERSION = '00000000000007d1'
const DEFINITION = 'the definition the fake catalog described'
const KEY = 'an-audit-key-the-operator-keeps-secret'
const WRITE_ID = '0123456789abcdef0123456789abcdef'
const OTHER_ID = 'fedcba9876543210fedcba9876543210'

const described: DescribedTable = { ...(describedOf(SNAPSHOT, ref('ticket')) as Omit<DescribedTable, 'definition'>), definition: DEFINITION }
const taskDescribed: DescribedTable = { ...(describedOf(SNAPSHOT, ref('task')) as Omit<DescribedTable, 'definition'>), definition: DEFINITION }
/** The ticket's status gone: no create of this form can be saved. */
const STATUS_GONE: DescribedTable = { ...described, columns: described.columns.filter((column) => column.name !== 'status') }

let inserts: InsertRequest[]
/** Each call of the fake ports, in the order made: a description, a membership check by its tokens, or an insert by its title. */
let calls: string[]
/** What the fake insert answers for a line instead of storing it, by its title; a title not named is stored, its key the title's number. */
let outcomes: Map<string, RecordOutcome>
/** The tokens the fake lookup rejects, and whether it throws instead of answering. */
let rejected: Set<string>
/** The tasks the fake insert has stored, by their tokens: all a lookup onto the task's own table finds. */
let tasks: Set<string>
let rejectsThrows: boolean
/** Whether the fake lookup throws rather than answering for labels, and how long it waits first, in milliseconds, unless its signal aborts. */
let labelThrows: boolean
let labelLag: number
let lag: number
/** The title whose fake insert throws rather than answering, as an adapter's programming error does; null for none. */
let throwsAt: string | null
/** What the fake catalog says to each description, in turn; once used up, the published snapshot's. */
let catalog: Described[]
let events: RuntimeAuditEvent[]
let logged: Array<Record<string, unknown>>
let root: string
let store: ConfigurationStore
let app: FastifyInstance

function registry(): ConnectionRegistry {
  const refused = (what: string) => async () => {
    throw new Error(`a file's lines never ${what}`)
  }
  const records: RecordAdapter = {
    describe: async (target) => {
      calls.push('describe')
      return catalog.shift() ?? { ok: true, described: target.name === 'task' ? taskDescribed : described }
    },
    read: refused('read a record'),
    list: refused('list'),
    count: refused('count'),
    insert: async (request) => {
      const values = new Map(request.values.map((value) => [value.name, value.value]))
      const title = String(values.get('title'))
      inserts.push(request)
      calls.push(`insert ${title}`)
      if (lag > 0) await new Promise((resolve) => setTimeout(resolve, lag))
      if (title === throwsAt) throw new Error(`the fake adapter threw at ${title}, in words no answer may carry`)
      const said = outcomes.get(title)
      if (said !== undefined) return said
      if (request.target.table.name === 'task') {
        const id = String(values.get('id'))
        tasks.add(`k1:${id}`)
        return { ok: true, values: { id, tenant_id: values.get('tenant_id') ?? null, title, parent_id: values.get('parent_id') ?? null }, version: VERSION }
      }
      const stored = {
        id: title.replace(/\D/g, ''),
        tenant_id: values.get('tenant_id') ?? null,
        title,
        status: values.get('status') ?? null,
        note: values.get('note') ?? null,
      }
      return { ok: true, values: { ...stored, assignee_id: values.get('assignee_id') ?? null }, version: VERSION }
    },
    update: refused('update'),
    supersede: refused('change from a date'),
    save: refused('save a record with its rows'),
    delete: refused('delete'),
  }
  const lookups: LookupAdapter = {
    search: async () => ({ rows: [], hasMore: false, omitted: 0 }),
    resolve: async () => [],
    rejects: async (config, tokens, filters) => {
      calls.push(`rejects ${tokens.join(' ')}`)
      expect(filters).toEqual({ kind: 'restricted', equal: [{ column: 'tenant_id', type: INT32, value: '1' }] })
      if (rejectsThrows) throw new Error('the fake lookup could not answer')
      if (config.target.name === 'task') return tokens.filter((token) => !tasks.has(token))
      return tokens.filter((token) => rejected.has(token))
    },
    // The assignees by their labels, each tenant's under its filter: one bears `Ann`, two `Bob`, and `Eve` is tenant 2's.
    byLabel: async (_config, labels, filters, signal) => {
      calls.push(`byLabel ${labels.join(' | ')}`)
      if (labelLag > 0)
        await new Promise((resolve, reject) => {
          const timer = setTimeout(resolve, labelLag)
          signal.addEventListener('abort', () => {
            clearTimeout(timer)
            reject(signal.reason)
          })
        })
      if (labelThrows) throw new Error('the fake lookup could not answer')
      const term = filters.kind === 'restricted' ? filters.equal.find((each) => each.column === 'tenant_id') : undefined
      const tenant = term !== undefined && 'value' in term ? term.value : undefined
      return labels.map((label): LabelMatch => {
        const bearers = ASSIGNEES.filter((assignee) => assignee.label === label && (tenant === undefined || assignee.tenant === tenant))
        if (bearers.length === 1) return { label, found: 'one', token: (bearers[0] as { token: string }).token }
        return { label, found: bearers.length === 0 ? 'none' : 'several' }
      })
    },
  }
  const adapter = {
    kind: 'sqlserver',
    ping: async () => ({ kind: 'sqlserver', version: '16.0', product: 'sqlserver', major: 16, compatibility: 160 }),
    discover: async () => SNAPSHOT,
    close: async () => {},
  } as DatabaseAdapter
  return {
    ids: () => ['erp'],
    scope: () => ({ schemas: ['sales'] }),
    open: async (id) => (id === 'erp' ? { adapter, lookups, records, actions: {} as ActionAdapter, actionPool: 0 } : undefined),
    close: async () => {},
  }
}

function bundleOf(policy: FormPolicy): PublishedBundle {
  const generated = generateForm(SNAPSHOT, {
    connection: 'erp',
    root: ref('ticket'),
    formId: 'ticket',
    title: 'Ticket',
    lookups: [{ foreignKey: 'fk_ticket_assignee', display: ['name'] }],
  })
  return { format: 1, connection: 'erp', form: generated.form, bindings: generated.bindings, policy, snapshot: SNAPSHOT }
}

/** The tasks' form: its parent a lookup onto the task's own table, the field the generator names `task` after it. */
function taskBundle(): PublishedBundle {
  const generated = generateForm(SNAPSHOT, {
    connection: 'erp',
    root: ref('task'),
    formId: 'task',
    title: 'Task',
    lookups: [{ foreignKey: 'fk_task_parent', display: ['title'] }],
  })
  return { format: 1, connection: 'erp', form: generated.form, bindings: generated.bindings, policy: TASKS, snapshot: SNAPSHOT }
}

async function server(bulkDeadlineMs?: number): Promise<FastifyInstance> {
  const sink: AuditSink = (event) => {
    if (event.plane === 'runtime') events.push(event)
  }
  return createDataServer({
    verifyIdentity,
    logger: { stream: { write: (line: string) => void logged.push(JSON.parse(line) as Record<string, unknown>) } },
    runtime: {
      registry: registry(),
      store,
      audit: { sink, key: KEY, now: () => '2026-12-12T12:00:00.000Z' },
      ...(bulkDeadlineMs === undefined ? {} : { bulkDeadlineMs }),
    },
  })
}

beforeEach(async () => {
  inserts = []
  calls = []
  outcomes = new Map()
  rejected = new Set()
  tasks = new Set()
  rejectsThrows = false
  labelThrows = false
  labelLag = 0
  lag = 0
  throwsAt = null
  catalog = []
  events = []
  logged = []
  root = await mkdtemp(join(tmpdir(), 'formancy-data-runtime-lines-'))
  store = createFileConfigurationStore(root)
  await store.publish('ticket', null, bundleOf(POLICY))
  await store.publish('one-at-a-time', null, bundleOf(ONE_AT_A_TIME))
  await store.publish('task', null, taskBundle())
  app = await server()
})

afterEach(async () => {
  await app.close()
  await rm(root, { recursive: true, force: true })
})

/** A file headed by the form's field keys, as a person who never exported it might: the assignee by its key column. */
const HEADERS = ['title', 'status', 'note', 'assignee (key)']
type Cells = Array<string | null>
/** A line of that file: its title -- which names it to the fake insert -- its status, note and assignee's token. */
const ticket = (title: string, status: string | null = 'open', note: string | null = null, assignee: string | null = null): Cells => [
  title,
  status,
  note,
  assignee,
]
const file = (...cells: Cells[]) => ({ headers: HEADERS, lines: cells.map((line, index) => ({ line: index + 2, cells: line })) })
/** The answers `POST …/records/create` is sent for the same line: the reading of it, spelled out. */
const answersOf = ([title, status, note, assignee]: Cells) => ({ title, status, note, assignee })

const as = (token: string) => ({ authorization: `Bearer ${token}` })
const post = (route: string, payload: unknown, token = 'clerk', headers: Record<string, string> = {}, form = 'ticket', on: FastifyInstance = app) =>
  on.inject({ method: 'POST', url: `/v1/forms/${form}/records/${route}`, headers: { ...as(token), ...headers }, payload: payload as Record<string, unknown> })
const check = (payload: unknown, token = 'clerk', form = 'ticket') => post('check-lines', payload, token, {}, form)
const create = (payload: unknown, token = 'clerk', headers: Record<string, string> = {}, form = 'ticket', on: FastifyInstance = app) =>
  post('create-lines', payload, token, headers, form, on)
const createOne = (answers: Record<string, unknown>) => post('create', { answers })
const opened = (form: string, token = 'clerk') => app.inject({ method: 'GET', url: `/v1/forms/${form}`, headers: as(token) })
type Outcome = { line: number; sent: boolean; status?: number; body?: { code?: string; record?: string } }
const statuses = (body: { lines: Outcome[] }) => body.lines.map((outcome) => (outcome.sent ? outcome.status : 'not sent'))
const titlesSent = () => calls.filter((call) => call.startsWith('insert ')).map((call) => call.slice('insert '.length))

describe("creating a file's lines", () => {
  // Each line is a single create, sent one after another in the order
  // sent, every one planned over the request's one description: fifty
  // describes for a page would be fifty statements nobody needs, since each
  // insert carries the definition it was decided over and the database
  // refuses it if the table changed since (0041). Watched failing with
  // each line described before its create: four describes.
  test('describes the table once for the request, then sends each line its own insert, in the order sent', async () => {
    const response = await create(file(ticket('t9'), ticket('t3', 'open', 'a note'), ticket('t7')))
    expect(response.statusCode, response.body).toBe(200)
    expect(calls).toEqual(['describe', 'insert t9', 'insert t3', 'insert t7'])
    expect(inserts[1]?.definition).toBe(DEFINITION)
    expect(inserts[1]?.values.map(({ name, value }) => [name, value])).toEqual([
      ['tenant_id', '1'],
      ['title', 't3'],
      ['status', 'open'],
      ['note', 'a note'],
      ['assignee_id', null],
    ])
    expect(response.json<{ lines: Outcome[] }>().lines.map(({ line, status, body }) => [line, status, body?.record])).toEqual([
      [2, 201, 'k1:9'],
      [3, 201, 'k1:3'],
      [4, 201, 'k1:7'],
    ])
  })

  // A page's selections are checked together: one statement per lookup
  // field for every token of the page, each once, under the create's
  // filter -- and no line's create asks again. Watched failing without
  // the vouching: each insert was preceded by its own check, four checks.
  test('checks each lookup field of the page in one statement, and no line asks again', async () => {
    const response = await create(file(ticket('t1', 'open', null, 'k1:5'), ticket('t2', 'open', null, 'k1:6'), ticket('t3', 'open', null, 'k1:5')))
    expect(statuses(response.json())).toEqual([201, 201, 201])
    expect(calls).toEqual(['describe', 'rejects k1:5 k1:6', 'insert t1', 'insert t2', 'insert t3'])
  })

  // A line may name, through a lookup onto the form's own table, the
  // record an earlier line of the same page creates -- an employee's
  // manager, a task's parent -- and a create of it alone, sent after that
  // line, would find it. The page's one check runs before any line is
  // created, so a token it rejects there, on a line after one that is
  // sent, is left to that line's own create, which asks just before its
  // insert; on the first line sent nothing before it made a row, and it is
  // refused by the page's check. Every line is answered exactly as a create
  // of it alone after the lines before it, and a check of the page, which
  // creates nothing, cannot refuse such a line. Watched failing with every
  // rejected token refused by the page's check: line 4 was refused
  // `invalid-values`, though the task it names was created by line 3.
  test('leaves a selection an earlier line of the page may create to its own line, answered as a create alone after the lines before it', async () => {
    const page = {
      headers: ['id', 'title', 'task (key)'],
      lines: [
        { line: 2, cells: ['50', 't50', 'k1:49'] },
        { line: 3, cells: ['51', 't51', null] },
        { line: 4, cells: ['52', 't52', 'k1:51'] },
        { line: 5, cells: ['53', 't53', 'k1:59'] },
      ],
    }
    const together = await create(page, 'clerk', {}, 'task')
    expect(together.statusCode, together.body).toBe(200)
    expect(statuses(together.json())).toEqual([422, 201, 201, 422])
    expect(calls).toEqual(['describe', 'rejects k1:49 k1:51 k1:59', 'insert t51', 'rejects k1:51', 'insert t52', 'rejects k1:59'])

    tasks = new Set()
    const alone = []
    for (const { line, cells } of page.lines) {
      const [id, title, parent] = cells
      const one = await post('create', { answers: { id, title, task: parent } }, 'clerk', {}, 'task')
      alone.push({ line, sent: true, status: one.statusCode, body: one.json<unknown>() })
    }
    expect(together.json()).toEqual({ lines: alone })

    tasks = new Set()
    const checked = await check(page, 'clerk', 'task')
    expect(checked.json<{ lines: Outcome[] }>().lines.map(({ line, status }) => [line, status])).toEqual([
      [2, 422],
      [3, 200],
      [4, 200],
      [5, 200],
    ])
  })

  // A line's answer is what `POST …/records/create` answers for its
  // answers alone, status and body, whatever refused it -- the planner,
  // the lookup or the database -- so a page reads a line as it reads a
  // create. Each case is asked of both routes and compared (watched
  // failing with a rejected selection answered by its own words rather
  // than the create's, before the create's were taken).
  test('answers each line exactly as the create answers it', async () => {
    outcomes.set('t3', { ok: false, code: 'unique-violation', constraint: 'uq_ticket_title', column: 'title', message: 'Key (title)=(t3) exists.' })
    outcomes.set('t4', { ok: false, code: 'check-violation', constraint: 'ck_ticket_title', message: 'm' })
    outcomes.set('t5', { ok: false, code: 'foreign-key-violation', constraint: 'fk_ticket_assignee', column: 'assignee_id', message: 'm' })
    outcomes.set('t6', { ok: false, code: 'declined', reason: 'Tickets from a file are kept for review.', message: 'm' })
    outcomes.set('t7', { ok: false, code: 'permission-denied', message: 'm' })
    rejected.add('k1:666')
    const said = [
      ticket('t1'),
      ticket('t2', 'x'.repeat(21)),
      ticket('t3'),
      ticket('t4'),
      ticket('t5', 'open', null, 'k1:5'),
      ticket('t6'),
      ticket('t7'),
      ticket('t8', 'closed'),
      ticket('t9', 'open', null, 'k1:666'),
      ticket('t10', null),
    ]
    const together = await create(file(...said))
    const alone = []
    for (const [index, line] of said.entries()) {
      const one = await createOne(answersOf(line))
      alone.push({ line: index + 2, sent: true, status: one.statusCode, body: one.json<unknown>() })
    }
    expect(together.json()).toEqual({ lines: alone })
    expect(statuses(together.json())).toEqual([201, 422, 422, 422, 422, 422, 403, 403, 422, 422])
  })

  // A refusal of one line is that line's: the lines after it are still
  // sent, and each answered. Watched failing with the loop stopping at the
  // first refusal: t4 was not sent.
  test('goes on past a line refused, and sends the rest', async () => {
    outcomes.set('t2', { ok: false, code: 'unique-violation', constraint: 'uq_ticket_title', message: 'm' })
    const response = await create(file(ticket('t1'), ticket('t2'), ticket('t3', 'closed'), ticket('t4')))
    expect(titlesSent()).toEqual(['t1', 't2', 't4'])
    expect(statuses(response.json())).toEqual([201, 422, 403, 201])
  })

  // A lost answer leaves the connection in doubt, and a database out of
  // reach answers nothing better for the next line: nothing more is sent,
  // every line after it `{ sent: false }`. A line refused before any
  // statement is still answered with its refusal, wherever the loop
  // stopped, since nothing could have changed it. Watched failing with the
  // stop rule left out of the lines' loop: t3 was sent.
  test('stops at the first unknown outcome or unavailable, and answers the lines after it not sent', async () => {
    for (const code of ['unknown-outcome', 'unavailable'] as const) {
      calls = []
      outcomes.set('t2', { ok: false, code, message: 'm' })
      const response = await create(file(ticket('t1'), ticket('t2'), ticket('t3'), ticket('t4', 'closed')))
      expect(titlesSent(), code).toEqual(['t1', 't2'])
      expect(statuses(response.json()), code).toEqual([201, code === 'unknown-outcome' ? 502 : 503, 'not sent', 403])
      expect(response.json<{ lines: Outcome[] }>().lines[2]).toEqual({ line: 4, sent: false })
    }
  })

  // The deadline is checked before each line and never during one: a
  // request passed it answers its unsent lines `{ sent: false }`, and the
  // log says so in the lines' words, never a cell. Watched failing with
  // the deadline unread: all three were sent. The deadline is counted
  // from the request's start, the description and the page's checks
  // included, so it leaves them a second and the first line's insert
  // alone passes it: 30 ms left them too little on a loaded runner, where
  // the deadline passed before the first line (CI run 49051106476,
  // 2026-12-13: nothing sent).
  test('checks the deadline before each line, and answers the rest not sent once it has passed', async () => {
    const slow = await server(1_000)
    lag = 1_100
    const response = await create(file(ticket('t1'), ticket('t2'), ticket('t3')), 'clerk', {}, 'ticket', slow)
    await slow.close()
    expect(titlesSent()).toEqual(['t1'])
    expect(statuses(response.json())).toEqual([201, 'not sent', 'not sent'])
    expect(logged.find((line) => line['msg'] === "a request creating a file's lines passed its deadline; the lines after it were not sent")).toMatchObject({
      sent: 1,
      unsent: 2,
      deadlineMs: 1_000,
    })
  })

  // Who may send a file's lines is the grant's, and the create's: a
  // person the policy lets create one at a time but not from a file, one
  // who may not create at all, and anybody on a form with no grant are
  // refused before any statement -- the description included.
  test('is 403 with no statement for a person the grant does not let through', async () => {
    for (const [token, form] of [
      ['sweeper', 'ticket'],
      ['auditor', 'ticket'],
      ['clerk', 'one-at-a-time'],
    ] as const) {
      for (const route of ['check-lines', 'create-lines']) {
        const response = await post(route, file(ticket('t1')), token, {}, form)
        expect(response.statusCode, `${route} ${token} ${form}`).toBe(403)
        expect(response.json<{ code: string }>().code).toBe('operation-denied')
      }
    }
    expect(calls).toEqual([])
  })

  // What is wrong with the body alone, the write id, and a page past its
  // bound are refused before the store is asked, nothing sent.
  test('answers a malformed body, a page and one more, a write id that is not one, and a line named twice 400, sending nothing', async () => {
    const many = {
      headers: HEADERS,
      lines: Array.from({ length: LIST_PAGE_SIZE + 1 }, (_, index) => ({ line: index + 2, cells: ticket(`t${String(index)}`) })),
    }
    const twice = {
      headers: HEADERS,
      lines: [
        { line: 2, cells: ticket('t1') },
        { line: 2, cells: ticket('t2') },
      ],
    }
    for (const payload of [{ lines: [] }, many, twice, { headers: HEADERS, lines: [{ line: 2, cells: ['t1'] }] }]) {
      expect((await create(payload)).statusCode).toBe(400)
      expect((await check(payload)).statusCode).toBe(400)
    }
    expect((await create(file(ticket('t1')), 'clerk', { 'formancy-write-id': 'not a write id' })).statusCode).toBe(400)
    expect(calls).toEqual([])
  })

  // A file whose columns cannot be given to the form's fields is refused
  // once, 422 `file-columns` with every problem, before any statement: a
  // field every create needs with no column, and a person's map that
  // gives a column a holding its field cannot have, or the wrong number
  // of columns. Watched failing with the map left out of the body's
  // reading: the bad map was ignored and the lines created by the headers.
  test('refuses a file whose columns cannot be given to the fields once, 422, naming each problem, before any statement', async () => {
    const noStatus = await create({ headers: ['title', 'note'], lines: [{ line: 2, cells: ['t1', null] }] })
    expect(noStatus.statusCode).toBe(422)
    expect(noStatus.json<{ code: string; problems: string[] }>().code).toBe('file-columns')
    const badMap = await create({ ...file(ticket('t1')), map: [{ field: 'title', holds: 'key' }, { field: 'status', holds: 'value' }, null, null] })
    expect(badMap.statusCode).toBe(422)
    expect(badMap.json<{ problems: string[] }>().problems).toEqual([
      'Column 1, “title”, is given title as a key: title is not a lookup, and its column holds its value.',
    ])
    const short = await check({ ...file(ticket('t1')), map: [{ field: 'title', holds: 'value' }] })
    // Each problem is a sentence of its own, so each has what it is made of, in the same order (0243).
    expect(short.json()).toMatchObject({
      problems: ['The map gives 1 columns where the file has 4.'],
      problemsSaid: [{ text: 'The map gives {given} columns where the file has {columns}.', values: { given: '1', columns: '4' } }],
    })
    expect(calls).toEqual([])
  })

  // A file whose headers are the person's own reads through the map the
  // person gave: the server reads each column as the map says, and a
  // column it gives no field is not written. Watched failing with the map
  // left out of the body's reading: "Subject" matched no field, and the
  // file was refused for want of a status column.
  test('reads a file through the map the request carries', async () => {
    const response = await create({
      headers: ['Subject', 'State', 'Owner', 'Comment'],
      map: [{ field: 'title', holds: 'value' }, { field: 'status', holds: 'value' }, { field: 'assignee', holds: 'key' }, null],
      lines: [{ line: 2, cells: ['t1', 'open', 'k1:5', 'not written'] }],
    })
    expect(statuses(response.json())).toEqual([201])
    expect(calls).toEqual(['describe', 'rejects k1:5', 'insert t1'])
    expect(inserts[0]?.values.map(({ name, value }) => [name, value])).toEqual([
      ['tenant_id', '1'],
      ['title', 't1'],
      ['status', 'open'],
      ['assignee_id', '5'],
    ])
  })

  // A form drift stops refuses every line alike: the request's answer,
  // once, 409, from the request's one description -- no check, no insert.
  // A first line the database refuses for what the table or the
  // connection is, likewise, once; a later line's is that line's. Watched
  // failing with the first line's `schema-changed` kept as a line's: the
  // rest were sent into the changed table.
  test('answers a form drift stops once, 409, and a first line refused for what the table is once', async () => {
    catalog = [{ ok: true, described: STATUS_GONE }]
    const drifted = await create(file(ticket('t1', 'open', null, 'k1:5'), ticket('t2')))
    expect(drifted.statusCode).toBe(409)
    expect(drifted.json()).toMatchObject({ code: 'drift', message: WRITE_REFUSED })
    expect(calls).toEqual(['describe'])
    calls = []
    outcomes.set('t1', { ok: false, code: 'schema-changed', message: 'm' })
    const changed = await create(file(ticket('t1'), ticket('t2')))
    expect(changed.statusCode).toBe(409)
    expect(changed.json<{ code: string }>().code).toBe('schema-changed')
    expect(calls).toEqual(['describe', 'insert t1'])
    calls = []
    const later = await create(file(ticket('t2'), ticket('t1'), ticket('t3')))
    expect(statuses(later.json())).toEqual([201, 409, 201])
  })

  // A create's `permission-denied` is as often the line's own row -- row
  // security refusing what its values would store, a PostgreSQL policy's
  // WITH CHECK or a SQL Server block predicate -- as the connection, whose
  // revoked grant the one description finds as drift first. So a first
  // line refused so is that line's 403, and the lines after it are sent,
  // each as a create alone would be. Watched failing with the first-line
  // rule of a deletion and a change kept for a file's lines: the request
  // answered 403 once, and t2 and t3 were never sent.
  test('answers a first line refused permission-denied as that line, and sends the rest', async () => {
    outcomes.set('t1', { ok: false, code: 'permission-denied', message: 'A security policy on this table refused the row this write would store (33504).' })
    const response = await create(file(ticket('t1'), ticket('t2'), ticket('t3')))
    expect(response.statusCode).toBe(200)
    expect(statuses(response.json())).toEqual([403, 201, 201])
    expect(response.json<{ lines: Outcome[] }>().lines[0]?.body?.code).toBe('permission-denied')
    expect(titlesSent()).toEqual(['t1', 't2', 't3'])
  })

  // A check that cannot answer refuses the request, nothing written, as a
  // create's failed check does: it fails closed (formancy.ai 0077).
  test('answers 503, nothing written, where a lookup cannot vouch for the page', async () => {
    rejectsThrows = true
    const response = await create(file(ticket('t1', 'open', null, 'k1:5')))
    expect(response.statusCode).toBe(503)
    expect(response.json<{ code: string }>().code).toBe('unavailable')
    expect(titlesSent()).toEqual([])
  })

  // A line whose insert throws is answered 500 in the server's own words,
  // the lines before it kept and nothing after it sent; the error goes to
  // the log alone.
  test('answers a line whose create throws 500 in its own words, and sends nothing after', async () => {
    throwsAt = 't2'
    const response = await create(file(ticket('t1'), ticket('t2'), ticket('t3')))
    expect(statuses(response.json())).toEqual([201, 500, 'not sent'])
    expect(response.json<{ lines: Outcome[] }>().lines[1]?.body).toEqual({
      code: 'internal',
      message: "This line's create failed in the server, and it may have been created; the operator's log says why.",
    })
    expect(response.body).not.toContain('fake adapter')
    expect(titlesSent()).toEqual(['t1', 't2'])
  })

  // A write id sent again is answered with the first sending's answer,
  // asking the database nothing -- each line's record among it -- and
  // refused with another body (0031). Watched failing with the route
  // outside `sendOnce`: the second sending inserted the lines again.
  test('answers a write id once, asking nothing again', async () => {
    const headers = { 'formancy-write-id': WRITE_ID }
    const first = await create(file(ticket('t1'), ticket('t2')), 'clerk', headers)
    const again = await create(file(ticket('t1'), ticket('t2')), 'clerk', headers)
    expect(again.json()).toEqual(first.json())
    expect(titlesSent()).toEqual(['t1', 't2'])
    const other = await create(file(ticket('t3')), 'clerk', headers)
    expect(other.json()).toMatchObject({ code: 'invalid-request', message: expect.stringMatching(/different write/) })
    expect(titlesSent()).toEqual(['t1', 't2'])
  })
})

describe("a file's lookup column of labels", () => {
  /** The file headed by the form's field keys with the assignee by its label: no column holds its key. */
  const labels = (...cells: Cells[]) => ({
    headers: ['title', 'status', 'note', 'assignee'],
    lines: cells.map((line, index) => ({ line: index + 2, cells: line })),
  })

  // A page's labels are asked once, in one statement for the field, under
  // the create's lookup filter -- the fake finds tenant 1's assignees
  // alone under it -- and each line is created with the token of the one
  // assignee its label names. That token was found under the filter a
  // check would ask, so no check asks again. Watched failing without the
  // vouching: `rejects k1:5` before the first insert.
  test('fills the lookup from its labels, asking once for the page, and checks nothing again', async () => {
    const response = await create(labels(ticket('t1', 'open', null, 'Ann'), ticket('t2', 'open', null, 'Ann'), ticket('t3', 'open', null, null)))
    expect(statuses(response.json())).toEqual([201, 201, 201])
    expect(calls).toEqual(['describe', 'byLabel Ann', 'insert t1', 'insert t2', 'insert t3'])
    expect(inserts.map((insert) => insert.values.find((value) => value.name === 'assignee_id')?.value)).toEqual(['5', '5', null])
  })

  // A label naming no assignee, another tenant's or two refuses its line
  // in a create's words, every error of it at once, and the other lines
  // are created; `check-lines` says the same and sends nothing. Another
  // tenant's label is refused as an invented one, so a probe tells them
  // apart by nothing. Watched failing with the filters left out of the
  // lookup: `Eve` named tenant 2's assignee, and its line was checked 200.
  test('refuses a line whose label names none, another tenant’s or two, and creates the rest', async () => {
    const page = labels(
      ticket('t1', 'open', null, 'Zed'),
      ticket('t2', 'open', null, 'Eve'),
      ticket('t3', 'open', null, 'Bob'),
      ticket('t4', 'open', null, 'Ann'),
    )
    const checked = await check(page)
    expect(checked.statusCode, checked.body).toBe(200)
    expect(checked.json<{ lines: Outcome[] }>().lines.map((line) => line.status)).toEqual([422, 422, 422, 200])
    expect(calls).toEqual(['describe', 'byLabel Zed | Eve | Bob | Ann'])
    calls = []
    const response = await create(page)
    expect(statuses(response.json())).toEqual([422, 422, 422, 201])
    const errors = response
      .json<{ lines: Array<{ body?: { fieldErrors?: Array<{ field: string; code: string; message: string }> } }> }>()
      .lines.map((line) => line.body?.fieldErrors)
    expect(english(errors.slice(0, 3))).toEqual([
      [{ field: 'assignee', code: 'not-an-option', message: 'This is not one of the options this form offers.' }],
      [{ field: 'assignee', code: 'not-an-option', message: 'This is not one of the options this form offers.' }],
      [{ field: 'assignee', code: 'several-options', message: 'More than one option is labelled so: a “Assignee (key)” column says which one is meant.' }],
    ])
    expect(calls).toEqual(['describe', 'byLabel Zed | Eve | Bob | Ann', 'insert t4'])
  })

  // The key's column wins: beside it the label is never read, and the
  // lookup is checked as a key column's always is. Watched failing with
  // that rule taken out of `linesColumns`: the labels were asked, and the
  // key never checked.
  test('reads the key column where the file has one, and never the labels beside it', async () => {
    const response = await create({ headers: [...HEADERS, 'assignee'], lines: [{ line: 2, cells: [...ticket('t1', 'open', null, 'k1:6'), 'Ann'] }] })
    expect(statuses(response.json())).toEqual([201])
    expect(calls).toEqual(['describe', 'rejects k1:6', 'insert t1'])
  })

  // A lookup the policy cannot scope for a create -- here its filter
  // names an attribute the person's token lacks -- refuses the request
  // once, in a create's words, as every line naming a label would be
  // refused alike: the line that leaves it empty among them, and the
  // database is asked nothing. Watched failing with the refusal read as no
  // label found: 200, the label's line 422 and the empty one created.
  test('refuses the request once where the policy cannot scope the lookup for a create', async () => {
    await store.publish('unscoped', null, bundleOf({ ...POLICY, lookups: { assignee: [{ column: 'tenant_id', attribute: 'team' }] } }))
    const page = labels(ticket('t1', 'open', null, 'Ann'), ticket('t2', 'open', null, null))
    for (const response of [await check(page, 'clerk', 'unscoped'), await create(page, 'clerk', {}, 'unscoped')]) {
      expect(response.statusCode, response.body).toBe(403)
      expect(response.json()).toMatchObject({ code: 'missing-attribute' })
    }
    expect(calls).toEqual(['describe', 'describe'])
  })

  // A lookup that cannot answer for the labels refuses the request,
  // nothing written, as a check that cannot answer does: it fails closed.
  // The log names the field and never a label, which is the person's
  // cell. One that passes the lookup deadline likewise, and the log says
  // so (0061). Watched failing with the failure read as no label found:
  // every line refused 422, and the request answered 200.
  test('answers 503, nothing written, where the labels could not be looked up or not in time', async () => {
    labelThrows = true
    const failed = await create(labels(ticket('t1', 'open', null, 'Ann')))
    expect(failed.statusCode).toBe(503)
    expect(failed.json()).toEqual({ code: 'unavailable', message: 'A label could not be looked up. Nothing was saved.' })
    expect(titlesSent()).toEqual([])
    const said = logged.filter((entry) => entry['msg'] === 'a lookup could not find a label')
    expect(said).toMatchObject([{ field: 'assignee' }])
    expect(JSON.stringify(logged)).not.toContain('Ann')

    labelThrows = false
    labelLag = 60_000
    const slow = await createDataServer({ verifyIdentity, runtime: { registry: registry(), store, lookupDeadlineMs: 20 } })
    const late = await create(labels(ticket('t1', 'open', null, 'Ann')), 'clerk', {}, 'ticket', slow)
    await slow.close()
    expect(late.statusCode).toBe(503)
    expect(titlesSent()).toEqual([])
  })
})

describe("a lost answer of a file's lines", () => {
  // The answer kept for a write id and body is read back, as sent, with
  // nothing sent again; without a write id, or with one this process never
  // answered, nothing is found and nothing is written -- a restart's or
  // another replica's answer is `not-kept`. Watched failing with `once` in
  // place of `kept`: a second process created the lines a second time.
  test('reads back what this process answered, and never creates a line', async () => {
    const headers = { 'formancy-write-id': WRITE_ID }
    const body = file(ticket('t1'), ticket('t2'))
    const first = await create(body, 'clerk', headers)
    expect(titlesSent()).toEqual(['t1', 't2'])
    calls = []
    const kept = await post('create-lines-answer', body, 'clerk', headers)
    expect(kept.statusCode).toBe(200)
    expect(kept.json()).toEqual({ status: 200, body: first.json() })
    expect(calls).toEqual([])

    const restarted = await server()
    const lost = await post('create-lines-answer', body, 'clerk', headers, 'ticket', restarted)
    await restarted.close()
    expect(lost.statusCode).toBe(404)
    expect(lost.json()).toEqual({
      code: 'not-kept',
      message: 'This server holds no answer for that request: it keeps one for 10 minutes, in the process that answered it.',
    })
    expect((await post('create-lines-answer', body, 'clerk', { 'formancy-write-id': OTHER_ID })).statusCode).toBe(404)
    expect((await post('create-lines-answer', file(ticket('t3')), 'clerk', headers)).statusCode).toBe(404)
    expect((await post('create-lines-answer', body)).statusCode).toBe(400)
    expect(calls).toEqual([])
  })

  // A sending refused whole -- drift, the file's columns, a lookup that
  // could not vouch -- created nothing, and its refusal is what was kept.
  // Read back, it is 200 with that status and body, never the refusal
  // itself: a 409 or a 503 the route answered of its own would say nothing
  // was kept, and a client would read every line whose key the database
  // numbers `unverifiable`, where the kept answer says none was created.
  // Watched failing with the kept answer sent as it was: 409.
  test('reads back a page refused whole as what was kept, never as its own refusal', async () => {
    const headers = { 'formancy-write-id': WRITE_ID }
    const body = file(ticket('t1'), ticket('t2'))
    catalog = [{ ok: true, described: STATUS_GONE }]
    const first = await create(body, 'clerk', headers)
    expect(first.statusCode).toBe(409)
    calls = []
    const kept = await post('create-lines-answer', body, 'clerk', headers)
    expect(kept.statusCode).toBe(200)
    expect(kept.json()).toEqual({ status: 409, body: first.json() })
    expect(calls).toEqual([])
  })
})

describe("checking a file's lines", () => {
  // A check says what each column and each line would do, and writes
  // nothing: each column's field or why not -- the tenant's is the
  // context's -- and each line the record its create would make, `null`
  // where the database numbers the key, or the refusal a create of it
  // alone would answer. One description and one check per lookup field,
  // as a create of the page asks. Watched failing with the page's lookup
  // check left out: no lookup was asked, and the line naming a rejected
  // assignee would have read 200.
  test('answers each column and each line, and inserts nothing', async () => {
    rejected.add('k1:666')
    const response = await check({
      headers: [...HEADERS, 'tenant_id'],
      lines: [
        { line: 2, cells: [...ticket('t1', 'open', null, 'k1:5'), '2'] },
        { line: 3, cells: [...ticket('t2', 'closed'), '2'] },
        { line: 4, cells: [...ticket('t3', 'open', null, 'k1:666'), '2'] },
      ],
    })
    expect(response.statusCode, response.body).toBe(200)
    expect(calls).toEqual(['describe', 'rejects k1:5 k1:666'])
    const { columns, lines } = response.json<{ columns: Array<{ header: string; written: boolean; reason?: string }>; lines: Outcome[] }>()
    expect(columns.map(({ header, written, reason }) => [header, written, reason ?? null])).toEqual([
      ['title', true, null],
      ['status', true, null],
      ['note', true, null],
      ['assignee (key)', true, null],
      ['tenant_id', false, 'pinned'],
    ])
    expect(lines.map(({ line, status, body }) => [line, status, body?.code ?? null])).toEqual([
      [2, 200, null],
      [3, 403, 'transition-denied'],
      [4, 422, 'invalid-values'],
    ])
    expect(lines[0]).toEqual({ line: 2, status: 200, record: null })
  })
})

/** The fields of a log line the clock and the process write, not the request. */
const PROCESS_OWN = new Set(['time', 'pid', 'hostname', 'responseTime'])

describe("the trail of a file's lines", () => {
  // One event per request: how many lines it carried; for a create, each
  // record created by its keyed hash in the order of its lines and what
  // became of each line by its code; for a check, nothing of a record.
  // Never a cell, a header or a line's number, in the trail or the log:
  // a cell is a value (0023). A sending answered again names no record
  // and no outcome: the first sending's event says them. Watched failing
  // with the trail filled on a repeat: its event named both records again.
  test('names the records created by their hashes and each line by its code, and never a cell, a header or a line number', async () => {
    outcomes.set('t8002', { ok: false, code: 'declined', reason: 'The deployment says no to this note.', message: 'm' })
    const body = {
      headers: HEADERS,
      lines: [
        { line: 7001, cells: ticket('t8001', 'open', 'a secret note') },
        { line: 7002, cells: ticket('t8002') },
        { line: 7003, cells: ticket('t8003', 'closed') },
        { line: 7004, cells: ticket('t8004') },
      ],
    }
    await check(body)
    await create(body, 'clerk', { 'formancy-write-id': WRITE_ID })
    await create(body, 'clerk', { 'formancy-write-id': WRITE_ID })
    await post('create-lines-answer', body, 'clerk', { 'formancy-write-id': WRITE_ID })
    await create(file(ticket('t1')), 'auditor')
    expect(
      events.map(({ operation, status, outcome, rows, record, records, outcomes: each, moved }) => ({
        operation,
        status,
        outcome,
        rows,
        record,
        records,
        each,
        moved,
      })),
    ).toEqual([
      { operation: 'check-lines', status: 200, outcome: 'ok', rows: 4, record: null, records: undefined, each: undefined, moved: null },
      {
        operation: 'create-lines',
        status: 200,
        outcome: 'ok',
        rows: 4,
        record: null,
        records: [recordReference(KEY, 'k1:8001'), recordReference(KEY, 'k1:8004')],
        each: ['done', 'declined', 'transition-denied', 'done'],
        moved: null,
      },
      { operation: 'create-lines', status: 200, outcome: 'repeated', rows: 4, record: null, records: [], each: null, moved: null },
      { operation: 'create-lines-answer', status: 200, outcome: 'repeated', rows: 4, record: null, records: undefined, each: undefined, moved: null },
      { operation: 'create-lines', status: 403, outcome: 'operation-denied', rows: 1, record: null, records: [], each: null, moved: null },
    ])
    // What the clock and the process write into every log line -- its time,
    // the pid, the host, how long the answer took -- is left out of the
    // search: any of them may hold a line's digits, as a time of
    // 1797474670013 held 7001 in CI on 2026-12-17.
    const said = JSON.stringify([events, logged.map((line) => Object.fromEntries(Object.entries(line).filter(([key]) => !PROCESS_OWN.has(key))))])
    for (const secret of ['a secret note', 'says no', 't8001', 'title', 'assignee (key)', '7001', '7002', '7003', '7004']) expect(said).not.toContain(secret)
    // The declined line said in the log by its code once, as a declined create alone is (0156).
    expect(logged.filter((line) => line['code'] === 'declined')).toHaveLength(1)
  })
})

describe('GET /v1/forms/:id and creating from a file', () => {
  // A host draws the button by this: true exactly where the grant lets the
  // person through and the create is offered them. Watched failing with
  // `create` left out of the served answer: every person read `undefined`.
  test('says a person may create from a file exactly where the grant and the create both hold', async () => {
    expect((await opened('ticket')).json<{ bulk: unknown }>().bulk).toEqual({ delete: false, update: null, create: true })
    expect((await opened('ticket', 'sweeper')).json<{ bulk: unknown }>().bulk).toEqual({ delete: false, update: null, create: false })
    expect((await opened('ticket', 'auditor')).json<{ bulk: unknown }>().bulk).toEqual({ delete: false, update: null, create: false })
    expect((await opened('one-at-a-time')).json<{ bulk: unknown }>().bulk).toEqual({ delete: false, update: null, create: false })
  })
})
