import { mkdtemp, rm } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { COUNT_BOUND, createSnapshot, describedOf, generateForm } from '@formancy/data-core'
import type {
  ActionAdapter,
  ColumnMeta,
  CountOutcome,
  DatabaseAdapter,
  Described,
  DescribedTable,
  FormPolicy,
  ListRequest,
  LookupAdapter,
  NormalizedType,
  RecordAdapter,
  StatementSignal,
} from '@formancy/data-core'
import type { IdentityVerifier } from '@formancy/data-identity'
import type { FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { createDataServer } from '../app.js'
import type { RuntimeAuditEvent } from '../audit.js'
import type { PublishedBundle } from '../bundle.js'
import { createFileConfigurationStore } from '../config-store.js'
import type { ConnectionRegistry } from '../connections.js'
import { english } from '@formancy/data-fixtures'

/*
 * `POST /v1/forms/:id/records/count` over fake ports (0236). What a count
 * reads and how it stops there is the adapter suites' business, against
 * real servers (0003); what is under test here is what the route decides
 * before and after: that a person is told a number exactly where a list
 * would show them the rows, how a count, a refusal and a deadline are
 * answered, and what the trail says.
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
const NOTE = { schema: 'sales', name: 'note' }
const SNAPSHOT = createSnapshot({
  kind: 'sqlserver',
  serverVersion: '16.0',
  account: { user: 'dbo', login: 'sa' },
  scope: { schemas: ['sales'] },
  gaps: [],
  objects: [
    {
      ref: NOTE,
      kind: 'table',
      comment: null,
      columns: [
        col('id', 1, INT32),
        col('tenant_id', 2, INT32),
        col('body', 3, { kind: 'text', maxLength: 200, lengthUnit: 'utf16-code-units', fixedLength: false }),
        col('row_version', 4, { kind: 'rowversion' }, { generated: 'rowversion' }),
      ],
      primaryKey: { name: 'pk_note', columns: ['id'] },
      uniqueKeys: [],
      foreignKeys: [],
      checks: [],
      rowSecurity: 'none',
    },
  ],
})

const RW = { read: ['clerk'], write: ['clerk'] }
const POLICY: FormPolicy = {
  version: 1,
  operations: { read: ['clerk'], create: ['clerk'], update: ['clerk'] },
  fields: { id: RW, body: RW },
  rowFilters: [{ column: 'tenant_id', attribute: 'tenant' }],
  lookups: {},
}
/** The same form with its key kept from the clerk, so that no list of it is theirs. */
const HIDDEN_KEY: FormPolicy = { ...POLICY, fields: { ...POLICY.fields, id: { read: [], write: ['clerk'] } } }

const verifyIdentity: IdentityVerifier = async (token) =>
  token === 'clerk' || token === 'stranger'
    ? { ok: true, identity: { actor: { id: token, roles: [token] }, attributes: { tenant: '1' } } }
    : { ok: false, reason: 'bad' }

const PUBLISHED: DescribedTable = { ...(describedOf(SNAPSHOT, NOTE) as DescribedTable), definition: 'as published' }
/** The table's key gone: a list of it has no order a page can rely on, and is refused. */
const KEY_GONE: DescribedTable = { ...PUBLISHED, primaryKey: null }
/** Planted in a search and a filter, where no audit event or log line may look. */
const TYPED = 'typed-marker-7c41'

let counts: Array<{ request: ListRequest; atMost: number }>
let signals: StatementSignal[]
/** What the fake count answers; `waiting` is one that waits for its signal and rejects with exactly the reason, as an adapter whose statement was stopped does. */
let outcome: CountOutcome | 'waiting'
let catalog: Described
let events: RuntimeAuditEvent[]
let lines: string[]
let root: string
let app: FastifyInstance

function registry(): ConnectionRegistry {
  const never = async (): Promise<never> => {
    throw new Error('a count asks the port for a count and nothing else')
  }
  const records: RecordAdapter = {
    describe: async () => catalog,
    count: async (request, atMost, signal) => {
      counts.push({ request, atMost })
      signals.push(signal)
      if (outcome !== 'waiting') return outcome
      return new Promise<CountOutcome>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
    },
    read: never,
    list: never,
    insert: never,
    update: never,
    supersede: never,
    delete: never,
    save: never,
  }
  const open = { adapter: { kind: 'sqlserver' } as DatabaseAdapter, lookups: {} as LookupAdapter, records, actions: {} as ActionAdapter, actionPool: 0 }
  return { ids: () => ['erp'], scope: () => ({ schemas: ['sales'] }), open: async () => open, close: async () => {} }
}

async function serve(lookupDeadlineMs?: number): Promise<FastifyInstance> {
  return createDataServer({
    verifyIdentity,
    logger: { stream: { write: (line: string) => void lines.push(line) } },
    runtime: {
      registry: registry(),
      store: createFileConfigurationStore(root),
      ...(lookupDeadlineMs === undefined ? {} : { lookupDeadlineMs }),
      audit: { sink: (event) => void (event.plane === 'runtime' && events.push(event)), key: 'a key', now: () => '2026-12-27T12:00:00.000Z' },
    },
  })
}

beforeEach(async () => {
  counts = []
  signals = []
  events = []
  lines = []
  outcome = { ok: true, described: PUBLISHED, count: 3 }
  catalog = { ok: true, described: PUBLISHED }
  root = await mkdtemp(join(tmpdir(), 'formancy-data-runtime-counts-'))
  const store = createFileConfigurationStore(root)
  const { form, bindings } = generateForm(SNAPSHOT, { connection: 'erp', root: NOTE, formId: 'note', title: 'Note', lookups: [], pinned: ['tenant_id'] })
  const bundle: PublishedBundle = { format: 1, connection: 'erp', form, bindings, policy: POLICY, snapshot: SNAPSHOT }
  await store.publish('note', null, bundle)
  await store.publish('hidden', null, { ...bundle, policy: HIDDEN_KEY })
  app = await serve()
})

afterEach(async () => {
  await app.close()
  await rm(root, { recursive: true, force: true })
})

const count = (payload: unknown, { form = 'note', token = 'clerk' } = {}) =>
  app.inject({
    method: 'POST',
    url: `/v1/forms/${form}/records/count`,
    headers: { authorization: `Bearer ${token}` },
    payload: payload as Record<string, unknown>,
  })

describe('the count route', () => {
  // The number is of the rows this person's list holds: the tenant's filter
  // and what they typed reach the port as a list's do, and the port is told
  // where to stop. Without the filter a person learns how many rows the
  // other tenants have; without the stop a count of a large table reads all
  // of it.
  test('hands the port the list it counts, and one past the bound to count to', async () => {
    const response = await count({ search: ' leak ', filter: [{ field: 'body', op: 'contains', text: 'valve' }] })
    expect(response.statusCode, response.body).toBe(200)
    expect(response.json()).toEqual({ count: 3, more: false })
    expect(counts).toHaveLength(1)
    expect(counts[0]?.atMost).toBe(COUNT_BOUND + 1)
    expect(counts[0]?.request).toMatchObject({
      target: { table: NOTE },
      filters: { kind: 'restricted', equal: [{ column: 'tenant_id', type: INT32, value: '1' }] },
      filter: [{ column: 'body', text: 'valve' }],
      search: { text: 'leak' },
      after: null,
      offset: 0,
    })
  })

  // Exactly the bound is a number and one past it is not: a page told 10,000
  // and no more would offer a last page that is not the last.
  test('is exact at the bound, and says there are more past it', async () => {
    outcome = { ok: true, described: PUBLISHED, count: COUNT_BOUND }
    expect((await count({})).json()).toEqual({ count: COUNT_BOUND, more: false })
    outcome = { ok: true, described: PUBLISHED, count: COUNT_BOUND + 1 }
    expect((await count({})).json()).toEqual({ count: COUNT_BOUND, more: true })
  })

  // A count of rows a person may not list is a fact about them all the same.
  // Each is refused as the list is, before the port is asked.
  test('refuses whoever a list refuses, and asks nothing', async () => {
    const refused = [await count({}, { token: 'nobody' }), await count({}, { token: 'stranger' }), await count({}, { form: 'hidden' })]
    const lists = await Promise.all(
      [
        ['note', 'nobody'],
        ['note', 'stranger'],
        ['hidden', 'clerk'],
      ].map(([form, token]) =>
        app.inject({ method: 'POST', url: `/v1/forms/${String(form)}/records/list`, headers: { authorization: `Bearer ${String(token)}` }, payload: {} }),
      ),
    )
    expect(refused.map((response) => response.statusCode)).toEqual([401, 403, 403])
    expect(refused.map((response) => [response.statusCode, response.json()])).toEqual(lists.map((response) => [response.statusCode, response.json()]))
    expect(counts).toEqual([])
  })

  // A page, a sort or a cursor in a count is a client that thinks it is
  // asking for something else, and is told; a filter no list takes is
  // refused in the list's words.
  test('takes a search, a parent and a filter, and nothing else', async () => {
    for (const [payload, code] of [
      [[], 'malformed'],
      [{ sort: [] }, 'malformed'],
      [{ limit: 10 }, 'malformed'],
      [{ after: 'c1:7' }, 'malformed'],
      [{ skip: 50 }, 'malformed'],
      [{ search: 7 }, 'malformed'],
      [{ filter: [{ field: 'nothing', op: 'null' }] }, 'not-filterable'],
      [{ parent: { field: 'body', record: 'k1:1' } }, 'invalid-request'],
    ] as const) {
      const response = await count(payload)
      expect({ status: response.statusCode, code: response.json().code }, JSON.stringify(payload)).toEqual({ status: 400, code })
    }
    expect(counts).toEqual([])
  })

  // The table is described by the count's own statement, as a page's is
  // (0041): where the list would be refused as drifted, so is its number.
  test('refuses a count over a table that no longer fits the form, and says so in the log as a count', async () => {
    outcome = { ok: true, described: KEY_GONE, count: 3 }
    const refused = await count({})
    expect({ status: refused.statusCode, code: refused.json().code }).toEqual({ status: 409, code: 'drift' })
    outcome = { ok: false, code: 'schema-changed', column: 'body', message: 'column body does not exist' }
    catalog = { ok: true, described: KEY_GONE }
    expect((await count({})).json()).toMatchObject({ code: 'drift' })
    const said = lines
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter((line) => line['msg'] === 'refused: the database no longer fits this form as published')
    expect(said.map((line) => line['operation'])).toEqual(['count', 'count'])
  })

  // The database's own refusal is answered as a page's: its address stays here.
  test('answers the database’s refusals as a list does', async () => {
    outcome = { ok: false, code: 'unavailable', message: 'timeout on 10.0.0.5' }
    const down = await count({})
    expect(down.statusCode).toBe(503)
    expect(down.body).not.toContain('10.0.0.5')
  })

  // What a person searched and filtered by is theirs (0023): the trail names
  // the count and no more, and no log line holds it.
  test('is audited as count, with nothing the person sent', async () => {
    await count({ search: TYPED, filter: [{ field: 'body', op: 'contains', text: TYPED }] })
    expect(events).toEqual([
      {
        at: '2026-12-27T12:00:00.000Z',
        plane: 'runtime',
        actor: 'clerk',
        operation: 'count',
        form: 'note',
        formVersion: 1,
        status: 200,
        outcome: 'ok',
        record: null,
        rows: null,
        moved: null,
      },
    ])
    expect(lines.join('')).not.toContain(TYPED)
  })
})

describe('a count nobody waits for, and one that takes too long', () => {
  // A filter few rows match reads every row of the tenant's before it can
  // answer: without the deadline the statement runs on for a number that is
  // only a help, on a connection the pages need.
  test('is stopped at the deadline, and says that asking again will not help', async () => {
    outcome = 'waiting'
    const quick = await serve(20)
    try {
      const response = await quick.inject({ method: 'POST', url: '/v1/forms/note/records/count', headers: { authorization: 'Bearer clerk' }, payload: {} })
      expect(response.statusCode).toBe(503)
      expect(english(response.json())).toEqual({ code: 'count-timeout', message: expect.stringMatching(/\(20 ms\).*will take as long again/) })
      expect((signals[0]?.reason as Error).name).toBe('TimeoutError')
      expect(events).toEqual([expect.objectContaining({ operation: 'count', status: 503, outcome: 'count-timeout' })])
    } finally {
      await quick.close()
    }
  })

  // The page aborts a count with the list it was for: the port's signal
  // aborts, and the trail says the client left, not that the database failed.
  test('is stopped when its client leaves, and is audited abandoned', async () => {
    outcome = 'waiting'
    await app.listen({ host: '127.0.0.1', port: 0 })
    const controller = new AbortController()
    const sent = fetch(`http://127.0.0.1:${String((app.server.address() as AddressInfo).port)}/v1/forms/note/records/count`, {
      method: 'POST',
      headers: { authorization: 'Bearer clerk', 'content-type': 'application/json' },
      body: '{}',
      signal: controller.signal,
    })
    while (counts.length === 0) await new Promise((resolve) => setTimeout(resolve, 5))
    controller.abort()
    await expect(sent).rejects.toThrow()
    while (events.length === 0) await new Promise((resolve) => setTimeout(resolve, 5))
    expect((signals[0]?.reason as Error).name).toBe('AbortError')
    expect(events).toEqual([expect.objectContaining({ operation: 'count', status: 499, outcome: 'abandoned' })])
  })

  // A count that was answered holds no timer and no listener: a deadline
  // that fired after it would stop nothing, and one kept for each count
  // would gather on a keep-alive connection.
  test('is left alone once it was answered', async () => {
    const quick = await serve(20)
    try {
      expect(
        (await quick.inject({ method: 'POST', url: '/v1/forms/note/records/count', headers: { authorization: 'Bearer clerk' }, payload: {} })).statusCode,
      ).toBe(200)
      await new Promise((resolve) => setTimeout(resolve, 40))
      expect(signals.map((signal) => signal.aborted)).toEqual([false])
    } finally {
      await quick.close()
    }
  })
})
