import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSnapshot, EMPTY_PRESENTATION, serverStanding } from '@formancy/data-core'
import type {
  ActionAdapter,
  ColumnMeta,
  DatabaseAdapter,
  LookupAdapter,
  MetadataSnapshot,
  NormalizedType,
  ObjectMeta,
  RecordAdapter,
  ServerIdentity,
} from '@formancy/data-core'
import type { IdentityVerifier } from '@formancy/data-identity'
import type { FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { createDataServer } from '../app.js'
import type { ConfigurationStore } from '../config-store.js'
import { createFileConfigurationStore } from '../config-store.js'
import type { ConnectionRegistry } from '../connections.js'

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

/** The database as it is "now", and who discovers it; a test changes either to make drift. */
let columns: ColumnMeta[]
let account: MetadataSnapshot['account']
/** Off unless a test turns it on: an employee's department, a lookup target whose `region` a policy can filter on. */
let department: { region: NormalizedType } | null
function snapshot(): MetadataSnapshot {
  const departmentObjects: ObjectMeta[] =
    department === null
      ? []
      : [
          {
            ref: { schema: 'sales', name: 'dept' },
            kind: 'table',
            comment: null,
            columns: [
              col('id', 1, INT32),
              col('name', 2, { kind: 'text', maxLength: 100, lengthUnit: 'utf16-code-units', fixedLength: false }),
              col('region', 3, department.region),
            ],
            primaryKey: { name: 'pk_dept', columns: ['id'] },
            uniqueKeys: [],
            foreignKeys: [],
            checks: [],
            rowSecurity: 'none',
          },
        ]
  return createSnapshot({
    kind: 'sqlserver',
    serverVersion: '16.0',
    account,
    scope: { schemas: ['sales'] },
    gaps: [],
    objects: [
      {
        ref: { schema: 'sales', name: 'employee' },
        kind: 'table',
        comment: null,
        columns: department === null ? columns : [...columns, col('dept_id', 9, INT32)],
        primaryKey: { name: 'pk_employee', columns: ['id'] },
        uniqueKeys: [],
        foreignKeys:
          department === null
            ? []
            : [
                {
                  name: 'fk_employee_dept',
                  columns: ['dept_id'],
                  references: { table: { schema: 'sales', name: 'dept' }, columns: ['id'] },
                  onUpdate: 'no-action',
                  onDelete: 'no-action',
                  enforced: true,
                  validated: true,
                },
              ],
        checks: [],
        rowSecurity: 'none',
      },
      ...departmentObjects,
    ],
  })
}

/** Accepts three literal tokens: an administrator, a clerk, and nothing else. */
const verifyIdentity: IdentityVerifier = async (token) =>
  token === 'admin'
    ? { ok: true, identity: { actor: { id: 'a', roles: ['data-admin'] }, attributes: {} } }
    : token === 'clerk'
      ? { ok: true, identity: { actor: { id: 'c', roles: ['clerk'] }, attributes: { tenant: 't' } } }
      : { ok: false, reason: 'bad' }

let root: string
let store: ConfigurationStore
let app: FastifyInstance
let reachable: boolean
/** What the server says it is when the connection is tested; a test changes it to be a server this release was not tested on. */
let identity: ServerIdentity
/** The plane's trail is admin-audit.test.ts's subject; here it is required and discarded. */
const audit = { sink: () => {} }

function registry(): ConnectionRegistry {
  const adapter = {
    kind: 'sqlserver',
    ping: async () => identity,
    discover: async () => snapshot(),
    close: async () => {},
  } as DatabaseAdapter
  return {
    ids: () => ['erp'],
    scope: (id) => (id === 'erp' ? { schemas: ['sales'] } : undefined),
    open: async (id) => {
      if (id !== 'erp') return undefined
      if (!reachable) throw new Error('ECONNREFUSED 10.0.0.5:1433')
      return { adapter, lookups: {} as LookupAdapter, records: {} as RecordAdapter, actions: {} as ActionAdapter, actionPool: 0 }
    },
    close: async () => {},
  }
}

const as = (token: string) => ({ authorization: `Bearer ${token}` })
const PROPOSAL = { connection: 'erp', root: { schema: 'sales', name: 'employee' }, formId: 'employee', title: 'Employee' }
const POLICY = {
  version: 1,
  operations: { read: ['clerk'], create: ['clerk'], update: ['clerk'] },
  fields: { id: { read: ['clerk'], write: ['clerk'] }, name: { read: ['clerk'], write: ['clerk'] } },
  rowFilters: [],
  lookups: {},
}

beforeEach(async () => {
  columns = [
    col('id', 1, INT32),
    col('name', 2, { kind: 'text', maxLength: 200, lengthUnit: 'utf16-code-units', fixedLength: false }),
    col('row_version', 3, { kind: 'rowversion' }, { generated: 'rowversion' }),
  ]
  account = { user: 'dbo', login: 'sa' }
  department = null
  reachable = true
  identity = { kind: 'sqlserver', version: '16.0', product: 'sqlserver', major: 16, compatibility: 160 }
  root = await mkdtemp(join(tmpdir(), 'formancy-data-admin-'))
  store = createFileConfigurationStore(root)
  app = await createDataServer({ verifyIdentity, admin: { registry: registry(), store, adminRoles: ['data-admin'], audit } })
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

/** A proposal published as proposed: format 2, with nothing chosen over the generated base (0030). */
function bundleOf(proposal: any, policy: unknown = POLICY) {
  return {
    format: 2,
    connection: 'erp',
    generation: proposal.generation,
    base: proposal.form,
    presentation: EMPTY_PRESENTATION,
    form: proposal.form,
    bindings: proposal.bindings,
    policy,
    snapshot: proposal.snapshot,
  }
}

/** Propose, then publish what was proposed with a policy, as an administrator would. */
async function publish(expectedBase: number | null = null) {
  const proposal = (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: PROPOSAL })).json()
  return app.inject({ method: 'POST', url: '/v1/forms/employee/versions', headers: as('admin'), payload: { expectedBase, bundle: bundleOf(proposal) } })
}

describe('the administrator plane', () => {
  // Publishing a form and writing a business record are different permissions.
  // A clerk the host vouches for is still not an administrator.
  test('requires a token, and an administrator role', async () => {
    expect((await app.inject({ method: 'GET', url: '/v1/connections' })).statusCode).toBe(401)
    const clerk = await app.inject({ method: 'GET', url: '/v1/connections', headers: as('clerk') })
    expect(clerk.statusCode).toBe(403)
    expect(clerk.json()).toMatchObject({ code: 'forbidden' })
    expect((await app.inject({ method: 'GET', url: '/v1/connections', headers: as('admin') })).json()).toEqual({ connections: ['erp'] })
  })

  // Test and discover reach the allowlisted connection and nothing else; a
  // database that is down is 503 without the driver's message, which names
  // hosts and ports.
  test('tests and discovers allowlisted connections, and says nothing about an unreachable one', async () => {
    expect((await app.inject({ method: 'POST', url: '/v1/connections/erp/test', headers: as('admin') })).json()).toEqual({
      kind: 'sqlserver',
      version: '16.0',
      product: 'sqlserver',
      major: 16,
      compatibility: 160,
      standing: { tested: true, says: serverStanding('sqlserver', identity).says },
    })
    expect((await app.inject({ method: 'GET', url: '/v1/connections/erp/metadata', headers: as('admin') })).json()).toMatchObject({
      kind: 'sqlserver',
      objects: [{ ref: { name: 'employee' } }],
    })
    expect((await app.inject({ method: 'GET', url: '/v1/connections/elsewhere/metadata', headers: as('admin') })).statusCode).toBe(404)
    reachable = false
    const down = await app.inject({ method: 'POST', url: '/v1/connections/erp/test', headers: as('admin') })
    expect(down.statusCode).toBe(503)
    expect(down.body).not.toContain('10.0.0.5')
  })

  // The answer says whether this release was tested on the server that
  // answered (0068), as data-core decides it, and a server it was not
  // tested on is answered like any other: a test that refused it would turn
  // away an estate that discovery reads and the form serves. A database
  // restored from 2017 onto 2022 keeps its level, 140: below the floor, the
  // lowest a matrix leg's fixture database answered.
  test('says whether this release was tested on the server that answered, and refuses none', async () => {
    identity = { kind: 'sqlserver', version: '16.0.4295.3', product: 'sqlserver', major: 16, compatibility: 140 }
    const tested = await app.inject({ method: 'POST', url: '/v1/connections/erp/test', headers: as('admin') })
    expect(tested.statusCode).toBe(200)
    expect(tested.json()).toEqual({ ...identity, standing: { tested: false, says: serverStanding('sqlserver', identity).says } })
    expect(tested.json().standing.says).toMatch(/compatibility level, 140, is below/)
    identity = { kind: 'sqlserver', version: '12.0.2000.8', product: 'azure-sql-database', major: 12 }
    expect((await app.inject({ method: 'POST', url: '/v1/connections/erp/test', headers: as('admin') })).json().standing).toEqual({
      tested: false,
      says: serverStanding('sqlserver', identity).says,
    })
  })

  // A proposal is generateForm over a fresh discovery: the form, its bindings,
  // the notes, and the snapshot to publish them with.
  test('proposes a form from the database as it is now', async () => {
    const response = await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: PROPOSAL })
    expect(response.statusCode).toBe(200)
    const proposal = response.json()
    expect(proposal.form.id).toBe('employee')
    expect(proposal.bindings.concurrency).toEqual({ kind: 'rowversion', column: 'row_version', confirmed: true })
    expect(proposal.snapshot.fingerprint).toBe(proposal.bindings.snapshotFingerprint)
    // What it was generated from, normalised, so a format-2 bundle can keep
    // it and a regeneration can ask for the same form again (0030).
    expect(proposal.generation).toEqual({
      connection: 'erp',
      root: { schema: 'sales', name: 'employee' },
      formId: 'employee',
      title: 'Employee',
      lookups: [],
      pinned: [],
    })
    const refused = await app.inject({
      method: 'POST',
      url: '/v1/form-proposals',
      headers: as('admin'),
      payload: { ...PROPOSAL, root: { schema: 'sales', name: 'nope' } },
    })
    expect(refused.statusCode).toBe(422)
    expect(
      (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: { ...PROPOSAL, formId: 'Employee' } })).statusCode,
    ).toBe(400)
    // The policy's pinned columns reach the generator, so the field the tenant
    // comes from is read-only rather than a required field nobody may fill.
    const pinned = (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: { ...PROPOSAL, pinned: ['name'] } })).json()
    expect(pinned.bindings.fields.find((binding: { field: string }) => binding.field === 'name')).toMatchObject({ writes: { create: false, update: false } })
    expect((await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: { ...PROPOSAL, pinned: 'name' } })).statusCode).toBe(
      400,
    )
  })

  // The store takes a form id of up to 128 characters, and Fastify's router
  // answers any path parameter past 100 with a 404 before a route runs. A
  // form with a long id could then be proposed and never published or read —
  // found by the studio, which put ids of every length to the real server.
  test('a form id as long as the store allows is published and read back', async () => {
    const formId = `e${'x'.repeat(127)}`
    const proposal = (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: { ...PROPOSAL, formId } })).json()
    const bundle = bundleOf(proposal)
    const published = await app.inject({ method: 'POST', url: `/v1/forms/${formId}/versions`, headers: as('admin'), payload: { expectedBase: null, bundle } })
    expect(published.statusCode, published.body).toBe(201)
    const latest = await app.inject({ method: 'GET', url: `/v1/forms/${formId}/versions/latest`, headers: as('admin') })
    expect(latest.statusCode).toBe(200)
    expect(latest.json().version).toBe(1)
    // One past the rule is still refused, by the router, as too long.
    const tooLong = await app.inject({ method: 'GET', url: `/v1/forms/${formId}x/versions/latest`, headers: as('admin') })
    expect(tooLong.statusCode).toBe(414)
  })

  // Publication is compare-and-swap: the first publish names no base, a second
  // from a stale base is a conflict that names the current version.
  test('publishes a reviewed proposal, and refuses a stale base', async () => {
    const first = await publish()
    expect(first.statusCode).toBe(201)
    expect(first.json()).toEqual({ version: 1 })
    expect((await publish(1)).json()).toEqual({ version: 2 })
    const stale = await publish(1)
    expect(stale.statusCode).toBe(409)
    expect(stale.json()).toMatchObject({ code: 'conflict', current: 2 })
    const latest = (await app.inject({ method: 'GET', url: '/v1/forms/employee/versions/latest', headers: as('admin') })).json()
    expect(latest.version).toBe(2)
  })

  // A bundle that does not validate is never written; one whose form id is not
  // the route's, or whose connection is not allowlisted, neither.
  test('refuses a bundle that does not validate, belongs to another form, or names an unknown connection', async () => {
    const proposal = (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: PROPOSAL })).json()
    const bundle = bundleOf(proposal)
    const loose = await app.inject({
      method: 'POST',
      url: '/v1/forms/employee/versions',
      headers: as('admin'),
      payload: { expectedBase: null, bundle: { ...bundle, policy: { ...POLICY, fields: { ghost: { read: [], write: [] } } } } },
    })
    expect(loose.statusCode).toBe(422)
    expect(loose.json().problems).toContainEqual(expect.stringMatching(/ghost/))
    expect(
      (await app.inject({ method: 'POST', url: '/v1/forms/other/versions', headers: as('admin'), payload: { expectedBase: null, bundle } })).statusCode,
    ).toBe(422)
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/forms/employee/versions',
          headers: as('admin'),
          payload: { expectedBase: null, bundle: { ...bundle, connection: 'elsewhere' } },
        })
      ).statusCode,
    ).toBe(422)
    expect((await app.inject({ method: 'POST', url: '/v1/forms/employee/versions', headers: as('admin'), payload: { bundle } })).statusCode).toBe(400)
    expect(await store.latest('employee')).toBeNull()
  })

  // Since 0030 a version keeps what it was generated from, or it cannot be
  // regenerated with its presentation. A format-1 bundle is refused at
  // publish with what to send instead, and nothing is written.
  test('refuses to publish format 1', async () => {
    const proposal = (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: PROPOSAL })).json()
    const bundle = { format: 1, connection: 'erp', form: proposal.form, bindings: proposal.bindings, policy: POLICY, snapshot: proposal.snapshot }
    const refused = await app.inject({ method: 'POST', url: '/v1/forms/employee/versions', headers: as('admin'), payload: { expectedBase: null, bundle } })
    expect(refused.statusCode).toBe(422)
    expect(refused.json()).toMatchObject({
      code: 'invalid-bundle',
      problems: ['publish format 2: since 0030 a version keeps its generation request, generated base and presentation'],
    })
    expect(await store.latest('employee')).toBeNull()
  })

  // A lookup saved with its record and a touch column travel through the
  // administrator's plane as the request declares them (0155): proposed
  // from the request, published as proposed, and refused at publish where
  // the bindings say otherwise than the request -- the bounds edited, the
  // touch column dropped -- or where the generator refuses the request, as
  // a touch column in the key. Nothing is written for a refusal. Watched
  // failing with the proposal route's reading leaving `together` out: the
  // proposal carried no bound, and the published version saved nothing
  // with its record.
  test('proposes and publishes a lookup saved with its record and a touch column, and refuses bindings that say otherwise', async () => {
    department = { region: INT32 }
    const payload = { ...PROPOSAL, lookups: [{ foreignKey: 'fk_employee_dept', display: ['name'], together: { min: 0, max: 3 } }], touchColumn: 'name' }
    const proposed = await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload })
    expect(proposed.statusCode, proposed.body).toBe(200)
    const proposal = proposed.json()
    expect(proposal.generation).toMatchObject({
      lookups: [{ foreignKey: 'fk_employee_dept', display: ['name'], together: { min: 0, max: 3 } }],
      touchColumn: 'name',
    })
    expect(proposal.bindings.fields.find((binding: { field: string }) => binding.field === 'dept')).toMatchObject({
      together: { min: 0, max: 3 },
      writes: { create: true, update: false },
    })
    expect(proposal.bindings.concurrency).toEqual({ kind: 'rowversion', column: 'row_version', confirmed: true, touch: 'name' })
    const versions = (bundle: unknown) =>
      app.inject({ method: 'POST', url: '/v1/forms/employee/versions', headers: as('admin'), payload: { expectedBase: null, bundle } })

    const policy = { ...POLICY, lookups: { dept: [] } }
    const widened = bundleOf(proposal, policy)
    widened.bindings = JSON.parse(JSON.stringify(proposal.bindings))
    widened.bindings.fields.find((binding: { field: string }) => binding.field === 'dept').together = { min: 0, max: 4 }
    const untouched = bundleOf({ ...proposal, generation: { ...proposal.generation, touchColumn: undefined } }, policy)
    delete untouched.generation.touchColumn
    for (const [refused, problems] of [
      [
        widened,
        [
          'generation: chooses a lookup over fk_employee_dept showing name saved with its record, 0 to 3, which the bindings do not have',
          'generation: the bindings have a lookup over fk_employee_dept showing name saved with its record, 0 to 4, which it does not choose',
        ],
      ],
      [untouched, ['generation: confirms touch column none, and the bindings touch name']],
    ] as const) {
      const response = await versions(refused)
      expect([response.statusCode, response.json().problems]).toEqual([422, problems])
    }
    expect(await store.latest('employee')).toBeNull()
    const keyed = await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: { ...payload, touchColumn: 'id' } })
    expect([keyed.statusCode, keyed.json().message]).toEqual([422, expect.stringContaining('the touch column id is in a key or a foreign key')])

    const stored = await versions(bundleOf(proposal, policy))
    expect(stored.statusCode, stored.body).toBe(201)
  })

  // A field moved to another generated section publishes with its move in
  // the presentation, and is served there (0075). The same form without its
  // entry is a layout the presentation does not describe, which the next
  // regeneration would undo without a word; refused before anything is
  // written, so a client other than the studio cannot publish one.
  test('publishes a field moved to another section, and refuses the move without its presentation', async () => {
    columns.push(col('stamp', 4, INT32, { generated: 'computed' }))
    const proposal = (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: PROPOSAL })).json()
    const bundle = bundleOf(proposal)
    type Grid = { children: Array<{ children: Array<{ path: string }> }> }
    const grids = (form: { layouts: Array<{ nodes: Grid[] }> }) => form.layouts[0]?.nodes.map((node) => node.children[0]?.children ?? []) ?? []
    const moved = JSON.parse(JSON.stringify(bundle.form)) as { layouts: Array<{ nodes: Grid[] }> }
    const [main, record] = grids(moved)
    record?.push(
      ...(main?.splice(
        main.findIndex((node) => node.path === 'name'),
        1,
      ) ?? []),
    )

    const bare = await app.inject({
      method: 'POST',
      url: '/v1/forms/employee/versions',
      headers: as('admin'),
      payload: { expectedBase: null, bundle: { ...bundle, form: moved } },
    })
    expect(bare.statusCode).toBe(422)
    expect(bare.json()).toMatchObject({
      code: 'invalid-bundle',
      problems: ['form: is not the base with its presentation applied; the form, the base or the presentation was edited'],
    })
    expect(await store.latest('employee')).toBeNull()

    const presentation = {
      version: 1,
      fields: [{ field: 'name', anchor: { kind: 'column', column: 'name' }, section: { label: 'Record', occurrence: 0 } }],
      sections: [],
    }
    const published = await app.inject({
      method: 'POST',
      url: '/v1/forms/employee/versions',
      headers: as('admin'),
      payload: { expectedBase: null, bundle: { ...bundle, presentation, form: moved } },
    })
    expect(published.statusCode, published.body).toBe(201)
    const served = (await app.inject({ method: 'GET', url: '/v1/forms/employee/versions/latest', headers: as('admin') })).json()
    expect(served.bundle.presentation).toEqual(presentation)
    expect(grids(served.bundle.form).map((grid) => grid.map((node) => node.path))).toEqual([['id'], ['stamp', 'name']])
  })

  // A list view (0105) is stored for later: one whose value its column
  // cannot hold would be refused every time a person picked it, so the
  // write refuses it, naming the view, and writes nothing. One the bindings
  // can run publishes and reads back as it was sent. Watched failing with
  // the fit left out of `storable`.
  test('publishes list views a list can run, and refuses one it cannot', async () => {
    const proposal = (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: PROPOSAL })).json()
    const bundle = bundleOf(proposal)
    const misfit = { ...EMPTY_PRESENTATION, views: [{ name: 'Seventh', filter: [{ field: 'id', op: 'equals', value: 'seven' }], sort: [] }] }
    const refused = await app.inject({
      method: 'POST',
      url: '/v1/forms/employee/versions',
      headers: as('admin'),
      payload: { expectedBase: null, bundle: { ...bundle, presentation: misfit } },
    })
    expect(refused.statusCode).toBe(422)
    expect(refused.json()).toMatchObject({ code: 'invalid-bundle', problems: [expect.stringMatching(/^presentation: \/views\/0 \(“Seventh”\): .*id/)] })
    expect(await store.latest('employee')).toBeNull()

    const views = [{ name: 'By name', filter: [{ field: 'name', op: 'contains', text: 'Ada' }], sort: [{ field: 'name', direction: 'asc' }], default: true }]
    const published = await app.inject({
      method: 'POST',
      url: '/v1/forms/employee/versions',
      headers: as('admin'),
      payload: { expectedBase: null, bundle: { ...bundle, presentation: { ...EMPTY_PRESENTATION, views } } },
    })
    expect(published.statusCode, published.body).toBe(201)
    const served = (await app.inject({ method: 'GET', url: '/v1/forms/employee/versions/latest', headers: as('admin') })).json()
    expect(served.bundle.presentation.views).toEqual(views)
  })

  // The fields the Filter panel leaves out (0123) are stored for later as
  // views are: a key no list of the form is filtered by is refused at the
  // write, naming it, and nothing is written; one it is filtered by
  // publishes and reads back as it was sent. Watched failing with the fit
  // left out of `storable`: ghost was stored.
  test('publishes the fields its Filter panel leaves out, and refuses one no list is filtered by', async () => {
    const proposal = (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: PROPOSAL })).json()
    const bundle = bundleOf(proposal)
    const refused = await app.inject({
      method: 'POST',
      url: '/v1/forms/employee/versions',
      headers: as('admin'),
      payload: { expectedBase: null, bundle: { ...bundle, presentation: { ...EMPTY_PRESENTATION, unfiltered: ['ghost'] } } },
    })
    expect(refused.statusCode).toBe(422)
    expect(refused.json()).toMatchObject({ code: 'invalid-bundle', problems: ['presentation: /unfiltered/0: ghost is not a field this list is filtered by.'] })
    expect(await store.latest('employee')).toBeNull()
    const published = await app.inject({
      method: 'POST',
      url: '/v1/forms/employee/versions',
      headers: as('admin'),
      payload: { expectedBase: null, bundle: { ...bundle, presentation: { ...EMPTY_PRESENTATION, unfiltered: ['name'] } } },
    })
    expect(published.statusCode, published.body).toBe(201)
    const served = (await app.inject({ method: 'GET', url: '/v1/forms/employee/versions/latest', headers: as('admin') })).json()
    expect(served.bundle.presentation.unfiltered).toEqual(['name'])
  })

  // The labels of a state field's states (0129) are stored as the policy's
  // states are named: a label for a state no move names is refused at the
  // write, naming it, and nothing is written; one it names publishes and
  // reads back. Watched failing with the fit left out of `storable`: lost
  // was stored.
  test('publishes the labels of the states its policy names, and refuses one no move names', async () => {
    const proposal = (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: PROPOSAL })).json()
    const moved = { ...POLICY, transitions: { field: 'name', moves: [{ from: 'new', to: 'known', roles: ['clerk'] }] } }
    const labelled = (states: unknown) => ({ ...bundleOf(proposal, moved), presentation: { ...EMPTY_PRESENTATION, states } })
    const refused = await app.inject({
      method: 'POST',
      url: '/v1/forms/employee/versions',
      headers: as('admin'),
      payload: { expectedBase: null, bundle: labelled([{ state: 'lost', label: 'Lost' }]) },
    })
    expect(refused.statusCode).toBe(422)
    expect(refused.json()).toMatchObject({ code: 'invalid-bundle', problems: ["presentation: /states/0: lost is no state the policy's moves name."] })
    expect(await store.latest('employee')).toBeNull()
    const states = [{ state: 'known', label: 'Known to us' }]
    const published = await app.inject({
      method: 'POST',
      url: '/v1/forms/employee/versions',
      headers: as('admin'),
      payload: { expectedBase: null, bundle: labelled(states) },
    })
    expect(published.statusCode, published.body).toBe(201)
    const served = (await app.inject({ method: 'GET', url: '/v1/forms/employee/versions/latest', headers: as('admin') })).json()
    expect(served.bundle.presentation.states).toEqual(states)
  })

  // The form's names in another language (0242) are stored as they were
  // given, and each is for something the form has: one for a field that is
  // not there is refused at the write, naming it, whoever wrote it -- the
  // studio, an import, a program -- since every write asks `storable`.
  // Watched failing with the fit left out of it: the ghost was stored.
  test('publishes a form’s names in another language, and refuses one for nothing the form has', async () => {
    const proposal = (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: PROPOSAL })).json()
    const publish = (translations: unknown) =>
      app.inject({
        method: 'POST',
        url: '/v1/forms/employee/versions',
        headers: as('admin'),
        payload: { expectedBase: null, bundle: { ...bundleOf(proposal), presentation: { ...EMPTY_PRESENTATION, translations } } },
      })
    const refused = await publish([{ language: 'de', title: 'Angestellte', fields: [{ field: 'ghost', label: 'Geist' }] }])
    expect(refused.statusCode).toBe(422)
    expect(refused.json()).toMatchObject({ code: 'invalid-bundle', problems: ['presentation: /translations/0/fields/0: the form has no field ghost'] })
    const misspelt = await publish([{ language: 'DE', title: 'Angestellte' }])
    expect(misspelt.json()).toMatchObject({
      code: 'invalid-bundle',
      problems: [expect.stringContaining('presentation: /translations/0/language must be a language')],
    })
    expect(await store.latest('employee')).toBeNull()
    const translations = [{ language: 'de', title: 'Angestellte', fields: [{ field: 'name', label: 'Name' }] }]
    const published = await publish(translations)
    expect(published.statusCode, published.body).toBe(201)
    const served = (await app.inject({ method: 'GET', url: '/v1/forms/employee/versions/latest', headers: as('admin') })).json()
    expect(served.bundle.presentation.translations).toEqual(translations)
  })

  // The group a form is listed under (0143) has one spelling for each
  // meaning: the default, the root schema's name in words, is the property
  // left out, so spelled out it is refused at the write, saying so; so is
  // an empty group, which is no group spelled otherwise than `null`; and
  // nothing is written. A group typed, and none, publish and read back.
  // Watched failing with the fit left out of `storable`: Sales over sales
  // was stored.
  test('publishes a group or none, and refuses the default spelled out or a blank one', async () => {
    const proposal = (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: PROPOSAL })).json()
    const grouped = (group: unknown) => ({ ...bundleOf(proposal), presentation: { ...EMPTY_PRESENTATION, group } })
    const publish = (group: unknown, expectedBase: number | null) =>
      app.inject({ method: 'POST', url: '/v1/forms/employee/versions', headers: as('admin'), payload: { expectedBase, bundle: grouped(group) } })
    const spelled = await publish('Sales', null)
    expect(spelled.statusCode).toBe(422)
    expect(spelled.json()).toMatchObject({ code: 'invalid-bundle', problems: ['presentation: /group: equals the default, from schema "sales"; leave it out'] })
    const blank = await publish('', null)
    expect(blank.statusCode).toBe(422)
    expect(blank.json()).toMatchObject({ code: 'invalid-bundle', problems: ['presentation: group needs words a person can read; no group is null'] })
    expect(await store.latest('employee')).toBeNull()
    for (const [group, base] of [
      ['People', null],
      [null, 1],
    ] as const) {
      const published = await publish(group, base)
      expect(published.statusCode, published.body).toBe(201)
      const served = (await app.inject({ method: 'GET', url: '/v1/forms/employee/versions/latest', headers: as('admin') })).json()
      expect(served.bundle.presentation.group).toBe(group)
    }
  })

  // A field's starting value (0150) publishes as presentation: the stored
  // form is its base with the value applied, which the server holds every
  // write to, so a form that starts elsewhere than its presentation says is
  // refused, as is a value the field does not take, in applyPresentation's
  // words; on the policy's state field a value is a state a create starts
  // a record in, or it is refused at the write, naming the states one does;
  // and a removal is refused, since a field left empty is left out of a
  // create, which stores the column's default unseen. Nothing refused is
  // written. Watched failing with the starting value left out of
  // applyPresentation: a name of 201 characters was refused only as a form
  // that is not its base with its presentation applied; with the state's
  // fit left out of `storable`: lost was stored; and with a removal taken
  // as help text's is: null was refused only as "the base has no starting
  // value to remove", which says nothing of what a save would store.
  test('publishes a starting value, and refuses a form that starts elsewhere, a value the field does not take and a state no create starts in', async () => {
    const proposal = (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: PROPOSAL })).json()
    const NAME = { kind: 'column', column: 'name' }
    const started = (value: unknown, form: unknown = value, policy: unknown = POLICY) => {
      const bundle = bundleOf(proposal, policy)
      const edited = JSON.parse(JSON.stringify(bundle.form))
      edited.model.fields.find((field: { key: string }) => field.key === 'name').default = form
      return { ...bundle, form: edited, presentation: { ...EMPTY_PRESENTATION, fields: [{ field: 'name', anchor: NAME, default: value }] } }
    }
    const publish = (bundle: unknown) =>
      app.inject({ method: 'POST', url: '/v1/forms/employee/versions', headers: as('admin'), payload: { expectedBase: null, bundle } })
    const elsewhere = await publish(started('Ada', 'Grace'))
    expect(elsewhere.statusCode).toBe(422)
    expect(elsewhere.json().problems).toEqual(['form: is not the base with its presentation applied; the form, the base or the presentation was edited'])
    const long = await publish(started('x'.repeat(201)))
    expect(long.statusCode).toBe(422)
    expect(long.json().problems).toEqual([
      `presentation: /fields/0/default: “${'x'.repeat(201)}” is not an answer name takes (at most 200 characters, counting an emoji as two)`,
    ])
    const moved = {
      ...POLICY,
      transitions: {
        field: 'name',
        moves: [
          { from: null, to: 'known', roles: ['clerk'] },
          { from: 'known', to: 'lost', roles: ['clerk'] },
        ],
      },
    }
    // The form as generated, its presentation taking a default away.
    const removed = await publish({ ...bundleOf(proposal), presentation: { ...EMPTY_PRESENTATION, fields: [{ field: 'name', anchor: NAME, default: null }] } })
    expect(removed.statusCode).toBe(422)
    expect(removed.json().problems).toEqual([
      "presentation: /fields/0/default is null, and a starting value is never taken away: a field left empty is left out of a create, which stores the column's default unseen by the person filling the form in; give a value, or leave it out",
    ])
    const lost = await publish(started('lost', 'lost', moved))
    expect(lost.statusCode).toBe(422)
    expect(lost.json().problems).toEqual([
      "presentation: /fields/0/default: no create starts a record in “lost”; the policy's moves from nothing reach “known”.",
    ])
    expect(await store.latest('employee')).toBeNull()

    const published = await publish(started('Ada'))
    expect(published.statusCode, published.body).toBe(201)
    const served = (await app.inject({ method: 'GET', url: '/v1/forms/employee/versions/latest', headers: as('admin') })).json()
    expect(served.bundle.presentation.fields).toEqual([{ field: 'name', anchor: NAME, default: 'Ada' }])
    expect(served.bundle.form.model.fields.find((field: { key: string }) => field.key === 'name').default).toBe('Ada')
    expect(served.bundle.base.model.fields.find((field: { key: string }) => field.key === 'name')).not.toHaveProperty('default')
  })

  // A base the generator would not write is a database fact somebody typed:
  // a name of 4000 characters into a column of 200 would be offered and then
  // refused by the database on every save. Checked at publish against this
  // server's generator. Watched failing with that check moved into the read
  // path: the same document already in the store must still be served,
  // because a later release's generator must never make a stored version
  // "corrupt".
  test('a forged base is refused at publish, and the same document already stored is still served', async () => {
    const proposal = (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: PROPOSAL })).json()
    const bundle = bundleOf(proposal)
    for (const form of [bundle.base, bundle.form]) form.model.fields.find((field: { key: string }) => field.key === 'name').maxLength = 4000
    const refused = await app.inject({ method: 'POST', url: '/v1/forms/employee/versions', headers: as('admin'), payload: { expectedBase: null, bundle } })
    expect(refused.statusCode).toBe(422)
    expect(refused.json().problems).toEqual(['base: is not what this server generates from the stored snapshot and generation request'])
    expect(await store.latest('employee')).toBeNull()

    expect(await store.publish('employee', null, bundle)).toEqual({ ok: true, version: 1 })
    const served = await app.inject({ method: 'GET', url: '/v1/forms/employee/versions/latest', headers: as('admin') })
    expect(served.statusCode, served.body).toBe(200)
  })

  // A published version edited by hand on the volume is not served, and the
  // reason goes to the operator's log, not to the caller.
  test('a published version edited on disk is refused, not served', async () => {
    await publish()
    const file = join(root, 'employee', '1.json')
    // Widen the snapshot's column: the planner would then accept names the
    // database refuses. The form and bindings are left exactly as published.
    const stored = JSON.parse(await readFile(file, 'utf8')) as {
      snapshot: { objects: Array<{ columns: Array<{ name: string; type: { maxLength?: number } }> }> }
    }
    const name = stored.snapshot.objects[0]?.columns.find((entry) => entry.name === 'name')
    if (name !== undefined) name.type.maxLength = 4000
    await writeFile(file, JSON.stringify(stored, null, 2))
    const response = await app.inject({ method: 'GET', url: '/v1/forms/employee/versions/latest', headers: as('admin') })
    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({ code: 'corrupt-bundle' })
  })

  // Drift compares the published snapshot with the database now, through the
  // form's bindings: a dropped bound column blocks the form.
  test('reports drift between the published version and the database now', async () => {
    await publish()
    expect((await app.inject({ method: 'POST', url: '/v1/forms/employee/drift', headers: as('admin') })).json()).toMatchObject({
      version: 1,
      changes: [],
      blocking: false,
    })
    columns = columns.filter((entry) => entry.name !== 'name')
    const drift = (await app.inject({ method: 'POST', url: '/v1/forms/employee/drift', headers: as('admin') })).json()
    expect(drift.blocking).toBe(true)
    expect(drift.changes).toContainEqual(expect.objectContaining({ kind: 'column-dropped', severity: 'blocking' }))
    expect((await app.inject({ method: 'POST', url: '/v1/forms/nope/drift', headers: as('admin') })).statusCode).toBe(404)
  })

  // A lookup's policy may filter its target on a column that is neither the
  // key nor a display column (0028), and drift has to see that column retyped:
  // the trusted value a filter binds was checked against the old type. Drift
  // learns the filter columns from the published policy, so a route that
  // handed it any other policy would report nothing here.
  test('drift sees a lookup filter column retyped, from the published policy', async () => {
    department = { region: { kind: 'text', maxLength: 20, lengthUnit: 'utf16-code-units', fixedLength: false } }
    const proposal = (
      await app.inject({
        method: 'POST',
        url: '/v1/form-proposals',
        headers: as('admin'),
        payload: { ...PROPOSAL, lookups: [{ foreignKey: 'fk_employee_dept', display: ['name'] }] },
      })
    ).json()
    const fields = (proposal.bindings.fields as Array<{ field: string; writable: boolean }>).map((binding) => [
      binding.field,
      { read: ['clerk'], write: binding.writable ? ['clerk'] : [] },
    ])
    const policy = { ...POLICY, fields: Object.fromEntries(fields), lookups: { dept: [{ column: 'region', attribute: 'tenant' }] } }
    const bundle = bundleOf(proposal, policy)
    const published = await app.inject({ method: 'POST', url: '/v1/forms/employee/versions', headers: as('admin'), payload: { expectedBase: null, bundle } })
    expect(published.statusCode, published.body).toBe(201)
    expect((await app.inject({ method: 'POST', url: '/v1/forms/employee/drift', headers: as('admin') })).json()).toMatchObject({ changes: [], blocking: false })

    department = { region: INT32 }
    const drift = (await app.inject({ method: 'POST', url: '/v1/forms/employee/drift', headers: as('admin') })).json()
    expect(drift.changes).toContainEqual(expect.objectContaining({ kind: 'lookup-changed', severity: 'blocking' }))
    expect(drift.blocking).toBe(true)
  })

  // The connection's credentials were rotated to another principal: grants
  // and policies are now evaluated for somebody else (0027). With identical
  // grants nothing else changed, and the report still says whose form it is.
  test('drift against a discovery taken as another user reports account-changed', async () => {
    await publish()
    account = { user: 'forms_user', login: 'app_login_2026' }
    const drift = (await app.inject({ method: 'POST', url: '/v1/forms/employee/drift', headers: as('admin') })).json()
    expect(drift.changes).toEqual([expect.objectContaining({ kind: 'account-changed', severity: 'review', subject: { kind: 'scope' } })])
    expect(drift.blocking).toBe(false)
  })

  // Each malformed request is refused with 400 before it reaches a database:
  // a lookup list of the wrong shape, a body that is not an object, a form id
  // with upper case (which would alias on a case-insensitive volume, 0013).
  // A well-formed lookup over a key that does not exist is generateForm's 422.
  test('refuses malformed requests before they reach a database', async () => {
    for (const lookups of ['fk', [{ foreignKey: 1, display: [] }], [{ foreignKey: 'fk', display: [1] }], [null]]) {
      expect((await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: { ...PROPOSAL, lookups } })).statusCode).toBe(400)
    }
    for (const wrong of [{ connection: 1 }, { root: 'sales.employee' }, { root: { schema: 'sales' } }, { title: 7 }, { versionColumn: 1 }]) {
      expect(
        (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: as('admin'), payload: { ...PROPOSAL, ...wrong } })).statusCode,
        JSON.stringify(wrong),
      ).toBe(400)
    }
    const unknownKey = await app.inject({
      method: 'POST',
      url: '/v1/form-proposals',
      headers: as('admin'),
      payload: { ...PROPOSAL, lookups: [{ foreignKey: 'fk_nope', display: ['name'] }] },
    })
    expect(unknownKey.statusCode).toBe(422)
    expect(unknownKey.json().message).toMatch(/no foreign key fk_nope/)
    expect(
      (await app.inject({ method: 'POST', url: '/v1/form-proposals', headers: { ...as('admin'), 'content-type': 'application/json' }, payload: '[1]' }))
        .statusCode,
    ).toBe(400)
    expect((await app.inject({ method: 'POST', url: '/v1/forms/Employee/versions', headers: as('admin'), payload: { expectedBase: null } })).statusCode).toBe(
      400,
    )
    expect((await app.inject({ method: 'GET', url: '/v1/forms/Employee/versions/latest', headers: as('admin') })).statusCode).toBe(404)
  })

  // A connection that opens and then fails to answer is as unreachable as one
  // that never opened, and says as little about why.
  test('a database that opens and then fails is 503, with no detail', async () => {
    const failing: ConnectionRegistry = {
      ...registry(),
      open: async () => ({
        adapter: {
          kind: 'sqlserver',
          ping: async () => {
            throw new Error('login failed for sa on 10.0.0.5')
          },
          discover: async () => {
            throw new Error('timeout on 10.0.0.5')
          },
          close: async () => {},
        },
        lookups: {} as LookupAdapter,
        records: {} as RecordAdapter,
        actions: {} as ActionAdapter,
        actionPool: 0,
      }),
    }
    await publish()
    const broken = await createDataServer({ verifyIdentity, admin: { registry: failing, store, adminRoles: ['data-admin'], audit } })
    for (const [method, url] of [
      ['POST', '/v1/connections/erp/test'],
      ['GET', '/v1/connections/erp/metadata'],
      ['POST', '/v1/forms/employee/drift'],
    ] as const) {
      const response = await broken.inject({ method, url, headers: as('admin') })
      expect(response.statusCode, url).toBe(503)
      expect(response.body).not.toContain('10.0.0.5')
    }
  })

  // Without a store and registry, the plane does not exist: 404, not a stub.
  test('a server without the administrator plane does not answer for it', async () => {
    const bare = await createDataServer({ verifyIdentity })
    expect((await bare.inject({ method: 'GET', url: '/v1/connections', headers: as('admin') })).statusCode).toBe(404)
  })
})
