import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { computeAccessibleDescription } from 'dom-accessibility-api'
import { readLinesFile, recordKey } from '@formancy/data-client'
import type { LinesBody } from '@formancy/data-client'
import { focusedName, paragraphs } from './test-accessible.js'
import {
  chooseForm,
  dataCell,
  exportButton,
  formLink,
  gridSection,
  keeping,
  mount,
  searchRecords,
  showChild,
  signIn,
  stamp,
  unsavedNotice,
} from './test-host.js'
import type { User } from './test-host.js'
import {
  chooseBlob,
  chooseFile,
  linesButton,
  linesOf,
  linesRegion,
  linesSent,
  listsSince,
  musterKey,
  ordersFile,
  spokenLine,
  STEPS,
} from './test-lines-page.js'
import { holdingRequests, losingWrites } from './test-network.js'
import { EDGES, ENGINES, startPlane, TOKENS } from './test-plane.js'
import type { Engine, Plane } from './test-plane.js'

/*
 * A form's records created from a CSV file on the host page (0185), on
 * both engines, against the real server: Import CSV in the Records panel's
 * head, a file chosen at the region's input and read in the page, its
 * columns asked of the server and given their fields where it did not
 * match them -- a file Download CSV made needing no step -- every line
 * checked, writing nothing, then the preview, then the creates a page at a
 * time, and what became of each line; Stop and Continue, a page whose
 * answer was lost settled by what the server kept of it, and a page
 * refused whole. What the database holds is asked beside the page, as
 * tenant 1's clerk.
 *
 * Found by role and accessible name. The reads the accessibility tree
 * cannot answer: what the wire carried, by path; a file the page saved,
 * read back by data-client's own reader; and what the database holds.
 * jsdom draws no native select's list, so a column's field is chosen with
 * `selectOptions` on the select the keyboard reached by Tab.
 */

let plane: Plane

beforeAll(async () => {
  plane = await startPlane({ children: true, lines: ['order', 'employees'] })
})

afterAll(async () => {
  await plane?.close()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
})

/** A new employee's id, unique in this run: employees have no generated key, and tree.test.tsx counts from 900,000. */
let employees = 700_000 + (Date.now() % 90_000)

/** An order of tenant 1's noted `notes`, made beside the page: what Download CSV then writes. */
async function freshOrder({ formId }: Engine, notes: string): Promise<string> {
  const created = await plane.clerk.create(formId, {
    customer: await musterKey(plane, formId),
    order_date: EDGES.orderDate,
    status: 'placed',
    amount: '7',
    notes,
  })
  if (!created.ok || created.value.record === null) throw new Error('the order was not created')
  return created.value.record
}

/** How many of tenant 1's orders are noted `notes`, asked beside the page a page at a time. */
async function notedOrders(formId: string, notes: string): Promise<number> {
  let count = 0
  let after: string | null = null
  do {
    const listed = await plane.clerk.list(formId, { search: notes, after })
    if (!listed.ok) throw new Error(listed.message)
    count += listed.value.rows.length
    after = listed.value.next
  } while (after !== null)
  return count
}

/** The page signed in as tenant 1's clerk with `fetch`, the order form `formId` chosen and Import CSV pressed: the region open on its file. */
async function opened(fetch: typeof globalThis.fetch, formId: string, page: Parameters<typeof mount>[1] = {}): Promise<User> {
  const user = mount(fetch, page)
  await signIn(user, TOKENS.clerk)
  await chooseForm(user, formId)
  await user.click(linesButton())
  await linesRegion('Create Order records from a CSV file')
  return user
}

/**
 * `fetch` with the next request to the lines route `route` sent, once
 * `refusing.on` is set, with an administrator's token, which the runtime
 * plane gives no role on the order form: the real server refuses it whole,
 * 403, in its own words, which `said` keeps.
 */
