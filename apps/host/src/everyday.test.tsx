import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { audit, focusedName, unnamed } from './test-accessible.js'
import { answer, answeredOnce, control, formLink, gridSection, gridStatus, mount, shows, signIn } from './test-host.js'
import type { User } from './test-host.js'
import { PREFERENCES } from './prefs.js'
import { ENGINES, startPlane, TOKENS } from './test-plane.js'
import type { Plane } from './test-plane.js'

/*
 * The everyday page (0210), against the real server on both engines: one bar
 * over the records and the record, with the classic page's own controls in
 * it. What each control does is held where it was built, on the classic
 * page; here it is that they are there, named, and act on the same list --
 * and that changing the page is a change of frame alone, whatever a person
 * was in the middle of.
 *
 * What it looks like -- the bar over both lanes, how many rows are in sight,
 * a phone's Forms folded away -- is the browser gate's
 * (scripts/browser/everyday.mjs). `localStorage` is read directly: it is the
 * browser's, not the tree's; and so is whether the list has both lanes, by the
 * attribute the stylesheet reads, since no role says it.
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

/** The everyday page with a form's records listed: the title names the page there, without the form's id. */
async function everyday(formId: string, page?: 'everyday'): Promise<User> {
  const user = mount(plane.fetch, page === undefined ? {} : { page })
  await signIn(user, TOKENS.clerk)
  await user.click(await formLink(formId))
  await screen.findByRole('heading', { level: 2, name: 'Order' }, ARRIVES)
  await answeredOnce('Records')
  return user
}

const grid = (): HTMLElement => screen.getByRole('grid', { name: 'Records' })
const display = (): Promise<HTMLElement> => screen.findByRole('dialog', { name: 'Display' })

/** The first record of the page, opened by a press on its first cell. */
async function openFirst(user: User): Promise<void> {
  const cell = within(grid()).getAllByRole('gridcell')[0]
  if (cell === undefined) throw new Error('the page lists no record')
  await user.click(cell)
  await waitFor(() => expect(within(screen.getByRole('region', { name: 'React' })).queryByRole('form')).not.toBeNull(), ARRIVES)
}

/**
 * How many requests the page has sent, once it is at rest: none sent for a
 * second, four of a typed search's pauses. A record opened goes on asking after
 * its form is drawn -- a lookup's options, after a pause -- and on a slow
 * runner the last of those was sent while a test that counted from the form
 * on had begun to change the page (CI run 51639173066).
 */
async function atRest(): Promise<number> {
  let since = Date.now()
  let last = plane.sent.length
  await waitFor(() => {
    if (plane.sent.length !== last) {
      last = plane.sent.length
      since = Date.now()
    }
    expect(Date.now() - since, 'the page went on asking').toBeGreaterThanOrEqual(1000)
  }, ARRIVES)
  return last
}

