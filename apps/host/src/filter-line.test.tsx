import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { cleanup, waitFor, within } from '@testing-library/react'
import type { ListFilterTerm, PublishedForm } from '@formancy/data-client'
import { REFUSED_FILTER_HELP } from './grid-datasource.js'
import { audit, focusedName, unnamed } from './test-accessible.js'
import { applied, applyCondition, chipRemove, filterLine, funnel, listsApplied, listsSent, openFilter, showLine, typeFilter } from './test-filter.js'
import { chooseForm, dataCell, dataRows, gridSection, gridStatus, keeping, mount, pickView, recordKeys, searchFor, signIn, stamp } from './test-host.js'
import type { User } from './test-host.js'
import { EDGES, ENGINES, startPlane, TOKENS } from './test-plane.js'
import type { Engine, Plane } from './test-plane.js'

/*
 * A grid's filter typed as a line (`notes contains x and amount > 1`), on
 * both engines, against the real server: that the line becomes exactly the
 * terms a list request carries (0104), in the list's body and in no URL; that
 * each condition applied is a chip in plain words, removable on its own and
 * put back by Undo; that a line the page cannot read is said where it
 * fails and sends nothing, and one the server refuses is said on the
 * grid's line, the line kept; that completion, `/` and Esc work from the
 * keyboard; that a list nothing matches offers to drop the last condition;
 * and that a condition on a field the line does not offer is a chip the
 * line keeps. Every state is held to axe at WCAG 2.2 AA and to a name on
 * every control. Found by role and accessible name (formancy.ai 0034).
 */

let plane: Plane

beforeAll(async () => {
  plane = await startPlane()
})

