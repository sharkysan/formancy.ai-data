import { createSecretKey, randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EMPTY_PRESENTATION, LIST_PAGE_SIZE } from '@formancy/data-core'
import type { FormBindings, FormPolicy, GenerationRequest, LinesBody, LinesChecked, LinesCreated, MetadataSnapshot } from '@formancy/data-core'
import { EDGE_VALUES, percentiles, POSTGRES_IMAGE, SQLSERVER_IMAGE, startPostgresFixture, startSqlServerFixture } from '@formancy/data-fixtures'
import type { PostgresFixture, SqlServerFixture } from '@formancy/data-fixtures'
import { createIdentityVerifier } from '@formancy/data-identity'
import type { IdentityVerifier } from '@formancy/data-identity'
import type { FormSchema } from '@formancy/spec'
import type { FastifyInstance } from 'fastify'
import { SignJWT } from 'jose'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createDataServer } from './app.js'
import { DEFAULT_BULK_DEADLINE_MS } from './bulk-deadline.js'
import { createFileConfigurationStore } from './config-store.js'
import type { ConfigurationStore } from './config-store.js'
import type { ConnectionConfig, ConnectionRegistry } from './connections.js'
import { createConnectionRegistry } from './connections.js'
import { DRIVER_FACTORIES } from './drivers.js'

/*
 * What checking and creating a page of a file's lines costs (0183),
 * through the real server and its drivers on the default images, both
 * engines: `n` lines of the fixture's orders, each naming the clerk's
 * customer through its lookup, checked -- or created -- in one request, at
 * each of LINES_SIZES, 20 runs at each, timed from the server being asked
 * to its answer: the request's authorisation, the columns, the one
 * description, the one membership check, and for a create each line's
 * insert, one after another. Held without a clock where a fact has none --
 * every line of every run is plannable, or created -- and timed, and
 * reported, where it has, with the answer's bytes, what write-once.ts
 * keeps of a page created: in test-results/lines-sized-postgres.json and
 * lines-sized-sqlserver.json, one per engine, and in the log, one line per
 * engine starting `lines-sized`, which is what a CI run keeps of it.
 *
 * The one clock this suite holds is that a page of LIST_PAGE_SIZE lines,
 * sent to a server with the default deadline, is created whole within it:
 * a runner on which it is not has outgrown the default, and the deadline
 * is measured again there. In this file's own containers, so no other
 * suite's load is timed.
 */
const SECRET = 'a-lines-sized-host-secret-of-32-bytes!'
const ISSUER = 'https://host.example'
const AUDIENCE = 'formancy-data'

/** How many lines one request carries: one, a handful, and a page. */
const LINES_SIZES = [1, 10, LIST_PAGE_SIZE] as const
/** Runs per size: the timings reported are each size's over these. */
const RUNS = 20
/** Long enough for a page on a loaded runner: a measurement is never cut by the deadline it is to set. */
const MEASURING = 600_000

let pg: PostgresFixture
let ms: SqlServerFixture
let registry: ConnectionRegistry
let store: ConfigurationStore
let root: string
let verifyIdentity: IdentityVerifier
/** A server whose deadline no measurement reaches, and one with the default's. */
let measuring: FastifyInstance
let defaulted: FastifyInstance
let admin: string
let clerk: string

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
  root = await mkdtemp(join(tmpdir(), 'formancy-data-lines-sized-'))
  store = createFileConfigurationStore(root)
  verifyIdentity = await createIdentityVerifier({ key: { kind: 'secret', secret: SECRET }, issuer: ISSUER, audience: AUDIENCE, attributes: { tenant: 'tid' } })
  measuring = await createDataServer({
    verifyIdentity,
    admin: { registry, store, adminRoles: ['data-admin'], audit: { sink: () => {} } },
    runtime: { registry, store, bulkDeadlineMs: MEASURING },
  })
  defaulted = await createDataServer({ verifyIdentity, runtime: { registry, store } })
  const sign = (subject: string, claims: Record<string, unknown>) =>
    new SignJWT({ sub: subject, ...claims })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setExpirationTime('30m')
      .sign(createSecretKey(Buffer.from(SECRET, 'utf8')))
  admin = await sign('admin-1', { roles: ['data-admin'] })
  clerk = await sign('clerk-1', { roles: ['clerk'], tid: 1 })
})

