import { createSecretKey } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EMPTY_PRESENTATION, encodeKeyToken } from '@formancy/data-core'
import type { FormBindings, FormPolicy, GenerationRequest, MetadataSnapshot } from '@formancy/data-core'
import { NARROWED_TOWN, POSTGRES_IMAGE, SQLSERVER_IMAGE, startPostgresFixture, startSqlServerFixture } from '@formancy/data-fixtures'
import type { PostgresFixture, SqlServerFixture } from '@formancy/data-fixtures'
import { createIdentityVerifier } from '@formancy/data-identity'
import { connectPostgres } from '@formancy/data-postgres'
import { connectSqlServer } from '@formancy/data-sqlserver'
import type { FormSchema } from '@formancy/spec'
import type { FastifyInstance } from 'fastify'
import { SignJWT } from 'jose'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createDataServer } from './app.js'
import { createFileConfigurationStore } from './config-store.js'
import type { ConnectionConfig, ConnectionRegistry } from './connections.js'
import { createConnectionRegistry } from './connections.js'
import { DRIVER_FACTORIES } from './drivers.js'

/*
 * A lookup narrowed by a field of its record (0191), end to end on both
 * engines: HTTP into the real server, through the real drivers, into the
 * parity schema's visits, regions and towns on real databases. A visit's
 * town is offered among its region's towns, from the region answer a
 * search carries; a save checks the town against the region the visit
 * will hold, never one a search was told; and a visit whose stored pair
 * already disagrees keeps it through an update of something else. The
 * route's and the planner's own decisions -- which answer is read, what
 * an empty one offers, when a kept town is checked again -- are
 * runtime-narrowed.test.ts's, over fake ports. The form is published and
 * served in spec 7, its town told the region (0193): what a version must
 * say is bundle-narrowed.test.ts's. No case here has been watched
 * failing: this suite needs Docker, and first ran in CI.
 *
 * Not declared with `covers()`: this suite runs on the default images
 * alone, and a case the report holds must pass on every image of the
 * matrix. What a narrowed lookup offers is held on every image by the
 * adapters' lookups-narrowed.integration.test.ts (NARROW_PARITY).
 *
 * Its own containers, so the rows it writes are no other suite's business.
 */
const SECRET = 'a-narrowed-lookup-host-secret-32-bytes'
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

/** A database's owner, around the server: what a case finds written after it. */
interface Owner {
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

beforeAll(async () => {
  ;[pg, ms] = await Promise.all([startPostgresFixture(POSTGRES_IMAGE), startSqlServerFixture(SQLSERVER_IMAGE)])
  const pgUrl = new URL(pg.admin)
  const connections: ConnectionConfig[] = [
    {
      id: 'pg-parity',
      kind: 'postgres',
      host: pgUrl.hostname,
      port: Number(pgUrl.port),
      database: pgUrl.pathname.slice(1),
      user: decodeURIComponent(pgUrl.username),
      password: 'env:PG_PASSWORD',
      schemas: ['parity'],
      // The fixture's containers speak no TLS. A real allowlist leaves it on.
      tls: { enabled: false },
    },
    {
      id: 'ms-parity',
      kind: 'sqlserver',
      host: String(ms.admin.server),
      port: Number(ms.admin.port),
      database: String(ms.admin.database),
      user: String(ms.admin.user),
      password: 'env:MS_PASSWORD',
      schemas: ['parity'],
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
      count: async (statement) => (await pgOwner.unsafe<Array<{ n: number }>>(statement.replace('count(*)', 'count(*)::int')))[0]?.n ?? -1,
    },
    ms: {
      count: async (statement) => (await msOwner.request().query<{ n: number }>(statement)).recordset[0]?.n ?? -1,
    },
  }
  closeOwners = async () => {
    await pgOwner.end({ timeout: 5 })
    await msOwner.close()
  }

  root = await mkdtemp(join(tmpdir(), 'formancy-data-e2e-narrowed-'))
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
    runtime: { registry, store, audit: { sink: () => {} } },
  })
  admin = await token('admin-1', { roles: ['data-admin'] })
  clerk = await token('clerk-1', { roles: ['clerk'], tid: 1 })
})

