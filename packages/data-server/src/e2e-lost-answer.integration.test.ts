import { createSecretKey, randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EMPTY_PRESENTATION, recordToken } from '@formancy/data-core'
import type {
  ChangedAnswer,
  ChosenAnswer,
  DatabaseKind,
  FormBindings,
  FormPolicy,
  GenerationRequest,
  LinesCreated,
  MetadataSnapshot,
} from '@formancy/data-core'
import {
  actionToken,
  answerBytes,
  EDGE_VALUES,
  POSTGRES_IMAGE,
  SQLSERVER_IMAGE,
  startPostgresFixture,
  startSqlServerFixture,
  startTcpHop,
} from '@formancy/data-fixtures'
import type { PostgresFixture, SqlServerFixture, TcpHop } from '@formancy/data-fixtures'
import { createIdentityVerifier } from '@formancy/data-identity'
import { connectPostgres } from '@formancy/data-postgres'
import { connectSqlServer } from '@formancy/data-sqlserver'
import type { FormSchema } from '@formancy/spec'
import type { FastifyInstance } from 'fastify'
import { SignJWT } from 'jose'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createDataServer } from './app.js'
import type { AuditEvent, RuntimeAuditEvent } from './audit.js'
import { recordReference } from './audit.js'
import { createFileConfigurationStore } from './config-store.js'
import type { ConnectionConfig, ConnectionRegistry } from './connections.js'
import { createConnectionRegistry } from './connections.js'
import { DRIVER_FACTORIES } from './drivers.js'

/*
 * Release gate 6 (0031): a write whose answer is lost after the database
 * committed it is reported as unknown, and nothing in the product sends it
 * again. On both engines, end to end: HTTP into the real server, through the
 * real drivers and their own pools, into the shared fixture -- with a TCP hop
 * in front of each database that drops the answer to the write after the
 * database has sent it. Every byte is the driver's and the server's; only the
 * network fails, so this is not a mocked driver (0003).
 *
 * Each case marks its write with a text its answer echoes -- the order's
 * notes, the customer's name -- and the hop swallows the answer carrying it.
 * A matched answer is not yet proof of a commit (PostgreSQL sends a deferred
 * constraint's refusal after the row, P2b), so the owner's own connection,
 * which does not go through the hop, is polled until the write is visible
 * before the connection is cut. Then the hop says how many times the marker
 * crossed it towards the database: once, or something replayed it.
 *
 * Its own containers, so the rows it leaves behind are no other suite's
 * business, and its own audit sink with a key, so the trail is checked too.
 */
const SECRET = 'a-lost-answer-host-secret-of-32-bytes!'
const ISSUER = 'https://host.example'
const AUDIENCE = 'formancy-data'
const AUDIT_KEY = 'the-lost-answer-suite-audit-key'

