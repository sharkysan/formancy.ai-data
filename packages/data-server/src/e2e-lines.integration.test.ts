import { createSecretKey, randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EMPTY_PRESENTATION, readCsv, REFUSAL_PREFIX } from '@formancy/data-core'
import type { FormBindings, FormPolicy, GenerationRequest, LinesChecked, LinesCreated, MetadataSnapshot } from '@formancy/data-core'
import {
  EDGE_VALUES,
  FIRST_SHIPMENT,
  LINES_PARITY,
  LINES_POLICY,
  POSTGRES_IMAGE,
  SQLSERVER_IMAGE,
  startPostgresFixture,
  startSqlServerFixture,
} from '@formancy/data-fixtures'
import type { PostgresFixture, SqlServerFixture } from '@formancy/data-fixtures'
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
 * A file's lines checked and created each on its own (0183), end to end on
 * both engines: HTTP into the real server, through the real drivers, into
 * the shared fixture's shipments and orders on real databases. A file is
 * what the export wrote, read back by data-core's reader as a page does,
 * and sent as cells; each line is a create of its own, in its own
 * transaction, in the order sent, and what each answers is the database's
 * or the create's own. The routes' own decisions -- who may send one, the
 * one description, the one check per lookup field, when it stops, what a
 * write id does -- are runtime-lines.test.ts's, over fake ports.
 *
 * Not declared with `covers()`: this suite runs on the default images
 * alone, and a case the report holds must pass on every image of the
 * matrix. Each line's insert is held on every image by the adapters'
 * create cases, and a file read back into its records by their
 * lines.integration.test.ts (LINES_PARITY, 0182).
 *
 * Its own containers and its own audit sink with a key, so the rows it
 * leaves behind are no other suite's business and the trail is checked.
 */
const SECRET = 'a-file-of-lines-host-secret-of-32-bytes'
const ISSUER = 'https://host.example'
const AUDIENCE = 'formancy-data'
const AUDIT_KEY = 'the-lines-suite-audit-key'

