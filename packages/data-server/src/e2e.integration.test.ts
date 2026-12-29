import { createSecretKey } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EMPTY_PRESENTATION, presentationOf } from '@formancy/data-core'
import type { FieldBinding, FieldWrites, FormBindings, FormPolicy, GenerationRequest, MetadataSnapshot, PresentationOverrides } from '@formancy/data-core'
import { EDGE_VALUES, EXPORT_ROWS, POSTGRES_IMAGE, SQLSERVER_IMAGE, startPostgresFixture, startSqlServerFixture, WRITER } from '@formancy/data-fixtures'
import type { PostgresFixture, SqlServerFixture } from '@formancy/data-fixtures'
import { createIdentityVerifier } from '@formancy/data-identity'
import { connectPostgres } from '@formancy/data-postgres'
import { connectSqlServer } from '@formancy/data-sqlserver'
import type { FormSchema, LayoutNode } from '@formancy/spec'
import { canonicalize } from '@formancy/spec'
import type { FastifyInstance } from 'fastify'
import { SignJWT } from 'jose'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createDataServer } from './app.js'
import { createFileConfigurationStore } from './config-store.js'
import type { ConnectionConfig, ConnectionRegistry } from './connections.js'
import { createConnectionRegistry } from './connections.js'
import { DRIVER_FACTORIES } from './drivers.js'

/*
 * The whole product, end to end, on both engines: HTTP into the real server,
 * through the real drivers, into the shared fixture on real databases. Every
 * other suite tests one part against a fake of its neighbours; this is the one
 * that would notice if the parts disagree (0003, 0024).
 *
 * The journey is plan section 3's: an administrator proposes a form from the
 * database as it is and publishes it with a policy; a clerk, whose tenant the
 * host's token names, finds a customer, creates an order, reads it back
 * exactly, saves a change, has a stale save refused, and cannot see another
 * tenant's order at all.
 *
 * Then a file of a form's records (0079): what a tenant's list pages
 * through and nothing of another tenant's, each value as the read holds it
 * and as data a spreadsheet does not run; and on SQL Server, text UTF-8
 * cannot carry refused.
 *
 * Then a person's filter (0104): a list, a file and a browse narrowed in
 * the database to the rows every condition holds for, and no further.
 *
 * Then again through the order form's own account, formancy_writer (0027):
 * what it may not UPDATE is written on create only, and the policy on
 * customer shows it tenant 1's rows only, whoever the clerk is.
 *
 * Last, plan section 14's demonstration step 8 (0030): the order table is
 * altered under a published form with a presentation, the form regenerated
 * and restored. It changes the shared sales.order, so it runs after every
 * other journey in this file.
 */
const SECRET = 'an-end-to-end-host-secret-of-32-bytes!'
const ISSUER = 'https://host.example'
const AUDIENCE = 'formancy-data'