async function token(subject: string, claims: Record<string, unknown>): Promise<string> {
  return new SignJWT({ sub: subject, ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setExpirationTime('10m')
    .sign(createSecretKey(Buffer.from(SECRET, 'utf8')))
}

/** How many rows a counting statement finds, on the owner's own connection around the hop: what the database holds, asked by somebody else. */
type Count = (connection: 'pg' | 'ms', statement: { pg: string; ms: string }, text: string) => Promise<number>

let pg: PostgresFixture
let ms: SqlServerFixture
let hops: Record<'pg' | 'ms', TcpHop>
let count: Count
/** A row of lost.removable inserted by the owner, around the hop: its id. */
let insertRemovable: (connection: 'pg' | 'ms', code: string) => Promise<string>
/** An order of the actions schema (0160), of tenant 1 through its customer, inserted by the owner around the hop: its id. */
let insertActionOrder: (connection: 'pg' | 'ms') => Promise<string>
let closeOwners: () => Promise<void>
let root: string
let registry: ConnectionRegistry
let app: FastifyInstance
let admin: string
let clerk: string
const events: AuditEvent[] = []

beforeAll(async () => {
  ;[pg, ms] = await Promise.all([startPostgresFixture(POSTGRES_IMAGE), startSqlServerFixture(SQLSERVER_IMAGE)])
  const pgUrl = new URL(pg.admin)
  hops = {
    pg: await startTcpHop({ kind: 'postgres', host: pgUrl.hostname, port: Number(pgUrl.port) }),
    ms: await startTcpHop({ kind: 'sqlserver', host: String(ms.admin.server), port: Number(ms.admin.port) }),
  }
  // The registry reaches each database through its hop, by the address an operator would write.
  const connections: ConnectionConfig[] = [
    {
      id: 'pg',
      kind: 'postgres',
      host: '127.0.0.1',
      port: hops.pg.port,
      database: pgUrl.pathname.slice(1),
      user: decodeURIComponent(pgUrl.username),
      password: 'env:PG_PASSWORD',
      schemas: ['sales'],
      tls: { enabled: false },
    },
    {
      id: 'ms',
      kind: 'sqlserver',
      host: '127.0.0.1',
      port: hops.ms.port,
      database: String(ms.admin.database),
      user: String(ms.admin.user),
      password: 'env:MS_PASSWORD',
      schemas: ['sales'],
      tls: { enabled: false, trustServerCertificate: true },
    },
  ]
  // A table whose key holds a text a delete's answer echoes (0050), and a note a change of chosen records sets (0175), in a schema of its own: `lost`.
  connections.push(
    { ...(connections[0] as ConnectionConfig), id: 'pg-lost', schemas: ['lost'] },
    { ...(connections[1] as ConnectionConfig), id: 'ms-lost', schemas: ['lost'] },
  )
  // The actions schema every fixture loads (0160), whose close_order an order's action runs (0161).
  connections.push(
    { ...(connections[0] as ConnectionConfig), id: 'pg-actions', schemas: ['actions'] },
    { ...(connections[1] as ConnectionConfig), id: 'ms-actions', schemas: ['actions'] },
  )
  registry = createConnectionRegistry(connections, DRIVER_FACTORIES, {
    env: { PG_PASSWORD: decodeURIComponent(pgUrl.password), MS_PASSWORD: String(ms.admin.password) },
    readFile: async () => '',
  })

  // The owners' own connections, straight to the databases.
  const pgOwner = connectPostgres({
    host: pgUrl.hostname,
    port: Number(pgUrl.port),
    database: pgUrl.pathname.slice(1),
    user: decodeURIComponent(pgUrl.username),
    password: decodeURIComponent(pgUrl.password),
    tls: { enabled: false, rejectUnauthorized: false },
  })
  const msOwner = await connectSqlServer({
    host: String(ms.admin.server),
    port: Number(ms.admin.port),
    database: String(ms.admin.database),
    user: String(ms.admin.user),
    password: String(ms.admin.password),
    encrypt: false,
    trustServerCertificate: true,
  })
  await pgOwner.unsafe(
    'create schema lost; create table lost.removable (id integer generated always as identity, code varchar(100) not null, note varchar(100) null, version integer not null default 1, primary key (id, code))',
  )
  await msOwner.request().batch('create schema lost')
  await msOwner
    .request()
    .batch(
      'create table lost.removable (id int identity(1, 1) not null, code nvarchar(100) not null, note nvarchar(100) null, version int not null constraint df_lost_removable_version default 1, constraint pk_lost_removable primary key (id, code))',
    )
  insertRemovable = async (connection, code) => {
    if (connection === 'pg')
      return (await pgOwner.unsafe<Array<{ id: string }>>('insert into lost.removable (code) values ($1) returning id::text as id', [code]))[0]?.id ?? ''
    return String(
      (await msOwner.request().input('code', code).query<{ id: number }>('insert into lost.removable (code) output inserted.id values (@code)')).recordset[0]
        ?.id,
    )
  }
  insertActionOrder = async (connection) => {
    if (connection === 'pg') {
      const [customer] = await pgOwner.unsafe<Array<{ id: string }>>(
        "insert into actions.customer (tenant_id, name) values (1, 'Customer') returning id::text as id",
      )
      const [order] = await pgOwner.unsafe<Array<{ id: string }>>(
        'insert into actions."order" (customer_id, amount) values ($1::bigint, 12.50) returning id::text as id',
        [customer?.id ?? ''],
      )
      return order?.id ?? ''
    }
    const customer = await msOwner.request().query<{ id: string }>("insert into actions.customer (tenant_id, name) output inserted.id values (1, N'Customer')")
    const order = await msOwner
      .request()
      .input('customer', String(customer.recordset[0]?.id))
      .query<{ id: string }>('insert into actions.[order] (customer_id, amount) output inserted.id values (cast(@customer as bigint), 12.50)')
    return String(order.recordset[0]?.id)
  }
  count = async (connection, statement, text) => {
    if (connection === 'pg') return (await pgOwner.unsafe<Array<{ n: number }>>(statement.pg, [text]))[0]?.n ?? 0
    return (await msOwner.request().input('text', text).query<{ n: number }>(statement.ms)).recordset[0]?.n ?? 0
  }
  closeOwners = async () => {
    await pgOwner.end({ timeout: 5 })
    await msOwner.close()
  }

  root = await mkdtemp(join(tmpdir(), 'formancy-data-lost-answer-'))
  const store = createFileConfigurationStore(root)
  const verifyIdentity = await createIdentityVerifier({
    key: { kind: 'secret', secret: SECRET },
    issuer: ISSUER,
    audience: AUDIENCE,
    attributes: { tenant: 'tid' },
  })
  app = await createDataServer({
    verifyIdentity,
    // One sink for both planes, as main.ts wires it; the trail below narrows on `plane`.
    admin: { registry, store, adminRoles: ['data-admin'], audit: { sink: (event) => void events.push(event) } },
    runtime: { registry, store, audit: { sink: (event) => void events.push(event), key: AUDIT_KEY } },
  })
  admin = await token('admin-1', { roles: ['data-admin'] })
  clerk = await token('clerk-1', { roles: ['clerk'], tid: 1 })
})

// The product's own shutdown, awaited, after answers were lost under it: a
// server that cannot close after a cut hangs a rolling deploy. postgres.js
// 3.4.9 keeps a query that failed with its connection as that connection's
// current one, and `end()` without a timeout waits on it for ever; the
// PostgreSQL adapter bounds it at CLOSE_GRACE, five seconds (0031). The hook
// allows longer than that, so a regression in the bound fails here rather
// than being given up on.
afterAll(async () => {
  await app?.close()
  await registry?.close()
  await closeOwners?.()
  await Promise.all([hops?.pg.close(), hops?.ms.close()])
  await Promise.all([pg?.stop(), ms?.stop()])
  await rm(root, { recursive: true, force: true })
}, 60_000)

const call = (url: string, bearer: string, payload: unknown) =>
  app.inject({ method: 'POST', url, headers: { authorization: `Bearer ${bearer}` }, payload: payload as Record<string, unknown> })

interface Proposal {
  form: FormSchema
  bindings: FormBindings
  snapshot: MetadataSnapshot
  generation: GenerationRequest
}

/** A proposal published as proposed: format 2, nothing chosen over the generated base (0030); e2e.integration's helper. */
function asProposed(connection: string, { form, bindings, snapshot, generation }: Proposal, policy: FormPolicy) {
  return { format: 2, connection, generation, base: form, presentation: EMPTY_PRESENTATION, form, bindings, policy, snapshot }
}

/** A clerk of a tenant may do what the form offers, on the fields it writes. */
function clerkPolicy(bindings: FormBindings): FormPolicy {
  const fields = bindings.fields
  return {
    version: 1,
    operations: { read: ['clerk'], create: ['clerk'], update: bindings.operations.update ? ['clerk'] : [] },
    fields: Object.fromEntries(
      fields.map((binding) => [binding.field, { read: ['clerk'], write: binding.writes.create || binding.writes.update ? ['clerk'] : [] }]),
    ),
    rowFilters: [{ column: 'tenant_id', attribute: 'tenant' }],
    lookups: Object.fromEntries(
      fields.filter((binding) => binding.kind === 'lookup').map((binding) => [binding.field, [{ column: 'tenant_id', attribute: 'tenant' }]]),
    ),
  }
}

async function publish(connection: string, formId: string, generation: Record<string, unknown>): Promise<void> {
  const proposal = await call('/v1/form-proposals', admin, { connection, formId, ...generation })
  expect(proposal.statusCode, proposal.body).toBe(200)
  const proposed = proposal.json<Proposal>()
  const published = await call(`/v1/forms/${formId}/versions`, admin, {
    expectedBase: null,
    bundle: asProposed(connection, proposed, clerkPolicy(proposed.bindings)),
  })
  expect(published.statusCode, published.body).toBe(201)
}

/** A form whose clerks may read and delete every row, one at a time or the chosen ones together (0173): lost.removable has no tenant (0050). */
async function publishDeleting(connection: string, formId: string, generation: Record<string, unknown>): Promise<void> {
  const proposal = await call('/v1/form-proposals', admin, { connection, formId, ...generation })
  expect(proposal.statusCode, proposal.body).toBe(200)
  const proposed = proposal.json<Proposal>()
  expect(proposed.bindings.operations.delete).toBe(true)
  const policy: FormPolicy = {
    version: 1,
    operations: { read: ['clerk'], create: [], update: [], delete: ['clerk'] },
    fields: Object.fromEntries(proposed.bindings.fields.map((binding) => [binding.field, { read: ['clerk'], write: [] }])),
    rowFilters: [],
    lookups: {},
    bulk: { delete: { roles: ['clerk'] } },
  }
  const published = await call(`/v1/forms/${formId}/versions`, admin, { expectedBase: null, bundle: asProposed(connection, proposed, policy) })
  expect(published.statusCode, published.body).toBe(201)
}

/** A form whose clerks may read every row of lost.removable and change its note, one record at a time or the chosen ones together (0175). */
async function publishChanging(connection: string, formId: string, generation: Record<string, unknown>): Promise<void> {
  const proposal = await call('/v1/form-proposals', admin, { connection, formId, ...generation })
  expect(proposal.statusCode, proposal.body).toBe(200)
  const proposed = proposal.json<Proposal>()
  expect(proposed.bindings.operations.update).toBe(true)
  const policy: FormPolicy = {
    version: 1,
    operations: { read: ['clerk'], create: [], update: ['clerk'] },
    fields: Object.fromEntries(
      proposed.bindings.fields.map((binding) => [binding.field, { read: ['clerk'], write: binding.field === 'note' ? ['clerk'] : [] }]),
    ),
    rowFilters: [],
    lookups: {},
    bulk: { update: { roles: ['clerk'], fields: ['note'] } },
  }
  const published = await call(`/v1/forms/${formId}/versions`, admin, { expectedBase: null, bundle: asProposed(connection, proposed, policy) })
  expect(published.statusCode, published.body).toBe(201)
}

/** A form whose clerks create orders of their tenant one at a time, and from a file's lines (0183). */
async function publishCreatingLines(connection: string, formId: string, generation: Record<string, unknown>): Promise<void> {
  const proposal = await call('/v1/form-proposals', admin, { connection, formId, ...generation })
  expect(proposal.statusCode, proposal.body).toBe(200)
  const proposed = proposal.json<Proposal>()
  const policy: FormPolicy = { ...clerkPolicy(proposed.bindings), bulk: { create: { roles: ['clerk'] } } }
  const published = await call(`/v1/forms/${formId}/versions`, admin, { expectedBase: null, bundle: asProposed(connection, proposed, policy) })
  expect(published.statusCode, published.body).toBe(201)
}

/** `promise`, or a failure that says what never happened -- a hop that never matched is a reason, not a timeout. */
async function bounded<T>(promise: Promise<T>, what: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(what)), 20_000)))
  try {
    return await Promise.race([promise, late])
  } finally {
    clearTimeout(timer)
  }
}

