import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSnapshot, describedOf, EMPTY_PRESENTATION, generateForm } from '@formancy/data-core'
import type {
  ActionAdapter,
  ColumnMeta,
  DatabaseAdapter,
  DescribedRoot,
  FormMenu,
  FormPolicy,
  FormTranslation,
  GenerationRequest,
  LinesChecked,
  LookupAdapter,
  NormalizedType,
  ObjectRef,
  PresentationOverrides,
  PublishedForm,
  RecordAdapter,
} from '@formancy/data-core'
import type { IdentityVerifier } from '@formancy/data-identity'
import type { FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { createDataServer } from '../app.js'
import type { PublishedBundle } from '../bundle.js'
import { createFileConfigurationStore } from '../config-store.js'
import type { ConfigurationStore } from '../config-store.js'
import type { ConnectionRegistry } from '../connections.js'

/*
 * A form's names in the language asked for (0242), over fake ports: a
 * ticket and the customer it is of, each with German names beside its
 * English ones. Which word answers whom is data-core's
 * (`in-language.test.ts`); under test here is which routes take a language,
 * from where, that every name in an answer is in it, that a file made in it
 * reads back, and that nothing but the names differs.
 */

const INT32: NormalizedType = { kind: 'integer', min: '-2147483648', max: '2147483647' }
const TEXT: NormalizedType = { kind: 'text', maxLength: 40, lengthUnit: 'utf16-code-units', fixedLength: false }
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
const table = (name: string, columns: ColumnMeta[]) => ({
  ref: ref(name),
  kind: 'table' as const,
  comment: null,
  columns: [...columns, col('rv', columns.length + 1, { kind: 'rowversion' }, { generated: 'rowversion' })],
  primaryKey: { name: `pk_${name}`, columns: ['id'] },
  uniqueKeys: [],
  foreignKeys: [],
  checks: [],
  rowSecurity: 'none' as const,
})

const SNAPSHOT = createSnapshot({
  kind: 'sqlserver',
  serverVersion: '16.0',
  account: { user: 'dbo', login: 'sa' },
  scope: { schemas: ['sales'] },
  gaps: [],
  objects: [
    table('customer', [col('id', 1, INT32), col('name', 2, TEXT)]),
    {
      ...table('ticket', [col('id', 1, INT32), col('customer_id', 2, INT32), col('note', 3, TEXT, { nullable: true }), col('status', 4, TEXT)]),
      foreignKeys: [
        {
          name: 'fk_ticket_customer',
          columns: ['customer_id'],
          references: { table: ref('customer'), columns: ['id'] },
          onUpdate: 'no-action',
          onDelete: 'no-action',
          enforced: true,
          validated: true,
        },
      ],
    },
  ],
})

const RW = { read: ['clerk'], write: ['clerk'] }
const EVERYONE = { read: ['clerk'], create: ['clerk'], update: ['clerk'] }
const TICKET_POLICY: FormPolicy = {
  version: 1,
  operations: EVERYONE,
  fields: { id: RW, customer: RW, note: RW, status: RW },
  rowFilters: [],
  lookups: { customer: [] },
  transitions: {
    field: 'status',
    moves: [
      { from: null, to: 'open', roles: ['clerk'] },
      { from: 'open', to: 'closed', roles: ['clerk'] },
    ],
  },
  bulk: { create: { roles: ['clerk'] } },
}
const CUSTOMER_POLICY: FormPolicy = { version: 1, operations: EVERYONE, fields: { id: RW, name: RW }, rowFilters: [], lookups: {} }

const TICKET: GenerationRequest = {
  connection: 'erp',
  root: ref('ticket'),
  formId: 'ticket',
  title: 'Ticket',
  lookups: [{ foreignKey: 'fk_ticket_customer', display: ['name'] }],
  pinned: [],
}
const CUSTOMER: GenerationRequest = { connection: 'erp', root: ref('customer'), formId: 'customer', title: 'Customer', lookups: [], pinned: [] }

const GERMAN: FormTranslation = {
  language: 'de',
  title: 'Meldung',
  group: 'Verkauf',
  fields: [
    { field: 'customer', label: 'Kunde' },
    { field: 'note', label: 'Notiz' },
  ],
  sections: [{ anchor: { label: 'Ticket', occurrence: 0 }, label: 'Meldung' }],
  states: [{ state: 'open', label: 'Offen' }],
  views: [{ view: 'Open', name: 'Offene' }],
}
const TICKET_WORDS: PresentationOverrides = {
  ...EMPTY_PRESENTATION,
  views: [{ name: 'Open', filter: [{ field: 'status', op: 'equals', value: 'open' }], sort: [], default: true }],
  translations: [GERMAN],
}

const verifyIdentity: IdentityVerifier = async (token) =>
  token === 'clerk' ? { ok: true, identity: { actor: { id: 'c', roles: ['clerk'] }, attributes: {} } } : { ok: false, reason: 'bad' }

let root: string
let store: ConfigurationStore
let app: FastifyInstance

/** The one ticket the fake table holds. */
const STORED = { id: '5', customer_id: '7', note: 'call back', status: 'open' }

function registry(): ConnectionRegistry {
  const never = (what: string) => async () => {
    throw new Error(`no route here ${what}`)
  }
  const described = (target: ObjectRef) => ({ ...(describedOf(SNAPSHOT, target) as DescribedRoot), definition: 'unchanged' })
  const records: RecordAdapter = {
    describe: async (target) => ({ ok: true, described: described(target) }),
    list: async (request) => ({ ok: true, described: described(request.target.table), rows: [{ values: STORED, version: '00000000000007d1' }], after: null }),
    read: never('reads'),
    count: never('counts'),
    insert: never('inserts'),
    update: never('updates'),
    supersede: never('changes a version'),
    delete: never('deletes'),
    save: never('saves'),
  }
  const lookups: LookupAdapter = {
    search: never('searches'),
    resolve: async (_config, tokens) => tokens.map((token) => ({ token, label: 'Muster AG' })),
    rejects: async () => [],
    byLabel: async (_config, labels) => labels.map((label) => ({ label, found: 'none' })),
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

function bundleOf(request: GenerationRequest, policy: FormPolicy, presentation: PresentationOverrides): PublishedBundle {
  const { form, bindings } = generateForm(SNAPSHOT, request)
  return { format: 2, connection: 'erp', generation: request, base: form, presentation, form, bindings, policy, snapshot: SNAPSHOT }
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'formancy-data-runtime-languages-'))
  store = createFileConfigurationStore(root)
  await store.publish('ticket', null, bundleOf(TICKET, TICKET_POLICY, TICKET_WORDS))
  await store.publish(
    'customer',
    null,
    bundleOf(CUSTOMER, CUSTOMER_POLICY, { ...EMPTY_PRESENTATION, group: 'People', translations: [{ language: 'de', title: 'Kundschaft' }] }),
  )
  app = await createDataServer({ verifyIdentity, runtime: { registry: registry(), store } })
})

