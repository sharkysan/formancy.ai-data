import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { PREFIX } from '@formancy/data-live-demo/worker'
import { ROUTE_OPERATIONS } from '@formancy/data-server'
import { LIST_PAGE_SIZE, recordKey } from '@formancy/data-client'
import { demoSession } from './demo.js'
import { demoDoor } from './test-demo.js'
import { applyCondition, listsApplied, listsSent } from './test-filter.js'
import {
  answer,
  answeredOnce,
  chooseCustomer,
  chooseForm,
  chooseRenderer,
  createdBy,
  dataRows,
  exportButton,
  exportLine,
  gridSection,
  gridStatus,
  keeping,
  load,
  loaded,
  mount,
  newRecord,
  rendered,
  said,
  save,
  searchFor,
  searchRecords,
  showChild,
  shows,
  signIn,
  signInAs,
  stamp,
  statuses,
  tokenOf,
} from './test-host.js'
import type { Saved, User } from './test-host.js'
import { chooseBlob, linesButton, linesRegion, STEPS } from './test-lines-page.js'
import { losingWrites } from './test-network.js'
import { EDGES, ENGINES, startPlane, TOKENS } from './test-plane.js'
import { askClose, closed, openOrderIn, runIt } from './test-acting.js'
import { createWithLine } from './test-rows.js'
import type { Sent } from './test-fetch.js'
import type { Plane } from './test-plane.js'

/*
 * What the page sends, read off the wire after a whole journey through the
 * workspace: the mirror of the studio's rule (0024) -- the host page speaks
 * the runtime plane and nothing else -- and the client's promises about the
 * token and the tenant, held where a host would break them, in the page
 * (0029, 0047).
 *
 * The routes are the server's own table, `ROUTE_OPERATIONS`, read from the
 * package rather than listed here: a route the server adds is one the page
 * may send, and one the page sends that the table does not have fails --
 * the delete route included, which the page sends since 0053, from its
 * confirmation in place, the export, since 0080, from Download CSV, a
 * run of an action, since 0162, from the action's confirmation, a
 * deletion of chosen records, since 0174, from Delete the chosen…, a
 * change of them, since 0176, from Change the chosen…, and a file's lines
 * checked, created and their lost answer asked for, since 0185, from
 * Import CSV.
 *
 * And through both doors the page has: its own origin, as a host serves
 * it, and the live demo's path, behind the demo's Worker (0070), where the
 * page asks the Worker for its people and a sign-in and then speaks the
 * same routes under its base -- the token still in the header alone.
 */

let plane: Plane

beforeAll(async () => {
  plane = await startPlane({
    children: true,
    deletes: true,
    demo: true,
    versions: true,
    saves: true,
    actions: true,
    bulk: ['removable'],
    changes: ['removable'],
    lines: ['order'],
  })
})

afterAll(async () => {
  await plane?.close()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
})

/** `METHOD /v1/forms/:id/lookups/:source/query` as a pattern a sent request's method and path match. */
function pattern(route: string): RegExp {
  const [method, path] = route.split(' ')
  const segments = (path ?? '').split('/').map((segment) => (segment.startsWith(':') ? '[^/]+' : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  return new RegExp(`^${String(method)} ${segments.join('/')}$`)
}

const ROUTES = Object.entries(ROUTE_OPERATIONS).map(([route, operation]) => ({ route, operation, matches: pattern(route) }))

/** Every key anywhere in a parsed body, nested ones included. */
function keys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keys)
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, inner]) => [key, ...keys(inner)])
}

/** The data rows of the Records grid, each as its cells' text. */
function recordRows(): HTMLElement[] {
  const grid = within(gridSection('Records')).getByRole('grid', { name: 'Records' })
  return dataRows(grid)
}

/** The price's React paper, and a control of it by its name: the shared helpers' paper is the order's. */
const pricePaper = (): HTMLElement => within(screen.getByRole('region', { name: 'React' })).getByRole('form', { name: 'Price, React' })
const priceControl = (name: string): HTMLInputElement => within(pricePaper()).getByLabelText<HTMLInputElement>(name, { exact: true })

/**
 * A price through the page, in React: created, its amount changed, and
 * changed from a date (0115) -- a form whose tenant is a column of its own,
 * which a renderer submits with every save (0117).
 */