/** Polls until `check` passes: a write committed on another connection is visible when it is, not after a sleep. */
async function eventually(check: () => Promise<void>): Promise<void> {
  const deadline = Date.now() + 20_000
  for (;;) {
    try {
      await check()
      return
    } catch (error) {
      if (Date.now() > deadline) throw error
      await new Promise((resolve) => setTimeout(resolve, 25))
    }
  }
}

const REMOVABLE_NOTED = {
  pg: 'select count(*)::int as n from lost.removable where note = $1',
  ms: 'select count(*) as n from lost.removable where note = @text',
}
const REMOVABLE_CODED = {
  pg: 'select count(*)::int as n from lost.removable where code = $1',
  ms: 'select count(*) as n from lost.removable where code = @text',
}
const ORDERS_WITH_NOTES = {
  pg: 'select count(*)::int as n from sales."order" where notes = $1',
  ms: 'select count(*) as n from sales.[order] where notes = @text',
}
/** Orders of the actions schema closed with this note, the run's version moved by one: what a committed run of close leaves. */
const ACTION_ORDERS_CLOSED = {
  pg: 'select count(*)::int as n from actions."order" where note = $1 and status = \'closed\' and version = 2',
  ms: "select count(*) as n from actions.[order] where note = @text and status = N'closed' and version = 2",
}
const CUSTOMERS_NAMED = {
  pg: 'select count(*)::int as n from sales.customer where name = $1',
  ms: 'select count(*) as n from sales.customer where name = @text',
}

/** close_order of the actions schema (0160), as each engine's catalog names it -- `numeric` quoted, as PostgreSQL's quote_ident spells a type name that is a keyword -- bound with one value from each kind of source. */
const CLOSE_ACTION = {
  postgres: {
    name: 'close',
    routine: { schema: 'actions', name: 'close_order', signature: 'pg_catalog.int8, pg_catalog.text, pg_catalog.text, pg_catalog."numeric", pg_catalog.int4' },
    scope: 'record',
    parameters: [
      { parameter: 'p_order', from: { key: 'id' } },
      { parameter: 'p_note', from: { input: 'note' } },
      { parameter: 'p_actor', from: { actor: 'id' } },
      { parameter: 'p_amount', from: { field: 'amount' } },
      { parameter: 'p_tenant', from: { attribute: 'tenant' } },
    ],
  },
  sqlserver: {
    name: 'close',
    routine: { schema: 'actions', name: 'close_order', signature: '' },
    scope: 'record',
    parameters: [
      { parameter: '@p_order', from: { key: 'id' } },
      { parameter: '@p_note', from: { input: 'note' } },
      { parameter: '@p_actor', from: { actor: 'id' } },
      { parameter: '@p_amount', from: { field: 'amount' } },
      { parameter: '@p_tenant', from: { attribute: 'tenant' } },
    ],
  },
} as const