afterAll(async () => {
  await app?.close()
  await registry?.close()
  await closeOwners?.()
  await Promise.all([pg?.stop(), ms?.stop()])
  if (root !== undefined) await rm(root, { recursive: true, force: true })
})

const call = (method: 'GET' | 'POST', url: string, bearer: string, payload?: unknown) =>
  app.inject({
    method,
    url,
    headers: { authorization: `Bearer ${bearer}` },
    ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }),
  })

interface Proposal {
  form: FormSchema
  bindings: FormBindings
  snapshot: MetadataSnapshot
  generation: GenerationRequest
}

/** A key's token, as a lookup and a record spell it. */
function tokenOf(...values: string[]): string {
  const encoded = encodeKeyToken(values)
  if (!encoded.ok) throw new Error(encoded.message)
  return encoded.token
}
const NORTH = tokenOf('N')
const SOUTH = tokenOf('S')
const NORTHPORT = tokenOf('1')
const SOUTHBY = tokenOf('3')

const RW = { read: ['clerk'], write: ['clerk'] }
const TENANT = [{ column: 'tenant_id', attribute: 'tenant' }]
/** Clerks read, create and update their tenant's visits, pick any region and their tenant's towns, and create visits from a file's lines. */
const POLICY: FormPolicy = {
  version: 1,
  operations: { read: ['clerk'], create: ['clerk'], update: ['clerk'] },
  fields: { id: { read: ['clerk'], write: [] }, tenant_id: { read: ['clerk'], write: [] }, region: RW, town: RW, note: RW },
  rowFilters: TENANT,
  lookups: { region: [], town: TENANT },
  bulk: { create: { roles: ['clerk'] } },
}

/** What a town of another region is answered: the one sentence a town of another tenant gets, on its field. */
const NOT_AN_OPTION = {
  code: 'invalid-values',
  message: 'A selection is not one of the options.',
  fieldErrors: [{ field: 'town', code: 'not-an-option', message: 'This is not one of the options this form offers.' }],
}

