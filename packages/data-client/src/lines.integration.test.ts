import { randomBytes } from 'node:crypto'
import { EMPTY_PRESENTATION, REQUEST_BODY_MAX_BYTES } from '@formancy/data-core'
import type { FieldBinding, FormPolicy, LineCheck, LinesBody } from '@formancy/data-core'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createDataClient } from './client.js'
import type { DataClient, Refusal } from './client.js'
import { isUnknownLines, readLinesFile } from './lines.js'
import type { LinesFile, UnknownLines } from './lines.js'
import { ENGINES, startPlane } from './test-plane.js'
import type { Plane } from './test-plane.js'

/*
 * A CSV file's lines through the client, on both engines (0183): read in
 * the page by `readLinesFile`, cut into pages, checked and then created
 * across real HTTP into the real server and its drivers, each line a
 * create of its own; and a page whose answer was lost settled by what the
 * server kept of it, or by a read of each line, never by sending it again.
 * What a line's create answers is the database's and the server's own,
 * held by data-server's e2e-lines on both engines; what is held here is
 * what the client sends and how it reads the answers the real server
 * gives.
 *
 * Over `sales.employee`, whose key the file gives -- once with its manager
 * a plain column, once with it the lookup onto the employees' own table --
 * and `sales.order`, whose key the database numbers, each published here
 * with a grant of `bulk.create` to clerks. Employees, because no other file of this
 * package reads them: every file shares the run's databases, and a
 * customer created here would be one more in another file's lookup.
 */

let plane: Plane

