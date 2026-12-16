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
  GenerationRequest,
  LabelMatch,
  LookupAdapter,
  NormalizedType,
  ObjectMeta,
  ObjectRef,
  RecordAdapter,
  RowFilters,
} from '@formancy/data-core'
import type { IdentityVerifier } from '@formancy/data-identity'
import type { FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { createDataServer } from '../app.js'
import type { BundleV2 } from '../bundle.js'
import { createFileConfigurationStore } from '../config-store.js'
import type { ConfigurationStore } from '../config-store.js'
import type { ConnectionRegistry } from '../connections.js'

/*
 * What a lookup that offers only the rows its condition admits (0189) is
 * asked under on each path of the runtime plane, over fake ports that keep
 * the filters each call was handed. What a database does with a condition
 * is each adapter's lookups-picks suite, against real servers (0003); what
 * is under test here is which filters reach the port: the condition
 * appended to the tenant's wherever a person picks -- a search for a
 * create or an update, a create's check, a changed selection's, a change
 * of chosen records' and a file's labels -- and nowhere a value already
 * chosen is shown or kept: a resolve, a read's search, and an update that
 * sends back the value it read.
 */
const INT32: NormalizedType = { kind: 'integer', min: '-2147483648', max: '2147483647' }
const TEXT: NormalizedType = { kind: 'text', maxLength: 100, lengthUnit: 'utf16-code-units', fixedLength: false }
const BOOLEAN: NormalizedType = { kind: 'boolean' }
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

/** A ticket of a tenant, with a title, the person it is assigned to and a rowversion; an assignee, who is active or not and may have left. */
const SNAPSHOT = createSnapshot({
  kind: 'sqlserver',
  serverVersion: '16.0',
  account: { user: 'dbo', login: 'sa' },
  scope: { schemas: ['sales'] },
  gaps: [],
  objects: [
    table(
      'ticket',
      [
        col('id', 1, INT32, { generated: 'identity-always' }),
        col('tenant_id', 2, INT32),
        col('title', 3, TEXT, { nullable: true }),
        col('assignee_id', 4, INT32, { nullable: true }),
        col('row_version', 5, { kind: 'rowversion' }, { generated: 'rowversion' }),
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
    ),
    table('assignee', [
      col('id', 1, INT32),
      col('tenant_id', 2, INT32),
      col('name', 3, TEXT),
      col('active', 4, BOOLEAN),
      col('left_on', 5, { kind: 'date' }, { nullable: true }),
    ]),
  ],
})

/** The ticket form, whose assignee lookup offers only the active assignees who have not left. */
const REQUEST: GenerationRequest = {
  connection: 'erp',
  root: ref('ticket'),
  formId: 'ticket',
  title: 'Ticket',
  lookups: [
    {
      foreignKey: 'fk_ticket_assignee',
      display: ['name'],
      onlyWhere: [
        { column: 'active', value: 'true' },
        { column: 'left_on', empty: true },
      ],
    },
  ],
  pinned: [],
}
const READS = { read: ['clerk'], write: [] }
const WRITES = { read: ['clerk'], write: ['clerk'] }
const TENANT = [{ column: 'tenant_id', attribute: 'tenant' }]
/** Clerks read, create and update tickets of their tenant, change chosen ones' assignee and title together, and create them from a file. */
const POLICY: FormPolicy = {
  version: 1,
  operations: { read: ['clerk'], create: ['clerk'], update: ['clerk'] },
  fields: { id: READS, tenant_id: READS, title: WRITES, assignee: WRITES },
  rowFilters: TENANT,
  lookups: { assignee: TENANT },
  bulk: { update: { roles: ['clerk'], fields: ['title', 'assignee'] }, create: { roles: ['clerk'] } },
}

const verifyIdentity: IdentityVerifier = async (token) =>
  token === 'clerk' ? { ok: true, identity: { actor: { id: 'clerk', roles: ['clerk'] }, attributes: { tenant: '1' } } } : { ok: false, reason: 'bad' }

/** The tenant's filter alone: what a value already chosen is shown and kept under. */
const TENANT_ONLY: RowFilters = { kind: 'restricted', equal: [{ column: 'tenant_id', type: INT32, value: '1' }] }
/** The tenant's filter and the lookup's condition: what a person picks under. */
const PICKING: RowFilters = {
  kind: 'restricted',
  equal: [
    { column: 'tenant_id', type: INT32, value: '1' },
    { column: 'active', type: BOOLEAN, value: 'true' },
    { column: 'left_on', empty: true },
  ],
}

const VERSION = '00000000000007d1'
const NEXT = '00000000000007d2'
const described: DescribedTable = { ...(describedOf(SNAPSHOT, ref('ticket')) as Omit<DescribedTable, 'definition'>), definition: 'd' }

/** Each call of the fake lookup port, in order: what it was, and the filters it was handed. */
let asked: Array<{ call: string; filters: RowFilters }>
/** The assignee's key each ticket holds, by the ticket's; a ticket not named holds Ruth's, 9, who has left. */
let held: Map<string, string | null>
/** The tokens the fake lookup rejects whatever it is asked under: another tenant's assignees. Ruth, `k1:9`, it rejects under the condition alone, since she has left. */
let rejected: Set<string>
/** The updates and inserts sent, by the ticket's key or title. */
let sent: string[]
let root: string
let store: ConfigurationStore
let app: FastifyInstance

function registry(): ConnectionRegistry {
  const valuesOf = (id: string) => ({ id, tenant_id: '1', title: 't', assignee_id: held.has(id) ? (held.get(id) ?? null) : '9' })
  const records = {
    describe: async () => ({ ok: true, described }),
    read: async (request) => {
      const id = String(request.key[0]?.value ?? '')
      return { ok: true, described, record: { values: valuesOf(id), version: VERSION } }
    },
    insert: async (request) => {
      const values = new Map(request.values.map((value) => [value.name, value.value]))
      sent.push(`insert ${String(values.get('title'))}`)
      return {
        ok: true,
        values: { id: '1', tenant_id: '1', title: values.get('title') ?? null, assignee_id: values.get('assignee_id') ?? null },
        version: VERSION,
      }
    },
    update: async (request) => {
      const id = String(request.key[0]?.value ?? '')
      sent.push(`update ${id}`)
      return { ok: true, values: valuesOf(id), version: NEXT }
    },
  } as Partial<RecordAdapter> as RecordAdapter
  const lookups: LookupAdapter = {
    search: async (_config, _query, filters) => {
      asked.push({ call: 'search', filters })
      return { rows: [], hasMore: false, omitted: 0 }
    },
    resolve: async (_config, tokens, filters) => {
      asked.push({ call: `resolve ${tokens.join(' ')}`, filters })
      return tokens.map((token) => ({ token, label: token }))
    },
    rejects: async (_config, tokens, filters) => {
      asked.push({ call: `rejects ${tokens.join(' ')}`, filters })
      const conditioned = filters.kind === 'restricted' && filters.equal.length > 1
      return tokens.filter((token) => rejected.has(token) || (token === 'k1:9' && conditioned))
    },
    byLabel: async (_config, labels, filters) => {
      asked.push({ call: `byLabel ${labels.join(' | ')}`, filters })
      return labels.map((label): LabelMatch => (label === 'Ann' ? { label, found: 'one', token: 'k1:5' } : { label, found: 'none' }))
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

let source: string

beforeEach(async () => {
  asked = []
  held = new Map()
  rejected = new Set()
  sent = []
  root = await mkdtemp(join(tmpdir(), 'formancy-data-runtime-picks-'))
  store = createFileConfigurationStore(root)
  const { form, bindings } = generateForm(SNAPSHOT, REQUEST)
  const lookup = bindings.fields.find((binding) => binding.kind === 'lookup')
  if (lookup?.kind !== 'lookup') throw new Error('the ticket form has no lookup')
  source = encodeURIComponent(lookup.source)
  const bundle: BundleV2 = {
    format: 2,
    connection: 'erp',
    generation: REQUEST,
    base: form,
    presentation: EMPTY_PRESENTATION,
    form,
    bindings,
    policy: POLICY,
    snapshot: SNAPSHOT,
  }
  await store.publish('ticket', null, bundle)
  app = await createDataServer({ verifyIdentity, runtime: { registry: registry(), store, audit: { sink: () => {} } } })
})

afterEach(async () => {
  await app.close()
  await rm(root, { recursive: true, force: true })
})

const post = (path: string, payload: Record<string, unknown>) =>
  app.inject({ method: 'POST', url: `/v1/forms/ticket/${path}`, headers: { authorization: 'Bearer clerk' }, payload })
/** What a selection not among the options is answered, the same for one outside the condition as for another tenant's or an invented one. */
const NOT_AN_OPTION = {
  code: 'invalid-values',
  message: 'A selection is not one of the options.',
  fieldErrors: [{ field: 'assignee', code: 'not-an-option', message: 'This is not one of the options this form offers.' }],
}

describe('a lookup that offers only the rows its condition admits (0189)', () => {
  // A search made to pick, for a create or an update, offers only what the
  // condition admits; a read's search picks nothing, and a resolve names
  // the value a record holds, whatever it is, so neither is narrowed and
  // an assignee who has left keeps their name on every ticket they hold.
  // Watched failing before the query route appended the condition: the
  // create's search was asked under the tenant's filter alone; and with
  // every lookup of the route narrowed: each resolve, and the read's
  // search, were asked under the condition.
  test('narrows a search to pick, and never a read’s search or a resolve', async () => {
    for (const operation of ['create', 'update', 'read']) {
      expect((await post(`lookups/${source}/query`, { operation, search: '' })).statusCode).toBe(200)
      expect((await post(`lookups/${source}/resolve`, { operation, tokens: ['k1:9'] })).statusCode).toBe(200)
    }
    expect(asked).toEqual([
      { call: 'search', filters: PICKING },
      { call: 'resolve k1:9', filters: TENANT_ONLY },
      { call: 'search', filters: PICKING },
      { call: 'resolve k1:9', filters: TENANT_ONLY },
      { call: 'search', filters: TENANT_ONLY },
      { call: 'resolve k1:9', filters: TENANT_ONLY },
    ])
  })

  // A create picks every selection it makes: checked under the condition,
  // and one outside it refused in the words another tenant's gets, so a
  // probe tells them apart by nothing. The planner's own suite watched its
  // check fail under the tenant's filter alone (records/selections.test.ts);
  // here the route is held to the filters and the words.
  test('checks a create’s selection under the condition, and refuses one outside it as any other', async () => {
    rejected = new Set(['k1:8'])
    const outside = await post('records/create', { answers: { title: 'new', assignee: 'k1:9' } })
    expect([outside.statusCode, outside.json()]).toEqual([422, NOT_AN_OPTION])
    const foreign = await post('records/create', { answers: { title: 'new', assignee: 'k1:8' } })
    expect([foreign.statusCode, foreign.json()]).toEqual([422, NOT_AN_OPTION])
    expect(asked).toEqual([
      { call: 'rejects k1:9', filters: PICKING },
      { call: 'rejects k1:8', filters: PICKING },
    ])
    expect(sent).toEqual([])
  })

  // An update that sends back the assignee the ticket holds -- Ruth, who
  // has left -- keeps it: checked under the tenant's filter alone, as
  // before 0189, and saved with the title the person changed. One that
  // changes the assignee picks, under the condition. Watched failing with
  // every selection of an update taken as a pick: the unrelated save was
  // checked under the condition and refused.
  test('keeps a value already chosen outside the condition, and holds a changed one to it', async () => {
    const kept = await post('records/update', { record: 'k1:1', version: VERSION, answers: { title: 'renamed', assignee: 'k1:9' } })
    expect(kept.statusCode, kept.body).toBe(200)
    const changed = await post('records/update', { record: 'k1:2', version: VERSION, answers: { assignee: 'k1:5' } })
    expect(changed.statusCode, changed.body).toBe(200)
    held.set('3', '5')
    const moved = await post('records/update', { record: 'k1:3', version: VERSION, answers: { assignee: 'k1:9' } })
    expect([moved.statusCode, moved.json()]).toEqual([422, NOT_AN_OPTION])
    expect(asked).toEqual([
      { call: 'rejects k1:9', filters: TENANT_ONLY },
      { call: 'rejects k1:5', filters: PICKING },
      { call: 'rejects k1:9', filters: PICKING },
    ])
    expect(sent).toEqual(['update 1', 'update 2'])
  })

  // A change of chosen records picks for all of them: its selection is
  // checked once, under the condition, and vouched for every record --
  // never asked again for one that already holds it under the tenant's
  // filter alone. Watched failing with each record's update planned
  // without `allPicked`: ticket 1, which already holds Ann, was checked
  // again under the tenant's filter alone.
  test('checks a change of chosen records’ selection once, under the condition', async () => {
    held.set('1', '5')
    const response = await post('records/update-chosen', {
      records: [
        { record: 'k1:1', version: VERSION },
        { record: 'k1:2', version: VERSION },
      ],
      answers: { assignee: 'k1:5' },
    })
    expect(response.statusCode, response.body).toBe(200)
    expect(asked).toEqual([{ call: 'rejects k1:5', filters: PICKING }])
    expect(sent).toEqual(['update 1', 'update 2'])
  })

  // A file's label names only an assignee the condition admits, as a
  // search to pick would offer, and the token it finds is vouched for its
  // line's create, which asks under the same filters. Watched failing
  // before the labels were asked under the condition: they were asked
  // under the tenant's filter alone.
  test('looks a file’s labels up under the condition', async () => {
    const response = await post('records/create-lines', {
      headers: ['title', 'assignee'],
      lines: [{ line: 2, cells: ['t1', 'Ann'] }],
    })
    expect(response.statusCode, response.body).toBe(200)
    expect(asked).toEqual([{ call: 'byLabel Ann', filters: PICKING }])
    expect(sent).toEqual(['insert t1'])
  })
})