async function token(subject: string, claims: Record<string, unknown>): Promise<string> {
  return new SignJWT({ sub: subject, ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setExpirationTime('10m')
    .sign(createSecretKey(Buffer.from(SECRET, 'utf8')))
}

/** Statements on a database's owner, around the server: a trigger a case adds, and what a case finds after it. */
interface Owner {
  run(statement: string): Promise<void>
  /** The count a counting statement finds. */
  count(statement: string): Promise<number>
}

let pg: PostgresFixture
let ms: SqlServerFixture
let owners: Record<'pg' | 'ms', Owner>
let closeOwners: () => Promise<void>
let root: string
let registry: ConnectionRegistry
let app: FastifyInstance
let admin: string
let clerk: string
let otherClerk: string
const events: AuditEvent[] = []

beforeAll(async () => {
  ;[pg, ms] = await Promise.all([startPostgresFixture(POSTGRES_IMAGE), startSqlServerFixture(SQLSERVER_IMAGE)])
  const pgUrl = new URL(pg.admin)
  const connections: ConnectionConfig[] = [
    {
      id: 'pg-sales',
      kind: 'postgres',
      host: pgUrl.hostname,
      port: Number(pgUrl.port),
      database: pgUrl.pathname.slice(1),
      user: decodeURIComponent(pgUrl.username),
      password: 'env:PG_PASSWORD',
      schemas: ['sales'],
      // The fixture's containers speak no TLS. A real allowlist leaves it on.
      tls: { enabled: false },
    },
    {
      id: 'ms-sales',
      kind: 'sqlserver',
      host: String(ms.admin.server),
      port: Number(ms.admin.port),
      database: String(ms.admin.database),
      user: String(ms.admin.user),
      password: 'env:MS_PASSWORD',
      schemas: ['sales'],
      tls: { enabled: false, trustServerCertificate: true },
    },
  ]
  registry = createConnectionRegistry(connections, DRIVER_FACTORIES, {
    env: { PG_PASSWORD: decodeURIComponent(pgUrl.password), MS_PASSWORD: String(ms.admin.password) },
    readFile: async () => '',
  })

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
  owners = {
    pg: {
      run: async (statement) => void (await pgOwner.unsafe(statement)),
      count: async (statement) => (await pgOwner.unsafe<Array<{ n: number }>>(statement.replace('count(*)', 'count(*)::int')))[0]?.n ?? -1,
    },
    ms: {
      run: async (statement) => void (await msOwner.request().batch(statement)),
      count: async (statement) => (await msOwner.request().query<{ n: number }>(statement)).recordset[0]?.n ?? -1,
    },
  }
  closeOwners = async () => {
    await pgOwner.end({ timeout: 5 })
    await msOwner.close()
  }

  root = await mkdtemp(join(tmpdir(), 'formancy-data-e2e-lines-'))
  const store = createFileConfigurationStore(root)
  const verifyIdentity = await createIdentityVerifier({
    key: { kind: 'secret', secret: SECRET },
    issuer: ISSUER,
    audience: AUDIENCE,
    attributes: { tenant: 'tid' },
  })
  app = await createDataServer({
    verifyIdentity,
    admin: { registry, store, adminRoles: ['data-admin'], audit: { sink: () => {} } },
    runtime: { registry, store, audit: { sink: (event) => void events.push(event), key: AUDIT_KEY } },
  })
  admin = await token('admin-1', { roles: ['data-admin'] })
  clerk = await token('clerk-1', { roles: ['clerk'], tid: 1 })
  otherClerk = await token('clerk-2', { roles: ['clerk'], tid: 2 })
})

afterAll(async () => {
  await app?.close()
  await registry?.close()
  await closeOwners?.()
  await Promise.all([pg?.stop(), ms?.stop()])
  if (root !== undefined) await rm(root, { recursive: true, force: true })
})

const call = (method: 'GET' | 'POST', url: string, bearer: string, payload?: unknown, headers: Record<string, string> = {}) =>
  app.inject({
    method,
    url,
    headers: { authorization: `Bearer ${bearer}`, ...headers },
    ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }),
  })
/** A fresh write id, as a page makes one for each sending. */
const writeId = () => ({ 'formancy-write-id': randomUUID().replaceAll('-', '') })

interface Proposal {
  form: FormSchema
  bindings: FormBindings
  snapshot: MetadataSnapshot
  generation: GenerationRequest
}

/** Proposes `request` on `connection` as `formId` and publishes it as proposed with the policy `policyOf` gives. */
async function published(
  connection: string,
  formId: string,
  request: Record<string, unknown>,
  policyOf: (bindings: FormBindings) => FormPolicy,
): Promise<void> {
  const proposal = await call('POST', '/v1/form-proposals', admin, { connection, formId, title: formId, ...request })
  expect(proposal.statusCode, proposal.body).toBe(200)
  const { form, bindings, snapshot, generation } = proposal.json<Proposal>()
  const answer = await call('POST', `/v1/forms/${formId}/versions`, admin, {
    expectedBase: null,
    bundle: { format: 2, connection, generation, base: form, presentation: EMPTY_PRESENTATION, form, bindings, policy: policyOf(bindings), snapshot },
  })
  expect(answer.statusCode, answer.body).toBe(201)
}

/** A file of `formId`'s records as `bearer` exports it, read back as a page reads a file: its headers and each line's cells, numbered as the file numbers them. */
async function exportedFile(formId: string, bearer: string): Promise<{ headers: string[]; lines: Array<{ line: number; cells: Array<string | null> }> }> {
  const response = await call('POST', `/v1/forms/${formId}/records/export`, bearer, {}, { accept: 'text/csv, application/json' })
  expect(response.statusCode, response.body).toBe(200)
  const file = readCsv(response.body)
  if (!file.ok) throw new Error(file.message)
  return {
    headers: file.headers,
    lines: file.lines.map((line) => {
      if (!line.ok) throw new Error(line.message)
      return { line: line.line, cells: line.cells }
    }),
  }
}