/** The administrator's plane, as a studio asks it: the answer, or a failure saying what it answered. */
async function admin(path: string, body: unknown): Promise<Record<string, unknown>> {
  const response = await fetch(`${plane.base}${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${plane.tokens.admin}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const parsed = (await response.json()) as Record<string, unknown>
  if (!response.ok) throw new Error(`${path} answered ${String(response.status)}: ${JSON.stringify(parsed)}`)
  return parsed
}

/** Proposes `request` on `connection` as `formId` and publishes it as proposed: clerks read and create, and create from a file, within their tenant where `rowFilters` says. */
async function published(
  connection: string,
  formId: string,
  request: Record<string, unknown>,
  rowFilters: FormPolicy['rowFilters'],
  lookups: FormPolicy['lookups'],
) {
  const { form, bindings, snapshot, generation } = await admin('/v1/form-proposals', { connection, formId, title: formId, ...request })
  const clerks = ['clerk']
  const policy: FormPolicy = {
    version: 1,
    operations: { read: clerks, create: clerks, update: [] },
    fields: Object.fromEntries(
      (bindings as { fields: FieldBinding[] }).fields.map((binding) => [binding.field, { read: clerks, write: binding.writes.create ? clerks : [] }]),
    ),
    rowFilters,
    lookups,
    bulk: { create: { roles: clerks } },
  }
  await admin(`/v1/forms/${formId}/versions`, {
    expectedBase: null,
    bundle: { format: 2, connection, generation, base: form, presentation: EMPTY_PRESENTATION, form, bindings, policy, snapshot },
  })
}

beforeAll(async () => {
  plane = await startPlane()
  for (const { connection } of ENGINES) {
    await published(connection, `${connection}-filed-employee`, { root: { schema: 'sales', name: 'employee' }, lookups: [] }, [], {})
    // The manager a lookup onto the same table, the field the generator names `employee` after it; any employee may be one.
    await published(
      connection,
      `${connection}-filed-team`,
      { root: { schema: 'sales', name: 'employee' }, lookups: [{ foreignKey: 'fk_employee_manager', display: ['name'] }] },
      [],
      { employee: [] },
    )
    await published(
      connection,
      `${connection}-filed-order`,
      { root: { schema: 'sales', name: 'order' }, lookups: [{ foreignKey: 'fk_order_customer', display: ['name'] }] },
      [{ column: 'tenant_id', attribute: 'tenant' }],
      { customer: [{ column: 'tenant_id', attribute: 'tenant' }] },
    )
  }
})

afterAll(async () => {
  await plane?.close()
})

function expectOk<T>(outcome: { ok: true; value: T } | Refusal | { ok: false }): T {
  if (!outcome.ok) throw new Error(`expected success, got ${JSON.stringify(outcome)}`)
  return (outcome as { value: T }).value
}

/** `text` read as the page reads a file a person chose, and its one page. */
async function onePage(text: string): Promise<LinesBody> {
  const read: LinesFile | { ok: false; message: string } = await readLinesFile(new Blob([text]))
  if (!read.ok) throw new Error(read.message)
  expect(read.refused).toEqual([])
  expect(read.pages).toHaveLength(1)
  return read.pages[0] as LinesBody
}

/** The last segment of each route asked since `since`: what the client sent, in order. */
const askedSince = (since: number): string[] => plane.sent.slice(since).map((sent) => new URL(sent.url).pathname.split('/').at(-1) ?? '')

/**
 * A client whose `create-lines` answer is lost: `before` the request
 * reaches the server, or `after` the server has answered it whole -- a
 * proxy's cut, between page and server. Every other request is the
 * plane's.
 */
function losing(when: 'before' | 'after'): DataClient {
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.endsWith('/records/create-lines')) return plane.fetch(input, init)
    if (when === 'after') await (await plane.fetch(input, init)).arrayBuffer()
    throw new TypeError('fetch failed')
  }
  return createDataClient({ token: () => plane.tokens.clerk, base: plane.base, fetch })
}

function expectUnknown(outcome: { ok: boolean }): UnknownLines {
  if (!isUnknownLines(outcome)) throw new Error(`expected a page nobody can say what became of, got ${JSON.stringify(outcome)}`)
  return outcome
}

describe.each(ENGINES)('a file’s lines through the client on $engine', ({ connection }) => {
  const employees = `${connection}-filed-employee`
  const team = `${connection}-filed-team`
  const orders = `${connection}-filed-order`

  // The file Download CSV made, read back by the page's reader, is checked
  // with every column written to the field the export headed it by and
  // every line a create the server would plan, by the token its key makes:
  // the client sends the cells as the reader made them, and the export's
  // own headers are the map.
  test('a file the export made is read back and checked, every column written', async () => {
    const client = plane.client()
    const exported = expectOk(await client.exportRecords(employees))
    const read = await readLinesFile(exported.file)
    if (!read.ok) throw new Error(read.message)
    expect(read.pages.length).toBe(1)
    const checked = expectOk(await client.checkLines(employees, read.pages[0] as LinesBody))
    expect(checked.columns.map((column) => column.written)).toEqual(read.headers.map(() => true))
    expect(checked.lines.length).toBeGreaterThanOrEqual(3)
    expect(checked.lines.filter((line) => line.status !== 200 || !('record' in line) || line.record === null)).toEqual([])
  })

  // Checked, then created, each line a create of its own in the order
  // sent: the check says what it can -- a line no codec takes refused by
  // its line, every other plannable, by the token its key makes; the
  // create says what the database did -- a key already stored refused by
  // its line, and the others created, the last naming as its manager the
  // employee the first line created, in its own transaction before it.
  test('a page is checked, then created each line on its own, and a line refused is named by its line', async () => {
    const client = plane.client()
    const page = await onePage('id,name,manager_id\r\n7001,Lines Ada,\r\n1,Lines twice,\r\nseven,Lines unread,\r\n7002,"Lines, Grace",7001\r\n')
    const checked = expectOk(await client.checkLines(employees, page))
    expect(checked.columns.map(({ header, written }) => [header, written])).toEqual([
      ['id', true],
      ['name', true],
      ['manager_id', true],
    ])
    const tokens = checked.lines.map((line) => ('record' in line ? line.record : null))
    expect(checked.lines.map(({ line, status }) => [line, status])).toEqual([
      [2, 200],
      [3, 200],
      [4, 422],
      [5, 200],
    ])
    expect(checked.lines[2]).toMatchObject({ body: { code: 'invalid-values', fieldErrors: [{ field: 'id' }] } })

    const created = expectOk(await client.createLines(employees, page))
    expect(created).toMatchObject([
      { line: 2, outcome: { ok: true, value: { record: tokens[0], answers: { name: 'Lines Ada', manager_id: null } } } },
      { line: 3, outcome: { ok: false, status: 422, code: 'unique-violation' } },
      { line: 4, outcome: { ok: false, status: 422, code: 'invalid-values', fieldErrors: [{ field: 'id' }] } },
      { line: 5, outcome: { ok: true, value: { record: tokens[3], answers: { name: 'Lines, Grace', manager_id: 7001 } } } },
    ])
    expect(expectOk(await client.read(employees, tokens[1] ?? ''))).toMatchObject({ answers: { name: 'Ada' } })
  })

  // A manager chosen through the lookup onto the employees' own table may
  // be the employee an earlier line of the same page creates. The page's
  // one check runs before any line is created, so the server asks the
  // lookup again for that line just before its insert, as a create of it
  // alone after the first would be, and it is created: each line its own
  // transaction, the first committed before the second is checked
  // (watched failing with every token the page's check rejects refused
  // there: line 3 refused `invalid-values`). A manager no line creates is
  // refused by that same check, by its line; a check of the page, which
  // creates nothing, cannot tell the two apart and refuses neither.
  test('a line names as its manager, through the lookup, the employee an earlier line of its page creates', async () => {
    const client = plane.client()
    const page = await onePage('id,name,employee (key)\n7041,Lines Lead,\n7042,Lines Report,k1:7041\n7043,Lines Orphan,k1:7049\n')
    const checked = expectOk(await client.checkLines(team, page))
    expect(checked.columns.map(({ header, written }) => [header, written])).toEqual([
      ['id', true],
      ['name', true],
      ['employee (key)', true],
    ])
    expect(checked.lines.map(({ line, status }) => [line, status])).toEqual([
      [2, 200],
      [3, 200],
      [4, 200],
    ])
    const created = expectOk(await client.createLines(team, page))
    expect(created).toMatchObject([
      { line: 2, outcome: { ok: true, value: { answers: { name: 'Lines Lead', employee: null } } } },
      { line: 3, outcome: { ok: true, value: { answers: { name: 'Lines Report', employee: 'k1:7041' } } } },
      { line: 4, outcome: { ok: false, status: 422, code: 'invalid-values', fieldErrors: [{ field: 'employee' }] } },
    ])
  })

  // A page whose answer was lost after the server created its lines is
  // settled by the answer the server kept for that sending, asked by the
  // page as sent and its write id: each line `kept`, with what its create
  // answered, and the page never sent again. With no answer kept -- a
  // write id this server never kept, as after a restart -- each line is
  // read by the token its check named, and is there (watched failing with
  // the kept answer asked by a new write id: no line settled as kept).
  test('a page’s lost answer is settled by the answer the server kept, and nothing is sent again', async () => {
    const client = losing('after')
    const page = await onePage('id,name\n7011,Lines kept\n7012,Lines kept too\n')
    const checks: LineCheck[] = expectOk(await client.checkLines(employees, page)).lines
    const since = plane.sent.length
    const unknown = expectUnknown(await client.createLines(employees, page))
    expect(unknown).toMatchObject({ status: 0, origin: 'transport', page })

    const settled = await client.reconcileLines(employees, unknown, checks)
    expect(settled).toMatchObject([
      { line: 2, reconciliation: { ok: true, state: 'kept', outcome: { ok: true, value: { record: (checks[0] as { record: string }).record } } } },
      { line: 3, reconciliation: { ok: true, state: 'kept', outcome: { ok: true, value: { record: (checks[1] as { record: string }).record } } } },
    ])
    expect(askedSince(since)).toEqual(['create-lines', 'create-lines-answer'])
    const ids = plane.sent.slice(since).map((sent) => sent.headers['formancy-write-id'])
    expect(ids[1]).toBe(unknown.writeId)
    expect(ids[0]).toBe(unknown.writeId)

    const gone = plane.sent.length
    const read = await client.reconcileLines(employees, { ...unknown, writeId: randomBytes(16).toString('hex') }, checks)
    expect(read.map(({ line, reconciliation }) => [line, reconciliation.ok && reconciliation.state])).toEqual([
      [2, 'present'],
      [3, 'present'],
    ])
    expect(askedSince(gone)).toEqual(['create-lines-answer', 'read', 'read'])
  })

  // A page lost before it reached the server: nothing was kept, so a line
  // whose key the file gives is read, and is absent -- creating it again
  // is safe, since its key stops a second row -- and an order, whose key
  // the database numbers, is `unverifiable` without a request: no read
  // can find a record nobody can name.
  test('a page lost before the server: a line the file keys is read absent, and one the database numbers is unverifiable unasked', async () => {
    const client = losing('before')
    const page = await onePage('id,name\n7021,Lines never sent\n')
    const checks = expectOk(await client.checkLines(employees, page)).lines
    const since = plane.sent.length
    const unknown = expectUnknown(await client.createLines(employees, page))
    expect(await client.reconcileLines(employees, unknown, checks)).toEqual([{ line: 2, reconciliation: { ok: true, state: 'absent' } }])
    expect(askedSince(since)).toEqual(['create-lines-answer', 'read'])

    const { form } = expectOk(await client.form(orders))
    const source = form.model.fields.find((field) => field.key === 'customer')?.optionsSource ?? ''
    const customer = expectOk(await client.query(orders, source, { operation: 'create', search: 'Muster' })).rows[0]?.token ?? ''
    // A customer's token holds a comma, its key being two columns, so its cell is quoted as the export quotes it.
    const order = await onePage(`customer (key),order_date,status,amount,notes\n"${customer}",2026-12-12,placed,1.5,Lines never sent\n`)
    const orderChecks = expectOk(await client.checkLines(orders, order)).lines
    expect(orderChecks).toEqual([{ line: 2, status: 200, record: null }])
    const ordered = plane.sent.length
    const lost = expectUnknown(await client.createLines(orders, order))
    expect(await client.reconcileLines(orders, lost, orderChecks)).toEqual([{ line: 2, reconciliation: { ok: true, state: 'unverifiable' } }])
    expect(askedSince(ordered)).toEqual(['create-lines-answer'])
  })

  // The pages `readLinesFile` cuts are ones the server takes: a page as
  // full as the limit lets it be -- wide lines, a column no field is
  // headed by holding most of each -- is answered, never refused 413 for
  // its size, and the column is said as not written (watched failing with
  // the page bound 64 KiB past the server's: 413
  // FST_ERR_CTP_BODY_TOO_LARGE).
  test('a page as full as the reader cuts it is taken by the server', async () => {
    const wide = 'w'.repeat(30_000)
    const lines = Array.from({ length: 40 }, (_, index) => `${String(7100 + index)},Lines wide,${wide}`)
    const read = await readLinesFile(new Blob([`id,name,remarks\n${lines.join('\n')}\n`]))
    if (!read.ok) throw new Error(read.message)
    expect(read.pages.length).toBe(2)
    const first = read.pages[0] as LinesBody
    expect(new TextEncoder().encode(JSON.stringify(first)).byteLength).toBeGreaterThan(REQUEST_BODY_MAX_BYTES - 31_000)
    const checked = expectOk(await plane.client().checkLines(employees, first))
    expect(checked.columns[2]).toMatchObject({ header: 'remarks', written: false, reason: 'unmatched' })
    expect(checked.lines.map(({ status }) => status)).toEqual(first.lines.map(() => 200))
  })
})