afterEach(async () => {
  await app.close()
  await rm(root, { recursive: true, force: true })
})

const headers = { authorization: 'Bearer clerk' }
const get = (url: string, extra: Record<string, string> = {}) => app.inject({ method: 'GET', url, headers: { ...headers, ...extra } })
const post = (url: string, payload: Record<string, unknown>) => app.inject({ method: 'POST', url, headers, payload })
const opened = async (query = ''): Promise<PublishedForm> => (await get(`/v1/forms/ticket${query}`)).json()

describe('the forms in the language asked for', () => {
  // The menu is the first thing a German reader sees of a form, and it
  // reads every bundle on its own. Watched failing with the language left
  // out of the reading of each form: the titles stayed English.
  test('the menu names each form and its group in it, and as published where the form has none', async () => {
    const named = async (query: string) => (await get(`/v1/forms${query}`)).json<FormMenu>().forms.map(({ id, title, group }) => [id, title, group])
    expect(await named('?language=de-CH')).toEqual([
      ['customer', 'Kundschaft', 'People'],
      ['ticket', 'Meldung', 'Verkauf'],
    ])
    const published = [
      ['customer', 'Customer', 'People'],
      ['ticket', 'Ticket', 'Sales'],
    ]
    expect(await named('')).toEqual(published)
    expect(await named('?language=fr')).toEqual(published)
  })

  // Every name the answer holds, the other forms' among them: a German form
  // whose lookup offers "Open Customer" is half a form in each language.
  // Watched failing with the other forms read as published.
  test('a form names everything of its own in it, and the forms its lookups open in', async () => {
    const german = await opened('?language=de')
    expect(german.form.title).toBe('Meldung')
    expect(german.form.model.fields.map((field) => field.label)).toEqual(['Id', 'Kunde', 'Notiz', 'Status'])
    expect(german.form.layouts?.[0]?.nodes.map((node) => (node as { label?: unknown }).label)).toContain('Meldung')
    expect(german.list?.views).toEqual([
      { name: 'Offene', published: 'Open', filter: [{ field: 'status', op: 'equals', value: 'open' }], sort: [], default: true },
    ])
    expect(german.moves?.labels).toEqual([{ state: 'open', label: 'Offen' }])
    expect(german.opens).toEqual([{ field: 'customer', forms: [{ id: 'customer', title: 'Kundschaft' }] }])
  })

  // What a person may do is decided the same in every language: an offer
  // that differed by it would be a policy nobody wrote.
  test('a form offers and allows the same in it as in any other', async () => {
    const wordless = ({ form, list, moves, opens, ...rest }: PublishedForm) => ({
      ...rest,
      fields: form.model.fields.map(({ label: _label, ...field }) => field),
      list: list === null ? null : { ...list, views: list.views.map(({ name: _name, published: _published, ...view }) => view) },
      moves: moves?.moves,
      opens: opens.map(({ field, forms }) => ({ field, forms: forms.map(({ id }) => id) })),
    })
    const [english, german] = [await opened(), await opened('?language=de')]
    expect(german.form).not.toEqual(english.form)
    expect(wordless(german)).toEqual(wordless(english))
  })

  // The browser sends Accept-Language whatever the page it is on speaks, so
  // reading it would put German labels on an English page nobody asked for
  // it (0242). Held here, since a server that grew the habit would look
  // helpful.
  test('is never taken from a header', async () => {
    const asks = { 'accept-language': 'de-CH,de;q=0.9' }
    expect((await get('/v1/forms', asks)).json<FormMenu>().forms.map((form) => form.title)).toEqual(['Customer', 'Ticket'])
    expect((await get('/v1/forms/ticket', asks)).json<PublishedForm>().form.title).toBe('Ticket')
  })

  // A mistake is said rather than answered in English, and before the form
  // is read: watched failing with a tag that is none passed on.
  test('is refused where it is no language tag, on every route that takes one', async () => {
    for (const query of ['?language=', '?language=de_CH', '?language=de&language=en', '?language=de,en;q=0.8']) {
      for (const url of ['/v1/forms', '/v1/forms/ticket', '/v1/forms/none']) {
        const refused = await get(`${url}${query}`)
        expect([refused.statusCode, refused.json()], `${url}${query}`).toEqual([
          400,
          { code: 'invalid-request', message: 'The language is one language tag, such as "de" or "de-CH".' },
        ])
      }
    }
    const refused = await post('/v1/forms/ticket/records/export', { language: 'de_CH' })
    expect([refused.statusCode, refused.json().code]).toEqual([400, 'invalid-request'])
  })
})