/** Each line's status, or `not sent`. */
const statuses = (answer: LinesCreated) => answer.lines.map((outcome) => (outcome.sent ? outcome.status : 'not sent'))
/** Each line's code: `done` for a created line, the refusal's otherwise. */
const codes = (answer: LinesCreated) =>
  answer.lines.map((outcome) => (!outcome.sent ? 'not-sent' : outcome.status === 201 ? 'done' : (outcome.body as { code: string }).code))
/** The trail's events of `formId` and `operation`, by what the audit says of a file's lines. */
const trailOf = (formId: string, operation: string) =>
  events
    .filter((event): event is RuntimeAuditEvent => event.plane === 'runtime' && event.form === formId && event.operation === operation)
    .map(({ status, outcome, record, rows, records, outcomes, moved }) => ({ status, outcome, record, rows, records, outcomes, moved }))

describe.each([
  { engine: 'PostgreSQL', connection: 'pg-sales', db: 'pg' as const, shipments: 'sales.shipment', n: '' },
  { engine: 'SQL Server', connection: 'ms-sales', db: 'ms' as const, shipments: 'sales.shipment', n: 'N' },
])('a file of shipments created from its lines on $engine', ({ connection, db, shipments, n }) => {
  const formId = `${connection}-shipment-lines`

  beforeAll(async () => {
    await published(connection, formId, { root: { schema: 'sales', name: 'shipment' }, lookups: [], pinned: ['tenant_id'] }, () => ({
      ...LINES_POLICY,
      bulk: { create: { roles: ['clerk'] } },
    }))
  })

  // Tenant 1's file of shipments, exported and read back, created by
  // tenant 2's clerk: each column given its field by the export's own
  // headers, as LINES_PARITY says of a file read back; the first line
  // created in tenant 2 -- whatever the file's tenant column says, which is
  // the context's and never the file's -- and the second, whose carrier of
  // 0 ck_shipment_carrier refuses for a new row, refused by the database
  // and that line alone. The same file again: the first line's tracking
  // number is stored in tenant 2 now, so it is refused `unique-violation`,
  // and nothing is created twice. The check said beforehand what it could:
  // both lines plannable, neither key the file's to name. Watched failing
  // with the loop stopping at the first refusal: the second sending's
  // second line was not sent.
  test('creates each line in the person’s tenant, and the database refuses a line of its own', async () => {
    const file = await exportedFile(formId, clerk)
    expect(file.lines.map(({ line }) => line)).toEqual([2, 3])

    const checked = await call('POST', `/v1/forms/${formId}/records/check-lines`, otherClerk, file)
    expect(checked.statusCode, checked.body).toBe(200)
    const { columns, lines } = checked.json<LinesChecked>()
    expect(columns.map((column) => [column.header, column.written ? 'written' : `${column.reason}: ${column.message}`])).toEqual(
      LINES_PARITY.shipments.columns.map(([header, said]) => [header, said]),
    )
    expect(lines).toEqual([
      { line: 2, status: 200, record: null },
      { line: 3, status: 200, record: null },
    ])

    const created = await call('POST', `/v1/forms/${formId}/records/create-lines`, otherClerk, file, writeId())
    expect(created.statusCode, created.body).toBe(200)
    expect(codes(created.json<LinesCreated>())).toEqual(['done', 'check-violation'])
    const tracked = `select count(*) as n from ${shipments} where tenant_id = 2 and tracking_no = ${n}'${FIRST_SHIPMENT.tracking_no}'`
    expect(await owners[db].count(tracked)).toBe(1)
    expect(await owners[db].count(`select count(*) as n from ${shipments} where tenant_id = 2`)).toBe(1)

    const again = await call('POST', `/v1/forms/${formId}/records/create-lines`, otherClerk, file, writeId())
    expect(again.statusCode, again.body).toBe(200)
    expect(codes(again.json<LinesCreated>())).toEqual(['unique-violation', 'check-violation'])
    expect(statuses(again.json<LinesCreated>())).toEqual([422, 422])
    expect(await owners[db].count(tracked)).toBe(1)

    const record = (created.json<LinesCreated>().lines[0] as { body: { record: string } }).body.record
    expect(trailOf(formId, 'create-lines')).toEqual([
      { status: 200, outcome: 'ok', record: null, rows: 2, records: [recordReference(AUDIT_KEY, record)], outcomes: ['done', 'check-violation'], moved: null },
      { status: 200, outcome: 'ok', record: null, rows: 2, records: [], outcomes: ['unique-violation', 'check-violation'], moved: null },
    ])
    expect(trailOf(formId, 'check-lines')).toEqual([
      { status: 200, outcome: 'ok', record: null, rows: 2, records: undefined, outcomes: undefined, moved: null },
    ])
    expect(JSON.stringify(trailOf(formId, 'create-lines'))).not.toContain(FIRST_SHIPMENT.tracking_no)
  })
})

