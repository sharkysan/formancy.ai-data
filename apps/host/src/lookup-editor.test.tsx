import { afterEach, describe, expect, test } from 'vitest'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import { computeAccessibleName } from 'dom-accessibility-api'
import { userEvent } from '@testing-library/user-event'
import { createFormText } from '@formancy/core/words'
import { LISTED_LOOKUP } from './grid-edit.js'
import { failedSaid, refusedSaid } from './lookup-cell.js'
import { audit, focusedName, unnamed } from './test-accessible.js'
import { lookupCell, mountLookupGrid } from './test-lookup-grid.js'

/*
 * A lookup's cell in edit (0181), without a server: AG Grid as the page
 * configures it, the page's own edit over a real session and its real
 * engine, and a client whose lookups a fake `fetch` answers
 * (test-lookup-grid.tsx) -- what jsdom can show of the combobox: F2
 * opening it named for its field and record, on the stored label, passing
 * the floor with its list open and closed; the arrows, Enter, Escape and
 * Tab; a search sent once the typing stops, the one out aborted by more
 * typing and by the editor closing; a page that goes on said in the form's
 * words; text that names no option and a search that fails each said on
 * the grid's line, the answer kept; and F2 on a lookup the form draws as a
 * list going to the record's form, the line saying why. What the real
 * server answers on both engines, the form's own field showing the pick,
 * and the row saved, is grid-lookup-cell.test.tsx's; where the popup sits,
 * the browser gate's.
 *
 * Found by role and accessible name. The reads the accessibility tree
 * cannot answer, said where they are made: a cell by the `col-id` AG Grid
 * writes on it (`lookupCell`); the active option, the element the box's
 * `aria-activedescendant` names; and the signal a request was sent with.
 */

afterEach(cleanup)

const text = createFormText({ locale: '' })
const NAME = 'Customer, Order 1'
const box = (): HTMLInputElement => screen.getByRole('combobox', { name: NAME })
const customerOf = (session: ReturnType<typeof mountLookupGrid>['session']): unknown => (session.opened().engine.value() as Record<string, unknown>)['customer']

/** What the open list offers, by name; nothing where it is closed, a closed listbox being hidden. */
function offered(): string[] {
  const list = screen.queryByRole('listbox', { name: 'Customer suggestions' })
  return list === null
    ? []
    : within(list)
        .getAllByRole('option')
        .map((option) => computeAccessibleName(option))
}

/** The option the box names active, by name: a DOM read, said above. */
function active(): string | null {
  const id = box().getAttribute('aria-activedescendant')
  const option = id === null ? null : document.getElementById(id)
  return option === null ? null : computeAccessibleName(option)
}

/** F2 on the open row's Customer cell, and the keyboard in its combobox. */
async function opened(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup()
  ;(await lookupCell('1', 'customer')).focus()
  await user.keyboard('{F2}')
  await waitFor(() => expect(focusedName()).toBe(NAME))
  return user
}