describe.each([
  { engine: 'PostgreSQL', connection: 'pg' as const, kind: 'postgres' as DatabaseKind, versionColumn: 'row_version', customerNo: 5101 },
  { engine: 'SQL Server', connection: 'ms' as const, kind: 'sqlserver' as DatabaseKind, versionColumn: undefined, customerNo: 5102 },
])('an answer lost after the commit on $engine', ({ engine, connection, kind, versionColumn, customerNo }) => {
  const orderForm = `${connection}-order`
  const customerForm = `${connection}-customer`
  let customerToken: string
  let source: string

  beforeAll(async () => {
    await publish(connection, orderForm, {
      root: { schema: 'sales', name: 'order' },
      title: 'Order',
      lookups: [{ foreignKey: 'fk_order_customer', display: ['name'] }],
      ...(versionColumn === undefined ? {} : { versionColumn }),
    })
    // A customer is named by its tenant, pinned from the token, and a number the clerk types.
    await publish(connection, customerForm, { root: { schema: 'sales', name: 'customer' }, title: 'Customer', lookups: [], pinned: ['tenant_id'] })
    source = (await app.inject({ method: 'GET', url: `/v1/forms/${orderForm}`, headers: { authorization: `Bearer ${clerk}` } }))
      .json()
      .form.model.fields.find((field: { key: string }) => field.key === 'customer').optionsSource as string
    customerToken = (await call(`/v1/forms/${orderForm}/lookups/${source}/query`, clerk, { operation: 'create', search: 'Muster' })).json().rows[0]
      .token as string
  })

  /**
   * Sends `write` with its answer swallowed by the hop, waits until the owner
   * sees what it wrote, and only then cuts the connection that carried it.
   * Returns the server's answer and how often `marker` has gone to the
   * database: a count that is read when asked, so a case can ask again later.
   */
  async function sentAndLost(marker: string, visible: () => Promise<void>, write: () => ReturnType<typeof call>) {
    const hop = hops[connection]
    const bytes = answerBytes(kind, marker)
    const sent = hop.countSent(bytes)
    const lost = hop.swallowAnswersFrom(bytes)
    const pending = write()
    await bounded(lost.matched, `the marker never appeared in an answer on ${engine}`)
    await eventually(visible)
    lost.cut()
    const response = await pending
    return { response, sent }
  }

  // Gate 6's no-replay proof. An order's key is numbered by the database, so
  // the 502 cannot name it; and the database was asked once -- a server that
  // tried again on a lost answer would have made a second order, which the
  // marker would have crossed the hop a second time to make. Counted twice:
  // as the 502 arrives, and again after one more round trip through the same
  // engine's pool, so a retry the product scheduled for after answering --
  // a timer, a background job -- has had its turn on the wire too.
  test('an order create is 502 with no record, sent once, and exactly one order exists', async () => {
    const notes = `lost create ${connection} ${String(Date.now())}`
    const { response, sent } = await sentAndLost(
      notes,
      async () => expect(await count(connection, ORDERS_WITH_NOTES, notes)).toBe(1),
      () =>
        call(`/v1/forms/${orderForm}/records/create`, clerk, {
          answers: { customer: customerToken, order_date: EDGE_VALUES.orderDate, status: 'placed', amount: '1', notes },
        }),
    )
    expect(response.statusCode, response.body).toBe(502)
    expect(response.json()).toMatchObject({ code: 'unknown-outcome', operation: 'create', record: null, version: null })
    expect(sent()).toBe(1)
    const after = await call(`/v1/forms/${orderForm}/lookups/${source}/query`, clerk, { operation: 'create', search: 'Muster' })
    expect(after.statusCode, after.body).toBe(200)
    expect(sent()).toBe(1)
    expect(await count(connection, ORDERS_WITH_NOTES, notes)).toBe(1)
  })

  // An update protects itself: the version it sent is in the one guarded
  // statement. The 502 hands back both, the change is stored, and saving
  // again with that version is refused as stale -- stored at most once,
  // which is what makes "Saving again is safe" a true sentence.
  test('an order update is 502 with its record and version, is stored once, and a resend is stale', async () => {
    const created = await call(`/v1/forms/${orderForm}/records/create`, clerk, {
      answers: { customer: customerToken, order_date: EDGE_VALUES.orderDate, status: 'placed', amount: '2', notes: 'before' },
    })
    expect(created.statusCode, created.body).toBe(201)
    const { record, version, answers } = created.json<{ record: string; version: string; answers: Record<string, unknown> }>()
    const notes = `lost update ${connection} ${String(Date.now())}`
    const { response, sent } = await sentAndLost(
      notes,
      async () => expect(await count(connection, ORDERS_WITH_NOTES, notes)).toBe(1),
      () => call(`/v1/forms/${orderForm}/records/update`, clerk, { record, version, answers: { ...answers, notes } }),
    )
    expect(response.statusCode, response.body).toBe(502)
    expect(response.json()).toMatchObject({ code: 'unknown-outcome', operation: 'update', record, version })
    expect(sent()).toBe(1)

    const read = await call(`/v1/forms/${orderForm}/records/read`, clerk, { record })
    expect(read.statusCode, read.body).toBe(200)
    expect(read.json().answers.notes).toBe(notes)
    expect(read.json().version).not.toBe(version)
    const again = await call(`/v1/forms/${orderForm}/records/update`, clerk, { record, version, answers: { ...answers, notes } })
    expect(again.statusCode, again.body).toBe(409)
    expect(again.json()).toMatchObject({ code: 'stale' })

    const trail = events.filter(
      (event): event is RuntimeAuditEvent => event.plane === 'runtime' && event.form === orderForm && event.record === recordReference(AUDIT_KEY, record),
    )
    expect(trail.map(({ operation, status, outcome }) => ({ operation, status, outcome }))).toEqual([
      { operation: 'create', status: 201, outcome: 'ok' },
      { operation: 'update', status: 502, outcome: 'unknown-outcome' },
      { operation: 'read', status: 200, outcome: 'ok' },
      { operation: 'update', status: 409, outcome: 'stale' },
    ])
  })

  // A customer's key is in the insert -- the pinned tenant and the number
  // typed -- so the 502 names it, the host can read it by that token and
  // find it, and a second create of it is refused by the key: the token the
  // server promised is the one the stored row has (intendedRecord).
  test('a customer create is 502 with the record it made, which reads back, and a second create is refused', async () => {
    const name = `Lost Kunde ${connection} ${String(Date.now())}`
    const { response, sent } = await sentAndLost(
      name,
      async () => expect(await count(connection, CUSTOMERS_NAMED, name)).toBe(1),
      () => call(`/v1/forms/${customerForm}/records/create`, clerk, { answers: { customer_no: customerNo, name } }),
    )
    const record = `k1:1,${String(customerNo)}`
    expect(response.statusCode, response.body).toBe(502)
    expect(response.json()).toMatchObject({ code: 'unknown-outcome', operation: 'create', record, version: null })
    expect(sent()).toBe(1)

    const read = await call(`/v1/forms/${customerForm}/records/read`, clerk, { record })
    expect(read.statusCode, read.body).toBe(200)
    expect(read.json()).toMatchObject({ record, answers: { name } })
    const twice = await call(`/v1/forms/${customerForm}/records/create`, clerk, { answers: { customer_no: customerNo, name } })
    expect(twice.statusCode, twice.body).toBe(422)
    expect(twice.json()).toMatchObject({ code: 'unique-violation' })
    expect(await count(connection, CUSTOMERS_NAMED, name)).toBe(1)

    // The trail names the lost create's record as the read that settles it
    // does. The refused second create names none: a create is named by what
    // it made, or by what it would have made when that is unknown.
    const trail = events.filter(
      (event): event is RuntimeAuditEvent => event.plane === 'runtime' && event.form === customerForm && event.record === recordReference(AUDIT_KEY, record),
    )
    expect(trail.map(({ operation, status, outcome }) => ({ operation, status, outcome }))).toEqual([
      { operation: 'create', status: 502, outcome: 'unknown-outcome' },
      { operation: 'read', status: 200, outcome: 'ok' },
    ])
  })

  // A delete protects itself as an update does (0050): the version it sent
  // is in the one guarded statement, and the key it names -- a numbered id
  // and a fresh UUID, the marker the statement's answer echoes -- is never
  // another record's. The 502 hands back both, the row is gone, the
  // database was asked once, and deleting again with that version is not
  // found and deletes nothing else. The trail names the record twice, by
  // its keyed hash (watched failing with the route asking the adapter again
  // after a lost answer: the second statement found nothing, and the person
  // was told 404 about a record the first one had deleted).
  test('a delete is 502 with its record and version, sent once, the row gone, and a resend is not found', async () => {
    const formId = `${connection}-removable-lost`
    await publishDeleting(`${connection}-lost`, formId, {
      root: { schema: 'lost', name: 'removable' },
      title: 'Removable',
      lookups: [],
      versionColumn: 'version',
    })
    const code = randomUUID()
    const id = await insertRemovable(connection, code)
    const token = recordToken(['id', 'code'], { id, code })
    if (!token.ok) throw new Error(token.message)
    const record = token.token
    const { response, sent } = await sentAndLost(
      code,
      async () => expect(await count(connection, REMOVABLE_CODED, code)).toBe(0),
      () => call(`/v1/forms/${formId}/records/delete`, clerk, { record, version: '1' }),
    )
    expect(response.statusCode, response.body).toBe(502)
    expect(response.json()).toMatchObject({ code: 'unknown-outcome', operation: 'delete', record, version: '1' })
    expect(sent()).toBe(1)

    const again = await call(`/v1/forms/${formId}/records/delete`, clerk, { record, version: '1' })
    expect([again.statusCode, again.json()]).toEqual([404, { code: 'not-found', message: 'No such record.' }])
    expect(await count(connection, REMOVABLE_CODED, code)).toBe(0)
    const trail = events.filter(
      (event): event is RuntimeAuditEvent => event.plane === 'runtime' && event.form === formId && event.record === recordReference(AUDIT_KEY, record),
    )
    expect(trail.map(({ operation, status, outcome }) => ({ operation, status, outcome }))).toEqual([
      { operation: 'delete', status: 502, outcome: 'unknown-outcome' },
      { operation: 'delete', status: 404, outcome: 'not-found' },
    ])
  })

  // Chosen records deleted together (0173), the answer to the second
  // record's delete lost after the database deleted it: the first is
  // answered deleted, the second as a delete alone whose answer was lost
  // is -- 502 naming it with the version sent, inside the request's 200 --
  // and the third is not sent, since the connection is in doubt, and stays.
  // The second's marker crossed the hop once, and the third's never, both
  // counted again after one more round trip: the server sent nothing
  // again. A new request with the two left sends the second a delete of
  // its own, answered not found, and deletes the third. The trail names
  // the records each time, and what became of each. A loop that went on
  // past the unknown outcome would have deleted the third and counted its
  // marker.
  test('a delete of chosen records is the lost record’s 502, the records after it not sent, and nothing sent again', async () => {
    const formId = `${connection}-removable-chosen-lost`
    await publishDeleting(`${connection}-lost`, formId, {
      root: { schema: 'lost', name: 'removable' },
      title: 'Removable',
      lookups: [],
      versionColumn: 'version',
    })
    const codes = [randomUUID(), randomUUID(), randomUUID()]
    const records: Array<{ record: string; version: string }> = []
    for (const code of codes) {
      const made = recordToken(['id', 'code'], { id: await insertRemovable(connection, code), code })
      if (!made.ok) throw new Error(made.message)
      records.push({ record: made.token, version: '1' })
    }
    const [first, second, third] = records as [(typeof records)[0], (typeof records)[0], (typeof records)[0]]
    const thirdSent = hops[connection].countSent(answerBytes(kind, codes[2] as string))
    const { response, sent } = await sentAndLost(
      codes[1] as string,
      async () => expect(await count(connection, REMOVABLE_CODED, codes[1] as string)).toBe(0),
      () => call(`/v1/forms/${formId}/records/delete-chosen`, clerk, { records }),
    )
    expect(response.statusCode, response.body).toBe(200)
    expect(response.json<ChosenAnswer>().records).toEqual([
      { sent: true, status: 200, body: { record: first.record, deleted: true } },
      { sent: true, status: 502, body: expect.objectContaining({ code: 'unknown-outcome', operation: 'delete', record: second.record, version: '1' }) },
      { sent: false },
    ])
    expect(sent()).toBe(1)
    expect(thirdSent()).toBe(0)
    expect(await count(connection, REMOVABLE_CODED, codes[0] as string)).toBe(0)
    expect(await count(connection, REMOVABLE_CODED, codes[2] as string)).toBe(1)
    // Counted again after one more round trip through the same pool -- a
    // read of the first record, which names neither marker -- so a send
    // scheduled for after the answer has had its turn on the wire too.
    const read = await call(`/v1/forms/${formId}/records/read`, clerk, { record: first.record })
    expect(read.statusCode, read.body).toBe(404)
    expect({ sent: sent(), thirdSent: thirdSent() }).toEqual({ sent: 1, thirdSent: 0 })

    // The new request sends the second record a delete of its own, which
    // carries its marker again: counted afresh, from here, and not against
    // the lost one, whose count ends above.
    const resent = hops[connection].countSent(answerBytes(kind, codes[1] as string))
    const again = await call(`/v1/forms/${formId}/records/delete-chosen`, clerk, { records: [second, third] })
    expect(again.statusCode, again.body).toBe(200)
    expect(again.json<ChosenAnswer>().records.map((outcome) => (outcome.sent ? outcome.status : 'not sent'))).toEqual([404, 200])
    expect(resent()).toBeGreaterThanOrEqual(1)
    expect(await count(connection, REMOVABLE_CODED, codes[2] as string)).toBe(0)
    const trail = events.filter((event): event is RuntimeAuditEvent => event.plane === 'runtime' && event.form === formId)
    expect(trail.map(({ operation, status, outcome, records: named, outcomes }) => ({ operation, status, outcome, records: named, outcomes }))).toEqual([
      {
        operation: 'delete-chosen',
        status: 200,
        outcome: 'ok',
        records: records.map(({ record }) => recordReference(AUDIT_KEY, record)),
        outcomes: ['done', 'unknown-outcome', 'not-sent'],
      },
      { operation: 'read', status: 404, outcome: 'not-found' },
      {
        operation: 'delete-chosen',
        status: 200,
        outcome: 'ok',
        records: [second, third].map(({ record }) => recordReference(AUDIT_KEY, record)),
        outcomes: ['not-found', 'done'],
      },
    ])
  })

  // Chosen records changed together (0175), the answer to the second
  // record's update lost after the database stored it. Every record takes
  // the same note, which is the marker, so the first is one somebody
  // changed since it was read: it is stale by the read before its update,
  // which is not sent (0224), and the first statement to carry the note is
  // the second's. The first
  // is answered stale, the second as an update alone whose answer was lost
  // is -- 502 naming it with the version sent, inside the request's 200 --
  // and the third is not sent, since the connection is in doubt, and keeps
  // its note. The note crossed the hop once, in the second record's
  // update, and the third's code never -- it was neither read
  // nor updated -- both counted again after one more round trip: the
  // server sent nothing again. A new request with the two left sends the
  // note again, counted afresh, the second answered stale and not sent --
  // stored once -- and the third changed. A loop that went on past the unknown outcome
  // would have changed the third and counted its code.
  test('a change of chosen records is the lost record’s 502, the records after it not sent, and nothing sent again', async () => {
    const formId = `${connection}-removable-changed-lost`
    await publishChanging(`${connection}-lost`, formId, {
      root: { schema: 'lost', name: 'removable' },
      title: 'Removable',
      lookups: [],
      versionColumn: 'version',
    })
    const codes = [randomUUID(), randomUUID(), randomUUID()]
    const records: Array<{ record: string; version: string }> = []
    for (const code of codes) {
      const made = recordToken(['id', 'code'], { id: await insertRemovable(connection, code), code })
      if (!made.ok) throw new Error(made.message)
      records.push({ record: made.token, version: '1' })
    }
    const [first, second, third] = records as [(typeof records)[0], (typeof records)[0], (typeof records)[0]]
    const since = await call(`/v1/forms/${formId}/records/update`, clerk, { ...first, answers: { note: 'changed by somebody since' } })
    expect(since.statusCode, since.body).toBe(200)
    const note = `lost change ${connection} ${String(Date.now())}`
    const thirdSent = hops[connection].countSent(answerBytes(kind, codes[2] as string))
    const { response, sent } = await sentAndLost(
      note,
      async () => expect(await count(connection, REMOVABLE_NOTED, note)).toBe(1),
      () => call(`/v1/forms/${formId}/records/update-chosen`, clerk, { records, answers: { note } }),
    )
    expect(response.statusCode, response.body).toBe(200)
    expect(response.json<ChangedAnswer>().records).toEqual([
      { sent: true, status: 409, body: expect.objectContaining({ code: 'stale' }) },
      { sent: true, status: 502, body: expect.objectContaining({ code: 'unknown-outcome', operation: 'update', record: second.record, version: '1' }) },
      { sent: false },
    ])
    expect({ sent: sent(), thirdSent: thirdSent() }).toEqual({ sent: 1, thirdSent: 0 })
    expect(await count(connection, REMOVABLE_NOTED, note)).toBe(1)
    // Counted again after one more round trip through the same pool -- a
    // read of the first record, which names neither marker.
    const read = await call(`/v1/forms/${formId}/records/read`, clerk, { record: first.record })
    expect(read.statusCode, read.body).toBe(200)
    expect({ sent: sent(), thirdSent: thirdSent() }).toEqual({ sent: 1, thirdSent: 0 })

    // The new request sends the note again, once, for the third record: the
    // second is stale by the read before it. Counted afresh, from here, and
    // not against the lost one, whose count ends above.
    const resent = hops[connection].countSent(answerBytes(kind, note))
    const again = await call(`/v1/forms/${formId}/records/update-chosen`, clerk, { records: [second, third], answers: { note } })
    expect(again.statusCode, again.body).toBe(200)
    expect(again.json<ChangedAnswer>().records.map((outcome) => (outcome.sent ? outcome.status : 'not sent'))).toEqual([409, 200])
    expect(resent()).toBe(1)
    expect(await count(connection, REMOVABLE_NOTED, note)).toBe(2)
    const trail = events.filter((event): event is RuntimeAuditEvent => event.plane === 'runtime' && event.form === formId)
    expect(trail.map(({ operation, status, outcome, records: named, outcomes }) => ({ operation, status, outcome, records: named, outcomes }))).toEqual([
      { operation: 'update', status: 200, outcome: 'ok', records: undefined, outcomes: undefined },
      {
        operation: 'update-chosen',
        status: 200,
        outcome: 'ok',
        records: records.map(({ record }) => recordReference(AUDIT_KEY, record)),
        outcomes: ['stale', 'unknown-outcome', 'not-sent'],
      },
      { operation: 'read', status: 200, outcome: 'ok', records: undefined, outcomes: undefined },
      {
        operation: 'update-chosen',
        status: 200,
        outcome: 'ok',
        records: [second, third].map(({ record }) => recordReference(AUDIT_KEY, record)),
        outcomes: ['stale', 'done'],
      },
    ])
  })

  // A page of a file's lines (0183), the answer to the second line's
  // insert lost after the database stored it. Each line's notes are its
  // marker. The second line is answered as a create alone whose answer was
  // lost is -- 502, no record, since the database numbers the key --
  // inside the request's 200, and the third is not sent, since the
  // connection is in doubt. Then the person's page asks what that sending
  // was answered, with its write id and body: this process kept it and
  // answers it again, its status and body, and nothing crosses the hop --
  // the lost line's marker still once, the third's never, each counted
  // again after the answer. A second process, a new server on the same
  // database and store, kept
  // nothing and says so, 404 `not-kept`, sending nothing either. Watched
  // failing with `once` in place of `kept`: the second process created the
  // three lines again, each 201.
  test('a page of a file’s lines is the lost line’s 502, the lines after it not sent, and its answer read back without sending', async () => {
    const formId = `${connection}-order-lines-lost`
    await publishCreatingLines(connection, formId, {
      root: { schema: 'sales', name: 'order' },
      title: 'Order',
      lookups: [{ foreignKey: 'fk_order_customer', display: ['name'] }],
      ...(versionColumn === undefined ? {} : { versionColumn }),
    })
    const markers = [randomUUID(), randomUUID(), randomUUID()]
    const body = {
      headers: ['customer (key)', 'order_date', 'status', 'amount', 'notes'],
      lines: markers.map((notes, index) => ({ line: index + 2, cells: [customerToken, EDGE_VALUES.orderDate, 'placed', '3', notes] })),
    }
    const id = { 'formancy-write-id': randomUUID().replaceAll('-', '') }
    const send = (route: string, on: FastifyInstance = app) =>
      on.inject({ method: 'POST', url: `/v1/forms/${formId}/records/${route}`, headers: { authorization: `Bearer ${clerk}`, ...id }, payload: body })
    const thirdSent = hops[connection].countSent(answerBytes(kind, markers[2] as string))
    const { response, sent } = await sentAndLost(
      markers[1] as string,
      async () => expect(await count(connection, ORDERS_WITH_NOTES, markers[1] as string)).toBe(1),
      () => send('create-lines'),
    )
    expect(response.statusCode, response.body).toBe(200)
    const answer = response.json<LinesCreated>()
    expect(answer.lines).toEqual([
      { line: 2, sent: true, status: 201, body: expect.objectContaining({ answers: expect.objectContaining({ notes: markers[0] }) }) },
      { line: 3, sent: true, status: 502, body: expect.objectContaining({ code: 'unknown-outcome', operation: 'create', record: null, version: null }) },
      { line: 4, sent: false },
    ])
    expect({ sent: sent(), thirdSent: thirdSent() }).toEqual({ sent: 1, thirdSent: 0 })

    const kept = await send('create-lines-answer')
    expect(kept.statusCode, kept.body).toBe(200)
    expect(kept.json()).toEqual({ status: 200, body: answer })

    const elsewhere = await createDataServer({
      verifyIdentity: await createIdentityVerifier({
        key: { kind: 'secret', secret: SECRET },
        issuer: ISSUER,
        audience: AUDIENCE,
        attributes: { tenant: 'tid' },
      }),
      runtime: { registry, store: createFileConfigurationStore(root), audit: { sink: (event) => void events.push(event), key: AUDIT_KEY } },
    })
    const notKept = await send('create-lines-answer', elsewhere)
    await elsewhere.close()
    expect(notKept.statusCode, notKept.body).toBe(404)
    expect(notKept.json()).toMatchObject({ code: 'not-kept' })

    // Counted again after one more round trip through the same pool, so a
    // send scheduled for after the answer has had its turn on the wire too.
    const after = await call(`/v1/forms/${formId}/lookups/${source}/query`, clerk, { operation: 'create', search: 'Muster' })
    expect(after.statusCode, after.body).toBe(200)
    expect({ sent: sent(), thirdSent: thirdSent() }).toEqual({ sent: 1, thirdSent: 0 })
    expect(await Promise.all(markers.map((marker) => count(connection, ORDERS_WITH_NOTES, marker)))).toEqual([1, 1, 0])

    const record = (answer.lines[0] as { body: { record: string } }).body.record
    const trail = events.filter((event): event is RuntimeAuditEvent => event.plane === 'runtime' && event.form === formId && event.operation !== 'lookup-query')
    expect(trail.map(({ operation, status, outcome, rows, records, outcomes }) => ({ operation, status, outcome, rows, records, outcomes }))).toEqual([
      {
        operation: 'create-lines',
        status: 200,
        outcome: 'ok',
        rows: 3,
        records: [recordReference(AUDIT_KEY, record)],
        outcomes: ['done', 'unknown-outcome', 'not-sent'],
      },
      { operation: 'create-lines-answer', status: 200, outcome: 'repeated', rows: 3, records: undefined, outcomes: undefined },
      { operation: 'create-lines-answer', status: 404, outcome: 'not-kept', rows: 3, records: undefined, outcomes: undefined },
    ])
  })

  // A save of an order with its lines whose answer is lost (0155) is 502,
  // naming the order and the version sent, and the database was asked
  // once: the marker -- the order's notes, which the order's own step
  // sends and its answer echoes -- crossed the hop once. The engines
  // differ in when that answer comes. SQL Server sends a save as one batch
  // and answers it after its commit, so the order and its new line are
  // stored once, and the same save sent again at the version it was read
  // at is stale: the order's version moved. PostgreSQL answers the order's
  // step before the lines' and the COMMIT, so the cut leaves the
  // transaction uncommitted and nothing is stored -- still unknown, as the
  // locked write is (0031) -- and the same save sent again is then saved.
  // The trail names the order each time, and counts the save's row changes.
  test('a save of an order with its lines is 502 with the order and its version, sent once', async () => {
    const lines = `${connection}-saved-line`
    const orders = `${connection}-saved-order`
    const proposed = async (formId: string, generation: Record<string, unknown>): Promise<Proposal> => {
      const proposal = await call('/v1/form-proposals', admin, { connection, formId, ...generation })
      expect(proposal.statusCode, proposal.body).toBe(200)
      return proposal.json<Proposal>()
    }
    const order = await proposed(orders, {
      root: { schema: 'sales', name: 'order' },
      title: 'Order',
      lookups: [{ foreignKey: 'fk_order_customer', display: ['name'] }],
      ...(versionColumn === undefined ? { touchColumn: 'notes' } : { versionColumn }),
    })
    const line = await proposed(lines, {
      root: { schema: 'sales', name: 'order_line' },
      title: 'Order line',
      lookups: [{ foreignKey: 'fk_order_line_order', display: ['order_date'], together: { min: 0, max: 3 } }],
      ...(versionColumn === undefined ? {} : { versionColumn }),
    })
    const linePolicy: FormPolicy = { ...clerkPolicy(line.bindings), rowFilters: [], through: ['order'] }
    for (const [formId, proposal, policy] of [
      [orders, order, clerkPolicy(order.bindings)],
      [lines, line, linePolicy],
    ] as const) {
      const published = await call(`/v1/forms/${formId}/versions`, admin, { expectedBase: null, bundle: asProposed(connection, proposal, policy) })
      expect(published.statusCode, published.body).toBe(201)
    }
    const changes = (ref: string, no: number) => [
      { form: lines, field: 'order', changes: [{ create: { ref, answers: { line_no: no, quantity: 1, unit_price: '2.00' } } }] },
    ]
    const created = await call(`/v1/forms/${orders}/records/save`, clerk, {
      record: { create: { answers: { customer: customerToken, order_date: EDGE_VALUES.orderDate, status: 'placed', amount: '3', notes: 'before' } } },
      rows: changes('a', 1),
    })
    expect(created.statusCode, created.body).toBe(200)
    const { record, version } = created.json<{ record: { record: string; version: string } }>().record
    const id = record.replace(/^k1:/, '')
    const LINES_OF = {
      pg: 'select count(*)::int as n from sales.order_line where order_id = $1::bigint',
      ms: 'select count(*) as n from sales.order_line where order_id = cast(@text as bigint)',
    }
    const notes = `lost save ${connection} ${String(Date.now())}`
    const body = { record: { update: { record, version, answers: { notes } } }, rows: changes('b', 2) }
    const { response, sent } = await sentAndLost(
      notes,
      // SQL Server answers after its commit: wait until it is visible. PostgreSQL answered the order's step, and no COMMIT follows it.
      async () => expect(await count(connection, ORDERS_WITH_NOTES, notes)).toBe(kind === 'sqlserver' ? 1 : 0),
      () => call(`/v1/forms/${orders}/records/save`, clerk, body),
    )
    expect(response.statusCode, response.body).toBe(502)
    expect(response.json()).toMatchObject({ code: 'unknown-outcome', operation: 'save', record, version })
    expect(sent()).toBe(1)

    const stored = kind === 'sqlserver' ? 1 : 0
    await eventually(async () => expect(await count(connection, LINES_OF, id)).toBe(1 + stored))
    expect(await count(connection, ORDERS_WITH_NOTES, notes)).toBe(stored)
    const again = await call(`/v1/forms/${orders}/records/save`, clerk, body)
    expect([again.statusCode, again.json().code ?? 'saved']).toEqual(kind === 'sqlserver' ? [409, 'stale'] : [200, 'saved'])
    expect(await count(connection, LINES_OF, id)).toBe(2)
    expect(await count(connection, ORDERS_WITH_NOTES, notes)).toBe(1)

    const trail = events.filter(
      (event): event is RuntimeAuditEvent => event.plane === 'runtime' && event.form === orders && event.record === recordReference(AUDIT_KEY, record),
    )
    expect(trail.map(({ operation, status, outcome, rows }) => ({ operation, status, outcome, rows }))).toEqual([
      { operation: 'save', status: 200, outcome: 'ok', rows: 1 },
      { operation: 'save', status: 502, outcome: 'unknown-outcome', rows: 1 },
      kind === 'sqlserver' ? { operation: 'save', status: 409, outcome: 'stale', rows: 1 } : { operation: 'save', status: 200, outcome: 'ok', rows: 1 },
    ])
  })

  // A run of an action whose answer is lost (0161) is 502, naming the
  // action and the order with the version sent, and the database was
  // asked once: the marker -- the note the routine is given, which
  // PostgreSQL's routine raises as a notice before the COMMIT and SQL
  // Server's procedure returns as a result set the batch's answer carries
  // after it (0160) -- crossed the hop once. So PostgreSQL never committed,
  // and SQL Server did. Either way the same run sent again from the
  // version sent is safe, as the 502 says: on SQL Server it is stale, the
  // run having moved the version; on PostgreSQL, once the lost
  // transaction is rolled back, it runs. The trail names the action and
  // the order each time, and none of the note. Watched failing on
  // postgres:17-alpine and mcr.microsoft.com/mssql/server:2022-latest with
  // the route sending a run again after its answer was lost: PostgreSQL's
  // second sending ran it, "expected 200 to be 502", and SQL Server's was
  // stale, "expected 409 to be 502".
  test('a run of an action is 502 with the action and the order with its version, sent once', async () => {
    const formId = `${connection}-action-order`
    const proposal = await call('/v1/form-proposals', admin, {
      connection: `${connection}-actions`,
      formId,
      root: { schema: 'actions', name: 'order' },
      title: 'Order',
      lookups: [{ foreignKey: 'fk_order_customer', display: ['name'] }],
      versionColumn: 'version',
      actions: [CLOSE_ACTION[kind]],
    })
    expect(proposal.statusCode, proposal.body).toBe(200)
    const proposed = proposal.json<Proposal>()
    expect(
      proposed.bindings.actions?.map((action) => action.name),
      JSON.stringify(proposal.json().notes),
    ).toEqual(['close'])
    // The clerk reads an order and runs close, within their tenant through its customer (0043).
    const policy: FormPolicy = {
      version: 1,
      operations: { read: ['clerk'], create: [], update: [] },
      fields: Object.fromEntries(proposed.bindings.fields.map((binding) => [binding.field, { read: ['clerk'], write: [] }])),
      rowFilters: [],
      lookups: { customer: [{ column: 'tenant_id', attribute: 'tenant' }] },
      through: ['customer'],
      actions: { close: { roles: ['clerk'] } },
    }
    const published = await call(`/v1/forms/${formId}/versions`, admin, { expectedBase: null, bundle: asProposed(`${connection}-actions`, proposed, policy) })
    expect(published.statusCode, published.body).toBe(201)

    const record = actionToken(await insertActionOrder(connection))
    const note = `lost ${randomUUID().slice(0, 8)}`
    const body = { records: [{ record, version: '1' }], answers: { note } }
    const { response, sent } = await sentAndLost(
      note,
      // SQL Server answers after its commit: wait until it is visible. PostgreSQL raised the notice before its COMMIT, which never follows.
      async () => expect(await count(connection, ACTION_ORDERS_CLOSED, note)).toBe(kind === 'sqlserver' ? 1 : 0),
      () => call(`/v1/forms/${formId}/actions/close/run`, clerk, body),
    )
    expect(response.statusCode, response.body).toBe(502)
    expect(response.json()).toEqual({
      code: 'unknown-outcome',
      message: expect.stringContaining('It may have run.'),
      operation: 'action',
      action: 'close',
      records: [{ record, version: '1' }],
    })
    expect(sent()).toBe(1)

    // Sent again from the version sent: stale where it committed; where it was rolled back -- once PostgreSQL has seen the connection go -- it runs.
    await eventually(async () => {
      const again = await call(`/v1/forms/${formId}/actions/close/run`, clerk, body)
      expect([again.statusCode, again.json().code ?? 'done']).toEqual(kind === 'sqlserver' ? [409, 'stale'] : [200, 'done'])
    })
    expect(await count(connection, ACTION_ORDERS_CLOSED, note)).toBe(1)

    const trail = events.filter(
      (event): event is RuntimeAuditEvent => event.plane === 'runtime' && event.form === formId && event.record === recordReference(AUDIT_KEY, record),
    )
    expect(trail[0]).toMatchObject({ operation: 'action', action: 'close', status: 502, outcome: 'unknown-outcome', rows: null })
    expect(trail.at(-1)).toMatchObject(
      kind === 'sqlserver' ? { action: 'close', status: 409, outcome: 'stale' } : { action: 'close', status: 200, outcome: 'ok' },
    )
    expect(JSON.stringify(trail)).not.toContain(note)
  })
})