describe.each(ENGINES)('the everyday page on $engine', ({ formId }) => {
  // The page changed while a record is half typed: made again for the other
  // frame, the form would come back as it is stored and the list from its
  // first page, and a person who only wanted to look would have lost their
  // work. The same elements, then, and not a request; and the keyboard goes
  // to the choice in the frame that is drawn, since the one it was on is gone.
  test('changes to the classic page and back under a record half typed, asking the server for nothing', async () => {
    const user = await everyday(formId, 'everyday')
    await openFirst(user)
    await answer(user, 'React', 'Notes', 'half typed')
    await shows('React', 'Notes', 'half typed')
    const before = { grid: grid(), notes: control('React', 'Notes'), sent: await atRest() }

    await user.click(screen.getByRole('button', { name: 'Display' }))
    await user.click(within(await display()).getByRole('radio', { name: 'Classic' }))
    await screen.findByRole('heading', { level: 3, name: 'Records' }, ARRIVES)
    await waitFor(() => expect(focusedName()).toBe('Everyday page'))
    expect({ grid: grid() === before.grid, notes: control('React', 'Notes') === before.notes, typed: control('React', 'Notes').value }).toEqual({
      grid: true,
      notes: true,
      typed: 'half typed',
    })
    expect(localStorage.getItem(PREFERENCES.page)).toBe('classic')

    await user.click(screen.getByRole('button', { name: 'Everyday page' }))
    await waitFor(() => expect(focusedName()).toBe('Display'))
    expect(screen.queryByRole('heading', { level: 3, name: 'Records' })).toBeNull()
    expect({ grid: grid() === before.grid, typed: control('React', 'Notes').value }).toEqual({ grid: true, typed: 'half typed' })
    // Named, so a failure says what was asked for; at rest again, since what the change asked for may be sent a moment after it.
    await atRest()
    expect(plane.sent.slice(before.sent).map(({ method, path }) => `${method} ${path}`)).toEqual([])
  })

  // A host application that updates keeps the page its people know: only a
  // deployment that says so, or a person who chooses, has the everyday one.
  test('is not drawn until the deployment says so or the person chooses', async () => {
    const user = mount(plane.fetch)
    await signIn(user, TOKENS.clerk)
    await user.click(await formLink(formId))
    await screen.findByRole('heading', { level: 3, name: 'Records' }, ARRIVES)
    expect(screen.queryByRole('button', { name: 'Display' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Everyday page' }))
    expect(await screen.findByRole('button', { name: 'Display' }, ARRIVES)).toBeTruthy()
  })

  // Before a form is open there is no bar, and so no Display: without a way
  // of its own the everyday page would be one a person could enter and not
  // leave, and the keyboard would be nowhere after they did.
  test('is entered and left with no form open, the keyboard staying on the way', async () => {
    const user = mount(plane.fetch)
    await signIn(user, TOKENS.clerk)
    await user.click(await screen.findByRole('button', { name: 'Everyday page' }, ARRIVES))
    await waitFor(() => expect(focusedName()).toBe('Classic page'))
    await user.click(screen.getByRole('button', { name: 'Classic page' }))
    await waitFor(() => expect(focusedName()).toBe('Everyday page'))
    expect(localStorage.getItem(PREFERENCES.page)).toBe('classic')
  })

  // The everyday page is drawn for the record beside the list, the classic
  // one for the records above it: a layout nobody chose changes with the
  // page, and one a person chose is theirs on both.
  test('opens with the record beside the list, until the person chooses a layout', async () => {
    const user = await everyday(formId, 'everyday')
    expect(window.location.hash).toContain('layout=side-by-side')
    await user.click(screen.getByRole('button', { name: 'Display' }))
    await user.click(within(await display()).getByRole('radio', { name: 'Classic' }))
    await waitFor(() => expect(window.location.hash).toContain('layout=stacked'))
    await user.click(screen.getByRole('radio', { name: 'Drill down' }))
    await user.click(screen.getByRole('button', { name: 'Everyday page' }))
    await screen.findByRole('button', { name: 'Display' }, ARRIVES)
    expect(window.location.hash).toContain('layout=drill')
  })

  // The list has the room of both lanes until a record is open (0235), so a
  // record can be closed again: the keyboard back on the row it was opened
  // from, and typing asked about first, as for any other way out of it.
  test('closes an open record, asks about what was typed, and goes back to its row', async () => {
    const user = await everyday(formId, 'everyday')
    const alone = (): boolean => document.querySelector('.lanes')?.hasAttribute('data-alone') === true
    expect(alone()).toBe(true)
    await openFirst(user)
    expect(alone()).toBe(false)
    await answer(user, 'React', 'Notes', 'half typed')
    await user.click(screen.getByRole('button', { name: 'Close record' }))
    await user.click(await screen.findByRole('button', { name: 'Keep editing' }))
    expect(focusedName()).toBe('Close record')
    expect(control('React', 'Notes').value).toBe('half typed')
    await user.click(screen.getByRole('button', { name: 'Close record' }))
    await user.click(await screen.findByRole('button', { name: /^Discard/ }))
    await waitFor(() =>
      expect(document.activeElement?.closest('[role="row"]')).toBe(
        within(grid())
          .getAllByRole('row')
          .find((row) => within(row).queryAllByRole('gridcell').length > 0),
      ),
    )
    expect(alone()).toBe(true)
    expect(screen.queryByRole('button', { name: 'Close record' })).toBeNull()
    expect(gridStatus('Records')?.textContent).toMatch(/^Discarded the unsaved changes/)

    // A new one, nothing typed: closed without a question, the keyboard on what opened it.
    await user.click(screen.getByRole('button', { name: 'New record' }))
    await waitFor(() => expect(alone()).toBe(false))
    await user.click(await screen.findByRole('button', { name: 'Close record' }))
    await waitFor(() => expect(focusedName()).toBe('New record'))
    expect(alone()).toBe(true)
  })

  // The bar's controls are the list's own: a search typed in it narrows the
  // grid, and its line at the foot says so.
  test('searches from its bar, and says at the foot what is listed', async () => {
    const user = await everyday(formId, 'everyday')
    await user.type(screen.getByRole('textbox', { name: 'Search' }), 'no order holds this')
    await waitFor(() => expect(gridStatus('Records')?.textContent).toMatch(/no order holds this/), ARRIVES)
    const foot = within(gridSection('Records'))
    expect(foot.getByRole('button', { name: 'Download CSV' })).toBeTruthy()
    await user.click(foot.getByRole('button', { name: 'Clear search' }))
    await waitFor(() => expect(gridStatus('Records')?.textContent).toMatch(/^Rows 1–/), ARRIVES)
    expect(focusedName()).toBe('Search')
  })

  // Separate views show a record in the records' place: the bar is then the
  // title and Display alone, or the page would lose its heading and the way
  // back to another layout.
  test('keeps its title and Display where a layout hides the records', async () => {
    const user = await everyday(formId, 'everyday')
    await user.click(screen.getByRole('button', { name: 'Display' }))
    await user.click(within(await display()).getByRole('radio', { name: 'Separate views' }))
    await user.keyboard('{Escape}')
    // Enter on a row opens its record and moves there.
    within(grid()).getAllByRole('gridcell')[0]?.focus()
    await user.keyboard('{Enter}')
    await screen.findByRole('button', { name: 'Back to the records' }, ARRIVES)
    expect({
      titles: screen.getAllByRole('heading', { level: 2, name: 'Order' }).length,
      display: screen.getAllByRole('button', { name: 'Display' }).length,
      search: screen.queryByRole('textbox', { name: 'Search' }),
    }).toEqual({ titles: 1, display: 1, search: null })
    expect({ axe: await audit(), unnamed: unnamed() }).toEqual({ axe: [], unnamed: [] })
  })

  // Every state of the frame, held to axe and a name on every control as
  // the classic page's are (page.test.tsx).
  test('names every control and passes axe in each state of its frame', async () => {
    const user = await everyday(formId, 'everyday')
    const floor = async (state: string): Promise<unknown> => ({ state, axe: await audit(), unnamed: unnamed() })
    const clean = (state: string): unknown => ({ state, axe: [], unnamed: [] })
    expect(await floor('records')).toEqual(clean('records'))
    await user.click(screen.getByRole('button', { name: 'As text' }))
    expect(await floor('as text')).toEqual(clean('as text'))
    await user.click(screen.getByRole('button', { name: 'Display' }))
    await user.click(within(await display()).getByRole('button', { name: 'Columns' }))
    expect(await floor('display')).toEqual(clean('display'))
    await user.click(within(await display()).getByRole('button', { name: 'Done' }))
    await openFirst(user)
    expect(await floor('a record open')).toEqual(clean('a record open'))
  })
})