function refusing(fetch: typeof globalThis.fetch, route: 'check-lines' | 'create-lines'): { fetch: typeof fetch; on: { next: boolean }; said: string[] } {
  const on = { next: false }
  const said: string[] = []
  return {
    on,
    said,
    fetch: async (input, init) => {
      const path = new URL(input instanceof Request ? input.url : String(input), 'http://host.test').pathname
      if (!on.next || !path.endsWith(`/records/${route}`)) return fetch(input, init)
      on.next = false
      const headers = new Headers(init?.headers)
      headers.set('authorization', `Bearer ${TOKENS.admin}`)
      const reply = await fetch(input, { ...init, headers })
      said.push(((await reply.clone().json()) as { message: string }).message)
      return reply
    },
  }
}

describe.each(ENGINES)('records from a CSV file on $engine', (engine) => {
  const { formId } = engine

  // A file Download CSV made is the export's own header row: the server
  // matches every column by it, so the page asks for no step -- it says the
  // columns were matched, with Change the columns, while it checks -- and
  // every request after the one that asked the columns carries the
  // server's own map. Created, the grid is read again once, not once a
  // page. A page that showed the step for an export would make every round
  // trip a chore; one that guessed the map would write a column into the
  // wrong field without anybody finding out (watched failing on both
  // engines with the grid not read again at the end: "expected +0 to be
  // 1").
  test('a file Download CSV made is read back with no mapping step, checked, created, and the grid read again once', async () => {
    const notes = stamp('lines-back')
    const made = [await freshOrder(engine, notes), await freshOrder(engine, notes)]
    const { save, saved } = keeping()
    // The check after the columns held, so the page is seen checking.
    const holding = holdingRequests(plane.fetch, ({ path, body }) => path.endsWith('/records/check-lines') && (body ?? '').includes('"map"'))
    const user = mount(holding.fetch, { save })
    await signIn(user, TOKENS.clerk)
    await chooseForm(user, formId)
    await searchRecords(
      user,
      notes,
      made.map((record) => record.slice(3)),
    )
    await user.click(exportButton('Records'))
    await waitFor(() => expect(saved).toHaveLength(1), STEPS)
    const [exported] = saved
    if (exported === undefined) throw new Error('no file was saved')

    await user.click(linesButton())
    await linesRegion('Create Order records from a CSV file')
    expect(focusedName()).toBe('Create Order records from a CSV file')
    const from = plane.sent.length
    await chooseBlob(user, exported.file, exported.name)
    const checking = await linesRegion(`Check the lines of ${formId}.csv`)
    expect(focusedName()).toBe(`Check the lines of ${formId}.csv`)
    expect(paragraphs(checking)).toContain(
      `The columns of ${formId}.csv were matched to this form’s fields by their headers. Nothing is written while the lines are checked.`,
    )
    within(checking).getByRole('button', { name: 'Change the columns' })
    within(checking).getByRole('progressbar', { name: 'Checking the lines' })
    // No select of the step was ever drawn: the columns went straight to the check.
    expect(within(checking).queryAllByRole('combobox')).toEqual([])
    await waitFor(() => expect(holding.held).toHaveLength(1), STEPS)
    await holding.pass()

    const preview = await linesRegion('Create 2 Order records?')
    expect(focusedName()).toBe('Create 2 Order records?')
    const [probe, ...checks] = linesSent(plane.sent, from, 'check-lines').map((request) => JSON.parse(request.body ?? '{}') as LinesBody)
    expect(probe?.map).toBeUndefined()
    expect(checks.map((body) => body.map?.map((target) => (target === null ? null : `${target.holds}:${target.field}`)))).toEqual([
      [
        'value:id',
        'label:customer',
        'key:customer',
        'value:order_date',
        'value:status',
        'value:amount',
        'value:notes',
        'value:group',
        'value:created_by',
        'value:approved_by',
      ],
    ])
    const said = within(preview)
      .getAllByRole('listitem')
      .map((item) => item.textContent)
    expect(said).toEqual(
      expect.arrayContaining([
        'Id: not written. The database writes this column (identity-always).',
        'Customer: not written. The “Customer (key)” column is the one this lookup is read from: a label is for recognising a row.',
        'Customer (key): written to Customer, by its key.',
        'Amount: written to Amount.',
      ]),
    )

    const before = plane.sent.length
    await user.click(within(preview).getByRole('button', { name: 'Create them' }))
    const done = await linesRegion('Create 2 Order records')
    await within(done).findByText('Created 2 of 2 lines.', {}, STEPS)
    expect(focusedName()).toBe('Create 2 Order records')
    expect(spokenLine().textContent).toBe('Created 2 of 2 lines.')
    expect(linesSent(plane.sent, before, 'create-lines').map(linesOf)).toEqual([[2, 3]])
    // Read again once, at the end: wait for it, then for anything after it.
    await waitFor(() => expect(listsSince(plane.sent, before, formId)).toBe(1), STEPS)
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(listsSince(plane.sent, before, formId)).toBe(1)
    expect(await notedOrders(formId, notes)).toBe(4)
  })

  // Any CSV file: headers the server matches to no field are given their
  // fields in the step, each a native select named by its header, at Not
  // written where the server refused the columns as they were, with its
  // problems listed. A field chosen twice is said at both selects, and Check
  // the lines sends nothing, the keyboard on the first. The map the person
  // makes is every request's; a line refused is named by its number, the
  // field by its heading, in the server's words; and Download the refused
  // lines is a file the reader gives back cell for cell, with why (watched
  // failing on both engines with the selects not described by the sentence:
  // "expected '' to be 'Order date is chosen for “Betrag” too…'").
  test('a file with unknown headers is mapped by keyboard, a field chosen twice is refused at its select, and a refused line is named in the server’s words', async () => {
    const notes = stamp('lines-map')
    const text = ['Kunde;Datum;Betrag;Notiz', `Muster AG;${EDGES.orderDate};12.5;${notes}`, `Muster AG;${EDGES.orderDate};twelve;${notes}`].join('\n')
    const { save, saved } = keeping()
    const user = await opened(plane.fetch, formId, { save })
    const from = plane.sent.length
    await chooseFile(user, text)

    const mapping = await linesRegion('Give each column of orders.csv its field')
    expect(focusedName()).toBe('Give each column of orders.csv its field')
    const problems = within(mapping)
      .getAllByRole('listitem')
      .map((item) => item.textContent)
    expect(problems).toEqual([
      'Customer (customer): every record this form creates needs it, and no column of the file writes it.',
      'Order date (order_date): every record this form creates needs it, and no column of the file writes it.',
      'Amount (amount): every record this form creates needs it, and no column of the file writes it.',
    ])
    const select = (name: string): HTMLSelectElement => within(mapping).getByRole<HTMLSelectElement>('combobox', { name })
    expect(['Kunde', 'Datum', 'Betrag', 'Notiz'].map((name) => select(name).selectedOptions[0]?.textContent)).toEqual([
      'Not written',
      'Not written',
      'Not written',
      'Not written',
    ])
    // Each select reached by Tab, in the file's order, and given its field there.
    const pick = async (name: string, choice: string): Promise<void> => {
      await user.tab()
      expect(focusedName()).toBe(name)
      await user.selectOptions(document.activeElement as HTMLSelectElement, choice)
    }
    await pick('Kunde', 'Customer (label)')
    await pick('Datum', 'Order date')
    await pick('Betrag', 'Order date')
    expect(computeAccessibleDescription(select('Datum'))).toBe('Order date is chosen for “Betrag” too: choose it for one column.')
    expect(computeAccessibleDescription(select('Betrag'))).toBe('Order date is chosen for “Datum” too: choose it for one column.')
    expect([select('Datum'), select('Betrag')].map((each) => each.getAttribute('aria-invalid'))).toEqual(['true', 'true'])
    const probed = linesSent(plane.sent, from, 'check-lines').length
    await user.click(within(mapping).getByRole('button', { name: 'Check the lines' }))
    expect(linesSent(plane.sent, from, 'check-lines')).toHaveLength(probed)
    expect(focusedName()).toBe('Datum')
    await user.selectOptions(select('Betrag'), 'Amount')
    await user.selectOptions(select('Notiz'), 'Notes')
    expect(select('Datum').getAttribute('aria-invalid')).toBeNull()
    await user.click(within(mapping).getByRole('button', { name: 'Check the lines' }))

    const preview = await linesRegion('Create 1 Order record?')
    // The person's map, in every request after the probe.
    const checks = linesSent(plane.sent, from, 'check-lines').slice(1)
    expect(checks.map((request) => (JSON.parse(request.body ?? '{}') as LinesBody).map)).toEqual([
      [
        { field: 'customer', holds: 'label' },
        { field: 'order_date', holds: 'value' },
        { field: 'amount', holds: 'value' },
        { field: 'notes', holds: 'value' },
      ],
    ])
    // The server's words for line 3, asked beside the page with that map.
    const beside = await plane.clerk.checkLines(formId, {
      headers: ['Kunde', 'Datum', 'Betrag', 'Notiz'],
      map: (JSON.parse(checks[0]?.body ?? '{}') as LinesBody).map ?? [],
      lines: [{ line: 3, cells: ['Muster AG', EDGES.orderDate, 'twelve', notes] }],
    })
    const line = beside.ok ? beside.value.lines[0] : undefined
    const message = line !== undefined && 'body' in line ? (line.body.fieldErrors?.[0]?.message ?? '') : ''
    expect(message).not.toBe('')
    expect(paragraphs(preview)).toContain(
      '2 lines read from orders.csv: 1 can be created, 1 is refused. Read as separated by semicolons. Nothing has been written yet. Each line is created on its own: one the database refuses then is named, and the others are created. Nothing is undone.',
    )
    expect(
      within(preview)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toContain(`Line 3 — Amount: ${message}`)

    await user.click(within(preview).getByRole('button', { name: 'Download the refused lines' }))
    await within(preview).findByText('Made orders-not-created.csv; your browser saves it.', {}, STEPS)
    expect(saved.map((file) => file.name)).toEqual(['orders-not-created.csv'])
    const back = await readLinesFile(saved[0]?.file ?? new Blob([]))
    expect(back.ok && { headers: back.headers, lines: back.lines }).toEqual({
      headers: ['Kunde', 'Datum', 'Betrag', 'Notiz', '(not created)'],
      lines: [{ line: 2, ok: true, cells: ['Muster AG', EDGES.orderDate, 'twelve', notes, `Amount: ${message}`] }],
    })

    await user.click(within(preview).getByRole('button', { name: 'Create them' }))
    const done = await linesRegion('Create 1 Order record')
    await within(done).findByText('Created 1 of 1 line.', {}, STEPS)
    expect(await notedOrders(formId, notes)).toBe(1)
  })

  // Stop stops after the page out, in the check and in the creates: the
  // page out is answered and kept, nothing more is sent, and Continue sends
  // the lines not sent and only those -- never a line twice, never one
  // skipped. A Stop read late would send the next page; one read at once
  // would drop the page out's answer (watched failing on both engines with
  // Stop not marked while it waits: "expected { disabled: null, …(1) } to
  // deeply equal { disabled: 'true', …(1) }").
  test('Stop stops after the page out, in the check and in the creates, and Continue sends only the lines not sent', async () => {
    const notes = stamp('lines-stop')
    const holding = holdingRequests(
      plane.fetch,
      ({ path, body }) => path.endsWith('/records/create-lines') || (path.endsWith('/records/check-lines') && (body ?? '').includes('"map"')),
    )
    const user = await opened(holding.fetch, formId)
    const from = plane.sent.length
    await chooseFile(user, ordersFile(await musterKey(plane, formId), 60, notes))

    const checking = await linesRegion('Check the lines of orders.csv')
    await waitFor(() => expect(holding.held).toHaveLength(1), STEPS)
    await user.click(within(checking).getByRole('button', { name: 'Stop' }))
    const stop = within(checking).getByRole('button', { name: 'Stop' })
    expect({ disabled: stop.getAttribute('aria-disabled'), why: computeAccessibleDescription(stop) }).toEqual({
      disabled: 'true',
      why: 'Stops once the page out is answered.',
    })
    await holding.pass()
    const stopped = await linesRegion('Check the lines of orders.csv')
    await within(stopped).findByText('Checked 50 of 60 lines. Nothing has been written.', {}, STEPS)
    expect(spokenLine().textContent).toBe('Stopped checking after 50 of 60 lines.')
    await user.click(within(stopped).getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(holding.held).toHaveLength(1), STEPS)
    await holding.pass()
    const preview = await linesRegion('Create 60 Order records?')
    expect(linesSent(plane.sent, from, 'check-lines').slice(1).map(linesOf)).toEqual([
      Array.from({ length: 50 }, (_, index) => index + 2),
      Array.from({ length: 10 }, (_, index) => index + 52),
    ])

    await user.click(within(preview).getByRole('button', { name: 'Create them' }))
    const creating = await linesRegion('Create 60 Order records')
    within(creating).getByRole('progressbar', { name: 'Creating records' })
    await waitFor(() => expect(holding.held).toHaveLength(1), STEPS)
    await user.click(within(creating).getByRole('button', { name: 'Stop' }))
    await holding.pass()
    await within(creating).findByText('Created 50 of 60 lines.', {}, STEPS)
    expect(paragraphs(creating)).toContain('Not sent, so not created: lines 52 to 61.')
    expect(spokenLine().textContent).toBe('Stopped. Created 50 of 60 lines.')
    await user.click(within(creating).getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(holding.held).toHaveLength(1), STEPS)
    await holding.pass()
    await within(creating).findByText('Created 60 of 60 lines.', {}, STEPS)
    expect(linesSent(plane.sent, from, 'create-lines').map(linesOf)).toEqual([
      Array.from({ length: 50 }, (_, index) => index + 2),
      Array.from({ length: 10 }, (_, index) => index + 52),
    ])
    expect(await notedOrders(formId, notes)).toBe(60)
  })

  // A page whose answer the network lost after the server created its
  // lines stops the run with those lines in doubt: the guard counts them,
  // the region stays, and Check them asks the server for the answer it
  // kept of that sending -- never sends the page again -- and then says
  // each line created, reading the grid again once (watched failing on
  // both engines with the grid not read again: "expected +0 to be 1").
  test('a page whose answer was lost is settled through the answer the server kept, nothing sent again', async () => {
    const notes = stamp('lines-lost')
    const losing = losingWrites(plane.fetch, { when: 'after', writes: /\/records\/create-lines$/ })
    const user = await opened(losing.fetch, formId)
    const from = plane.sent.length
    await chooseFile(user, ordersFile(await musterKey(plane, formId), 2, notes))
    const preview = await linesRegion('Create 2 Order records?')
    await user.click(within(preview).getByRole('button', { name: 'Create them' }))
    const doubt = await linesRegion('Create 2 Order records')
    await within(doubt).findByRole('button', { name: 'Check them' }, STEPS)
    expect(spokenLine().textContent).toBe('Stopped: what became of lines 2 and 3 is not known.')
    expect(within(doubt).queryByRole('button', { name: 'Close' })).toBeNull()
    // Escape keeps it: the lines may have been created.
    await user.keyboard('{Escape}')
    expect(screen.getByRole('region', { name: 'Create 2 Order records' })).toBeTruthy()
    // Another form asks first, naming the lines.
    await user.click(await formLink(engine.lines))
    await waitFor(() => expect(unsavedNotice()).not.toBeNull(), STEPS)
    expect(within(unsavedNotice() as HTMLElement).getByRole('listitem').textContent).toBe(
      'Create 2 Order records: lines that may have been created, not yet checked.',
    )
    await user.click(within(unsavedNotice() as HTMLElement).getByRole('button', { name: 'Keep editing' }))

    const listed = plane.sent.length
    await user.click(within(doubt).getByRole('button', { name: 'Check them' }))
    await within(doubt).findByText('Created 2 of 2 lines.', {}, STEPS)
    expect(linesSent(plane.sent, from, 'create-lines')).toHaveLength(1)
    expect(linesSent(plane.sent, from, 'create-lines-answer')).toHaveLength(1)
    await waitFor(() => expect(listsSince(plane.sent, listed, formId)).toBe(1), STEPS)
    expect(await notedOrders(formId, notes)).toBe(2)
    within(doubt).getByRole('button', { name: 'Close' })
  })

  // Refused whole -- here 403, the server's own -- the columns' question
  // ends the run with Choose another file, and a page of creates stops the
  // run as Stop does: the server's sentence said, its lines not sent, and
  // Continue sending them (watched failing on both engines with Continue
  // drawn only where more than two lines were left: 'Unable to find
  // role="button" and name "Continue"').
  test('a request refused whole stops the run in the server’s words, and Continue sends its lines', async () => {
    const notes = stamp('lines-403')
    const columns = refusing(plane.fetch, 'check-lines')
    const creates = refusing(columns.fetch, 'create-lines')
    const user = await opened(creates.fetch, formId)
    const from = plane.sent.length
    const file = ordersFile(await musterKey(plane, formId), 2, notes)
    columns.on.next = true
    await chooseFile(user, file)
    const refused = await linesRegion('Create Order records from a CSV file')
    await within(refused).findByRole('button', { name: 'Choose another file' }, STEPS)
    expect(paragraphs(refused)).toContain(`${String(columns.said[0])} Nothing has been written.`)
    expect(focusedName()).toBe('Create Order records from a CSV file')
    await user.click(within(refused).getByRole('button', { name: 'Choose another file' }))
    await chooseFile(user, file)
    const preview = await linesRegion('Create 2 Order records?')

    creates.on.next = true
    await user.click(within(preview).getByRole('button', { name: 'Create them' }))
    const stopped = await linesRegion('Create 2 Order records')
    await within(stopped).findByRole('button', { name: 'Continue' }, STEPS)
    expect(paragraphs(stopped)).toEqual(
      expect.arrayContaining([`${String(creates.said[0])} Created 0 of 2 lines.`, 'Not sent, so not created: lines 2 and 3.']),
    )
    within(stopped).getByRole('button', { name: 'Download the lines not created' })
    await user.click(within(stopped).getByRole('button', { name: 'Continue' }))
    await within(stopped).findByText('Created 2 of 2 lines.', {}, STEPS)
    expect(linesSent(plane.sent, from, 'create-lines').map(linesOf)).toEqual([
      [2, 3],
      [2, 3],
    ])
    expect(await notedOrders(formId, notes)).toBe(2)
  })

  // A form that is its own child shows its records as a grid or as a tree
  // (0110), and Import CSV is the grid's alone: no tree draws it. A run
  // begun in the grid goes on when the tree is shown, its button and live
  // region with it; the tree reads its roots again once the run has
  // created a record, as the grid is read again, and the region closed
  // there gives the keyboard to the Records heading, Import CSV no longer
  // drawn (watched failing on both engines with Import CSV drawn in the
  // tree; with the tree not read again: the new employee never among its
  // roots; and with the keyboard sent after the button: "expected <body>
  // … to be <h3 id="records-heading" …>").
  test('the tree draws no Import CSV, and a run begun in the grid reads the tree again once it creates', async () => {
    const user = mount(plane.fetch)
    await signIn(user, TOKENS.clerk)
    await chooseForm(user, engine.employees)
    linesButton()
    await user.click(screen.getByRole('radio', { name: 'Tree' }))
    await screen.findByRole('tree', { name: 'Records' }, STEPS)
    expect(within(gridSection('Records')).queryByRole('button', { name: 'Import CSV' })).toBeNull()

    await user.click(screen.getByRole('radio', { name: 'Grid' }))
    await user.click(linesButton())
    await linesRegion('Create Employee records from a CSV file')
    const name = stamp('lines-tree')
    employees += 1
    await chooseFile(user, `Id,Name\r\n${String(employees)},${name}\r\n`, 'employees.csv')
    const preview = await linesRegion('Create 1 Employee record?')
    await user.click(screen.getByRole('radio', { name: 'Tree' }))
    await screen.findByRole('tree', { name: 'Records' }, STEPS)
    // The run's own button stays while it is open, with its live region.
    linesButton()
    await user.click(within(preview).getByRole('button', { name: 'Create them' }))
    const done = await linesRegion('Create 1 Employee record')
    await within(done).findByText('Created 1 of 1 line.', {}, STEPS)
    await waitFor(() => expect(within(screen.getByRole('tree', { name: 'Records' })).queryByRole('treeitem', { name })).not.toBeNull(), STEPS)

    await user.click(within(done).getByRole('button', { name: 'Close' }))
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 3, name: 'Records' }))
    expect(within(gridSection('Records')).queryByRole('button', { name: 'Import CSV' })).toBeNull()
  })

  // A file the reader refuses is said at once, at the input, nothing sent
  // and the keyboard left there to choose again; Escape closes the region,
  // the keyboard back on Import CSV. A file being mapped is forgotten when
  // another form is chosen, nothing asked first: only a page of creates
  // out and lines in doubt are the grid's work. And Import CSV is the
  // Records panel's alone: never on a child section, where a create would
  // need its parent
  // (watched failing on both engines with the input not marked invalid:
  // "expected null to be 'true'").
  test('a file the reader refuses is said at the input and nothing is sent; Escape closes; no child section offers it', async () => {
    const user = await opened(plane.fetch, formId)
    const from = plane.sent.length
    await user.tab()
    expect(focusedName()).toBe('CSV file')
    await chooseFile(user, 'Customer (key),Amount\r\n')
    const input = screen.getByLabelText('CSV file')
    await waitFor(() => expect(computeAccessibleDescription(input)).toContain('The file has a header and no line under it, so there is nothing to create.'))
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(focusedName()).toBe('CSV file')
    expect(linesSent(plane.sent, from, 'check-lines')).toEqual([])
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('region', { name: 'Create Order records from a CSV file' })).toBeNull()
    expect(focusedName()).toBe('Import CSV')

    await user.click(linesButton())
    await chooseFile(user, 'Kunde;Betrag\nMuster AG;1\n')
    await linesRegion('Give each column of orders.csv its field')
    await chooseForm(user, engine.lines)
    expect(unsavedNotice()).toBeNull()
    await chooseForm(user, formId)
    expect(screen.queryAllByRole('region', { name: /CSV file|orders\.csv/ })).toEqual([])

    const notes = stamp('lines-child')
    const record = await freshOrder(engine, notes)
    await searchRecords(user, notes, [record.slice(3)])
    await user.click(dataCell(within(gridSection('Records')).getByRole('grid', { name: 'Records' })))
    await screen.findByRole('heading', { level: 3, name: `Order ${recordKey(record)}` }, STEPS)
    const lines = await showChild(user, 'Order line')
    within(lines).getByRole('button', { name: 'Download CSV' })
    expect(within(lines).queryByRole('button', { name: 'Import CSV' })).toBeNull()
    expect(within(gridSection('Records')).getAllByRole('button', { name: 'Import CSV' })).toHaveLength(1)
  })
})