afterAll(async () => {
  await measuring?.close()
  await defaulted?.close()
  await registry?.close()
  await Promise.all([pg?.stop(), ms?.stop()])
  if (root !== undefined) await rm(root, { recursive: true, force: true })
})

interface Proposal {
  form: FormSchema
  bindings: FormBindings
  snapshot: MetadataSnapshot
  generation: GenerationRequest
}

const post = (on: FastifyInstance, url: string, bearer: string, payload: unknown, headers: Record<string, string> = {}) =>
  on.inject({ method: 'POST', url, headers: { authorization: `Bearer ${bearer}`, ...headers }, payload: payload as Record<string, unknown> })
/** A fresh write id, as a page makes one for each sending. */
const writeId = () => ({ 'formancy-write-id': randomUUID().replaceAll('-', '') })

describe.each([
  { engine: 'PostgreSQL', connection: 'pg-sales', db: 'pg' as const, versionColumn: 'row_version' },
  { engine: 'SQL Server', connection: 'ms-sales', db: 'ms' as const, versionColumn: undefined },
])("checking and creating a page of a file's lines on $engine (0183)", ({ connection, db, versionColumn }) => {
  const formId = `${connection}-order-lines-sized`
  const report: Array<Record<string, number | string>> = []
  let customer: string

  beforeAll(async () => {
    const proposal = await post(measuring, '/v1/form-proposals', admin, {
      connection,
      root: { schema: 'sales', name: 'order' },
      formId,
      title: 'Order',
      lookups: [{ foreignKey: 'fk_order_customer', display: ['name'] }],
      ...(versionColumn === undefined ? {} : { versionColumn }),
    })
    expect(proposal.statusCode, proposal.body).toBe(200)
    const { form, bindings, snapshot, generation } = proposal.json<Proposal>()
    // Clerks create orders of their tenant, one at a time and from a file.
    const clerks = ['clerk']
    const policy: FormPolicy = {
      version: 1,
      operations: { read: clerks, create: clerks, update: [] },
      fields: Object.fromEntries(bindings.fields.map((binding) => [binding.field, { read: clerks, write: binding.writes.create ? clerks : [] }])),
      rowFilters: [{ column: 'tenant_id', attribute: 'tenant' }],
      lookups: { customer: [{ column: 'tenant_id', attribute: 'tenant' }] },
      bulk: { create: { roles: clerks } },
    }
    const published = await post(measuring, `/v1/forms/${formId}/versions`, admin, {
      expectedBase: null,
      bundle: { format: 2, connection, generation, base: form, presentation: EMPTY_PRESENTATION, form, bindings, policy, snapshot },
    })
    expect(published.statusCode, published.body).toBe(201)
    const opened = await measuring.inject({ method: 'GET', url: `/v1/forms/${formId}`, headers: { authorization: `Bearer ${clerk}` } })
    const source = opened.json().form.model.fields.find((field: { key: string }) => field.key === 'customer').optionsSource as string
    customer = (await post(measuring, `/v1/forms/${formId}/lookups/${source}/query`, clerk, { operation: 'create', search: '' })).json().rows[0].token as string
  })

  afterAll(() => {
    // The measurement, beside the run's results and in the log, which is
    // what a CI run keeps of it: what bulk-deadline.ts is to record.
    const engine = db === 'pg' ? 'postgres' : 'sqlserver'
    mkdirSync('test-results', { recursive: true })
    writeFileSync(join('test-results', `lines-sized-${engine}.json`), JSON.stringify(report, null, 2))
    console.log(`lines-sized ${engine}, ${new Date().toISOString()}: ${JSON.stringify(report)}`)
  })

  /** A page of `n` lines, each an order of the clerk's customer whose notes are its own. */
  function page(n: number): LinesBody {
    const run = randomUUID()
    return {
      headers: ['customer (key)', 'order_date', 'status', 'amount', 'notes'],
      lines: Array.from({ length: n }, (_, index) => ({
        line: index + 2,
        cells: [customer, EDGE_VALUES.orderDate, 'draft', '7.25', `${run} ${String(index)}`],
      })),
    }
  }

  /** Every line of a page checked plannable, the database numbering each key. */
  function allChecked(body: LinesChecked, sent: LinesBody): void {
    expect(body.lines).toEqual(sent.lines.map(({ line }) => ({ line, status: 200, record: null })))
  }

  /** Every line of a page created, in the order sent, each with the notes it was sent with. */
  function allCreated(body: LinesCreated, sent: LinesBody): void {
    expect(body.lines).toEqual(
      sent.lines.map(({ line, cells }) => ({
        line,
        sent: true,
        status: 201,
        body: expect.objectContaining({ answers: expect.objectContaining({ notes: cells[4] }) }),
      })),
    )
  }

  /** `n` lines, `RUNS` times, through `route`: each answer held by `held`, and the timings and the last answer's bytes reported. */
  async function timed(route: 'check-lines' | 'create-lines', n: number, held: (response: string, sent: LinesBody) => void): Promise<void> {
    const firstPage = page(n)
    const sending = performance.now()
    const first = await post(measuring, `/v1/forms/${formId}/records/${route}`, clerk, firstPage, writeId())
    const firstMs = performance.now() - sending
    expect(first.statusCode, first.body).toBe(200)
    held(first.body, firstPage)

    const times: number[] = []
    let bytes = 0
    for (let run = 0; run < RUNS; run += 1) {
      const sent = page(n)
      const start = performance.now()
      const response = await post(measuring, `/v1/forms/${formId}/records/${route}`, clerk, sent, writeId())
      times.push(performance.now() - start)
      expect(response.statusCode, response.body).toBe(200)
      held(response.body, sent)
      bytes = Buffer.byteLength(response.body, 'utf8')
    }
    const { p50, p95, p99, max } = percentiles(times)
    report.push({
      engine: db === 'pg' ? 'postgres' : 'sqlserver',
      operation: route === 'check-lines' ? 'check' : 'create',
      lines: n,
      first: Math.round(firstMs),
      runs: RUNS,
      p50: Math.round(p50),
      p95: Math.round(p95),
      p99: Math.round(p99),
      max: Math.round(max),
      bytes,
    })
  }

  // Every run checks every line it carries, and is timed: the first of
  // each size apart, since SQL Server compiles a batch it has not seen
  // before it runs it, and PostgreSQL's pool may open its connection then.
  test.each(LINES_SIZES)(
    'of %i lines checks each, and is timed',
    async (n) => timed('check-lines', n, (body, sent) => allChecked(JSON.parse(body) as LinesChecked, sent)),
    600_000,
  )

  // Every run creates every line it carries, each its own insert, and is
  // timed as the checks are; the answer each line's record as stored,
  // whose bytes are what write-once.ts keeps of a page created.
  test.each(LINES_SIZES)(
    'of %i lines creates each, and is timed',
    async (n) => timed('create-lines', n, (body, sent) => allCreated(JSON.parse(body) as LinesCreated, sent)),
    600_000,
  )

  // The default deadline admits a page: a server that reads no setting
  // creates every one of LIST_PAGE_SIZE lines, none answered not sent. A
  // runner on which it does not is one the default is to be measured on
  // again.
  test('of a page, is created whole within the default deadline', async () => {
    const sent = page(LIST_PAGE_SIZE)
    const start = performance.now()
    const response = await post(defaulted, `/v1/forms/${formId}/records/create-lines`, clerk, sent, writeId())
    expect(response.statusCode, response.body).toBe(200)
    allCreated(response.json<LinesCreated>(), sent)
    expect(performance.now() - start).toBeLessThan(DEFAULT_BULK_DEADLINE_MS)
  })
})