describe('a file in the language asked for', () => {
  const file = async (query: Record<string, unknown> = {}) => (await post('/v1/forms/ticket/records/export', query)).body.replace('\uFEFF', '').split('\r\n')

  // The file is of the grid the person sees, so it is headed by the words
  // that grid is; its cells are what the database holds, a state among
  // them, or a file could not be read back. Watched failing with the header
  // made of the published form.
  test('is headed in it, and holds the stored values', async () => {
    expect(await file({ language: 'de' })).toEqual(['Id,Kunde,Kunde (key),Notiz,Status', '5,Muster AG,k1:7,call back,open', ''])
    expect(await file()).toEqual(['Id,Customer,Customer (key),Note,Status', '5,Muster AG,k1:7,call back,open', ''])
  })

  // Download CSV then Import CSV (0185): the file says its own language by
  // its header, whoever imports it, so the check is told none. Watched
  // failing with the header read by the published words: every German
  // column was `unmatched`, and the file refused for want of a customer.
  test('is read back by the header it was made with, in either language', async () => {
    for (const query of [{ language: 'de' }, {}]) {
      const [header, line] = await file(query)
      const checked = await post('/v1/forms/ticket/records/check-lines', {
        headers: (header as string).split(','),
        lines: [{ line: 2, cells: (line as string).split(',') }],
      })
      expect(checked.statusCode, checked.body).toBe(200)
      expect(checked.json<LinesChecked>().columns.map((column) => (column.written ? column.target.field : column.reason))).toEqual([
        'id',
        'label',
        'customer',
        'note',
        'status',
      ])
    }
  })

  // A sentence about a column names it as the file does: a German file told
  // that Customer is missing sends its person looking for a column it never
  // had.
  test('is refused in the words of its header', async () => {
    const checked = await post('/v1/forms/ticket/records/check-lines', { headers: ['Id', 'Notiz', 'Status'], lines: [{ line: 2, cells: ['5', 'x', 'open'] }] })
    expect([checked.statusCode, checked.json().problems]).toEqual([
      422,
      ['Kunde (customer): every record this form creates needs it, and no column of the file writes it.'],
    ])
  })
})

// A version published before 0030 has no presentation, so no words to be
// in another language: it is served as published, never an error.
test('a version from before presentations is served as it was published', async () => {
  const { form, bindings } = generateForm(SNAPSHOT, { ...CUSTOMER, formId: 'plain' })
  await store.publish('plain', null, { format: 1, connection: 'erp', form, bindings, policy: CUSTOMER_POLICY, snapshot: SNAPSHOT })
  expect((await get('/v1/forms/plain?language=de')).json<PublishedForm>().form.title).toBe('Customer')
  expect((await post('/v1/forms/plain/records/export', { language: 'de' })).statusCode).not.toBe(400)
})
