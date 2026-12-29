import { createDataClient } from '@formancy/data-client'
import type { FormRecord, PublishedForm } from '@formancy/data-client'
import type { FormSchema } from '@formancy/spec'
import { describe, expect, test } from 'vitest'
import { createSaveSet } from './save-set.js'
import type { TogetherForm } from './save-set.js'
import { createSession } from './session.js'

/*
 * What the host page writes of a lookup narrowed by its record (0191,
 * 0193), without a server: the visit's Town told its Region, in spec 7,
 * over real sessions and their real engines, and a client whose every
 * request a fake `fetch` answers here and records. The page's journey
 * through the real server is narrowed.test.tsx's, which needs Docker;
 * these are what the page sends and holds, which need no database to
 * show, and which the fake server answers in ways the parity fixture
 * never does -- a region in another spelling:
 *
 * - a person's change of the Region clears the Town by taking its key out
 *   of the form (formancy.ai 0253), so an update says the Town is cleared,
 *   or the record would keep the town of the old region (data-client's writing.ts);
 * - a save settled with the Region in its stored spelling keeps the Town,
 *   whatever order the answer lists them in (session.ts);
 * - a together row's two forms, one per renderer, stay one draft when the
 *   Region changes in either (save-set.ts).
 *
 * The file asks no database: run alone, without the suite's global
 * setup, it starts none.
 */

const FIELDS = [
  { key: 'id', type: 'number', label: 'Id' },
  { key: 'region', type: 'select', label: 'Region', optionsSource: 'regions', widget: 'typeahead' },
  { key: 'town', type: 'select', label: 'Town', optionsSource: 'towns', widget: 'typeahead', optionsReads: ['region'] },
  { key: 'note', type: 'text', label: 'Note' },
] as const

function formOf(fields: ReadonlyArray<{ key: string }>): FormSchema {
  return {
    specVersion: '7',
    id: 'visits',
    title: 'Visit',
    model: { fields },
    // Id is written by the database, as the generator draws it.
    logic: { rules: [{ target: 'id', kind: 'disabled', cel: 'true' }] },
    layouts: [{ name: 'default', nodes: fields.map((field) => ({ kind: 'field', path: field.key })) }],
  } as unknown as FormSchema
}

/** The visit form as the server serves it to a clerk who may create and update every answer but the id. */
const VISIT = {
  form: formOf(FIELDS),
  operations: ['read', 'create', 'update'],
  readable: FIELDS.map((field) => field.key),
  list: null,
  deleting: null,
  copied: null,
  versions: null,
  writable: { create: ['region', 'town', 'note'], update: ['region', 'town', 'note'] },
  moves: null,
  opens: [],
  together: null,
  actions: [],
  bulk: { delete: false, update: null, create: false },
} as unknown as PublishedForm

/** The same visit as a trip's together child (0155): Trip names the record its rows are saved with. */
const TRIP = { key: 'trip', type: 'select', label: 'Trip', optionsSource: 'trips' } as const
const VISIT_ROW = {
  ...VISIT,
  form: formOf([...FIELDS, TRIP]),
  readable: [...FIELDS, TRIP].map((field) => field.key),
  writable: { create: ['region', 'town', 'note', 'trip'], update: ['region', 'town', 'note', 'trip'] },
} as unknown as PublishedForm

const VISITS = {
  child: {
    form: 'visits',
    field: 'trip',
    together: { min: 0, max: 10, created: { create: true }, saved: { create: true, update: true, delete: true } },
  },
  menu: { id: 'visits', title: 'Visit' },
  definition: VISIT_ROW,
} as unknown as TogetherForm

/** A visit to Northport in the north, as stored. */
const STORED: FormRecord = { record: 'k1:1', version: '1', answers: { id: 1, region: 'N', town: 'northport', note: 'first' } }

/** Every write's body, by its route's last segment; `answered` is what an update's answer lists, in its order. */
function serverOf(answered: (sent: Record<string, unknown>) => Record<string, unknown> = (sent) => ({ id: 1, ...sent })) {
  const writes: Array<{ route: string; body: { answers?: Record<string, unknown> } }> = []
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const path = new URL(input instanceof Request ? input.url : String(input), 'http://host.test').pathname
    const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { answers?: Record<string, unknown> }
    if (path === '/v1/forms/trips/records/list' || path === '/v1/forms/visits/records/list') {
      return Response.json({ rows: [{ ...STORED, answers: { ...STORED.answers, trip: 'k9:1' } }], hasMore: false, next: null })
    }
    const route = path.slice(path.lastIndexOf('/') + 1)
    writes.push({ route, body })
    if (route === 'update') return Response.json({ record: 'k1:1', version: '2', answers: answered(body.answers ?? {}) })
    if (route === 'create') return Response.json({ record: 'k1:2', version: '1', answers: { id: 2, ...body.answers } })
    throw new TypeError('Failed to fetch')
  }
  return { writes, client: createDataClient({ token: () => 'a-token', fetch }) }
}