describe('a lookup’s cell in edit, without a server (0181)', () => {
  // F2 opens a combobox named for its field and record, the stored
  // answer's label in it -- the row's, asked of nobody -- and the floor
  // holds with its list closed and open. The page's first search goes out
  // once, after the typing that never came, as the form's typeahead's does.
  test('F2 opens a named combobox on the stored label, and the floor holds with its list closed and open', async () => {
    const { lookups } = mountLookupGrid()
    const user = await opened()
    expect(box().value).toBe('Customer 1')
    expect(lookups.labels).toEqual([])
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
    await waitFor(() => expect(lookups.searches.map((each) => each.query)).toEqual(['']))
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(offered().length).toBe(50))
    expect(active()).toBe('Customer 1')
    expect(box().getAttribute('aria-expanded')).toBe('true')
    // A page that goes on is said as the form's typeahead says it.
    expect(screen.getByText(text('options.more', { count: 50 }))).toBeTruthy()
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
  })

  // The arrows move the active option and the keyboard stays in the box;
  // Enter picks it into the engine -- the record's form's draft -- and keeps
  // the edit, and the row draws its label once the edit ends. A pick the
  // engine did not hear would leave the form and the grid two drafts.
  test('the arrows move the active option, Enter picks it into the engine and keeps the edit, and the row draws its label', async () => {
    const { session } = mountLookupGrid()
    const user = await opened()
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(offered().length).toBe(50))
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(active()).toBe('Customer 3')
    expect(document.activeElement).toBe(box())
    await user.keyboard('{Enter}')
    expect(customerOf(session)).toBe('c3')
    expect(document.activeElement).toBe(box())
    expect(box().value).toBe('Customer 3')
    expect(offered()).toEqual([])
    await user.keyboard('{Enter}')
    const cell = await lookupCell('1', 'customer')
    await waitFor(() => expect(document.activeElement).toBe(cell))
    expect(cell.textContent).toBe('Customer 3')
  })

  // Typing searches once it stops, as the form's typeahead does, and aborts
  // the search still out: only what was typed last is asked of the
  // database, and the list is that search's. A search left running when
  // the typing changed would hold a connection for an answer nobody reads,
  // and could draw an older list over the newer one.
  test('typing aborts the search out, and sends one search once it stops', async () => {
    const { lookups } = mountLookupGrid()
    lookups.hold = true
    const user = await opened()
    await waitFor(() => expect(lookups.searches.length).toBe(1))
    expect(lookups.searches[0]?.signal?.aborted).toBe(false)
    lookups.hold = false
    await user.keyboard('{Control>}a{/Control}Customer 5')
    expect(lookups.searches[0]?.signal?.aborted).toBe(true)
    await waitFor(() =>
      expect(offered()).toEqual([
        'Customer 1',
        'Customer 5',
        'Customer 50',
        'Customer 51',
        'Customer 52',
        'Customer 53',
        'Customer 54',
        'Customer 55',
        'Customer 56',
        'Customer 57',
        'Customer 58',
        'Customer 59',
      ]),
    )
    expect(lookups.searches.map((each) => each.query)).toEqual(['', 'Customer 5'])
    expect(lookups.searches[1]?.signal?.aborted).toBe(false)
    lookups.release()
  })

  // A lookup whose list reads another field of its record (0193): its
  // cell's search is told that field's answer as the open record's engine
  // holds it, as the form's own typeahead is, and is asked again when the
  // answer changes; one whose list reads nothing is told `{}`, as both
  // renderers tell it. A cell that sent no answers was answered an empty
  // page by a lookup narrowed by its record (0191), whatever its row held.
  test('a search is told the answers its list reads, and asked again when one changes', async () => {
    const { lookups, session } = mountLookupGrid(['group'])
    await opened()
    await waitFor(() => expect(lookups.searches.map((each) => each.answers)).toEqual([{ group: 'Online' }]))
    act(() => session.opened().engine.setValue(['group'], 'Shop'))
    await waitFor(() => expect(lookups.searches.map((each) => each.answers)).toEqual([{ group: 'Online' }, { group: 'Shop' }]))
    // The person's change of what the list reads cleared the choice in the same write (formancy.ai 0253).
    expect(customerOf(session)).not.toBe('c1')
    cleanup()
    const plain = mountLookupGrid()
    await opened()
    await waitFor(() => expect(plain.lookups.searches.map((each) => each.answers)).toEqual([{}]))
  })

  // A lookup the form draws as a list of its first page has no search a
  // cell could offer: F2 on its cell opens no editor, sends the keyboard to
  // the record's form, and says why on the grid's line. Said nothing, the
  // person would see the keyboard leave the grid on F2 for no reason given.
  test('F2 on a lookup the form lists goes to the record’s form, and the line says why', async () => {
    const { told, lookups } = mountLookupGrid()
    const user = userEvent.setup()
    ;(await lookupCell('1', 'branch')).focus()
    await user.keyboard('{F2}')
    await waitFor(() => expect(told.toRecord).toBe(1))
    expect(told.line.at(-1)).toBe(LISTED_LOOKUP('Branch'))
    expect(screen.queryByRole('combobox', { name: /^Branch, / })).toBeNull()
    expect(lookups.searches).toEqual([])
  })

  // Escape with the list open closes it and drops what was typed; Escape
  // again puts back what the field held when the edit began -- a pick made
  // since among it -- and ends the edit on the cell (0179's Escape).
  test('Escape closes the list, and Escape again gives the cell up, a pick made in it among it', async () => {
    const { session } = mountLookupGrid()
    const user = await opened()
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(offered().length).toBe(50))
    await user.keyboard('{ArrowDown}{Enter}')
    expect(customerOf(session)).toBe('c2')
    await user.keyboard('Cust{ArrowDown}')
    await waitFor(() => expect(offered().length).toBeGreaterThan(0))
    await user.keyboard('{Escape}')
    expect(offered()).toEqual([])
    expect(document.activeElement).toBe(box())
    expect(box().value).toBe('Customer 2')
    await user.keyboard('{Escape}')
    const cell = await lookupCell('1', 'customer')
    await waitFor(() => expect(document.activeElement).toBe(cell))
    expect(customerOf(session)).toBe('c1')
    expect(cell.textContent).toBe('Customer 1')
  })

  // Tab takes the option the person moved to and goes on to the row's next
  // editable cell, as 0179's Tab does: left to the browser it would put the
  // keyboard in the list, which scrolls and so is a Tab stop.
  test('Tab takes the option moved to and goes on to the next cell', async () => {
    const { session } = mountLookupGrid()
    const user = await opened()
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(offered().length).toBe(50))
    await user.keyboard('{ArrowDown}{Tab}')
    await waitFor(() => expect(focusedName()).toBe('Group, Order 1'))
    expect(customerOf(session)).toBe('c2')
  })

  // An answer the page has no label for -- not read yet, or of a record this
  // person may not see -- is called by its record's key, at rest and in the
  // box, as the list calls a record (0218); and what is called 1, 7 stays the
  // token it was, since nothing was typed.
  test('an answer with no label is said by its key, and leaving it writes nothing', async () => {
    const { session } = mountLookupGrid()
    act(() => session.opened().engine.setValue(['customer'], 'k1:1,7'))
    await waitFor(async () => expect((await lookupCell('1', 'customer')).textContent).toBe('1, 7'))
    const user = await opened()
    expect(box().value).toBe('1, 7')
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(offered()[0]).toBe('1, 7'))
    await user.keyboard('{Escape}{Tab}')
    await waitFor(() => expect(focusedName()).toBe('Group, Order 1'))
    expect(customerOf(session)).toBe('k1:1,7')
  })

  // Text that names no option is never written: the answer is kept, and
  // the grid's line says why in the form's words. A cell that wrote it
  // would send a label as a key, which the server refuses.
  test('text that names no option is not written, and the line says why', async () => {
    const { session, told } = mountLookupGrid()
    const user = await opened()
    await user.keyboard('{Control>}a{/Control}Nobody')
    await user.keyboard('{Tab}')
    await waitFor(() => expect(focusedName()).toBe('Group, Order 1'))
    expect(customerOf(session)).toBe('c1')
    expect(told.line.at(-1)).toBe(refusedSaid('Customer', text))
  })

  // A search the server refuses changes nothing and the line says so in the
  // form's words (0022): an empty list said as "no match" would tell a
  // person the customer does not exist.
  test('a search that fails says so on the line, and the answer is kept', async () => {
    const { session, told, lookups } = mountLookupGrid()
    lookups.fail = true
    const user = await opened()
    await waitFor(() => expect(told.line.at(-1)).toBe(failedSaid('Customer', text)))
    await user.keyboard('{ArrowDown}')
    expect(offered()).toEqual(['Customer 1'])
    expect(screen.queryByText(text('options.noMatch'))).toBeNull()
    expect(customerOf(session)).toBe('c1')
  })

  // An editor closed while its search is out aborts it, so the database
  // stops on the person's leaving (0061); a search left running would hold
  // a connection for nothing.
  test('closing the editor aborts the search that is out', async () => {
    const { lookups } = mountLookupGrid()
    lookups.hold = true
    const user = await opened()
    await waitFor(() => expect(lookups.searches.length).toBe(1))
    expect(lookups.searches[0]?.signal?.aborted).toBe(false)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).not.toBe(screen.queryByRole('combobox', { name: NAME })))
    expect(lookups.searches[0]?.signal?.aborted).toBe(true)
    lookups.release()
  })
})