/** What the trigger the order cases add says, after the prefix, when it keeps an order noted `kept` from being created. */
const KEPT = 'An order noted kept is never created from a file.'

describe.each([
  { engine: 'PostgreSQL', connection: 'pg-sales', db: 'pg' as const, versionColumn: 'row_version', orders: 'sales."order"' },
  { engine: 'SQL Server', connection: 'ms-sales', db: 'ms' as const, versionColumn: undefined, orders: 'sales.[order]' },
])('a file of orders created from its lines on $engine', ({ connection, db, versionColumn, orders }) => {
  const formId = `${connection}-order-lines`
  let customer: string
  let theirCustomer: string

  // The order form, published with a policy under which clerks read and
  // create the orders of their tenant, a new one draft or placed and never
  // shipped, and create them from a file. And a trigger, this suite's own,
  // that keeps an order noted `kept` from being created, in the
  // deployment's own words (0156): PostgreSQL's BEFORE INSERT with RAISE
  // EXCEPTION, SQL Server's AFTER INSERT with THROW 50001.
  beforeAll(async () => {
    const clerks = ['clerk']
    await published(
      connection,
      formId,
      {
        root: { schema: 'sales', name: 'order' },
        lookups: [{ foreignKey: 'fk_order_customer', display: ['name'] }],
        ...(versionColumn === undefined ? {} : { versionColumn }),
      },
      (bindings) => ({
        version: 1,
        operations: { read: clerks, create: clerks, update: [] },
        fields: Object.fromEntries(bindings.fields.map((binding) => [binding.field, { read: clerks, write: binding.writes.create ? clerks : [] }])),
        rowFilters: [{ column: 'tenant_id', attribute: 'tenant' }],
        lookups: { customer: [{ column: 'tenant_id', attribute: 'tenant' }] },
        transitions: {
          field: 'status',
          moves: [
            { from: null, to: 'draft', roles: clerks },
            { from: null, to: 'placed', roles: clerks },
          ],
        },
        bulk: { create: { roles: clerks } },
      }),
    )
    await owners[db].run(
      db === 'pg'
        ? [
            'create function sales.keep_order_from_lines() returns trigger language plpgsql as $kept$',
            'begin',
            `  if new.notes = 'kept' then raise exception using message = '${REFUSAL_PREFIX}${KEPT}'; end if;`,
            '  return new;',
            'end',
            '$kept$;',
            'create trigger tr_order_lines_kept before insert on sales."order" for each row execute function sales.keep_order_from_lines()',
          ].join('\n')
        : [
            'create trigger sales.tr_order_lines_kept on sales.[order] after insert as begin set nocount on;',
            `  if exists (select 1 from inserted where notes = N'kept') throw 50001, N'${REFUSAL_PREFIX}${KEPT}', 1; end`,
          ].join('\n'),
    )
    const source = (await call('GET', `/v1/forms/${formId}`, clerk)).json().form.model.fields.find((field: { key: string }) => field.key === 'customer')
      .optionsSource as string
    const first = async (bearer: string) =>
      (await call('POST', `/v1/forms/${formId}/lookups/${source}/query`, bearer, { operation: 'create', search: '' })).json().rows[0].token as string
    customer = await first(clerk)
    theirCustomer = await first(otherClerk)
  })

  // A file headed by the form's own keys, as a person who never exported
  // it might write: each line a case. One created; another tenant's
  // customer, refused as its answers are decoded, since its key carries
  // the tenant the row filter pins; a customer number that names no row,
  // refused by the page's one membership check; a move a new order may not
  // make, refused by the policy; one the deployment's trigger keeps, in
  // its words; and one created after them all. Each refusal is that
  // line's, and the lines after it are sent. The check said beforehand all
  // but the trigger's, which only the database knows. The trail names the
  // two records and each line by its code, never a value. Watched failing
  // with the loop stopping at the first refusal: the last line was not
  // sent.
  test('creates each line on its own, and refuses each line as its create alone is refused', async () => {
    const marker = randomUUID()
    const line = (number: number, customerToken: string, status: string, notes: string) => ({
      line: number,
      cells: [customerToken, EDGE_VALUES.orderDate, status, '1.5', notes],
    })
    const file = {
      headers: ['customer (key)', 'order_date', 'status', 'amount', 'notes'],
      lines: [
        line(2, customer, 'draft', `${marker} created first`),
        line(3, theirCustomer, 'draft', `${marker} another tenant's customer`),
        line(4, 'k1:1,999999', 'draft', `${marker} no such customer`),
        line(5, customer, 'shipped', `${marker} shipped`),
        line(6, customer, 'placed', 'kept'),
        line(7, customer, 'placed', `${marker} created last`),
      ],
    }

    const checked = await call('POST', `/v1/forms/${formId}/records/check-lines`, clerk, file)
    expect(checked.statusCode, checked.body).toBe(200)
    expect(checked.json<LinesChecked>().lines.map((outcome) => [outcome.line, outcome.status, 'body' in outcome ? outcome.body.code : null])).toEqual([
      [2, 200, null],
      [3, 422, 'invalid-values'],
      [4, 422, 'invalid-values'],
      [5, 403, 'transition-denied'],
      [6, 200, null],
      [7, 200, null],
    ])

    const created = await call('POST', `/v1/forms/${formId}/records/create-lines`, clerk, file, writeId())
    expect(created.statusCode, created.body).toBe(200)
    const answer = created.json<LinesCreated>()
    expect(codes(answer)).toEqual(['done', 'invalid-values', 'invalid-values', 'transition-denied', 'declined', 'done'])
    expect(answer.lines[1]).toMatchObject({ sent: true, status: 422, body: { fieldErrors: [{ field: 'customer', code: 'not-an-option' }] } })
    expect(answer.lines[2]).toEqual({
      line: 4,
      sent: true,
      status: 422,
      body: {
        code: 'invalid-values',
        message: 'A selection is not one of the options.',
        fieldErrors: [{ field: 'customer', code: 'not-an-option', message: 'This is not one of the options this form offers.' }],
      },
    })
    expect(answer.lines[4]).toMatchObject({ line: 6, sent: true, status: 422, body: { code: 'declined', message: KEPT } })
    expect(answer.lines[5]).toMatchObject({
      line: 7,
      sent: true,
      status: 201,
      body: { answers: { status: 'placed', amount: '1.5000', notes: `${marker} created last` } },
    })

    expect(await owners[db].count(`select count(*) as n from ${orders} where tenant_id = 1 and notes like '${marker}%'`)).toBe(2)
    expect(await owners[db].count(`select count(*) as n from ${orders} where notes = 'kept'`)).toBe(0)
    const records = [answer.lines[0], answer.lines[5]].map((outcome) => recordReference(AUDIT_KEY, (outcome as { body: { record: string } }).body.record))
    expect(trailOf(formId, 'create-lines')).toEqual([
      {
        status: 200,
        outcome: 'ok',
        record: null,
        rows: 6,
        records,
        outcomes: ['done', 'invalid-values', 'invalid-values', 'transition-denied', 'declined', 'done'],
        moved: null,
      },
    ])
    expect(JSON.stringify(trailOf(formId, 'create-lines'))).not.toContain(KEPT)
    expect(JSON.stringify(trailOf(formId, 'create-lines'))).not.toContain(marker)
  })

  // A file that names each order's customer by the label the lookup shows
  // -- its name -- and holds no column of its key (0184): each line is
  // created with the one customer of the clerk's tenant bearing that label
  // exactly, found in one statement for the page under the create's lookup
  // filter. Another tenant's customer's label names none, and is refused
  // as an invented one is; a label two customers share is refused in words
  // that say so; and the label in capitals names none, though SQL Server's
  // collation here holds it equal to the name and PostgreSQL's would under
  // ILIKE. The trail names no label. Watched failing before a label column
  // was written: the file was refused `file-columns` for want of a
  // customer.
  test('creates each line from a file naming its customers by their labels alone', async () => {
    const marker = randomUUID()
    const n = db === 'ms' ? 'N' : ''
    const solo = `${marker} Solo AG`
    const twin = `${marker} Twin AG`
    const theirs = `${marker} Fremd AG`
    // Constants of this test, so they are spliced.
    await owners[db].run(
      `insert into sales.customer (tenant_id, customer_no, name) values (1, 7001, ${n}'${solo}'), (1, 7002, ${n}'${twin}'), (1, 7003, ${n}'${twin}'), (2, 7001, ${n}'${theirs}')`,
    )
    const line = (number: number, label: string) => ({
      line: number,
      cells: [label, EDGE_VALUES.orderDate, 'draft', '2.5', `${marker} line ${String(number)}`],
    })
    const file = {
      headers: ['customer', 'order_date', 'status', 'amount', 'notes'],
      lines: [line(2, solo), line(3, theirs), line(4, twin), line(5, solo), line(6, solo.toUpperCase())],
    }

    const checked = await call('POST', `/v1/forms/${formId}/records/check-lines`, clerk, file)
    expect(checked.statusCode, checked.body).toBe(200)
    const { columns, lines } = checked.json<LinesChecked>()
    expect(columns.map((column) => (column.written ? `${column.target.field} ${column.target.holds}` : column.reason))[0]).toBe('customer label')
    expect(lines.map((outcome) => outcome.status)).toEqual([200, 422, 422, 200, 422])

    const created = await call('POST', `/v1/forms/${formId}/records/create-lines`, clerk, file, writeId())
    expect(created.statusCode, created.body).toBe(200)
    const answer = created.json<LinesCreated>()
    expect(codes(answer)).toEqual(['done', 'invalid-values', 'invalid-values', 'done', 'invalid-values'])
    expect(
      answer.lines.map((outcome) =>
        outcome.sent && outcome.status === 422 ? (outcome.body as { fieldErrors: Array<{ code: string }> }).fieldErrors[0]?.code : null,
      ),
    ).toEqual([null, 'not-an-option', 'several-options', null, 'not-an-option'])
    expect(await owners[db].count(`select count(*) as n from ${orders} where tenant_id = 1 and customer_no = 7001 and notes like '${marker}%'`)).toBe(2)
    expect(await owners[db].count(`select count(*) as n from ${orders} where notes like '${marker}%'`)).toBe(2)
    expect(JSON.stringify(trailOf(formId, 'create-lines').at(-1))).not.toContain(marker)
  })
})