describe.each([
  { engine: 'PostgreSQL', connection: 'pg-parity', db: 'pg' as const },
  { engine: 'SQL Server', connection: 'ms-parity', db: 'ms' as const },
])('a visit whose town is narrowed by its region on $engine', ({ connection, db }) => {
  const formId = `${connection}-visit`
  let source: string

  beforeAll(async () => {
    const request = {
      root: { schema: 'parity', name: 'visit' },
      lookups: [{ foreignKey: 'fk_visit_region', display: ['name'] }, NARROWED_TOWN],
      pinned: ['tenant_id'],
      versionColumn: 'version',
    }
    const proposal = await call('POST', '/v1/form-proposals', admin, { connection, formId, title: formId, ...request })
    expect(proposal.statusCode, proposal.body).toBe(200)
    const { form, bindings, snapshot, generation } = proposal.json<Proposal>()
    const answer = await call('POST', `/v1/forms/${formId}/versions`, admin, {
      expectedBase: null,
      bundle: { format: 2, connection, generation, base: form, presentation: EMPTY_PRESENTATION, form, bindings, policy: POLICY, snapshot },
    })
    expect(answer.statusCode, answer.body).toBe(201)
    const town = bindings.fields.find((binding) => binding.field === 'town')
    if (town?.kind !== 'lookup') throw new Error('the visit form has no town lookup')
    source = encodeURIComponent(town.source)
  })

  const query = (answers?: Record<string, unknown>) =>
    call('POST', `/v1/forms/${formId}/lookups/${source}/query`, clerk, { operation: 'create', search: '', ...(answers === undefined ? {} : { answers }) })
  const read = async (id: string) => (await call('POST', `/v1/forms/${formId}/records/read`, clerk, { record: tokenOf(id) })).json()

  // Published as the generator writes it and served as published (0193):
  // spec 7, the town's select told the region, so both renderers send the
  // town's list the region the form holds, which the searches below stand
  // in for. A form served in spec 5, or without the reads, would leave a
  // host page's town offering nothing.
  test('is published and served in spec 7, its town told the region', async () => {
    const opened = await call('GET', `/v1/forms/${formId}`, clerk)
    expect(opened.statusCode, opened.body).toBe(200)
    const { form } = opened.json<{ form: FormSchema }>()
    expect([form.specVersion, form.model.fields.find((field) => field.key === 'town')?.optionsReads]).toEqual(['7', ['region']])
  })

  // The region the form holds narrows the towns offered, within tenant 1's:
  // the north's two and not tenant 2's Norvik; the south's one. Asked with
  // no region, nothing, rather than every town.
  test('a search offers the tenant’s towns of the region the form holds, and nothing while it holds none', async () => {
    expect((await query({ region: NORTH })).json().rows.map((row: { label: string }) => row.label)).toEqual(['Northfield', 'Northport'])
    expect((await query({ region: SOUTH })).json().rows.map((row: { label: string }) => row.label)).toEqual(['Southby'])
    const none = await query()
    expect([none.statusCode, none.json()]).toEqual([200, { rows: [], hasMore: false, omitted: 0 }])
  })

  // A create in the south with a town of the north: the town is checked
  // against the region the visit will hold, and refused, nothing written.
  test('a create with a town of another region is refused, and nothing is written', async () => {
    const before = await owners[db].count('select count(*) as n from parity.visit')
    const refused = await call('POST', `/v1/forms/${formId}/records/create`, clerk, { answers: { region: SOUTH, town: NORTHPORT, note: 'mismatched' } })
    expect([refused.statusCode, refused.json()]).toEqual([422, NOT_AN_OPTION])
    expect(await owners[db].count('select count(*) as n from parity.visit')).toBe(before)
    const created = await call('POST', `/v1/forms/${formId}/records/create`, clerk, { answers: { region: SOUTH, town: SOUTHBY, note: 'matched' } })
    expect(created.statusCode, created.body).toBe(201)
  })

  // A file's line of the north names Southby by its label: the label is
  // found among the tenant's towns, then the line's town is checked under
  // the north and refused, nothing written for it, while the same label on
  // a line of the south is created.
  test("a file's line naming a town of another region by its label is refused, and nothing is written for it", async () => {
    const before = await owners[db].count('select count(*) as n from parity.visit')
    const lines = await call('POST', `/v1/forms/${formId}/records/create-lines`, clerk, {
      headers: ['region (key)', 'town', 'note'],
      lines: [
        { line: 2, cells: [NORTH, 'Southby', 'filed north'] },
        { line: 3, cells: [SOUTH, 'Southby', 'filed south'] },
      ],
    })
    expect(lines.statusCode, lines.body).toBe(200)
    expect(lines.json().lines.map((line: { status: number }) => line.status)).toEqual([422, 201])
    expect(await owners[db].count("select count(*) as n from parity.visit where note = 'filed north'")).toBe(0)
    expect(await owners[db].count('select count(*) as n from parity.visit')).toBe(before + 1)
  })

  // Visit 1 holds the north and Northport. Moving it to the south while
  // leaving its town rechecks Northport under the south, and refuses it:
  // an update cannot leave a town of another region behind.
  test('an update that changes the region and leaves the town is refused', async () => {
    const visit = await read('1')
    const moved = await call('POST', `/v1/forms/${formId}/records/update`, clerk, {
      record: tokenOf('1'),
      version: visit.version,
      answers: { ...visit.answers, region: SOUTH },
    })
    expect([moved.statusCode, moved.json()]).toEqual([422, NOT_AN_OPTION])
  })

  // Visit 2 holds the north and Southby, a pair written before its town
  // was narrowed. An update of its note sends both back unchanged: neither
  // is checked under the region, and the visit keeps its pair.
  test('an update of something else keeps a pair that already disagrees', async () => {
    const visit = await read('2')
    const saved = await call('POST', `/v1/forms/${formId}/records/update`, clerk, {
      record: tokenOf('2'),
      version: visit.version,
      answers: { ...visit.answers, note: 'kept' },
    })
    expect(saved.statusCode, saved.body).toBe(200)
    expect((await read('2')).answers).toMatchObject({ region: NORTH, town: SOUTHBY, note: 'kept' })
  })
})