async function priceJourney(user: User, price: string): Promise<void> {
  await chooseForm(user, price)
  await newRecord(user)
  await waitFor(() => expect(priceControl('Product no')).toBeTruthy(), { timeout: 15_000 })
  await user.type(priceControl('Product no'), String(8000 + Math.floor(Math.random() * 1000)))
  fireEvent.change(priceControl('Valid from'), { target: { value: '2026-01-01' } })
  await user.type(priceControl('Amount'), '9.5')
  await user.click(within(pricePaper()).getByRole('button', { name: 'Save' }))
  const record = await createdBy('React')
  await load(user, record)
  await loaded(record, 'Price')
  await user.clear(priceControl('Amount'))
  await user.type(priceControl('Amount'), '10')
  await user.click(within(pricePaper()).getByRole('button', { name: 'Save' }))
  await said('React', /^Saved\.$/)
  await user.click(screen.getByRole('button', { name: 'Change from a date' }))
  await screen.findByRole('heading', { level: 3, name: `Next version of ${recordKey(record)}` }, { timeout: 15_000 })
  fireEvent.change(priceControl('Valid from'), { target: { value: '2026-07-01' } })
  await user.click(within(pricePaper()).getByRole('button', { name: 'Save' }))
  // The next version is a record of its own: created, and what the detail shows.
  let next = ''
  await waitFor(
    () => {
      next =
        statuses('React')
          .flatMap((text) => /^Created record (.+)\.$/.exec(text)?.[1] ?? [])
          .map(tokenOf)
          .find((token) => token !== record) ?? ''
      expect(next).not.toBe('')
    },
    { timeout: 15_000 },
  )
  await screen.findByRole('heading', { level: 3, name: `Price ${recordKey(next)}` }, { timeout: 15_000 })
}

/**
 * Two removable records deleted together through the page (0174): chosen
 * by Choose every record on this page and Delete the chosen…, and answered.
 */
async function chosenJourney(user: User, removable: string): Promise<void> {
  const note = stamp('plane-chosen')
  const made: string[] = []
  for (let n = 0; n < 2; n += 1) {
    const created = await plane.clerk.create(removable, { note })
    if (!created.ok || created.value.record === null) throw new Error('a removable record was not created')
    made.push(created.value.record)
  }
  await chooseForm(user, removable)
  await searchRecords(
    user,
    note,
    made.map((record) => record.slice(3)),
  )
  const records = gridSection('Records')
  await user.click(within(records).getByRole('button', { name: 'Choose every record on this page' }))
  await user.click(within(records).getByRole('button', { name: 'Delete the chosen…' }))
  const confirming = await screen.findByRole('region', { name: 'Delete 2 chosen Removable records?' }, { timeout: 15_000 })
  await user.click(within(confirming).getByRole('button', { name: 'Delete them' }))
  const answered = await screen.findByRole('region', { name: 'Delete 2 chosen Removable records' }, { timeout: 15_000 })
  await within(answered).findByText('Deleted 2 of 2 records.', {}, { timeout: 15_000 })
}

/**
 * Two removable records changed together through the page (0176): chosen
 * by Choose every record on this page and Change the chosen…, their note
 * ticked and typed, Continue, Change them, and answered.
 */
async function changeJourney(user: User, removable: string): Promise<void> {
  const note = stamp('plane-change')
  const made: string[] = []
  for (let n = 0; n < 2; n += 1) {
    const created = await plane.clerk.create(removable, { note })
    if (!created.ok || created.value.record === null) throw new Error('a removable record was not created')
    made.push(created.value.record)
  }
  await chooseForm(user, removable)
  await searchRecords(
    user,
    note,
    made.map((record) => record.slice(3)),
  )
  const records = gridSection('Records')
  await user.click(within(records).getByRole('button', { name: 'Choose every record on this page' }))
  await user.click(within(records).getByRole('button', { name: 'Change the chosen…' }))
  const asking = await screen.findByRole('region', { name: 'Change 2 chosen Removable records' }, { timeout: 15_000 })
  await user.click(within(asking).getByRole('checkbox', { name: 'Note' }))
  const paper = await within(asking).findByRole('form', { name: 'Values to set, React' }, { timeout: 15_000 })
  await user.type(within(paper).getByLabelText('Note', { exact: true }), `${note} changed`)
  await user.click(within(paper).getByRole('button', { name: 'Continue' }))
  const confirming = await screen.findByRole('region', { name: 'Change 2 chosen Removable records?' }, { timeout: 15_000 })
  await user.click(within(confirming).getByRole('button', { name: 'Change them' }))
  // While the change is out the region keeps the confirmation's name, so the
  // outcome is waited for by its own name rather than looked up at once.
  const answered = await screen.findByRole('region', { name: 'Change 2 chosen Removable records' }, { timeout: 15_000 })
  await within(answered).findByText('Changed 2 of 2 records.', {}, { timeout: 15_000 })
}

