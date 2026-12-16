import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSnapshot, describedOf, EMPTY_PRESENTATION, encodeKeyToken, generateForm } from '@formancy/data-core'
import type {
  ActionAdapter,
  ColumnMeta,
  DatabaseAdapter,
  DescribedTable,
  FormPolicy,
  GenerationRequest,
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
import type { ConnectionRegistry } from '../connections.js'

/*
 * What a lookup narrowed by its record (0191) is asked under on each path
 * of the runtime plane, over fake ports that keep the filters each call
 * was handed. A visit's town lookup offers the tenant's towns of the
 * visit's region. A search to pick is told the region the form holds now,
 * in `answers`, and reads that one answer alone, through the region's own
 * decoder, appended to the tenant's filter -- never in place of it; a save
 * checks the town against the region the record will hold, never the one
 * the search was told. What a database does with the term is each
 * adapter's lookups-narrowed suite, against real servers (0003).
 */
const INT32: NormalizedType = { kind: 'integer', min: '-2147483648', max: '2147483647' }
const CODE: NormalizedType = { kind: 'text', maxLength: 2, lengthUnit: 'utf16-code-units', fixedLength: true }
const TEXT: NormalizedType = { kind: 'text', maxLength: 50, lengthUnit: 'utf16-code-units', fixedLength: false }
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
const ref = (name: string): ObjectRef => ({ schema: 'parity', name })
const fk = (name: string, columns: string[], target: string, targetColumns: string[]) => ({
  name,
  columns,
  references: { table: ref(target), columns: targetColumns },
  onDelete: 'no-action' as const,
  onUpdate: 'no-action' as const,
  enforced: true,
  validated: true,
})
const table = (name: string, columns: ColumnMeta[], key: string, extra: Partial<ObjectMeta> = {}): ObjectMeta => ({
  ref: ref(name),
  kind: 'table',
  comment: null,
  columns,
  primaryKey: { name: `pk_${name}`, columns: [key] },
  uniqueKeys: [],
  foreignKeys: [],
  checks: [],
  rowSecurity: 'none',
  ...extra,
})

/** The parity schema's regions, towns and visits, as SQL Server describes them. */
const SNAPSHOT = createSnapshot({
  kind: 'sqlserver',
  serverVersion: '16.0',
  account: { user: 'dbo', login: 'sa' },
  scope: { schemas: ['parity'] },
  gaps: [],
  objects: [
    table('region', [col('code', 1, CODE), col('name', 2, TEXT)], 'code'),
    table('town', [col('id', 1, INT32), col('tenant_id', 2, INT32), col('region_code', 3, CODE), col('name', 4, TEXT)], 'id', {
      foreignKeys: [fk('fk_town_region', ['region_code'], 'region', ['code'])],
    }),
    table(
      'visit',
      [
        col('id', 1, INT32, { generated: 'identity-always' }),
        col('tenant_id', 2, INT32),
        col('region_code', 3, CODE, { nullable: true }),
        col('town_id', 4, INT32, { nullable: true }),
        col('note', 5, TEXT, { nullable: true }),
        col('row_version', 6, { kind: 'rowversion' }, { generated: 'rowversion' }),
      ],
      'id',
      {
        foreignKeys: [fk('fk_visit_region', ['region_code'], 'region', ['code']), fk('fk_visit_town', ['town_id'], 'town', ['id'])],
      },
    ),
  ],
})

/** The visit form: its region, and its town narrowed by the visit's region. */
const REQUEST: GenerationRequest = {
  connection: 'erp',
  root: ref('visit'),
  formId: 'visit',
  title: 'Visit',
  lookups: [
    { foreignKey: 'fk_visit_region', display: ['name'] },
    { foreignKey: 'fk_visit_town', display: ['name'], narrowedBy: [{ column: 'region_code', by: 'region_code' }] },
  ],
  pinned: ['tenant_id'],
}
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

const verifyIdentity: IdentityVerifier = async (token) =>
  token === 'clerk' ? { ok: true, identity: { actor: { id: 'clerk', roles: ['clerk'] }, attributes: { tenant: '1' } } } : { ok: false, reason: 'bad' }

const tokenOf = (...values: string[]): string => {
  const encoded = encodeKeyToken(values)
  if (!encoded.ok) throw new Error(encoded.message)
  return encoded.token
}
const NORTH = tokenOf('N')
const SOUTH = tokenOf('S')

/** Every region: the policy filters the region lookup by nothing. */
const EVERY_REGION: RowFilters = { kind: 'unrestricted' }
/** Tenant 1's towns: what a town the visit keeps, its region unchanged, is checked under. */
const TENANT_ONLY: RowFilters = { kind: 'restricted', equal: [{ column: 'tenant_id', type: INT32, value: '1' }] }
/** Tenant 1's towns of region `code`: what a town is offered and checked under where it, or the region, is chosen now. */
const inRegion = (code: string): RowFilters => ({
  kind: 'restricted',
  equal: [
    { column: 'tenant_id', type: INT32, value: '1' },
    { column: 'region_code', type: CODE, value: code },
  ],
})

/** Which region each town is in: 7 and 8 in the north, 9 in the south. */
const REGION_OF: Readonly<Record<string, string>> = { 7: 'N', 8: 'N', 9: 'S' }
/** Each of tenant 1's towns by its label, in whichever region it is. */
const TOWN_LABELLED: Readonly<Record<string, string>> = { Seven: '7', Eight: '8', Southby: '9' }

const VERSION = '00000000000007d1'
const NEXT = '00000000000007d2'
const described: DescribedTable = { ...(describedOf(SNAPSHOT, ref('visit')) as Omit<DescribedTable, 'definition'>), definition: 'd' }

/** Each call of the fake lookup port, in order: what it was, and the filters it was handed. */
let asked: Array<{ call: string; filters: RowFilters }>
/** What each visit holds, by its key: its region and its town. A visit not named is in the north, at town 7. */
let held: Map<string, { region_code: string | null; town_id: string | null }>
/** The updates and inserts sent. */
let sent: string[]
let root: string
let app: FastifyInstance
let source: string

function registry(): ConnectionRegistry {
  const valuesOf = (id: string) => ({ id, tenant_id: '1', note: null, ...(held.get(id) ?? { region_code: 'N', town_id: '7' }) })
  const records = {
    describe: async () => ({ ok: true, described }),
    read: async (request) => {
      const id = String(request.key[0]?.value ?? '')
      return { ok: true, described, record: { values: valuesOf(id), version: VERSION } }
    },
    insert: async (request) => {
      const values = Object.fromEntries(request.values.map((value) => [value.name, value.value]))
      sent.push(`insert ${String(values['town_id'])}`)
      return { ok: true, values: { id: '1', tenant_id: '1', note: null, region_code: null, town_id: null, ...values }, version: VERSION }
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
      return { rows: [{ token: tokenOf('7'), label: 'Seven' }], hasMore: false, omitted: 0 }
    },
    resolve: async (_config, tokens, filters) => {
      asked.push({ call: `resolve ${tokens.join(' ')}`, filters })
      return tokens.map((token) => ({ token, label: token }))
    },
    // A town is no member under a region it is not in; under the tenant alone every town is.
    rejects: async (_config, tokens, filters) => {
      asked.push({ call: `rejects ${tokens.join(' ')}`, filters })
      const region = filters.kind === 'restricted' ? filters.equal.find((term) => term.column === 'region_code') : undefined
      if (region === undefined || !('value' in region)) return []
      return tokens.filter((token) => REGION_OF[token.slice(token.indexOf(':') + 1)] !== region.value)
    },
    // A town found by its label among the tenant's towns, whatever region the filters name.
    byLabel: async (_config, labels, filters) => {
      asked.push({ call: `byLabel ${labels.join(' | ')}`, filters })
      return labels.map((label) => {
        const id = TOWN_LABELLED[label]
        return id === undefined ? { label, found: 'none' } : { label, found: 'one', token: tokenOf(id) }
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
    scope: () => ({ schemas: ['parity'] }),
    open: async (id) => (id === 'erp' ? { adapter, lookups, records, actions: {} as ActionAdapter, actionPool: 0 } : undefined),
    close: async () => {},
  }
}

beforeEach(async () => {
  asked = []
  held = new Map()
  sent = []
  root = await mkdtemp(join(tmpdir(), 'formancy-data-runtime-narrowed-'))
  const store = createFileConfigurationStore(root)
  const { form, bindings } = generateForm(SNAPSHOT, REQUEST)
  const town = bindings.fields.find((binding) => binding.kind === 'lookup' && binding.field === 'town')
  if (town?.kind !== 'lookup') throw new Error('the visit form has no town lookup')
  source = encodeURIComponent(town.source)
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
  const published = await store.publish('visit', null, bundle)
  if (!published.ok) throw new Error('the visit form was not published')
  app = await createDataServer({ verifyIdentity, runtime: { registry: registry(), store, audit: { sink: () => {} } } })
})

afterEach(async () => {
  await app.close()
  await rm(root, { recursive: true, force: true })
})

const post = (path: string, payload: Record<string, unknown>) =>
  app.inject({ method: 'POST', url: `/v1/forms/visit/${path}`, headers: { authorization: 'Bearer clerk' }, payload })
const NOTHING = { rows: [], hasMore: false, omitted: 0 }
/** What a town no region of the record admits is answered: the one sentence another tenant's town gets, on its field. */
const NOT_AN_OPTION = {
  code: 'invalid-values',
  message: 'A selection is not one of the options.',
  fieldErrors: [{ field: 'town', code: 'not-an-option', message: 'This is not one of the options this form offers.' }],
}

describe('a search of a lookup narrowed by its record (0191)', () => {
  // A search to pick, for a create or an update, offers the tenant's towns
  // of the region the form holds now -- the term appended after the
  // tenant's, never in its place -- while a read's search picks nothing
  // and a resolve names the town a record holds whatever its region, so
  // neither is narrowed, nor reads `answers`. Watched failing before the
  // query route read `answers`: each search was asked under the tenant
  // alone.
  test('narrows a search to pick by the region the form holds, and never a read’s search or a resolve', async () => {
    const answers = { region: NORTH }
    for (const operation of ['create', 'update', 'read']) {
      expect((await post(`lookups/${source}/query`, { operation, search: '', answers })).statusCode).toBe(200)
      expect((await post(`lookups/${source}/resolve`, { operation, tokens: [tokenOf('9')], answers })).statusCode).toBe(200)
    }
    expect(asked).toEqual([
      { call: 'search', filters: inRegion('N') },
      { call: `resolve ${tokenOf('9')}`, filters: TENANT_ONLY },
      { call: 'search', filters: inRegion('N') },
      { call: `resolve ${tokenOf('9')}`, filters: TENANT_ONLY },
      { call: 'search', filters: TENANT_ONLY },
      { call: `resolve ${tokenOf('9')}`, filters: TENANT_ONLY },
    ])
  })

  // Only the region's answer is read, and through the region lookup's own
  // decoder: a tenant the answers name is not the context's and widens
  // nothing, a town's or a note's answer is not read at all. Watched
  // failing before the query route read `answers`: the search was asked
  // under the tenant alone.
  test('reads the answer of the field narrowing it and nothing else, after the tenant’s filter', async () => {
    const answers = { region: SOUTH, tenant_id: 2, town: tokenOf('7'), note: 'N' }
    expect((await post(`lookups/${source}/query`, { operation: 'create', search: '', answers })).statusCode).toBe(200)
    expect(asked).toEqual([{ call: 'search', filters: inRegion('S') }])
  })

  // While the form holds no region the town offers nothing, rather than
  // every town (fail closed), and asks the database nothing: an answer
  // left out, empty, or one the region's decoder or the town's char(2)
  // column refuses -- a token of no region, a code too long for it -- or
  // answers that are not an object of them. A person mid-way through a
  // form produces each, so it is an empty page, never a 400. Watched
  // failing before the query route read `answers`: each was searched under
  // the tenant alone.
  test('offers nothing, asking nothing, while the form holds no region it could narrow by', async () => {
    for (const answers of [undefined, {}, { region: null }, { region: 'N' }, { region: tokenOf('NNN') }, { region: 7 }, 'N', [NORTH]]) {
      const response = await post(`lookups/${source}/query`, { operation: 'update', search: '', ...(answers === undefined ? {} : { answers }) })
      expect([response.statusCode, response.json()], JSON.stringify(answers)).toEqual([200, NOTHING])
    }
    expect(asked).toEqual([])
  })
})

describe('a save of a lookup narrowed by its record (0191)', () => {
  // A search told the north offers its towns; the create that follows
  // writes the south, and its town is checked under the south, which it
  // is not in: refused, nothing written. What a search was told never
  // reaches the save. Watched failing before the planner read the
  // narrowing: the town was checked under the tenant alone, and written.
  test('checks a create’s town against the region it writes, never the one a search was told', async () => {
    expect((await post(`lookups/${source}/query`, { operation: 'create', search: '', answers: { region: NORTH } })).statusCode).toBe(200)
    const response = await post('records/create', { answers: { region: SOUTH, town: tokenOf('7') } })
    expect([response.statusCode, response.json()]).toEqual([422, NOT_AN_OPTION])
    expect(asked.at(-1)).toEqual({ call: `rejects ${tokenOf('7')}`, filters: inRegion('S') })
    expect(sent).toEqual([])
  })

  // The visit holds the north and town 7. A change of the region alone
  // rechecks the town the visit keeps under the south, and refuses it: the
  // update cannot leave a town of another region behind. A new town alone
  // is checked under the region the visit holds. Watched failing before
  // the planner read the narrowing: the region change was written with no
  // check of the town.
  test('rechecks the town an update keeps when its region changes, and a new town under the region it holds', async () => {
    const moved = await post('records/update', { record: tokenOf('1'), version: VERSION, answers: { region: SOUTH } })
    expect([moved.statusCode, moved.json()]).toEqual([422, NOT_AN_OPTION])
    const picked = await post('records/update', { record: tokenOf('2'), version: VERSION, answers: { town: tokenOf('8') } })
    expect(picked.statusCode, picked.body).toBe(200)
    expect(asked).toEqual([
      { call: `rejects ${SOUTH}`, filters: EVERY_REGION },
      { call: `rejects ${tokenOf('7')}`, filters: inRegion('S') },
      { call: `rejects ${tokenOf('8')}`, filters: inRegion('N') },
    ])
    expect(sent).toEqual(['update 2'])
  })

  // A visit whose stored pair is already inconsistent -- the north, and
  // town 9 of the south -- is saved by an update of its note that sends
  // both back as read, as a renderer does: neither changed, so the town is
  // checked under the tenant alone, as before 0191. Watched failing with
  // every narrowed selection checked under the narrowing: the unrelated
  // save was refused.
  test('keeps an inconsistent pair an unrelated update does not touch', async () => {
    held.set('3', { region_code: 'N', town_id: '9' })
    const response = await post('records/update', { record: tokenOf('3'), version: VERSION, answers: { region: NORTH, town: tokenOf('9'), note: 'rush' } })
    expect(response.statusCode, response.body).toBe(200)
    expect(asked).toEqual([
      { call: `rejects ${NORTH}`, filters: EVERY_REGION },
      { call: `rejects ${tokenOf('9')}`, filters: TENANT_ONLY },
    ])
    expect(sent).toEqual(['update 3'])
  })
})

describe("a file's lines naming a narrowed lookup by its label (0191)", () => {
  /** A file of visits: each line's region by its key, its town by its label. */
  const file = (...lines: Array<[string, string]>) => ({
    headers: ['region (key)', 'town', 'note'],
    lines: lines.map(([region, town], index) => ({ line: index + 2, cells: [region, town, null] })),
  })
  type Line = { line: number; status: number; body?: unknown }

  // A file's town labels are looked up under the tenant's filter alone,
  // as 0191 leaves them, and each line's town is then checked under the
  // region that line writes: Southby, a town of the south, on a line of
  // the north is refused there in the one sentence, nothing written for
  // it, while the same label on a line of the south is created. One
  // statement per region checks the page's towns of it. Watched failing
  // with every labelled lookup vouched for by its label: the north's
  // Southby was checked 200 and its visit written with a town of the
  // south.
  test('checks each line’s labelled town under the region that line writes', async () => {
    const page = file([NORTH, 'Southby'], [SOUTH, 'Southby'], [NORTH, 'Seven'])
    const checked = await post('records/check-lines', page)
    expect(checked.statusCode, checked.body).toBe(200)
    expect(checked.json<{ lines: Line[] }>().lines.map((line) => [line.status, line.body])).toEqual([
      [422, NOT_AN_OPTION],
      [200, undefined],
      [200, undefined],
    ])
    expect(asked).toEqual([
      { call: 'byLabel Southby | Seven', filters: TENANT_ONLY },
      { call: `rejects ${NORTH} ${SOUTH}`, filters: EVERY_REGION },
      { call: `rejects ${tokenOf('9')} ${tokenOf('7')}`, filters: inRegion('N') },
      { call: `rejects ${tokenOf('9')}`, filters: inRegion('S') },
    ])
    expect(sent).toEqual([])
    asked = []
    const created = await post('records/create-lines', page)
    expect(created.statusCode, created.body).toBe(200)
    expect(created.json<{ lines: Line[] }>().lines.map((line) => line.status)).toEqual([422, 201, 201])
    expect(asked.map((each) => each.call)).toEqual([
      'byLabel Southby | Seven',
      `rejects ${NORTH} ${SOUTH}`,
      `rejects ${tokenOf('9')} ${tokenOf('7')}`,
      `rejects ${tokenOf('9')}`,
    ])
    expect(sent).toEqual(['insert 9', 'insert 7'])
  })
})