afterAll(async () => {
  await plane?.close()
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

const ARRIVES = { timeout: 15_000 }

async function floor(state: string): Promise<{ state: string; axe: string[]; unnamed: string[] }> {
  return { state, axe: await audit(), unnamed: unnamed() }
}
const CLEAN = (state: string) => ({ state, axe: [], unnamed: [] })

async function definitionOf(formId: string): Promise<PublishedForm> {
  const definition = await plane.clerk.form(formId)
  if (!definition.ok) throw new Error(definition.message)
  return definition.value
}

/** Fresh orders of tenant 1's, one per amount, each noted `notes`, made beside the page: their ids, as the grid's first column shows them. */
async function freshOrders(engine: Engine, notes: string, amounts: readonly string[]): Promise<string[]> {
  const definition = await definitionOf(engine.formId)
  const source = definition.form.model.fields.find((field) => field.key === 'customer')?.optionsSource ?? ''
  const found = await plane.clerk.query(engine.formId, source, { operation: 'create', search: 'Muster' })
  if (!found.ok || found.value.rows[0] === undefined) throw new Error('no customer to order for')
  const ids: string[] = []
  for (const amount of amounts) {
    const created = await plane.clerk.create(engine.formId, {
      customer: found.value.rows[0].token,
      order_date: EDGES.orderDate,
      status: 'placed',
      amount,
      notes,
    })
    if (!created.ok || created.value.record === null) throw new Error('the order was not created')
    ids.push(created.value.record.slice('k1:'.length))
  }
  return ids
}

/** The page, signed in as tenant 1's clerk, with `formId` chosen and its grid answered. */
async function workspace(formId: string): Promise<User> {
  const user = mount(plane.fetch, { save: keeping().save })
  await signIn(user, TOKENS.clerk)
  await chooseForm(user, formId)
  return user
}

const filtersSent = (formId: string): ListFilterTerm[][] => listsSent(plane.sent, formId).map(({ body }) => body.filter)

describe.each(ENGINES)("a grid's filter line on $engine", (engine) => {
  // The line is read in the browser into the terms a list request carries: a
  // contains as typed, `>` a range that leaves out its bound (0130). Its
  // words reach the server in the body only, and each condition applied
  // is a chip in plain words (watched failing with no line: no combobox
  // named Filter).
  test('applies a typed line as the terms it reads, in the body and in no URL', async () => {
    const notes = stamp('line')
    const orders = await freshOrders(engine, notes, ['1', '2', '3'])
    const user = await workspace(engine.formId)
    plane.sent.length = 0

    await typeFilter(user, 'Records', `notes contains ${notes} and amount > 1`)
    await waitFor(() => expect(recordKeys()).toEqual(orders.slice(1)), ARRIVES)
    const filter: ListFilterTerm[] = [
      { field: 'notes', op: 'contains', text: notes },
      { field: 'amount', op: 'range', from: '1', to: null, exclusive: 'from' },
    ]
    expect(filtersSent(engine.formId)).toEqual([filter])
    for (const { url } of listsSent(plane.sent, engine.formId)) expect(url.toLowerCase()).not.toContain(notes)
    await listsApplied('Records', [`Notes contains “${notes}”`, 'Amount is over 1'])
    expect(filterLine('Records').value).toBe(`notes contains ${notes} and amount > 1`)
    expect(await floor('a line applied')).toEqual(CLEAN('a line applied'))
  })

  // Several values after one `=` (0206) are one condition of the list and
  // one chip, and the server keeps the rows with any of them, each amount
  // spelled as its column holds it, beside the other condition, which
  // holds too: read as two conditions, `3 or 1` would keep no row.
  test('keeps the rows with one of several values', async () => {
    const notes = stamp('several')
    const orders = await freshOrders(engine, notes, ['1', '2', '3'])
    const user = await workspace(engine.formId)
    plane.sent.length = 0

    await typeFilter(user, 'Records', `amount = 3 or 1 and notes contains ${notes}`)
    await waitFor(() => expect(recordKeys()).toEqual([orders[0], orders[2]]), ARRIVES)
    const filter: ListFilterTerm[] = [
      { field: 'amount', op: 'any-of', values: ['3', '1'] },
      { field: 'notes', op: 'contains', text: notes },
    ]
    expect(filtersSent(engine.formId)).toEqual([filter])
    await listsApplied('Records', ['Amount is 3 or 1', `Notes contains “${notes}”`])
    expect(filterLine('Records').value).toBe(`amount = 3 or 1 and notes contains ${notes}`)
    expect(await floor('several values applied')).toEqual(CLEAN('several values applied'))

    // A value the column cannot hold refuses the condition: the rows are not quietly fewer.
    await typeFilter(user, 'Records', `amount = 3 or many`)
    await waitFor(() => expect(gridStatus('Records')?.textContent).toBe('A value given for amount is not one it can hold.'), ARRIVES)
  })

  // A condition through a lookup (0139): the line names it after the
  // lookup, `customer.name`, sends it as that field, and the server keeps
  // the rows whose customer's name holds it -- every fresh order's, whose
  // customer is a Muster, and none for a name no customer has. The chip
  // says it by the lookup's label and the column's.
  test('filters through a lookup by what its records show', async () => {
    const notes = stamp('through')
    const orders = await freshOrders(engine, notes, ['1', '2'])
    const user = await workspace(engine.formId)
    plane.sent.length = 0

    await typeFilter(user, 'Records', `notes contains ${notes} and customer.name contains muster`)
    await waitFor(() => expect(recordKeys()).toEqual(orders), ARRIVES)
    expect(filtersSent(engine.formId)).toEqual([
      [
        { field: 'notes', op: 'contains', text: notes },
        { field: 'customer.name', op: 'contains', text: 'muster' },
      ],
    ])
    await listsApplied('Records', [`Notes contains “${notes}”`, 'Customer › Name contains “muster”'])
    expect(await floor('a condition through a lookup')).toEqual(CLEAN('a condition through a lookup'))

    await typeFilter(user, 'Records', `notes contains ${notes} and customer.name = nobody`)
    await waitFor(() => expect(recordKeys()).toEqual([]), ARRIVES)
  })

  // A line the page cannot read is said under it, the characters it is
  // about marked, every character typed and the caret kept, and nothing
  // sent: the grid stays on its last filter.
  test('says where a line it cannot read fails, keeps it and sends nothing', async () => {
    const user = await workspace(engine.formId)
    plane.sent.length = 0
    await typeFilter(user, 'Records', "amount > 1'000")
    const line = filterLine('Records')
    expect(within(gridSection('Records')).getByRole('status', { name: 'Filter' }).textContent).toContain('Write numbers with a point and no separators: 1000.')
    expect(line.value).toBe("amount > 1'000")
    expect(line.getAttribute('aria-invalid')).toBe('true')
    expect([line.selectionStart, line.selectionEnd]).toEqual([14, 14])
    expect(listsSent(plane.sent, engine.formId)).toEqual([])
    expect(await floor('a line refused')).toEqual(CLEAN('a line refused'))
  })

  // A line the page reads and the server refuses -- a value the column
  // cannot hold -- is said on the grid's line in the server's words, with
  // what to do instead, and the line still shows it to correct.
  test('says a refusal of the server’s on the grid’s line, the line kept', async () => {
    const user = await workspace(engine.formId)
    const refused = await plane.clerk.list(engine.formId, { filter: [{ field: 'id', op: 'equals', value: '12x' }] })
    if (refused.ok) throw new Error('the server took 12x for an id')
    await typeFilter(user, 'Records', 'id = 12x')
    await waitFor(() => expect(gridStatus('Records')?.textContent).toBe(refused.message), ARRIVES)
    expect(within(gridSection('Records')).getByText(REFUSED_FILTER_HELP)).toBeTruthy()
    expect(filterLine('Records').value).toBe('id = 12x')
    expect(await floor('a line the server refused')).toEqual(CLEAN('a line the server refused'))
  })

  // A chip removed lists what the rest hold for, the keyboard on the next
  // chip's Remove; Undo, there until the filter changes again, puts it
  // back where it was (watched failing with no Undo: the condition was
  // gone for good).
  test('removes a chip on its own, and Undo puts it back', async () => {
    const notes = stamp('chip')
    const orders = await freshOrders(engine, notes, ['1', '2'])
    const user = await workspace(engine.formId)
    await typeFilter(user, 'Records', `amount > 1 and notes contains ${notes}`)
    await waitFor(() => expect(recordKeys()).toEqual(orders.slice(1)), ARRIVES)

    chipRemove('Records', 'Amount is over 1').focus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(recordKeys()).toEqual(orders), ARRIVES)
    await listsApplied('Records', [`Notes contains “${notes}”`])
    expect(focusedName()).toBe(`Remove Notes contains “${notes}”`)
    expect(filterLine('Records').value).toBe(`notes contains ${notes}`)
    expect(await floor('a chip removed')).toEqual(CLEAN('a chip removed'))

    plane.sent.length = 0
    await user.click(within(gridSection('Records')).getByRole('button', { name: 'Undo removing Amount is over 1' }))
    await waitFor(() => expect(recordKeys()).toEqual(orders.slice(1)), ARRIVES)
    await listsApplied('Records', ['Amount is over 1', `Notes contains “${notes}”`])
    expect(filtersSent(engine.formId)).toEqual([
      [
        { field: 'amount', op: 'range', from: '1', to: null, exclusive: 'from' },
        { field: 'notes', op: 'contains', text: notes },
      ],
    ])
    expect(within(gridSection('Records')).queryByRole('button', { name: /^Undo/ })).toBeNull()
  })

  // Completion offers what may come next: a field by its name, its label
  // beside it, picked by the keyboard and followed by a space; then its
  // operators.
  test('completes the line from the keyboard', async () => {
    const user = await workspace(engine.formId)
    const line = await showLine(user, 'Records')
    await user.click(line)
    await user.keyboard('not')
    const options = within(gridSection('Records')).getByRole('listbox')
    expect(
      within(options)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['notesNotes'])
    expect(line.getAttribute('aria-expanded')).toBe('true')
    await user.keyboard('{ArrowDown}')
    expect(line.getAttribute('aria-activedescendant')).toBe(within(options).getByRole('option').id)
    expect(await floor('completion offered')).toEqual(CLEAN('completion offered'))
    await user.keyboard('{Enter}')
    expect(line.value).toBe('notes ')
    expect(within(within(gridSection('Records')).getByRole('listbox')).getAllByRole('option')[0]?.textContent).toBe('=is')
  })

  // `/` from the grid puts the keyboard on the Records line; Esc closes
  // its completion, and a second Esc puts back what is applied and gives
  // the keyboard back to the grid.
  test('is reached with / and left with Esc', async () => {
    const notes = stamp('slash')
    await freshOrders(engine, notes, ['1'])
    const user = await workspace(engine.formId)
    await typeFilter(user, 'Records', `notes contains ${notes}`)
    await waitFor(() => expect(recordKeys()).toHaveLength(1), ARRIVES)
    dataCell(within(gridSection('Records')).getByRole('grid', { name: 'Records' })).focus()
    await user.keyboard('/')
    expect(document.activeElement).toBe(filterLine('Records'))
    await user.keyboard(' and a')
    expect(filterLine('Records').getAttribute('aria-expanded')).toBe('true')
    await user.keyboard('{Escape}')
    expect(filterLine('Records').getAttribute('aria-expanded')).toBe('false')
    expect(filterLine('Records').value).toBe(`notes contains ${notes} and a`)
    await user.keyboard('{Escape}')
    expect(filterLine('Records').value).toBe(`notes contains ${notes}`)
    expect(document.activeElement?.getAttribute('role')).toBe('gridcell')
  })

  // A column's panel is the line's condition on that column: applied there,
  // the line and the chips say it, and the funnel is filled; a chip removed
  // empties it again. Two filters that did not know of each other would
  // each undo what the other had asked.
  test('filters a column from its header’s panel, the line and the chips saying it', async () => {
    const notes = stamp('panel')
    const orders = await freshOrders(engine, notes, ['1', '2'])
    const user = await workspace(engine.formId)
    await typeFilter(user, 'Records', `notes contains ${notes}`)
    await waitFor(() => expect(recordKeys()).toEqual(orders), ARRIVES)
    plane.sent.length = 0
    await applyCondition(user, 'Records', { field: 'Amount', condition: 'is between', from: '2' })
    await waitFor(() => expect(recordKeys()).toEqual(orders.slice(1)), ARRIVES)
    expect(filtersSent(engine.formId)).toEqual([
      [
        { field: 'notes', op: 'contains', text: notes },
        { field: 'amount', op: 'range', from: '2', to: null },
      ],
    ])
    expect(filterLine('Records').value).toBe(`notes contains ${notes} and amount >= 2`)
    await listsApplied('Records', [`Notes contains “${notes}”`, 'Amount is at least 2'])
    const opened = within(await openFilter(user, 'Records', 'Notes'))
    expect(opened.getByLabelText<HTMLInputElement>('Contains').value).toBe(notes)
    expect(await floor('a panel over a condition')).toEqual(CLEAN('a panel over a condition'))
    await user.keyboard('{Escape}')
    expect((await funnel('Records', 'Amount')).getAttribute('aria-label')).toBe('Filter Amount, filtered')
    await user.click(chipRemove('Records', 'Amount is at least 2'))
    await waitFor(async () => expect((await funnel('Records', 'Amount')).getAttribute('aria-label')).toBe('Filter Amount'), ARRIVES)
  })

  // A column whose field is chosen from a list in the form is filtered by
  // that list: the values its CHECK allows, as the form offers them, each
  // one the server takes. Typed, a value spelled otherwise lists nothing.
  // Two ticked are one condition of the list and one chip (0206, 0208), and
  // unticked down to one it is that value's own.
  test('offers a check-listed column’s own values', async () => {
    const notes = stamp('listed')
    const orders = await freshOrders(engine, notes, ['1'])
    const user = await workspace(engine.formId)
    await typeFilter(user, 'Records', `notes contains ${notes}`)
    await waitFor(() => expect(recordKeys()).toEqual(orders), ARRIVES)
    const status = (await definitionOf(engine.formId)).form.model.fields.find((field) => field.key === 'status')
    const values = status?.type === 'select' ? (status.options ?? []).map((option) => option.value) : []
    expect(values).toContain('placed')
    const panel = within(await openFilter(user, 'Records', 'Status'))
    expect(panel.getAllByRole<HTMLInputElement>('checkbox').map((tick) => tick.labels?.[0]?.textContent)).toEqual(values)
    const [placed, other] = values.filter((value) => value === 'placed' || value === 'shipped')
    if (placed === undefined || other === undefined) throw new Error('the status has no two values to tick')
    plane.sent.length = 0
    await user.click(panel.getByRole('checkbox', { name: other }))
    await user.click(panel.getByRole('checkbox', { name: placed }))
    expect(await floor('two values ticked')).toEqual(CLEAN('two values ticked'))
    await user.click(panel.getByRole('button', { name: 'Done' }))
    await listsApplied('Records', [`Notes contains “${notes}”`, `Status is “${placed}” or “${other}”`])
    await waitFor(() => expect(recordKeys()).toEqual(orders), ARRIVES)
    expect(filtersSent(engine.formId).at(-1)).toEqual([
      { field: 'notes', op: 'contains', text: notes },
      { field: 'status', op: 'any-of', values: [placed, other] },
    ])
    await applyCondition(user, 'Records', { field: 'Status', condition: 'is', value: 'shipped' })
    await listsApplied('Records', [`Notes contains “${notes}”`, 'Status is “shipped”'])
    await waitFor(() => expect(recordKeys()).toEqual([]), ARRIVES)
  })

  // A cell's value is its column's condition on `=` (0133): the list
  // asked for with it in the body -- as it is stored, not as the cell writes
  // it (0245) -- the chip and the funnel saying it, and the
  // keyboard back on the row it was pressed on, in its column, so a person
  // can point at one value after another. Without the key a person would
  // retype what they are looking at; without the keyboard put back, it
  // was left on the page itself.
  test('keeps the rows with a cell’s value on =', async () => {
    const notes = stamp('example')
    const orders = await freshOrders(engine, notes, ['1', '2'])
    const user = await workspace(engine.formId)
    await typeFilter(user, 'Records', `notes contains ${notes}`)
    await waitFor(() => expect(recordKeys()).toEqual(orders), ARRIVES)
    plane.sent.length = 0
    const grid = within(gridSection('Records')).getByRole('grid', { name: 'Records' })
    const amount = within(grid)
      .getByRole('columnheader', { name: /^Amount/ })
      .getAttribute('aria-colindex')
    const second = dataRows(grid).find((row) => within(row).getAllByRole('gridcell')[0]?.textContent === orders[1])
    const cell = within(second as HTMLElement)
      .getAllByRole('gridcell')
      .find((each) => each.getAttribute('aria-colindex') === amount) as HTMLElement
    const value = cell.textContent ?? ''
    expect(value).toBe('2.00')
    cell.focus()
    await user.keyboard('=')
    await waitFor(() => expect(recordKeys()).toEqual(orders.slice(1)), ARRIVES)
    expect(filtersSent(engine.formId)).toEqual([
      [
        { field: 'notes', op: 'contains', text: notes },
        { field: 'amount', op: 'equals', value: '2.0000' },
      ],
    ])
    await listsApplied('Records', [`Notes contains “${notes}”`, `Amount is ${value}`])
    expect((await funnel('Records', 'Amount')).getAttribute('aria-label')).toBe('Filter Amount, filtered')
    await waitFor(() => expect([document.activeElement?.getAttribute('role'), document.activeElement?.textContent]).toEqual(['gridcell', value]), ARRIVES)
    expect(await floor('a cell’s example applied')).toEqual(CLEAN('a cell’s example applied'))
  })

  // A list nothing matches is no dead end: the page offers to try it
  // without the last condition, which Undo puts back like any other
  // removal -- but not where a search is what matched nothing, whose way
  // out is the grid line's Clear search (watched failing with the offer
  // there too: each press dropped a condition and the list stayed empty).
  test('offers to try without the last condition when nothing matches', async () => {
    const notes = stamp('dead')
    const orders = await freshOrders(engine, notes, ['1', '2'])
    const user = await workspace(engine.formId)
    await typeFilter(user, 'Records', `notes contains ${notes} and amount > 100`)
    const without = await within(gridSection('Records')).findByRole('button', { name: 'Try without Amount is over 100' }, ARRIVES)
    expect(await floor('nothing matches')).toEqual(CLEAN('nothing matches'))
    await user.click(without)
    await waitFor(() => expect(recordKeys()).toEqual(orders), ARRIVES)
    await listsApplied('Records', [`Notes contains “${notes}”`])
    expect(within(gridSection('Records')).getByRole('button', { name: 'Undo removing Amount is over 100' })).toBeTruthy()

    await searchFor(user, `${notes}-nowhere`)
    await within(gridSection('Records')).findByRole('button', { name: 'Clear search' }, ARRIVES)
    expect(within(gridSection('Records')).queryByRole('button', { name: /^Try without/ })).toBeNull()
  })

  // A condition on a field the line does not offer -- left out of the
  // panel by the administrator (0123), and asked by a view -- is a chip
  // by its label, not in the line, and kept when an edited line is
  // applied: the line never drops a condition the person did not type.
  // Last of its engine's cases, because it publishes the form's version 2.
  test('keeps a condition on a field it does not offer, as a chip', async () => {
    const notes = stamp('kept')
    const orders = await freshOrders(engine, notes, ['1', '2'])
    const stored = (await plane.store.read(engine.formId, 1)) as { presentation: Record<string, unknown> }
    stored.presentation = { ...stored.presentation, unfiltered: ['notes'] }
    expect(await plane.store.publish(engine.formId, 1, stored)).toEqual({ ok: true, version: 2 })
    const saved = await plane.clerk.saveView(engine.formId, { name: 'Kept', filter: [{ field: 'notes', op: 'contains', text: notes }], sort: [] })
    if (!saved.ok) throw new Error(saved.message)
    const user = await workspace(engine.formId)
    // The clerk's own view, saved beside the page: its button named as theirs (0196).
    await pickView(user, 'Records', 'Your view Kept')
    await waitFor(() => expect(recordKeys()).toEqual(orders), ARRIVES)
    expect(applied('Records')).toEqual([`Notes contains “${notes}”`])
    expect((await showLine(user, 'Records')).value).toBe('')

    plane.sent.length = 0
    await typeFilter(user, 'Records', 'amount > 1')
    await waitFor(() => expect(recordKeys()).toEqual(orders.slice(1)), ARRIVES)
    expect(filtersSent(engine.formId)).toEqual([
      [
        { field: 'notes', op: 'contains', text: notes },
        { field: 'amount', op: 'range', from: '1', to: null, exclusive: 'from' },
      ],
    ])
    await listsApplied('Records', [`Notes contains “${notes}”`, 'Amount is over 1'])
  })
})