/**
 * The file Download CSV made read back through Import CSV (0185): its
 * columns matched, its one line checked, Create them -- whose answer the
 * page's `fetch` loses after the server created the line -- and Check
 * them, which asks the server for the answer it kept of that sending.
 */
async function linesJourney(user: User, formId: string, made: Saved): Promise<void> {
  await chooseForm(user, formId)
  await user.click(linesButton())
  await linesRegion('Create Order records from a CSV file')
  await chooseBlob(user, made.file, made.name)
  const preview = await linesRegion('Create 1 Order record?')
  await user.click(within(preview).getByRole('button', { name: 'Create them' }))
  const doubt = await linesRegion('Create 1 Order record')
  await user.click(await within(doubt).findByRole('button', { name: 'Check them' }, STEPS))
  await within(doubt).findByText('Created 1 of 1 line.', {}, STEPS)
}

/** The page's doors: its own origin on each engine, and the live demo's path, behind its Worker, signed in as tenant 1's clerk. */
const JOURNEYS = [
  ...ENGINES.map((engine) => ({ ...engine, door: 'its own origin', demo: false })),
  // The demo serves PostgreSQL alone (deploy/demo), and the base is the
  // client's, which knows no engine.
  { ...ENGINES[0], door: "the demo's path", demo: true },
]