async function token(subject: string, claims: Record<string, unknown>): Promise<string> {
  return new SignJWT({ sub: subject, ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setExpirationTime('10m')
    .sign(createSecretKey(Buffer.from(SECRET, 'utf8')))
}

let pg: PostgresFixture
let ms: SqlServerFixture
let root: string
let registry: ConnectionRegistry
let app: FastifyInstance
let admin: string
let clerk: string
let otherClerk: string

beforeAll(async () => {
  ;[pg, ms] = await Promise.all([startPostgresFixture(POSTGRES_IMAGE), startSqlServerFixture(SQLSERVER_IMAGE)])
  const pgUrl = new URL(pg.admin)
  const connections: ConnectionConfig[] = [
    {
      id: 'pg',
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
      id: 'ms',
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
  // The same databases as the order form's account, which holds only the grants that form needs.
  const pgConnection = connections[0] as ConnectionConfig
  const msConnection = connections[1] as ConnectionConfig
  connections.push(
    { ...pgConnection, id: 'pg-writer', user: WRITER.user, password: 'env:PG_WRITER_PASSWORD' },
    { ...msConnection, id: 'ms-writer', user: WRITER.user, password: 'env:MS_WRITER_PASSWORD' },
    // The parity schema's tables a delete may be granted on (0050): every key there is one the database numbers.
    { ...pgConnection, id: 'pg-parity', schemas: ['parity'] },
    { ...msConnection, id: 'ms-parity', schemas: ['parity'] },
  )
  registry = createConnectionRegistry(connections, DRIVER_FACTORIES, {
    env: {
      PG_PASSWORD: decodeURIComponent(pgUrl.password),
      MS_PASSWORD: String(ms.admin.password),
      PG_WRITER_PASSWORD: WRITER.postgresPassword,
      MS_WRITER_PASSWORD: WRITER.sqlServerPassword,
    },
    readFile: async () => '',
  })
  root = await mkdtemp(join(tmpdir(), 'formancy-data-e2e-'))
  const store = createFileConfigurationStore(root)
  const verifyIdentity = await createIdentityVerifier({
    key: { kind: 'secret', secret: SECRET },
    issuer: ISSUER,
    audience: AUDIENCE,
    attributes: { tenant: 'tid' },
  })
  // The administrator's trail is admin-audit.test.ts's subject; here it is
  // required and discarded. Administrators browse too, for a filtered
  // browse to be read from the databases (0099, 0104).
  app = await createDataServer({
    verifyIdentity,
    admin: { registry, store, adminRoles: ['data-admin'], browseRoles: ['data-admin'], audit: { sink: () => {} } },
    runtime: { registry, store },
  })
  admin = await token('admin-1', { roles: ['data-admin'] })
  clerk = await token('clerk-1', { roles: ['clerk'], tid: 1 })
  otherClerk = await token('clerk-2', { roles: ['clerk'], tid: 2 })
})

afterAll(async () => {
  await app?.close()
  await registry?.close()
  await Promise.all([pg?.stop(), ms?.stop()])
  // Unset when a fixture failed to start: the cause is that failure, and an
  // rm of undefined here would report a second, misleading one.
  if (root !== undefined) await rm(root, { recursive: true, force: true })
})

const call = (method: 'GET' | 'POST', url: string, bearer: string, payload?: unknown) =>
  app.inject({ method, url, headers: { authorization: `Bearer ${bearer}` }, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) })

/** A proposal as the server answers it. */
interface Proposal {
  form: FormSchema
  bindings: FormBindings
  snapshot: MetadataSnapshot
  generation: GenerationRequest
}

/** A proposal published as proposed: format 2, nothing chosen over the generated base (0030). */
function asProposed(connection: string, { form, bindings, snapshot, generation }: Proposal, policy: FormPolicy) {
  return { format: 2, connection, generation, base: form, presentation: EMPTY_PRESENTATION, form, bindings, policy, snapshot }
}

/** A clerk may do everything the form offers, on the fields it writes on either operation; read-only fields are readable only. */
function clerkPolicy(fields: readonly FieldBinding[]): FormPolicy {
  return {
    version: 1,
    operations: { read: ['clerk'], create: ['clerk'], update: ['clerk'] },
    fields: Object.fromEntries(
      fields.map((binding) => [binding.field, { read: ['clerk'], write: binding.writes.create || binding.writes.update ? ['clerk'] : [] }]),
    ),
    rowFilters: [{ column: 'tenant_id', attribute: 'tenant' }],
    // The customer lookup carries the tenant in its key, so its target is
    // pinned to the same tenant: a clerk can only pick their own customers.
    lookups: { customer: [{ column: 'tenant_id', attribute: 'tenant' }] },
  }
}

describe.each([
  { engine: 'PostgreSQL', connection: 'pg', versionColumn: 'row_version' },
  { engine: 'SQL Server', connection: 'ms', versionColumn: undefined },
])('the journey on $engine', ({ connection, versionColumn }) => {
  const formId = `${connection}-order`

  // Plan section 3, steps 1 to 7: the administrator proposes from the database
  // as it is now and publishes with a policy. On PostgreSQL the version column
  // is application-maintained and must be confirmed; SQL Server's rowversion
  // needs nothing.
  test('an administrator proposes the order form and publishes it with a policy', async () => {
    const proposal = await call('POST', '/v1/form-proposals', admin, {
      connection,
      root: { schema: 'sales', name: 'order' },
      formId,
      title: 'Order',
      lookups: [{ foreignKey: 'fk_order_customer', display: ['name'] }],
      ...(versionColumn === undefined ? {} : { versionColumn }),
    })
    expect(proposal.statusCode).toBe(200)
    const proposed = proposal.json<Proposal>()
    // Delete too (0050): the database numbers an order's key. Nothing grants it: its lines cascade from it.
    expect(proposed.bindings.operations).toEqual({ create: true, update: true, delete: true })
    const bundle = asProposed(connection, proposed, clerkPolicy(proposed.bindings.fields))
    const published = await call('POST', `/v1/forms/${formId}/versions`, admin, { expectedBase: null, bundle })
    expect(published.statusCode, published.body).toBe(201)
  })

  // Steps 8 and 9: a clerk finds a customer through the lookup — only their
  // own tenant's — creates an order at the largest amount numeric(18,4)
  // holds, and reads it back exactly. Then saves a change, and a second save
  // from the same version is refused as stale.
  test('a clerk creates, reads back exactly, updates, and is refused a stale save', async () => {
    const definition = (await call('GET', `/v1/forms/${formId}`, clerk)).json()
    const source = definition.form.model.fields.find((field: { key: string }) => field.key === 'customer').optionsSource as string
    const options = (await call('POST', `/v1/forms/${formId}/lookups/${source}/query`, clerk, { operation: 'create', search: 'Muster' })).json()
    expect(options.rows.map((row: { label: string }) => row.label)).toEqual(['Muster AG'])
    const customer = options.rows[0].token as string

    const created = await call('POST', `/v1/forms/${formId}/records/create`, clerk, {
      answers: { customer, order_date: EDGE_VALUES.orderDate, status: 'placed', amount: EDGE_VALUES.largestAmount, notes: 'from the end-to-end test' },
    })
    expect(created.statusCode, created.body).toBe(201)
    const { record, version } = created.json()

    const read = (await call('POST', `/v1/forms/${formId}/records/read`, clerk, { record })).json()
    expect(read.answers).toMatchObject({
      customer,
      order_date: EDGE_VALUES.orderDate,
      status: 'placed',
      amount: EDGE_VALUES.largestAmount,
      notes: 'from the end-to-end test',
    })
    expect(read.version).toBe(version)

    const saved = await call('POST', `/v1/forms/${formId}/records/update`, clerk, { record, version, answers: { ...read.answers, amount: '12.5' } })
    expect(saved.statusCode, saved.body).toBe(200)
    expect(saved.json().answers.amount).toBe('12.5000')
    expect(saved.json().version).not.toBe(version)

    const stale = await call('POST', `/v1/forms/${formId}/records/update`, clerk, { record, version, answers: { ...read.answers, amount: '13' } })
    expect(stale.statusCode).toBe(409)
    expect(stale.json()).toMatchObject({ code: 'stale' })
  })

  // A copy (0107): the form names the fields a copy carries -- everything the
  // clerk may give on create, and not the key the database numbers -- and a
  // create of exactly those answers, as read, is accepted as a second order
  // holding them. Watched failing with both of `copiedFields`' rules left
  // out -- the key and the create check, either of which keeps an identity
  // out -- on both engines: the key copied, the create is refused 403
  // over-posting.
  test('a copy of an order is a create the server accepts, of every field it names and not the key', async () => {
    const definition = (await call('GET', `/v1/forms/${formId}`, clerk)).json()
    const source = definition.form.model.fields.find((field: { key: string }) => field.key === 'customer').optionsSource as string
    const customer = (await call('POST', `/v1/forms/${formId}/lookups/${source}/query`, clerk, { operation: 'create', search: 'Muster' })).json().rows[0]
      .token as string
    const created = await call('POST', `/v1/forms/${formId}/records/create`, clerk, {
      answers: { customer, order_date: '2026-10-29', status: 'placed', amount: '7.25', notes: 'copied from' },
    })
    const read = (await call('POST', `/v1/forms/${formId}/records/read`, clerk, { record: created.json().record })).json()
    const copy = Object.fromEntries((definition.copied as string[]).map((field) => [field, read.answers[field]]))
    const second = await call('POST', `/v1/forms/${formId}/records/create`, clerk, { answers: copy })
    expect(second.statusCode, second.body).toBe(201)
    expect(second.json().record).not.toBe(read.record)
    expect(second.json().answers).toMatchObject(copy)
    expect(definition.copied).toEqual(['customer', 'order_date', 'status', 'amount', 'notes', 'group', 'created_by', 'approved_by'])
  })

  // Another tenant's order does not exist for this clerk — not "forbidden",
  // which would say it does — and their lookup offers none of tenant 1's customers.
  test('another tenant can neither see the order nor pick its customer', async () => {
    const definition = (await call('GET', `/v1/forms/${formId}`, clerk)).json()
    const source = definition.form.model.fields.find((field: { key: string }) => field.key === 'customer').optionsSource as string
    const mine = (await call('POST', `/v1/forms/${formId}/lookups/${source}/query`, otherClerk, { operation: 'create', search: '' })).json()
    expect(mine.rows.map((row: { label: string }) => row.label)).toEqual(['Other Tenant GmbH'])
    const tenantOnesOrder = 'k1:9007199254740993'
    const hidden = await call('POST', `/v1/forms/${formId}/records/read`, otherClerk, { record: tenantOnesOrder })
    expect(hidden.statusCode).toBe(404)
    const visible = await call('POST', `/v1/forms/${formId}/records/read`, clerk, { record: tenantOnesOrder })
    expect(visible.statusCode).toBe(200)
    expect(visible.json().answers.amount).toBe(EDGE_VALUES.largestAmount)
  })

  // An order's lines have no tenant column (0043). Published with the order
  // lookup in `through`, the line form reaches a line only through an order
  // the lookup's filter admits: tenant 1's clerk creates, reads and updates a
  // line of tenant 1's order, and tenant 2's clerk is told 404 for the read
  // and for the update with the line's current version -- the answer a line
  // that does not exist gets -- and may not create one under that order.
  test("an order's lines are reached through the order: its tenant's clerk reads and updates one, another tenant's is told 404", async () => {
    const lineForm = `${connection}-order-line`
    const proposal = await call('POST', '/v1/form-proposals', admin, {
      connection,
      root: { schema: 'sales', name: 'order_line' },
      formId: lineForm,
      title: 'Order line',
      lookups: [{ foreignKey: 'fk_order_line_order', display: ['order_date'] }],
      ...(versionColumn === undefined ? {} : { versionColumn }),
    })
    expect(proposal.statusCode, proposal.body).toBe(200)
    const proposed = proposal.json<Proposal>()
    // A line's key is typed: SQL Server's rowversion proves a line, a PostgreSQL version column does not (0050).
    expect(proposed.bindings.operations).toEqual({ create: true, update: true, delete: versionColumn === undefined })
    const policy: FormPolicy = {
      ...clerkPolicy(proposed.bindings.fields),
      rowFilters: [],
      lookups: { order: [{ column: 'tenant_id', attribute: 'tenant' }] },
      through: ['order'],
    }
    const published = await call('POST', `/v1/forms/${lineForm}/versions`, admin, { expectedBase: null, bundle: asProposed(connection, proposed, policy) })
    expect(published.statusCode, published.body).toBe(201)

    const order = `k1:${EDGE_VALUES.beyondSafeInteger}`
    const created = await call('POST', `/v1/forms/${lineForm}/records/create`, clerk, { answers: { order, line_no: 2, quantity: 2, unit_price: '1.50' } })
    expect(created.statusCode, created.body).toBe(201)
    const { record, version } = created.json()
    expect(record).toBe(`k1:${EDGE_VALUES.beyondSafeInteger},2`)
    const read = (await call('POST', `/v1/forms/${lineForm}/records/read`, clerk, { record })).json()
    expect(read.answers).toMatchObject({ order, quantity: 2, unit_price: '1.50', line_total: '3.00' })

    expect((await call('POST', `/v1/forms/${lineForm}/records/read`, otherClerk, { record })).statusCode).toBe(404)
    const theirs = await call('POST', `/v1/forms/${lineForm}/records/update`, otherClerk, { record, version, answers: { quantity: 9 } })
    expect(theirs.statusCode, theirs.body).toBe(404)
    const under = await call('POST', `/v1/forms/${lineForm}/records/create`, otherClerk, { answers: { order, line_no: 3, quantity: 1, unit_price: '1.00' } })
    expect(under.statusCode, under.body).toBe(422)
    expect(under.json()).toMatchObject({ fieldErrors: [{ field: 'order', code: 'not-an-option' }] })

    const saved = await call('POST', `/v1/forms/${lineForm}/records/update`, clerk, { record, version, answers: { quantity: 3 } })
    expect(saved.statusCode, saved.body).toBe(200)
    expect(saved.json().answers).toMatchObject({ quantity: 3, line_total: '4.50' })

    // A renderer sends every field back, the computed total among them (0011).
    // A save from the version read before that one carries the total as it
    // was read, which the save above moved in the database: it is stale, not
    // a change to a field nobody may write, which reloading would not mend
    // (0098).
    const behind = await call('POST', `/v1/forms/${lineForm}/records/update`, clerk, { record, version, answers: { ...read.answers, quantity: 4 } })
    expect(behind.statusCode, behind.body).toBe(409)
    expect(behind.json()).toMatchObject({ code: 'stale' })
  })

  // A list is a read of many records (0044): each tenant's clerk is listed
  // their own orders and none of the other's, each row what a read of it
  // returns; and a line of tenant 2's order, which has no tenant column of
  // its own, is never in tenant 1's line list, with or without its order
  // named as the parent. Watched failing with the line form's list planned
  // without its through: tenant 2's line was listed for tenant 1.
  test("lists hold each tenant's own records, and a line of another tenant's order is never listed", async () => {
    const lineForm = `${connection}-order-line`
    const theirsDefinition = (await call('GET', `/v1/forms/${formId}`, otherClerk)).json()
    expect(theirsDefinition.list).toMatchObject({ sortable: expect.arrayContaining(['id', 'order_date']) })
    const source = theirsDefinition.form.model.fields.find((field: { key: string }) => field.key === 'customer').optionsSource as string
    const customer = (await call('POST', `/v1/forms/${formId}/lookups/${source}/query`, otherClerk, { operation: 'create', search: '' })).json().rows[0]
      .token as string
    const order = await call('POST', `/v1/forms/${formId}/records/create`, otherClerk, {
      answers: { customer, order_date: EDGE_VALUES.orderDate, status: 'placed', amount: '1' },
    })
    expect(order.statusCode, order.body).toBe(201)
    const theirOrder = order.json().record as string
    const line = await call('POST', `/v1/forms/${lineForm}/records/create`, otherClerk, {
      answers: { order: theirOrder, line_no: 1, quantity: 1, unit_price: '1.00' },
    })
    expect(line.statusCode, line.body).toBe(201)
    const theirLine = line.json().record as string

    const listed = async (form: string, bearer: string, body: Record<string, unknown> = {}): Promise<string[]> => {
      const answer = await call('POST', `/v1/forms/${form}/records/list`, bearer, body)
      expect(answer.statusCode, answer.body).toBe(200)
      return (answer.json().rows as Array<{ record: string }>).map((row) => row.record)
    }
    const ourOrder = `k1:${EDGE_VALUES.beyondSafeInteger}`
    const ours = await listed(formId, clerk, { sort: [{ field: 'order_date', direction: 'desc' }] })
    expect(ours).toContain(ourOrder)
    expect(ours).not.toContain(theirOrder)
    expect(await listed(formId, otherClerk)).toEqual([theirOrder])

    expect(await listed(lineForm, clerk)).not.toContain(theirLine)
    expect(await listed(lineForm, clerk, { parent: { field: 'order', record: theirOrder } })).toEqual([])
    expect(await listed(lineForm, otherClerk, { parent: { field: 'order', record: theirOrder } })).toEqual([theirLine])
    expect(await listed(lineForm, clerk, { parent: { field: 'order', record: ourOrder } })).toContain(`${ourOrder},1`)

    // Each row is what a read of its token returns, through the same server.
    const page = (await call('POST', `/v1/forms/${formId}/records/list`, clerk, { limit: 1 })).json()
    expect(page.hasMore).toBe(true)
    expect((await call('POST', `/v1/forms/${formId}/records/read`, clerk, { record: page.rows[0].record })).json()).toEqual(page.rows[0])
    // The next page continues after that row (0108): the second of the first two, through the real server and driver.
    const two = (await call('POST', `/v1/forms/${formId}/records/list`, clerk, { limit: 2 })).json()
    const next = (await call('POST', `/v1/forms/${formId}/records/list`, clerk, { limit: 1, after: page.next })).json()
    expect(next.rows.map((row: { record: string }) => row.record)).toEqual([two.rows[1].record])
  })

  // Step 10: nothing changed in the database, so drift reports nothing.
  test('drift against the database as it is now reports nothing', async () => {
    const drift = await call('POST', `/v1/forms/${formId}/drift`, admin)
    expect(drift.json()).toMatchObject({ version: 1, changes: [], blocking: false })
  })
})

/**
 * A file's records as it spells them (0079): each a list of cells exactly
 * as written -- quotes kept, so `""` is told from NULL's empty cell --
 * split at the commas and CRLFs outside quotes, after the byte-order mark.
 */
function csvCells(text: string): string[][] {
  expect([text.startsWith('﻿'), text.endsWith('\r\n')]).toEqual([true, true])
  const records: string[][] = []
  let cells: string[] = []
  let cell = ''
  let quoted = false
  for (let at = 1; at < text.length; at += 1) {
    const char = text[at] as string
    if (char === '"') quoted = !quoted
    if (!quoted && char === ',') {
      cells.push(cell)
      cell = ''
    } else if (!quoted && char === '\r' && text[at + 1] === '\n') {
      records.push([...cells, cell])
      cells = []
      cell = ''
      at += 1
    } else cell += char
  }
  return records
}

/** A cell as RFC 4180 reads it: its quotes taken off and a doubled quote made one. */
const unquoted = (cell: string | undefined): string | undefined => (cell?.startsWith('"') === true ? cell.slice(1, -1).replaceAll('""', '"') : cell)

/** The cells under `header`, as written. */
function cellsUnder(records: string[][], header: string): Array<string | undefined> {
  const at = (records[0] ?? []).indexOf(header)
  expect(at, `${header} in ${JSON.stringify(records[0])}`).toBeGreaterThanOrEqual(0)
  return records.slice(1).map((record) => record[at])
}

/** A file of `form`'s records as `bearer`, asked for as a browser does: answered whole, or the refusal. */
async function exported(form: string, bearer: string, payload: Record<string, unknown> = {}) {
  const response = await app.inject({
    method: 'POST',
    url: `/v1/forms/${form}/records/export`,
    headers: { authorization: `Bearer ${bearer}`, accept: 'text/csv, application/json' },
    payload,
  })
  return {
    status: response.statusCode,
    type: response.headers['content-type'],
    text: response.body,
    json: () => response.json<{ code: string; message: string }>(),
  }
}

/** Every record token `bearer`'s list of `form` pages through, from the first page to the last, in the list's order. */
async function everyListed(
  form: string,
  bearer: string,
  body: Record<string, unknown> = {},
): Promise<Array<{ record: string; answers: Record<string, unknown> }>> {
  const rows: Array<{ record: string; answers: Record<string, unknown> }> = []
  let after: string | null = null
  for (;;) {
    const page = await call('POST', `/v1/forms/${form}/records/list`, bearer, { ...body, after })
    expect(page.statusCode, page.body).toBe(200)
    rows.push(...(page.json().rows as typeof rows))
    if (page.json().hasMore !== true) return rows
    after = page.json().next as string
  }
}

/** Proposes `root` on `connection` as `formId` and publishes it with the policy `policyOf` gives, as proposed. */
async function published(
  connection: string,
  formId: string,
  request: Record<string, unknown>,
  policyOf: (fields: readonly FieldBinding[]) => FormPolicy,
): Promise<void> {
  const proposal = await call('POST', '/v1/form-proposals', admin, { connection, formId, title: formId, ...request })
  expect(proposal.statusCode, proposal.body).toBe(200)
  const proposed = proposal.json<Proposal>()
  const answer = await call('POST', `/v1/forms/${formId}/versions`, admin, {
    expectedBase: null,
    bundle: asProposed(connection, proposed, policyOf(proposed.bindings.fields)),
  })
  expect(answer.statusCode, answer.body).toBe(201)
}

/** Customers a clerk may read, and nothing else, within their tenant, each country's label shared by every tenant: the form a file of customers is made from. */
const customerPolicy = (fields: readonly FieldBinding[]): FormPolicy => ({
  ...clerkPolicy(fields),
  operations: { read: ['clerk'], create: [], update: [] },
  fields: Object.fromEntries(fields.map((binding) => [binding.field, { read: ['clerk'], write: [] }])),
  lookups: { country: [] },
})
const CUSTOMERS = { root: { schema: 'sales', name: 'customer' }, lookups: [{ foreignKey: 'fk_customer_country', display: ['name'] }] }

describe.each([
  { engine: 'PostgreSQL', connection: 'pg' as const, versionColumn: 'row_version' },
  { engine: 'SQL Server', connection: 'ms' as const, versionColumn: undefined },
])("a file of a form's records on $engine (0079)", ({ connection, versionColumn }) => {
  const orders = `${connection}-export-order`
  const lines = `${connection}-export-line`
  const customers = `${connection}-export-customer`
  const order = connection === 'pg' ? 'sales."order"' : 'sales.[order]'
  const literal = (text: string) => `${connection === 'ms' ? 'N' : ''}'${text.replaceAll("'", "''")}'`
  let ddl: Awaited<ReturnType<typeof owner>> | undefined
  /** Tenant 2's order and its line, made through the API for this file and removed after it. */
  let theirOrder = ''

  beforeAll(async () => {
    ddl = await owner(connection)
    const versioned = versionColumn === undefined ? {} : { versionColumn }
    await published(
      connection,
      orders,
      { root: { schema: 'sales', name: 'order' }, lookups: [{ foreignKey: 'fk_order_customer', display: ['name'] }], ...versioned },
      clerkPolicy,
    )
    await published(
      connection,
      lines,
      { root: { schema: 'sales', name: 'order_line' }, lookups: [{ foreignKey: 'fk_order_line_order', display: ['order_date'] }], ...versioned },
      (fields) => ({
        ...clerkPolicy(fields),
        rowFilters: [],
        lookups: { order: [{ column: 'tenant_id', attribute: 'tenant' }] },
        through: ['order'],
      }),
    )
    await published(connection, customers, CUSTOMERS, customerPolicy)
    const source = ((await call('GET', `/v1/forms/${orders}`, otherClerk)).json().form.model.fields as Array<{ key: string; optionsSource?: string }>).find(
      (field) => field.key === 'customer',
    )?.optionsSource as string
    const customer = (await call('POST', `/v1/forms/${orders}/lookups/${source}/query`, otherClerk, { operation: 'create', search: '' })).json().rows[0]
      .token as string
    const created = await call('POST', `/v1/forms/${orders}/records/create`, otherClerk, {
      answers: { customer, order_date: EDGE_VALUES.orderDate, status: 'placed', amount: '1' },
    })
    expect(created.statusCode, created.body).toBe(201)
    theirOrder = created.json().record as string
    const line = await call('POST', `/v1/forms/${lines}/records/create`, otherClerk, {
      answers: { order: theirOrder, line_no: 1, quantity: 1, unit_price: '1.00' },
    })
    expect(line.statusCode, line.body).toBe(201)
    await ddl.run(
      EXPORT_ROWS.customers.map(
        (row) =>
          `insert into sales.customer (tenant_id, customer_no, name, credit_limit) values (1, ${row.number}, ${literal(row.name)}, ${row.creditLimit ?? 'null'})`,
      ),
    )
  })

  afterAll(async () => {
    const id = theirOrder.slice('k1:'.length)
    await ddl?.run([
      ...(id === '' ? [] : [`delete from sales.order_line where order_id = ${id}`, `delete from ${order} where id = ${id}`]),
      `delete from sales.customer where tenant_id = 1 and customer_no in (${EXPORT_ROWS.customers.map((row) => row.number).join(', ')})`,
    ])
    await ddl?.close()
  })

  // A file is every record the list pages through for the same request,
  // in its order, under the same row filter: tenant 1's file of orders is
  // tenant 1's list of them, and holds none of tenant 2's, whose own file
  // is theirs. Each value is the read's, digit for digit: 2^53 + 1 and the
  // largest numeric(18,4), and the customer as its label beside its key.
  // Watched failing with the export's pages planned without the row
  // filter: tenant 2's order was in tenant 1's file.
  test("a tenant's file of orders is its list of them, exactly, and holds none of another tenant's", async () => {
    const file = await exported(orders, clerk)
    expect([file.status, file.type]).toEqual([200, 'text/csv; charset=utf-8'])
    const records = csvCells(file.text)
    const ids = cellsUnder(records, 'Id')
    expect(ids).toEqual((await everyListed(orders, clerk)).map((row) => String(row.answers['id'])))
    expect(ids).not.toContain(theirOrder.slice('k1:'.length))
    const theirs = csvCells((await exported(orders, otherClerk)).text)
    expect(cellsUnder(theirs, 'Id')).toEqual((await everyListed(orders, otherClerk)).map((row) => String(row.answers['id'])))
    expect(cellsUnder(theirs, 'Id')).not.toContain(EDGE_VALUES.beyondSafeInteger)

    const ours = records[ids.indexOf(EDGE_VALUES.beyondSafeInteger) + 1] as string[]
    const header = records[0] as string[]
    const cell = (name: string) => unquoted(ours[header.indexOf(name)])
    expect([cell('Amount'), cell('Customer'), cell('Customer (key)')]).toEqual([EDGE_VALUES.largestAmount, 'Muster AG', 'k1:1,1001'])
  })

  // A line has no tenant of its own (0043): its file holds the lines of
  // tenant 1's orders and none of tenant 2's -- with or without tenant 2's
  // order named as the parent, which narrows and never permits. Watched
  // failing with the throughs dropped from the export's pages.
  test("a tenant's file of lines holds no line of another tenant's order, with or without it as the parent", async () => {
    const keys = (records: string[][]) => cellsUnder(records, 'Order (key)').map(unquoted)
    const ours = csvCells((await exported(lines, clerk)).text)
    expect(keys(ours)).toContain(`k1:${EDGE_VALUES.beyondSafeInteger}`)
    expect(keys(ours)).not.toContain(theirOrder)
    expect(csvCells((await exported(lines, clerk, { parent: { field: 'order', record: theirOrder } })).text)).toHaveLength(1)
    expect(keys(csvCells((await exported(lines, otherClerk, { parent: { field: 'order', record: theirOrder } })).text))).toEqual([theirOrder])
  })

  // What the database holds is written as data on both engines: a formula
  // behind its apostrophe, quoted, its quotes doubled; quotes and a comma
  // quoted; the empty string as `""` beside NULL's empty cell; a leading
  // apostrophe doubled; a negative credit limit as it is, and the largest
  // numeric(14,2) digit for digit; a country as its label beside its key.
  test('writes each customer’s values as data a spreadsheet does not run and a reader can take back', async () => {
    const records = csvCells((await exported(customers, clerk)).text)
    const header = records[0] as string[]
    const of = (number: string) => {
      const record = records.find((cells) => cells[header.indexOf('Customer no')] === number)
      expect(record, number).toBeDefined()
      return (name: string) => (record as string[])[header.indexOf(name)]
    }
    for (const row of EXPORT_ROWS.customers) {
      const cell = of(row.number)
      expect([row.number, cell('Name'), cell('Credit limit'), cell('Country'), cell('Country (key)')]).toEqual([
        row.number,
        row.cell,
        row.creditLimit ?? '',
        '',
        '',
      ])
    }
    const muster = of('1001')
    expect([muster('Name'), muster('Credit limit'), muster('Country'), muster('Country (key)')]).toEqual([
      'Muster AG',
      EDGE_VALUES.largestCreditLimit,
      'Switzerland',
      'k1:CH',
    ])
  })
})

describe('a file of text UTF-8 cannot carry, on SQL Server alone (0079)', () => {
  // SQL Server's nvarchar keeps an unpaired surrogate and a NUL written by
  // another application (0026); PostgreSQL stores neither. UTF-8 has no
  // spelling for the one, and a reader built on C strings ends a cell at
  // the other, so the file is refused, naming the column and never the
  // value, rather than written with U+FFFD in silence. The text is cast
  // from its UTF-16 bytes, so no collation decides what is stored.
  test('an nvarchar holding an unpaired surrogate or a NUL refuses the file 409 unencodable', async () => {
    const formId = 'ms-export-odd-customer'
    await published('ms', formId, CUSTOMERS, customerPolicy)
    const ddl = await owner('ms')
    try {
      for (const bytes of ['0x5A007500670000D841004700', '0x610000006200']) {
        await ddl.run([`insert into sales.customer (tenant_id, customer_no, name) values (1, 3005, cast(${bytes} as nvarchar(6)))`])
        const refused = await exported(formId, clerk)
        expect({ bytes, status: refused.status, body: refused.json() }).toEqual({
          bytes,
          status: 409,
          body: {
            code: 'unencodable',
            message: 'Name holds text a CSV file cannot carry: an unpaired surrogate or a NUL character.',
            said: { text: '{header} holds text a CSV file cannot carry: an unpaired surrogate or a NUL character.', values: { header: 'Name' } },
          },
        })
        await ddl.run(['delete from sales.customer where tenant_id = 1 and customer_no = 3005'])
      }
    } finally {
      await ddl.run(['delete from sales.customer where tenant_id = 1 and customer_no = 3005'])
      await ddl.close()
    }
  })
})

/**
 * Tenant 1's customers a filter suite inserts as the fixture's owner,
 * beside the fixture's 1001 Muster AG, whose credit limit is the largest
 * numeric(14,2), and tenant 2's 1001 at 0.01: a name a contains finds in
 * another case, and one it does not find, each with a credit limit or none.
 */
const FILTER_CUSTOMERS = [
  { number: '4001', name: 'muster filter ag', creditLimit: null },
  { number: '4002', name: 'Filter GmbH', creditLimit: '5.00' },
  { number: '4003', name: 'MUSTER Filter KG', creditLimit: '-2.50' },
] as const

/**
 * More of tenant 1's customers, `Filter page 01` to `Filter page 60`,
 * numbered 4101 to 4160, none with a credit limit: a filter that keeps
 * more than one page of a list of them, and leaves some out.
 */
const FILTER_PAGED = Array.from({ length: 60 }, (_, index) => ({ number: String(4101 + index), name: `Filter page ${String(index + 1).padStart(2, '0')}` }))

type Listed = Awaited<ReturnType<typeof everyListed>>[number]

describe.each([
  { engine: 'PostgreSQL', connection: 'pg' as const },
  { engine: 'SQL Server', connection: 'ms' as const },
])("a person's filter on $engine (0104)", ({ connection }) => {
  const customers = `${connection}-filter-customer`
  const literal = (text: string) => `${connection === 'ms' ? 'N' : ''}'${text.replaceAll("'", "''")}'`
  let ddl: Awaited<ReturnType<typeof owner>> | undefined

  beforeAll(async () => {
    ddl = await owner(connection)
    await published(connection, customers, CUSTOMERS, customerPolicy)
    await ddl.run([
      ...FILTER_CUSTOMERS.map(
        (row) =>
          `insert into sales.customer (tenant_id, customer_no, name, credit_limit) values (1, ${row.number}, ${literal(row.name)}, ${row.creditLimit ?? 'null'})`,
      ),
      `insert into sales.customer (tenant_id, customer_no, name) values ${FILTER_PAGED.map((row) => `(1, ${row.number}, ${literal(row.name)})`).join(', ')}`,
    ])
  })

  afterAll(async () => {
    await ddl?.run([
      `delete from sales.customer where tenant_id = 1 and (customer_no in (${FILTER_CUSTOMERS.map((row) => row.number).join(', ')}) or customer_no between 4101 and 4160)`,
    ])
    await ddl?.close()
  })

  const numbers = (rows: readonly Listed[]) => rows.map((row) => String(row.answers['customer_no']))
  const named = (row: Listed) => String(row.answers['name']).toLowerCase().includes('muster')
  const limited = (row: Listed) => row.answers['credit_limit'] !== null
  const NAMED = { field: 'name', op: 'contains', text: ' MuStEr ' }
  const LIMITED = { field: 'credit_limit', op: 'not-null' }

  // A filter narrows in the database, through the same planner and the
  // same statement a page is read with: each condition keeps exactly the
  // customers it holds for, read here from the unfiltered list through
  // the same server, so the expectation is the database's own rows; each
  // leaves out one the other keeps; both together keep only what each
  // does. A value spelled otherwise than its column holds it is spelled so
  // by the server, and a range keeps its bounds. And the filter narrows
  // and never permits: tenant 2's clerk, filtering alike, is listed none
  // of tenant 1's customers. Watched failing on both engines with the
  // list route planning the body's query with its filter dropped: every
  // filtered list was the unfiltered one.
  test('a filtered list holds only the customers every condition holds for', async () => {
    const every = await everyListed(customers, clerk)
    const byName = numbers(await everyListed(customers, clerk, { filter: [NAMED] }))
    const byLimit = numbers(await everyListed(customers, clerk, { filter: [LIMITED] }))
    const both = numbers(await everyListed(customers, clerk, { filter: [NAMED, LIMITED] }))
    expect(byName).toEqual(numbers(every.filter(named)))
    expect(byLimit).toEqual(numbers(every.filter(limited)))
    expect(both).toEqual(numbers(every.filter((row) => named(row) && limited(row))))
    expect(both).toEqual(['1001', '4003'])
    expect([byName.filter((number) => !both.includes(number)), byLimit.filter((number) => !both.includes(number))]).toEqual([['4001'], ['4002']])

    expect(numbers(await everyListed(customers, clerk, { filter: [{ field: 'customer_no', op: 'equals', value: ' +04002 ' }] }))).toEqual(['4002'])
    const ranged = await everyListed(customers, clerk, { filter: [{ field: 'credit_limit', op: 'range', from: '-2.5', to: '5' }] })
    expect(numbers(ranged)).toEqual(
      numbers(every.filter((row) => limited(row) && Number(row.answers['credit_limit']) >= -2.5 && Number(row.answers['credit_limit']) <= 5)),
    )
    expect(numbers(ranged)).toEqual(['4002', '4003'])

    const theirs = await everyListed(customers, otherClerk, { filter: [NAMED] })
    expect(theirs.filter((row) => String(row.answers['tenant_id']) !== '2')).toEqual([])
  })

  // A file under a filter is every page of that filtered list, exactly,
  // in its order (0079, 0104): the same planner, the same conditions on
  // every page the server reads for it -- here two, fifty-five customers
  // of the sixty a name finds, the range leaving five out and the name
  // every other. Watched failing on both engines with the export planning
  // the body's query with its filter dropped: the file held every
  // customer of tenant 1; and with the filter dropped from every page
  // after the first: the file was refused 409, its second page repeating
  // records of the first.
  test("the same filter's file is every page of that list, exactly", async () => {
    const filter = [
      { field: 'name', op: 'contains', text: 'filter page' },
      { field: 'customer_no', op: 'range', from: null, to: '4155' },
    ]
    const file = await exported(customers, clerk, { filter })
    expect([file.status, file.type]).toEqual([200, 'text/csv; charset=utf-8'])
    const listed = numbers(await everyListed(customers, clerk, { filter }))
    expect(cellsUnder(csvCells(file.text), 'Customer no')).toEqual(listed)
    expect(listed).toEqual(FILTER_PAGED.slice(0, 55).map((row) => row.number))
    expect(listed.length).toBeGreaterThan(50)
    const named = csvCells((await exported(customers, clerk, { filter: [NAMED, LIMITED] })).text)
    expect(cellsUnder(named, 'Customer no')).toEqual(numbers(await everyListed(customers, clerk, { filter: [NAMED, LIMITED] })))
  })

  // A browse is filtered as a list is, by column, as the connection's
  // account reads the table (0099, 0104): the rows each condition holds
  // for, read here from the unfiltered pages through the same route --
  // a range keeping tenant 2's customer too, a tenant keeping customers
  // with no credit limit or a negative one, and both together only what
  // each keeps. Watched failing on both engines with the browse route
  // planning the body's query with its filter dropped.
  test('a filtered browse holds only the rows every condition holds for', async () => {
    const browsed = async (filter: readonly unknown[]): Promise<Array<Record<string, string | null>>> => {
      const rows: Array<Record<string, string | null>> = []
      for (let offset = 0; ; offset += 50) {
        const page = await call('POST', `/v1/connections/${connection}/browse`, admin, { object: { schema: 'sales', name: 'customer' }, filter, offset })
        expect(page.statusCode, page.body).toBe(200)
        rows.push(...(page.json().rows as typeof rows))
        if (page.json().hasMore !== true) return rows
      }
    }
    const key = (row: Record<string, string | null>) => `${String(row['tenant_id'])},${String(row['customer_no'])}`
    const every = await browsed([])
    const positive = (row: Record<string, string | null>) => row['credit_limit'] !== null && Number(row['credit_limit']) >= 0
    const ours = (row: Record<string, string | null>) => row['tenant_id'] === '1'
    const RANGE = { column: 'credit_limit', op: 'range', from: '0', to: null }
    const TENANT = { column: 'tenant_id', op: 'equals', value: '1' }
    expect((await browsed([RANGE])).map(key)).toEqual(every.filter(positive).map(key))
    expect((await browsed([TENANT])).map(key)).toEqual(every.filter(ours).map(key))
    const both = (await browsed([RANGE, TENANT])).map(key)
    expect(both).toEqual(every.filter((row) => positive(row) && ours(row)).map(key))
    expect(both).toEqual(['1,1001', '1,4002'])
    expect(every.filter(positive).map(key)).toContain('2,1001')
  })
})

describe.each([
  { engine: 'PostgreSQL', connection: 'pg-parity' },
  { engine: 'SQL Server', connection: 'ms-parity' },
])('deleting a record on $engine', ({ connection }) => {
  const formId = `${connection}-removable`
  const removable = (bearer: string, note: string) => call('POST', `/v1/forms/${formId}/records/create`, bearer, { answers: { note } })

  // The administrator proposes a form over a table whose key the database
  // numbers, and grants clerks delete within their tenant (0050).
  test('an administrator publishes a form that clerks may delete with, within their tenant', async () => {
    const proposal = await call('POST', '/v1/form-proposals', admin, {
      connection,
      root: { schema: 'parity', name: 'removable' },
      formId,
      title: 'Removable',
      lookups: [],
      versionColumn: 'version',
      pinned: ['tenant_id'],
    })
    expect(proposal.statusCode, proposal.body).toBe(200)
    const proposed = proposal.json<Proposal>()
    expect(proposed.bindings.operations).toEqual({ create: true, update: true, delete: true })
    const policy: FormPolicy = {
      version: 1,
      operations: { read: ['clerk'], create: ['clerk'], update: ['clerk'], delete: ['clerk'] },
      fields: { id: { read: ['clerk'], write: [] }, tenant_id: { read: ['clerk'], write: [] }, note: { read: ['clerk'], write: ['clerk'] } },
      rowFilters: [{ column: 'tenant_id', attribute: 'tenant' }],
      lookups: {},
    }
    const published = await call('POST', `/v1/forms/${formId}/versions`, admin, { expectedBase: null, bundle: asProposed(connection, proposed, policy) })
    expect(published.statusCode, published.body).toBe(201)
  })

  // Clara deletes her record at the version she read, and it is then not
  // found; Otto, another tenant, is told 404 for it -- the answer a record
  // that does not exist gets -- and it stays; a delete at a version since
  // superseded is stale; a delete sent again after it succeeded is not
  // found, and deletes nothing else (watched failing with the route
  // planning the delete without the policy's row filter: Otto deleted
  // Clara's record, 200).
  test('a clerk deletes her own record; another tenant is told 404, a stale delete is 409, and a second one 404', async () => {
    const definition = (await call('GET', `/v1/forms/${formId}`, clerk)).json()
    expect(definition).toMatchObject({ operations: ['read', 'create', 'update', 'delete'], deleting: { cascades: false, clears: false, restricted: true } })
    const created = await removable(clerk, 'clara')
    expect(created.statusCode, created.body).toBe(201)
    const { record, version } = created.json()

    const theirs = await call('POST', `/v1/forms/${formId}/records/delete`, otherClerk, { record, version })
    expect([theirs.statusCode, theirs.json()]).toEqual([404, { code: 'not-found', message: 'No such record.' }])
    expect((await call('POST', `/v1/forms/${formId}/records/read`, clerk, { record })).statusCode).toBe(200)

    const saved = await call('POST', `/v1/forms/${formId}/records/update`, clerk, { record, version, answers: { note: 'clara, changed' } })
    expect(saved.statusCode, saved.body).toBe(200)
    const stale = await call('POST', `/v1/forms/${formId}/records/delete`, clerk, { record, version })
    expect([stale.statusCode, stale.json()]).toEqual([
      409,
      { code: 'stale', message: 'The record changed since it was read. Reload it and review the changes before deleting it.' },
    ])

    const current = saved.json().version as string
    const deleted = await call('POST', `/v1/forms/${formId}/records/delete`, clerk, { record, version: current })
    expect([deleted.statusCode, deleted.json()]).toEqual([200, { record, deleted: true }])
    expect((await call('POST', `/v1/forms/${formId}/records/read`, clerk, { record })).statusCode).toBe(404)
    expect((await call('POST', `/v1/forms/${formId}/records/delete`, clerk, { record, version: current })).statusCode).toBe(404)
  })
})

describe('deleting an order line through its order on SQL Server', () => {
  // A line has no tenant (0043): on SQL Server its rowversion proves it, so
  // its form offers delete, and a clerk deletes a line of her tenant's
  // order while another tenant's clerk is told 404 for it (0050).
  test("a clerk deletes a line of her order; another tenant's clerk is told 404", async () => {
    const formId = 'ms-order-line-delete'
    const proposal = await call('POST', '/v1/form-proposals', admin, {
      connection: 'ms',
      root: { schema: 'sales', name: 'order_line' },
      formId,
      title: 'Order line',
      lookups: [{ foreignKey: 'fk_order_line_order', display: ['order_date'] }],
    })
    expect(proposal.statusCode, proposal.body).toBe(200)
    const proposed = proposal.json<Proposal>()
    const base = clerkPolicy(proposed.bindings.fields)
    const policy: FormPolicy = {
      ...base,
      operations: { ...base.operations, delete: ['clerk'] },
      rowFilters: [],
      lookups: { order: [{ column: 'tenant_id', attribute: 'tenant' }] },
      through: ['order'],
    }
    expect((await call('POST', `/v1/forms/${formId}/versions`, admin, { expectedBase: null, bundle: asProposed('ms', proposed, policy) })).statusCode).toBe(201)

    const order = `k1:${EDGE_VALUES.beyondSafeInteger}`
    const created = await call('POST', `/v1/forms/${formId}/records/create`, clerk, { answers: { order, line_no: 7, quantity: 1, unit_price: '1.00' } })
    expect(created.statusCode, created.body).toBe(201)
    const { record, version } = created.json()
    expect((await call('POST', `/v1/forms/${formId}/records/delete`, otherClerk, { record, version })).statusCode).toBe(404)
    const deleted = await call('POST', `/v1/forms/${formId}/records/delete`, clerk, { record, version })
    expect([deleted.statusCode, deleted.json()]).toEqual([200, { record, deleted: true }])
    expect((await call('POST', `/v1/forms/${formId}/records/read`, clerk, { record })).statusCode).toBe(404)
  })
})

/** What the writer's order form writes on each operation, by engine: the two must agree. */
const writerWrites = new Map<string, Array<[string, FieldWrites]>>()

describe.each([
  { engine: 'PostgreSQL', connection: 'pg-writer', versionColumn: 'row_version' },
  { engine: 'SQL Server', connection: 'ms-writer', versionColumn: undefined },
])("a form proposed through the order form's own account on $engine", ({ connection, versionColumn }) => {
  const formId = `${connection}-order`

  // Generation offers what the account may do and nothing else (0027). The
  // writer may insert every column of an order and update four of them — on
  // PostgreSQL also the version column — so both operations are offered,
  // with amount written on create only; its customer rows are policed.
  test('offers create and update, writes on create only what it may not UPDATE, and notes the policy on customer', async () => {
    const proposal = await call('POST', '/v1/form-proposals', admin, {
      connection,
      root: { schema: 'sales', name: 'order' },
      formId,
      title: 'Order',
      lookups: [{ foreignKey: 'fk_order_customer', display: ['name'] }],
      ...(versionColumn === undefined ? {} : { versionColumn }),
    })
    expect(proposal.statusCode, proposal.body).toBe(200)
    const proposed = proposal.json()
    const { bindings, snapshot, notes } = proposed
    expect(snapshot.account.user).toBe(WRITER.user)
    // The writer may DELETE orders (0049), and the database numbers their key (0050).
    expect(bindings.operations).toEqual({ create: true, update: true, delete: true })
    const fields = bindings.fields as FieldBinding[]
    expect(fields.find((binding) => binding.field === 'amount')?.writes).toEqual({ create: true, update: false })
    expect(fields.find((binding) => binding.field === 'status')?.writes).toEqual({ create: true, update: true })
    expect(notes).toContainEqual(
      expect.objectContaining({
        subject: 'customer',
        kind: 'access',
        message: expect.stringMatching(/^Row-level security applies to this connection on sales\.customer/),
      }),
    )
    writerWrites.set(
      connection.slice(0, 2),
      fields.map((binding): [string, FieldWrites] => [binding.field, binding.writes]),
    )

    const bundle = asProposed(connection, proposed, clerkPolicy(fields))
    const published = await call('POST', `/v1/forms/${formId}/versions`, admin, { expectedBase: null, bundle })
    expect(published.statusCode, published.body).toBe(201)
  })

  // The policy on customer compares the database's own principal, not the
  // clerk: through the writer, tenant 2's customer is hidden from every clerk,
  // where the owner's form offers it to tenant 2's (the journey above).
  test("its customer lookup offers tenant 1's customer to tenant 1's clerk, and nothing to tenant 2's", async () => {
    const definition = (await call('GET', `/v1/forms/${formId}`, clerk)).json()
    const source = definition.form.model.fields.find((field: { key: string }) => field.key === 'customer').optionsSource as string
    const mine = (await call('POST', `/v1/forms/${formId}/lookups/${source}/query`, clerk, { operation: 'create', search: '' })).json()
    expect(mine.rows.map((row: { label: string }) => row.label)).toEqual(['Muster AG'])
    const theirs = (await call('POST', `/v1/forms/${formId}/lookups/${source}/query`, otherClerk, { operation: 'create', search: '' })).json()
    expect(theirs.rows).toEqual([])
  })

  // A field written on create only is shown enabled on update — formancy has
  // no per-operation mode — and a changed value there is a write the database
  // would refuse: refused as over-posting, 403, before the database is asked.
  // An unchanged echo of it is dropped, and the change the account may make is saved.
  test('creates, is refused a changed amount on update, and saves status', async () => {
    const definition = (await call('GET', `/v1/forms/${formId}`, clerk)).json()
    const source = definition.form.model.fields.find((field: { key: string }) => field.key === 'customer').optionsSource as string
    const customer = (await call('POST', `/v1/forms/${formId}/lookups/${source}/query`, clerk, { operation: 'create', search: 'Muster' })).json().rows[0]
      .token as string
    const created = await call('POST', `/v1/forms/${formId}/records/create`, clerk, {
      answers: { customer, order_date: EDGE_VALUES.orderDate, status: 'placed', amount: '5', notes: 'through the writer' },
    })
    expect(created.statusCode, created.body).toBe(201)
    const { record, version } = created.json()
    const read = (await call('POST', `/v1/forms/${formId}/records/read`, clerk, { record })).json()

    const changed = await call('POST', `/v1/forms/${formId}/records/update`, clerk, { record, version, answers: { ...read.answers, amount: '6' } })
    expect(changed.statusCode, changed.body).toBe(403)
    expect(changed.json()).toMatchObject({ code: 'over-posting' })

    const saved = await call('POST', `/v1/forms/${formId}/records/update`, clerk, { record, version, answers: { ...read.answers, status: 'shipped' } })
    expect(saved.statusCode, saved.body).toBe(200)
    expect(saved.json().answers).toMatchObject({ status: 'shipped', amount: '5.0000' })
  })
})

describe("the order form's own account on both engines", () => {
  // The same grants on both engines must generate the same form: an engine
  // that read a privilege differently would offer a write the other refuses.
  // The version column is no field on either, so every field must agree.
  test('the fields write the same on each operation on PostgreSQL and SQL Server', () => {
    expect(writerWrites.get('pg')).toBeDefined()
    expect(writerWrites.get('ms')).toEqual(writerWrites.get('pg'))
  })
})

/** The keys a delete of an order acts through on the fixture, with their actions: its lines and deliveries, and the deliveries' parcels (0051, 0056). */
const ORDER_CASCADES: NonNullable<FormPolicy['cascades']> = [
  { table: { schema: 'sales', name: 'order_line' }, foreignKey: 'fk_order_line_order', onDelete: 'cascade' },
  { table: { schema: 'sales', name: 'delivery' }, foreignKey: 'fk_delivery_order', onDelete: 'cascade' },
  { table: { schema: 'sales', name: 'parcel' }, foreignKey: 'fk_parcel_delivery', onDelete: 'cascade' },
]

describe.each([
  { engine: 'PostgreSQL', connection: 'pg-writer', db: 'pg' as const, versionColumn: 'row_version' },
  { engine: 'SQL Server', connection: 'ms-writer', db: 'ms' as const, versionColumn: undefined },
])("deleting an order with what it reaches, through the order form's own account on $engine", ({ connection, db, versionColumn }) => {
  const formId = `${connection}-order-delete`
  let rows: Awaited<ReturnType<typeof owner>>
  let count: (order: string) => Promise<{ lines: number; deliveries: number; parcels: number }>

  beforeAll(async () => {
    rows = await owner(db)
    count = async (order) => {
      if (db === 'pg') {
        const url = new URL(pg.admin)
        const sql = connectPostgres({
          host: url.hostname,
          port: Number(url.port),
          database: url.pathname.slice(1),
          user: decodeURIComponent(url.username),
          password: decodeURIComponent(url.password),
          tls: { enabled: false, rejectUnauthorized: false },
        })
        try {
          const [row] = await sql.unsafe<Array<{ lines: number; deliveries: number; parcels: number }>>(
            `select (select count(*)::int from sales.order_line where order_id = $1::text::bigint) as lines,
                    (select count(*)::int from sales.delivery where order_id = $1::text::bigint) as deliveries,
                    (select count(*)::int from sales.parcel p join sales.delivery d on d.id = p.delivery_id where d.order_id = $1::text::bigint) as parcels`,
            [order],
          )
          return row as { lines: number; deliveries: number; parcels: number }
        } finally {
          await sql.end({ timeout: 5 })
        }
      }
      const pool = await connectSqlServer({
        host: String(ms.admin.server),
        port: Number(ms.admin.port),
        database: String(ms.admin.database),
        user: String(ms.admin.user),
        password: String(ms.admin.password),
        encrypt: false,
        trustServerCertificate: true,
      })
      try {
        const result = await pool
          .request()
          .input('id', order)
          .query<{ lines: number; deliveries: number; parcels: number }>(
            `select (select count(*) from sales.order_line where order_id = convert(bigint, @id)) as lines,
                  (select count(*) from sales.delivery where order_id = convert(bigint, @id)) as deliveries,
                  (select count(*) from sales.parcel p join sales.delivery d on d.id = p.delivery_id where d.order_id = convert(bigint, @id)) as parcels`,
          )
        return result.recordset[0] as { lines: number; deliveries: number; parcels: number }
      } finally {
        await pool.close()
      }
    }
  })
  afterAll(async () => {
    await rows?.close()
  })

  // A delete of an order reaches its lines and deliveries, and the
  // deliveries' parcels, all of which the order form's account may delete
  // (0049, 0056). A policy that names the first two keys and not the third
  // is refused naming it; one that names all three publishes (0051).
  test('an administrator publishes the order form with delete for clerks, once its policy names every key a delete acts through', async () => {
    const proposal = await call('POST', '/v1/form-proposals', admin, {
      connection,
      root: { schema: 'sales', name: 'order' },
      formId,
      title: 'Order',
      lookups: [{ foreignKey: 'fk_order_customer', display: ['name'] }],
      ...(versionColumn === undefined ? {} : { versionColumn }),
    })
    expect(proposal.statusCode, proposal.body).toBe(200)
    const proposed = proposal.json<Proposal>()
    expect(proposed.bindings.operations).toEqual({ create: true, update: true, delete: true })
    const base = clerkPolicy(proposed.bindings.fields)
    const policy: FormPolicy = { ...base, operations: { ...base.operations, delete: ['clerk'] }, cascades: ORDER_CASCADES }
    const partial = await call('POST', `/v1/forms/${formId}/versions`, admin, {
      expectedBase: null,
      bundle: asProposed(connection, proposed, { ...policy, cascades: ORDER_CASCADES.slice(0, 2) }),
    })
    expect([partial.statusCode, partial.json().problems]).toEqual([
      422,
      [
        'policy: operations.delete grants roles, and deleting a record of sales.order also deletes rows of sales.parcel (fk_parcel_delivery, ON DELETE CASCADE), which cascades does not accept',
      ],
    ])
    const published = await call('POST', `/v1/forms/${formId}/versions`, admin, { expectedBase: null, bundle: asProposed(connection, proposed, policy) })
    expect(published.statusCode, published.body).toBe(201)
  })

  // Clara deletes her order, and its lines, deliveries and parcels go with
  // it; Otto, another tenant, is told 404 for it, and nothing of it goes
  // (watched failing against 0050's adapters, whose guard accepts no key:
  // both clerks were answered 409 schema-changed, and nothing went).
  test("a clerk deletes her order with its lines, deliveries and parcels; another tenant's clerk is told 404", async () => {
    const definition = (await call('GET', `/v1/forms/${formId}`, clerk)).json()
    expect(definition).toMatchObject({ operations: ['read', 'create', 'update', 'delete'], deleting: { cascades: true, clears: false, restricted: false } })
    const source = definition.form.model.fields.find((field: { key: string }) => field.key === 'customer').optionsSource as string
    const customer = (await call('POST', `/v1/forms/${formId}/lookups/${source}/query`, clerk, { operation: 'create', search: 'Muster' })).json().rows[0]
      .token as string
    const created = await call('POST', `/v1/forms/${formId}/records/create`, clerk, {
      answers: { customer, order_date: EDGE_VALUES.orderDate, status: 'placed', amount: '5', notes: 'deleted with its lines' },
    })
    expect(created.statusCode, created.body).toBe(201)
    const { record, version } = created.json<{ record: string; version: string }>()
    const id = record.slice('k1:'.length)
    await rows.run(
      db === 'pg'
        ? [
            `insert into sales.order_line (order_id, line_no, quantity, unit_price) values (${id}, 1, 1, 1.00), (${id}, 2, 2, 2.00)`,
            `insert into sales.delivery (tenant_id, order_id, carrier) values (1, ${id}, 'deleted with its order')`,
            `insert into sales.parcel (delivery_id, label) select id, 'deleted with its delivery' from sales.delivery where order_id = ${id}`,
          ]
        : [
            `insert into sales.order_line (order_id, line_no, quantity, unit_price) values (${id}, 1, 1, 1.00), (${id}, 2, 2, 2.00)`,
            `insert into sales.delivery (tenant_id, order_id, carrier) values (1, ${id}, N'deleted with its order')`,
            `insert into sales.parcel (delivery_id, label) select id, N'deleted with its delivery' from sales.delivery where order_id = ${id}`,
          ],
    )
    expect(await count(id)).toEqual({ lines: 2, deliveries: 1, parcels: 1 })

    expect((await call('POST', `/v1/forms/${formId}/records/delete`, otherClerk, { record, version })).statusCode).toBe(404)
    expect(await count(id)).toEqual({ lines: 2, deliveries: 1, parcels: 1 })

    const deleted = await call('POST', `/v1/forms/${formId}/records/delete`, clerk, { record, version })
    expect([deleted.statusCode, deleted.json()]).toEqual([200, { record, deleted: true }])
    expect((await call('POST', `/v1/forms/${formId}/records/read`, clerk, { record })).statusCode).toBe(404)
    expect(await count(id)).toEqual({ lines: 0, deliveries: 0, parcels: 0 })
  })
})

/**
 * Statements on the database's owner, which is who changes a schema. The
 * DDL is plan section 14's step 8, measured on both servers first
 * (2026-10-09): SQL Server refuses to drop a column a foreign key uses, so
 * the constraint goes first there; PostgreSQL drops it with the column.
 * Neither needed a grant revoked.
 */
const STEP_8 = {
  pg: {
    compatible: [
      'alter table sales."order" add column reference varchar(40)',
      'alter table sales."order" alter column "group" type varchar(60)',
      `alter table sales."order" drop constraint ck_order_status, add constraint ck_order_status check (status in ('draft', 'placed', 'shipped', 'cancelled'))`,
    ],
    incompatible: ['alter table sales."order" drop column approved_by'],
  },
  ms: {
    compatible: [
      'alter table sales.[order] add reference nvarchar(40) null',
      'alter table sales.[order] alter column [group] nvarchar(60) null',
      `alter table sales.[order] drop constraint ck_order_status; alter table sales.[order] add constraint ck_order_status check (status in ('draft', 'placed', 'shipped', 'cancelled'))`,
    ],
    incompatible: ['alter table sales.[order] drop constraint fk_order_approved_by', 'alter table sales.[order] drop column approved_by'],
  },
} as const

/**
 * Runs statements as the owner, one batch each, on a connection of its own
 * that the suite closes, and reads an order back as it is stored: the whole
 * row as JSON text, so a write the runtime refused can be shown to have left
 * it as it was.
 */
async function owner(
  connection: 'pg' | 'ms',
): Promise<{ run(statements: readonly string[]): Promise<void>; order(id: string): Promise<string | null>; close(): Promise<void> }> {
  if (connection === 'pg') {
    const url = new URL(pg.admin)
    const sql = connectPostgres({
      host: url.hostname,
      port: Number(url.port),
      database: url.pathname.slice(1),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      tls: { enabled: false, rejectUnauthorized: false },
    })
    return {
      run: async (statements) => {
        for (const statement of statements) await sql.unsafe(statement)
      },
      order: async (id) =>
        (
          await sql.unsafe<Array<{ row: string | null }>>(
            'select (select pg_catalog.row_to_json(o)::text from sales."order" o where o.id = $1::text::bigint) as row',
            [id],
          )
        )[0]?.row ?? null,
      close: () => sql.end({ timeout: 5 }),
    }
  }
  const pool = await connectSqlServer({
    host: String(ms.admin.server),
    port: Number(ms.admin.port),
    database: String(ms.admin.database),
    user: String(ms.admin.user),
    password: String(ms.admin.password),
    encrypt: false,
    trustServerCertificate: true,
  })
  return {
    run: async (statements) => {
      for (const statement of statements) await pool.request().batch(statement)
    },
    order: async (id) =>
      (
        await pool
          .request()
          .input('id', id)
          .query<{ row: string | null }>(
            'select (select * from sales.[order] where id = convert(bigint, @id) for json path, without_array_wrapper, include_null_values) as row',
          )
      ).recordset[0]?.row ?? null,
    close: () => pool.close(),
  }
}

type Grid = { kind: 'table'; columns: number; children: Array<{ kind: 'field'; path: string; span?: 'all' }> }
const sectionsOf = (form: FormSchema) => (form.layouts?.[0]?.nodes ?? []) as Array<{ kind: 'section'; label: string; children: LayoutNode[] }>
const orderOf = (form: FormSchema) => (sectionsOf(form)[0]?.children[0] as Grid).children.map((node) => node.path)

describe.each([
  { engine: 'PostgreSQL', connection: 'pg' as const, versionColumn: 'row_version' },
  { engine: 'SQL Server', connection: 'ms' as const, versionColumn: undefined },
])('a published form through a change to its table on $engine (plan section 14, step 8)', ({ connection, versionColumn }) => {
  const formId = `${connection}-evolve`
  let ddl: Awaited<ReturnType<typeof owner>>
  let proposal: Proposal
  let edited: FormSchema
  let presentation: PresentationOverrides
  const file = (version: number) => readFile(join(root, formId, `${String(version)}.json`), 'utf8')
  const versions = async () => (await call('GET', `/v1/forms/${formId}/versions`, admin)).json().versions as number[]

  beforeAll(async () => {
    ddl = await owner(connection)
  })
  afterAll(async () => {
    await ddl?.close()
  })

  // Steps 1 and 2: propose with the journey's request, then the studio's
  // four edits, made by JSON as builder-core makes them. The presentation
  // derived holds exactly those edits.
  test('an administrator proposes the order form and edits its presentation', async () => {
    const response = await call('POST', '/v1/form-proposals', admin, {
      connection,
      root: { schema: 'sales', name: 'order' },
      formId,
      title: 'Order',
      lookups: [{ foreignKey: 'fk_order_customer', display: ['name'] }],
      ...(versionColumn === undefined ? {} : { versionColumn }),
    })
    expect(response.statusCode, response.body).toBe(200)
    proposal = response.json<Proposal>()
    expect(orderOf(proposal.form)).toEqual(['customer', 'order_date', 'status', 'amount', 'notes', 'group', 'created_by', 'approved_by'])

    edited = JSON.parse(JSON.stringify(proposal.form)) as FormSchema
    for (const [key, label] of [
      ['notes', 'Delivery notes'],
      ['approved_by', 'Approver'],
    ] as const) {
      const field = edited.model.fields.find((entry) => entry.key === key)
      if (field !== undefined) field.label = label
    }
    const order = sectionsOf(edited)[0] as { label: string; children: LayoutNode[] }
    order.label = 'Order details'
    const nodes = (order.children[0] as Grid).children
    nodes.splice(3, 0, ...nodes.splice(4, 1))
    const group = nodes.find((node) => node.path === 'group')
    if (group !== undefined) group.span = 'all'

    const derived = presentationOf(proposal.form, edited, proposal.bindings)
    expect(derived.ok, derived.ok ? '' : derived.problems.join('; ')).toBe(true)
    presentation = (derived as { presentation: PresentationOverrides }).presentation
    expect(presentation).toEqual({
      version: 1,
      fields: [
        { field: 'notes', anchor: { kind: 'column', column: 'notes' }, label: 'Delivery notes' },
        { field: 'group', anchor: { kind: 'column', column: 'group' }, span: 'all' },
        { field: 'approved_by', anchor: { kind: 'column', column: 'approved_by' }, label: 'Approver' },
      ],
      sections: [
        {
          anchor: { label: 'Order', occurrence: 0 },
          label: 'Order details',
          order: ['customer', 'order_date', 'status', 'notes', 'amount', 'group', 'created_by', 'approved_by'],
        },
      ],
    })
  })

  // Step 3: published as version 1, its presentation beside its base.
  test('publishes version 1 with that presentation', async () => {
    const bundle = { ...asProposed(connection, proposal, clerkPolicy(proposal.bindings.fields)), presentation, form: edited }
    const published = await call('POST', `/v1/forms/${formId}/versions`, admin, { expectedBase: null, bundle })
    expect(published.statusCode, published.body).toBe(201)
  })

  // Step 4: a compatible change. Measured on both servers: a nullable
  // column, a wider text column and a replaced check are, for this form, one
  // thing to review and two to note — nothing it rests on stops. Since 0152
  // status is a select of what ck_order_status lists, and the replaced check
  // lists cancelled too, which it does not offer: a second thing to review,
  // and still nothing stops.
  //
  // And version 1 keeps saving over it (0041): the runtime decides with
  // drift's rules over the table as it is now, which call a widening and a
  // new nullable column information. A runtime that refused any change from
  // the published snapshot would refuse this save.
  test('a compatible change to the table is reviewed and blocks nothing, and version 1 still saves', async () => {
    await ddl.run(STEP_8[connection].compatible)
    const drift = (await call('POST', `/v1/forms/${formId}/drift`, admin)).json()
    expect(drift.blocking).toBe(false)
    expect(drift.changes.map((change: { kind: string; severity: string }) => [change.kind, change.severity])).toEqual([
      ['column-added', 'review'],
      ['column-outgrew-field', 'review'],
      ['check-changed', 'info'],
      ['column-loosened', 'info'],
    ])
    // The order form offers delete too (0050), which nothing here stops; no policy grants it.
    expect(drift.runtime).toEqual({ readable: true, writable: { create: true, update: true, delete: true } })
    const record = `k1:${EDGE_VALUES.beyondSafeInteger}`
    const read = await call('POST', `/v1/forms/${formId}/records/read`, clerk, { record })
    expect(read.statusCode, read.body).toBe(200)
    const saved = await call('POST', `/v1/forms/${formId}/records/update`, clerk, { record, version: read.json().version, answers: { status: 'shipped' } })
    expect(saved.statusCode, saved.body).toBe(200)
    expect(saved.json().answers.status).toBe('shipped')
  })

  // Steps 5 and 6: regenerated, the person's four edits come through
  // untouched, the new column goes after its generated predecessor, and
  // the wider column is wider in the form. Published from it, the form and
  // the database agree again.
  test('a regeneration carries the presentation, and its publish leaves no drift', async () => {
    const response = await call('POST', `/v1/forms/${formId}/regenerations`, admin)
    expect(response.statusCode, response.body).toBe(200)
    const regeneration = response.json()
    expect(regeneration).toMatchObject({ version: 1, conflicts: [], lookupsDropped: [], keysReassigned: [], policyProblems: [] })
    expect(canonicalize(regeneration.presentation.fields)).toBe(canonicalize(presentation.fields))
    expect(orderOf(regeneration.form)).toEqual(['customer', 'order_date', 'status', 'notes', 'amount', 'group', 'created_by', 'approved_by', 'reference'])
    expect(regeneration.form.model.fields.find((field: { key: string }) => field.key === 'group')).toMatchObject({ maxLength: 60, label: 'Group' })

    const {
      version,
      drift: _drift,
      policyProblems: _problems,
      conflicts: _conflicts,
      lookupsDropped: _dropped,
      keysReassigned: _keys,
      notes: _notes,
      ...parts
    } = regeneration
    const published = await call('POST', `/v1/forms/${formId}/versions`, admin, { expectedBase: version, bundle: { format: 2, connection, ...parts } })
    expect(published.statusCode, published.body).toBe(201)
    expect((await call('POST', `/v1/forms/${formId}/drift`, admin)).json()).toMatchObject({ version: 2, changes: [], blocking: false })
  })

  // Step 7: version 1 still fits the database, so it may be restored, as a
  // new version holding the same document; this store wrote version 1, so
  // the new file holds the same bytes.
  test('version 1 is restored, in the same bytes, as version 3', async () => {
    const restored = await call('POST', `/v1/forms/${formId}/restorations`, admin, { version: 1, expectedBase: 2 })
    expect(restored.statusCode, restored.body).toBe(201)
    expect(restored.json()).toMatchObject({ version: 3, restoredFrom: 1 })
    expect(await file(3)).toBe(await file(1))
    expect(await versions()).toEqual([1, 2, 3])
  })

  // Steps 8 and 9: an incompatible change. Version 2 binds approved_by, so
  // restoring it would publish a form whose writes fail: refused, with the
  // change that blocks it, and nothing written.
  //
  // And version 3, which is served and binds approved_by, is refused at
  // runtime (0041): opening it and saving through it are 409 drift, and the
  // record is as the drop left it. Before 0041 it opened, and its save went
  // to the database, which refused it for the column alone.
  test('after approved_by is dropped, restoring version 2 is refused as incompatible, and the served version 3 is refused at runtime', async () => {
    const record = `k1:${EDGE_VALUES.beyondSafeInteger}`
    const before = (await call('POST', `/v1/forms/${formId}/records/read`, clerk, { record })).json()
    await ddl.run(STEP_8[connection].incompatible)
    const refused = await call('POST', `/v1/forms/${formId}/restorations`, admin, { version: 2, expectedBase: 3 })
    expect(refused.statusCode).toBe(409)
    expect(refused.json()).toMatchObject({
      code: 'incompatible',
      changes: [{ kind: 'column-dropped', severity: 'blocking', subject: { name: 'approved_by' } }],
    })
    expect(refused.json().changes).toHaveLength(1)
    expect(await versions()).toEqual([1, 2, 3])

    expect((await call('GET', `/v1/forms/${formId}`, clerk)).json()).toMatchObject({ code: 'drift' })
    const stored = await ddl.order(EDGE_VALUES.beyondSafeInteger)
    expect(stored).not.toBeNull()
    const save = await call('POST', `/v1/forms/${formId}/records/update`, clerk, { record, version: before.version, answers: { status: 'cancelled' } })
    expect([save.statusCode, save.json().code]).toEqual([409, 'drift'])
    expect(await ddl.order(EDGE_VALUES.beyondSafeInteger)).toBe(stored)
    expect((await call('POST', `/v1/forms/${formId}/records/read`, clerk, { record })).json()).toMatchObject({ code: 'drift' })
  })

  // Steps 10 and 11: regenerated from version 3 — version 1's content — the
  // label chosen for the dropped column is the one thing reported, the
  // order loses only that field, and the published policy's grant for it
  // is named. Published with a policy for the new fields, the clerk sees
  // the person's labels and nothing the database no longer has.
  test('a regeneration reports the dropped label, and the form published from it serves the presentation', async () => {
    const regeneration = (await call('POST', `/v1/forms/${formId}/regenerations`, admin)).json()
    expect(regeneration.version).toBe(3)
    expect(regeneration.conflicts).toEqual([
      {
        kind: 'field-gone',
        field: 'approved_by',
        anchor: { kind: 'column', column: 'approved_by' },
        property: 'label',
        yours: 'Approver',
        resolution: 'dropped',
        message: expect.any(String),
      },
    ])
    expect(orderOf(regeneration.form)).toEqual(['customer', 'order_date', 'status', 'notes', 'amount', 'group', 'created_by', 'reference'])
    expect(regeneration.policyProblems).toContain('policy: fields.approved_by: the form has no field approved_by')

    const {
      version,
      drift: _drift,
      policyProblems: _problems,
      conflicts: _conflicts,
      lookupsDropped: _dropped,
      keysReassigned: _keys,
      notes: _notes,
      ...parts
    } = regeneration
    const bundle = { format: 2, connection, ...parts, policy: clerkPolicy(regeneration.bindings.fields) }
    const published = await call('POST', `/v1/forms/${formId}/versions`, admin, { expectedBase: version, bundle })
    expect(published.statusCode, published.body).toBe(201)
    expect(published.json()).toEqual({ version: 4 })
    expect((await call('POST', `/v1/forms/${formId}/drift`, admin)).json()).toMatchObject({ changes: [], blocking: false })

    const served = (await call('GET', `/v1/forms/${formId}`, clerk)).json().form as FormSchema
    expect(served.model.fields.find((field) => field.key === 'notes')?.label).toBe('Delivery notes')
    expect(sectionsOf(served)[0]?.label).toBe('Order details')
    expect(served.model.fields.some((field) => field.key === 'approved_by')).toBe(false)
  })
})