/** The answers an engine holds, as the renderer hands them to a save. */
const answersOf = (session: ReturnType<typeof createSession>): Record<string, unknown> =>
  structuredClone(session.opened().engine.value()) as Record<string, unknown>

describe('a town narrowed by its region, written without a server', () => {
  // The Region changed clears the Town by taking its key out of the form
  // (formancy.ai 0253), and an update leaves a column it is sent no answer
  // for as it is (0117): sent as the form holds it, the save would keep
  // Northport, the server would check it under the south (0191) and
  // refuse it on a Town the person sees empty, and the person could save
  // the south with no town only by picking one and clearing it again.
  test('an update sends the town the region’s change cleared as cleared', async () => {
    const { writes, client } = serverOf()
    const session = createSession({ client, formId: 'visits', definition: VISIT, renderer: 'react' })
    session.open(STORED)
    session.opened().engine.setValue(['region'], 'S')
    // Cleared by the engine, as 0253 says, or this case would show nothing.
    expect(answersOf(session)).toEqual({ id: 1, region: 'S', note: 'first' })
    const result = await session.save({ ok: true, data: answersOf(session) })
    expect(result?.kind).toBe('saved')
    expect(writes.map((write) => [write.route, write.body.answers])).toEqual([['update', { region: 'S', town: null, note: 'first' }]])
  })

  // A copy of the visit, as Duplicate opens one, is a new record: it has
  // no town to clear, and an answer a create is not sent is no answer,
  // which a column's default fills. A null sent for the town the copy
  // started with would write NULL over that default.
  test('a create sends no town where the region’s change cleared the one its copy held', async () => {
    const { writes, client } = serverOf()
    const session = createSession({ client, formId: 'visits', definition: VISIT, renderer: 'react' })
    session.open({ record: null, version: null, answers: { region: 'N', town: 'northport', note: 'first' } })
    session.opened().engine.setValue(['region'], 'S')
    await session.save({ ok: true, data: answersOf(session) })
    expect(writes.map((write) => [write.route, write.body.answers])).toEqual([['create', { region: 'S', note: 'first' }]])
  })

  // A save's stored answers are set back in one write at the root
  // (session.ts): set answer by answer in the order the answer lists them,
  // the Town first and then the Region in its stored spelling, the
  // Region's write would clear the Town the record still holds, and the
  // form would show the visit no town after a save of its note.
  test('a save that answers the region in its stored spelling keeps the town', async () => {
    const { client } = serverOf((sent) => ({ id: 1, town: sent['town'], region: 'n', note: sent['note'] }))
    const session = createSession({ client, formId: 'visits', definition: VISIT, renderer: 'react' })
    session.open(STORED)
    session.opened().engine.setValue(['note'], 'second')
    const result = await session.save({ ok: true, data: answersOf(session) })
    expect(result?.kind).toBe('saved')
    expect(answersOf(session)).toEqual({ id: 1, region: 'n', town: 'northport', note: 'second' })
  })

  // A together row is drawn by both renderers, one form each, and its
  // change is taken from the first (save-set.ts). The Region changed in
  // either clears its own Town by removing it; copied to the other form as
  // the answers that differ, over what the other holds, the old town would
  // stay there beside the new region: a change made in Angular would send
  // React's stale Northport, refused on a Town Angular shows empty.
  test.each(['react', 'angular'] as const)(
    'a row’s region changed in the %s form clears the town in both, and its update sends the town cleared',
    async (renderer) => {
      const { client } = serverOf()
      const set = createSaveSet({ client, formId: 'trips', parentNoun: 'trip', forms: () => [VISITS] })
      const child = set.child(VISITS, 'visits~trip', 'k9:1')
      await set.list(child)
      const [row] = child.rows
      if (row === undefined) throw new Error('the trip has no visit')
      const drafts = set.drafts(child, row)
      const changed = drafts.find((draft) => draft.renderer === renderer)
      changed?.opened().engine.setValue(['region'], 'S')
      expect(drafts.map((draft) => [draft.renderer, answersOf(draft)])).toEqual([
        ['react', { id: 1, region: 'S', note: 'first' }],
        ['angular', { id: 1, region: 'S', note: 'first' }],
      ])
      const taken = set.rows.take('k9:1')
      expect(taken?.body).toEqual([
        { form: 'visits', field: 'trip', changes: [{ update: { record: 'k1:1', version: '1', answers: { region: 'S', town: null, note: 'first' } } }] },
      ])
    },
  )
})