describe.each(JOURNEYS)('what the page sends on $engine, through $door', ({ connection, formId, lines, price, demo, savedOrder, removable }) => {
  test('only runtime routes under its base, each carrying the token in the header and nowhere else, never a tenant, and only for forms the menu named', async () => {
    plane.sent.length = 0
    const words = stamp('plane')
    const door = demo ? demoDoor(plane) : undefined
    const base = door === undefined ? '' : PREFIX
    const { save: keep, saved } = keeping()
    // On its own origin the answer to the first page of a file's lines is lost, after the server created it (linesJourney).
    const losing = losingWrites(plane.fetch, { when: 'after', writes: /\/records\/create-lines$/ })
    const user = door === undefined ? mount(losing.fetch, { save: keep }) : mount(door.fetch, { base, session: demoSession(door.fetch, base), save: keep })
    // The whole journey: the menu, a form and its list, a create through a
    // lookup's search, an update, a search for what the create typed, a
    // filter on the same words (0104), kept as a view of the person's own
    // and removed (0126), the file of what they found, and its row opened --
    // its lines listed, a label resolved -- and deleted; and on its own
    // origin that file read back and created again (0185).
    if (door === undefined) await signIn(user, TOKENS.clerk)
    else await signInAs(user, 'Clara')
    await chooseForm(user, formId)
    // A list of more than a page, counted, and its last page asked for by its place (0237).
    const paged = stamp('plane-paged')
    await plane.db.insertOrders(connection, LIST_PAGE_SIZE + 1, paged)
    await searchFor(user, paged)
    await waitFor(() => expect(gridStatus('Records')?.textContent).toBe('Rows 1–50 of 51.'), { timeout: 15_000 })
    await user.click(within(gridSection('Records')).getByRole('button', { name: 'Last page' }))
    await waitFor(() => expect(gridStatus('Records')?.textContent).toBe('Rows 51–51 of 51.'), { timeout: 15_000 })
    await chooseRenderer(user)
    await newRecord(user)
    await rendered()
    await chooseCustomer(user, 'Angular', 'Muster', 'Muster AG')
    await answer(user, 'Angular', 'Order date', EDGES.orderDate)
    await answer(user, 'Angular', 'Amount', '9')
    await answer(user, 'Angular', 'Notes', words)
    await save(user, 'Angular')
    const record = await createdBy('Angular')
    await load(user, record)
    await loaded(record)
    await shows('React', 'Customer', 'Muster AG')
    await answer(user, 'React', 'Amount', '10')
    await save(user, 'React')
    await said('React', /^Saved\.$/)
    // Its own row, found by the words typed into it -- the grid shows a
    // page, and the database holds every file's orders -- and opened.
    await searchRecords(user, words, [record.slice(3)])
    await applyCondition(user, 'Records', { field: 'Notes', condition: 'contains', value: words })
    await listsApplied('Records', [`Notes contains “${words}”`])
    await waitFor(() => expect(gridStatus('Records')?.textContent).toBe('Rows 1–1. Filtered by Notes.'), { timeout: 15_000 })
    // That filter kept as the person's own view and let go again (0126), named by the words, which no other run's view holds.
    const records = gridSection('Records')
    await user.type(within(records).getByRole('textbox', { name: 'Name of your view' }), words)
    await user.click(within(records).getByRole('button', { name: 'Save as view' }))
    await within(records).findByText(`Saved your view “${words}”.`, {}, { timeout: 15_000 })
    await user.click(within(records).getByRole('button', { name: 'Remove your view' }))
    await within(records).findByText(`Removed your view “${words}”.`, {}, { timeout: 15_000 })
    await user.click(exportButton('Records'))
    await waitFor(() => expect(exportLine('Records').textContent).toBe(`Made ${formId}.csv; your browser saves it.`), { timeout: 15_000 })
    expect(saved.map((file) => file.name)).toEqual([`${formId}.csv`])
    const created = recordRows().find((row) => within(row).getAllByRole('gridcell')[0]?.textContent === record.slice(3)) as HTMLElement
    await user.click(within(created).getAllByRole('gridcell')[1] as HTMLElement)
    // Its lines are a tab beside it (0142), listed once the tab is shown.
    await showChild(user, 'Order line')
    await answeredOnce('Order line')
    await user.click(screen.getByRole('button', { name: 'Delete record' }))
    await user.click(within(screen.getByRole('region', { name: `Delete Order ${recordKey(record)}?` })).getByRole('button', { name: 'Delete it' }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 3, name: 'No record open' })).toBeTruthy(), { timeout: 15_000 })
    // An order created with a line, in one save through the order's own Save (0155).
    await createWithLine(user, savedOrder, stamp('plane-save'))
    // An order of the actions schema closed through its action (0162): its dialog answered, then Run it.
    const closing = await plane.db.insertActionOrder(connection)
    await openOrderIn(user, { connection }, closing, 'Both')
    await askClose(user, closing, 'React', stamp('plane-run'))
    await runIt(user, closing)
    await closed(closing)
    // And on its own origin a price, whose tenant is a column of its own:
    // the demo publishes no form over versions; and two records changed
    // together and two deleted, which no form of the demo's grants (0174,
    // 0176).
    if (door === undefined) await priceJourney(user, price)
    if (door === undefined) await changeJourney(user, removable)
    if (door === undefined) await chosenJourney(user, removable)
    if (door === undefined) await linesJourney(user, formId, saved[0] as Saved)

    const page: Sent[] = door === undefined ? [...plane.sent] : [...door.sent]
    const token = door === undefined ? TOKENS.clerk : String(door.tokens[0])
    const line = (request: Sent): string => `${request.method} ${request.path}`

    // On the demo's path, the page first asks the Worker for its people and
    // signs in, and nothing else of the Worker's; on its own origin it has
    // no Worker to ask.
    const session = page.filter((request) => request.path === `${PREFIX}/session`)
    expect(session.map(line)).toEqual(door === undefined ? [] : [`GET ${PREFIX}/session`, `POST ${PREFIX}/session`])
    expect(page.slice(0, session.length)).toEqual(session)
    // Every other request is under the base -- `/v1/` on its own origin,
    // `/data/demo/v1/` on the demo's path, where the Worker forwards
    // nothing else -- and is a route of the runtime plane once the base is
    // taken off.
    const api = page.slice(session.length)
    expect(api.filter((request) => !request.path.startsWith(`${base}/v1/`)).map(line)).toEqual([])
    const sent: Sent[] = api.map((request) => ({ ...request, path: request.path.slice(base.length) }))

    // Nothing but the runtime plane's routes: no whoami, no administrator
    // route. A page that asked anything else would need a role, or know
    // something, a host's person does not have.
    expect(sent.map(line).filter((said) => !ROUTES.some(({ matches }) => matches.test(said)))).toEqual([])
    // And the journey used every one of them, so the table is not satisfied
    // by a page that did less (watched failing with 0050's exception for the
    // delete route removed before the page had a control: delete unused;
    // with 0079's for the export removed before Download CSV: export
    // unused; with 0155's for the save removed before the page drew a
    // record's rows as one set: save unused on every door; and with 0161's
    // for a run removed before the page had an action's control: action
    // unused on every door). A save is sent
    // from an order created with a line through the order's own Save, and
    // carries the token in its header alone, as below. A change from a date is sent from a price on the page's own
    // origin, the tenant a column the page sends in no body since 0117
    // (watched failing with every answer sent: the tenant in the price's
    // update and in its change from a date). A deletion of chosen records is
    // sent from Delete the chosen… on the removable form since 0174, and a
    // change of them from Change the chosen… since 0176 (to be watched
    // failing in CI with the journey's changeJourney left out:
    // update-chosen unused on its own origin). The three routes of a file's
    // lines (0183) are sent from Import CSV since 0185, the answer kept of
    // a page asked for by Check them once its answer was lost (watched
    // failing with linesJourney left out: "expected [ 'check-lines',
    // 'create-lines', …(1) ] to deeply equal []" on its own origin).
    // Through the demo's door these six are the exceptions: the demo
    // publishes no form over versions, and none of its forms grants a
    // deletion, a change or a create of a file's lines --
    // apps/live-demo/src/image/forms.ts writes no `bulk` -- so the page
    // there never offers Delete the chosen…, Change the chosen… or Import
    // CSV. A count (0236) is sent for a list of more than a page since
    // 0237, through both doors.
    const UNSENT: ReadonlySet<string> = new Set(
      door === undefined ? [] : ['supersede', 'delete-chosen', 'update-chosen', 'check-lines', 'create-lines', 'create-lines-answer'],
    )
    expect(
      ROUTES.filter(({ matches, operation }) => !UNSENT.has(operation) && !sent.some((request) => matches.test(line(request)))).map(
        ({ operation }) => operation,
      ),
    ).toEqual([])
    // Only the forms the menu named: a form is asked for by the id the
    // server listed, never one the page made up.
    const menu = sent.find((request) => line(request) === 'GET /v1/forms')
    expect(menu).toBeDefined()
    const named = new Set(((await plane.clerk.forms()) as { ok: true; value: { forms: Array<{ id: string }> } }).value.forms.map((form) => form.id))
    const asked = new Set(sent.flatMap((request) => /^\/v1\/forms\/([^/]+)/.exec(request.path)?.[1] ?? []).map(decodeURIComponent))
    expect([...asked].filter((id) => !named.has(id))).toEqual([])
    expect(asked.has(lines)).toBe(true)

    // The token in the Authorization header of every request, and in no URL
    // and no body: a URL is in every proxy's log, a body in every dump.
    for (const request of sent) {
      expect({ request: line(request), authorization: request.headers['authorization'] }).toEqual({ request: line(request), authorization: `Bearer ${token}` })
    }
    for (const request of page) {
      expect(request.url).not.toContain(token)
      expect(request.body ?? '').not.toContain(token)
    }

    // The tenant is the token's, never the form's or the page's: no body
    // names one, at any depth (0011, 0029).
    const tenants = page.flatMap((request) =>
      keys(JSON.parse(request.body ?? '{}'))
        .filter((key) => /tenant/i.test(key))
        .map((key) => `${line(request)}: ${key}`),
    )
    expect(tenants).toEqual([])
    // Nor any field this person writes in no operation, by the server's own
    // answer (0117): each write of the price's names only what one of its
    // writes accepts -- not the end, nor the note the clerk only reads.
    if (door === undefined) {
      const opened = await plane.clerk.form(price)
      const writable = opened.ok ? new Set([...(opened.value.writable.create ?? []), ...(opened.value.writable.update ?? [])]) : new Set<string>()
      const writes = sent.filter(
        (request) =>
          request.path.startsWith(`/v1/forms/${price}/records/`) &&
          request.method === 'POST' &&
          !request.path.endsWith('/read') &&
          !request.path.endsWith('/list'),
      )
      expect(writes.map((request) => request.path.slice(`/v1/forms/${price}/records/`.length))).toEqual(['create', 'update', 'supersede'])
      const unwritten = writes.flatMap((request) =>
        Object.keys((JSON.parse(request.body ?? '{}') as { answers?: object }).answers ?? {})
          .filter((key) => !writable.has(key))
          .map((key) => `${line(request)}: ${key}`),
      )
      expect({ writable: writable.size > 0, unwritten }).toEqual({ writable: true, unwritten: [] })
    }

    // The filter travels as the search does (0104): in the body of the list
    // that answered it and of the file made after it, and its words in no
    // URL (watched failing with the export sent without it: no export body
    // held the condition).
    const condition = { field: 'notes', op: 'contains', text: words }
    expect(listsSent(sent, formId).some(({ body }) => JSON.stringify(body.filter) === JSON.stringify([condition]))).toBe(true)
    const files = sent
      .filter((request) => request.path === `/v1/forms/${formId}/records/export`)
      .map((request) => JSON.parse(request.body ?? '{}') as { filter?: unknown })
    expect(files.map((body) => body.filter)).toEqual([[condition]])
    expect(page.filter((request) => request.url.includes(words)).map(line)).toEqual([])
  })
})
