import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSnapshot, describedOf, EMPTY_PRESENTATION, generateForm } from '@formancy/data-core'
import type {
  ActionAdapter,
  ColumnMeta,
  DatabaseAdapter,
  DescribedTable,
  FormPolicy,
  LookupAdapter,
  NormalizedType,
  ObjectRef,
  RecordAdapter,
  UpdateRequest,
} from '@formancy/data-core'
import type { IdentityVerifier } from '@formancy/data-identity'
import type { FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { createDataServer } from '../app.js'
import type { BundleV2, PublishedBundle } from '../bundle.js'
import { validateBundle } from '../bundle.js'
import { createFileConfigurationStore } from '../config-store.js'
import type { ConnectionRegistry } from '../connections.js'
import { storable } from '../publishing.js'

/*
 * A stored form that grants update to a role that may not read (0257).
 * Publishing still refuses that grant; once stored, the form is served,
 * and only a person who may not read is refused the update.
 */
const INT32: NormalizedType = { kind: 'integer', min: '-2147483648', max: '2147483647' }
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
const ref = (name: string) => ({ schema: 'sales', name })

const SNAPSHOT = createSnapshot({
  kind: 'sqlserver',
  serverVersion: '16.0',
  account: { user: 'dbo', login: 'sa' },
  scope: { schemas: ['sales'] },
  gaps: [],
  objects: [
    {
      ref: ref('customer'),
      kind: 'table',
      comment: null,
      columns: [
        col('tenant_id', 1, INT32),
        col('customer_no', 2, INT32),
        col('name', 3, { kind: 'text', maxLength: 200, lengthUnit: 'utf16-code-units', fixedLength: false }),
        col('row_version', 4, { kind: 'rowversion' }, { generated: 'rowversion' }),
      ],
      primaryKey: { name: 'pk_customer', columns: ['tenant_id', 'customer_no'] },
      uniqueKeys: [],
      foreignKeys: [],
      checks: [],
      rowSecurity: 'none',
    },
  ],
})

const SPLIT: FormPolicy = {
  version: 1,
  operations: { read: ['clerk'], create: ['clerk'], update: ['editor'] },
  fields: {
    tenant_id: { read: ['clerk'], write: [] },
    customer_no: { read: ['clerk'], write: ['clerk'] },
    name: { read: ['clerk', 'editor'], write: ['editor'] },
  },
  rowFilters: [{ column: 'tenant_id', attribute: 'tenant' }],
  lookups: {},
}

const verifyIdentity: IdentityVerifier = async (token) =>
  token === 'clerk'
    ? { ok: true, identity: { actor: { id: 'c', roles: ['clerk'] }, attributes: { tenant: '1' } } }
    : token === 'editor'
      ? { ok: true, identity: { actor: { id: 'e', roles: ['editor'] }, attributes: { tenant: '1' } } }
      : token === 'both'
        ? { ok: true, identity: { actor: { id: 'b', roles: ['clerk', 'editor'] }, attributes: { tenant: '1' } } }
        : { ok: false, reason: 'bad' }

const RECORD = 'k1:1,7'
const VERSION = '00000000000007d1'
const DEFINITION = 'the definition the fake catalog described'
const UPDATE = { record: RECORD, version: VERSION, answers: { name: 'Neuer Name' } }
const REQUEST = {
  connection: 'erp',
  root: ref('customer'),
  formId: 'customer',
  title: 'Customer',
  lookups: [],
  pinned: ['tenant_id'],
}

const describedAs = (table: ObjectRef): DescribedTable => ({ ...(describedOf(SNAPSHOT, table) as Omit<DescribedTable, 'definition'>), definition: DEFINITION })

let updates: UpdateRequest[]
let reads: number
let logs: string[]
let root: string
let app: FastifyInstance

function registry(): ConnectionRegistry {
  const records: RecordAdapter = {
    describe: async (table) => ({ ok: true, described: describedAs(table) }),
    read: async (request) => {
      reads += 1
      return {
        ok: true,
        described: describedAs(request.target.table),
        record: { values: { tenant_id: '1', customer_no: '7', name: 'Muster AG' }, version: VERSION },
      }
    },
    list: async () => ({ ok: true, described: describedAs(ref('customer')), rows: [], after: null }),
    count: async () => ({ ok: true, described: describedAs(ref('customer')), count: 0 }),
    insert: async () => {
      throw new Error('this form is not created in these tests')
    },
    update: async (request) => {
      updates.push(request)
      return { ok: true, values: { tenant_id: '1', customer_no: '7', name: 'Neuer Name' }, version: VERSION }
    },
    supersede: async () => {
      throw new Error('this form never changes from a date')
    },
    save: async () => {
      throw new Error('this form never saves rows with a record')
    },
    delete: async () => {
      throw new Error('this form never deletes')
    },
  }
  const lookups: LookupAdapter = {
    search: async () => ({ rows: [], hasMore: false, omitted: 0 }),
    resolve: async () => [],
    rejects: async () => [],
    byLabel: async () => [],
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

function written(): BundleV2 {
  const { form, bindings } = generateForm(SNAPSHOT, REQUEST)
  return { format: 2, connection: 'erp', generation: REQUEST, base: form, presentation: EMPTY_PRESENTATION, form, bindings, policy: SPLIT, snapshot: SNAPSHOT }
}

beforeEach(async () => {
  updates = []
  reads = 0
  logs = []
  root = await mkdtemp(join(tmpdir(), 'formancy-data-update-without-read-'))
  const store = createFileConfigurationStore(root)
  const { form, bindings } = generateForm(SNAPSHOT, REQUEST)
  const bundle: PublishedBundle = { format: 1, connection: 'erp', form, bindings, policy: SPLIT, snapshot: SNAPSHOT }
  await store.publish('customer', null, bundle)
  app = await createDataServer({
    verifyIdentity,
    logger: { stream: { write: (line) => logs.push(line) } },
    runtime: { registry: registry(), store },
  })
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

const as = (token: string) => ({ authorization: `Bearer ${token}` })

describe('a stored form that grants update without read', () => {
  // Publish still refuses the grant per role (0255); a stored version is
  // served (0257). Watched failing with validateBundle refusing the stored
  // form, GET answering 500, and the form left out of the menu.
  test('is refused at publish, and once stored is served without update to a person who may not read', async () => {
    const document = written()
    expect(validateBundle(document).ok).toBe(true)
    const published = storable(document, 'customer', () => true)
    expect(published.ok).toBe(false)
    if (!published.ok) expect(published.refusal.extra).toMatchObject({ problems: [expect.stringMatching(/operations\.update grants editor/)] })

    const offered = await app.inject({ method: 'GET', url: '/v1/forms/customer', headers: as('clerk') })
    expect(offered.statusCode, offered.body).toBe(200)
    expect(offered.json().operations).toEqual(['read', 'create'])
    const menu = await app.inject({ method: 'GET', url: '/v1/forms', headers: as('clerk') })
    expect(menu.json().forms).toEqual([expect.objectContaining({ id: 'customer', operations: ['read', 'create'] })])
    const read = await app.inject({ method: 'POST', url: '/v1/forms/customer/records/read', headers: as('clerk'), payload: { record: RECORD } })
    expect(read.statusCode, read.body).toBe(200)
    expect(reads).toBe(1)

    expect((await app.inject({ method: 'GET', url: '/v1/forms/customer', headers: as('editor') })).statusCode).toBe(403)
    const refused = await app.inject({ method: 'POST', url: '/v1/forms/customer/records/update', headers: as('editor'), payload: UPDATE })
    expect(refused.statusCode).toBe(403)
    expect(refused.json().code).toBe('operation-denied')
    expect(updates).toEqual([])

    const both = await app.inject({ method: 'GET', url: '/v1/forms/customer', headers: as('both') })
    expect(both.statusCode, both.body).toBe(200)
    expect(both.json().operations).toEqual(['read', 'create', 'update'])
    const saved = await app.inject({ method: 'POST', url: '/v1/forms/customer/records/update', headers: as('both'), payload: UPDATE })
    expect(saved.statusCode, saved.body).toBe(200)
    expect(updates).toHaveLength(1)
    expect(logs.some((line) => line.includes('grants update') && line.includes('customer'))).toBe(true)
  })
})
