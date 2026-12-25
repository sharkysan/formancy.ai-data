import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { computeAccessibleDescription } from 'dom-accessibility-api'
import { createLastSave } from './last-save.js'
import { LastSaveContext, LastSaveLine } from './last-save-line.js'
import type { Page } from './page.js'
import { PREFERENCES } from './prefs.js'
import { createSession } from './session.js'
import type { Session } from './session.js'
import { MAY_HAVE_GONE, TYPED_SINCE, UNDO_WAITS } from './take-back.js'
import { audit, focusedName, unnamed } from './test-accessible.js'
import { MENU, memory, orderForm } from './test-memory.js'
import type { Memory } from './test-memory.js'
import { Workspace } from './workspace.js'

/*
 * The line under the list that says what was saved last, with its Undo
 * (0217), on the page itself over records from memory: where it stands on
 * both pages, what is heard, what a press sends under each renderer, where
 * the keyboard is after it, and what leaves the offer standing. What an Undo
 * sends in every case is last-save.test.ts's; what the engines store of one
 * is take-back-page.test.tsx's, on both.
 *
 * Found by role and accessible name. Read off the DOM, because the tree has
 * nothing to say of it: `aria-disabled`, which Testing Library's role
 * queries do not filter on, and the order two elements stand in, the
 * grid's by the well the page draws it in.
 */

beforeAll(() => {
  document.documentElement.lang = 'en'
  document.title = 'Orders'
})

const clean = (): void => {
  localStorage.clear()
  window.history.replaceState(null, '', '/')
}
beforeEach(clean)
afterEach(() => {
  cleanup()
  clean()
})

const ARRIVES = { timeout: 15_000 }
const NAMES = { react: 'React', angular: 'Angular' } as const
type Shown = keyof typeof NAMES
type User = ReturnType<typeof userEvent.setup>

/** The workspace over `data`, signed in, with the orders listed. */
async function orders(data: Memory, { page = 'classic', renderer = 'react' }: { page?: Page; renderer?: Shown } = {}): Promise<User> {
  localStorage.setItem(PREFERENCES.renderer, renderer)
  window.history.replaceState(null, '', '#form=order')
  render(
    <>
      <header>
        <h1>Orders</h1>
      </header>
      <Workspace signedIn={{ client: data.client, menu: MENU }} onSignOut={() => undefined} page={page} />
    </>,
  )
  await screen.findByRole('gridcell', { name: 'note 1' }, ARRIVES)
  return userEvent.setup()
}

const grid = (): HTMLElement => screen.getByRole('grid', { name: 'Records' })
const cell = (name: string): Promise<HTMLElement> => within(grid()).findByRole('gridcell', { name }, ARRIVES)
const line = (): HTMLElement => screen.getByRole('status', { name: 'Last save' })
const says = (words: string): Promise<void> => waitFor(() => expect(line().textContent).toBe(words), ARRIVES)
const undo = (): HTMLElement => screen.getByRole('button', { name: 'Undo' })
const offered = (): boolean => screen.queryByRole('button', { name: 'Undo' }) !== null
const pane = (renderer: Shown): HTMLElement => screen.getByRole('region', { name: NAMES[renderer] })
const notes = (): HTMLInputElement => screen.getByRole('textbox', { name: 'Notes' })
/** The first control of the page that stands after the grid's well, which holds whatever AG Grid draws of its own and has no role. */
function afterGrid(): Element | undefined {
  const well = grid().closest('.grid-bench')
  return [...document.querySelectorAll('button, input, select, textarea, a[href]')].find(
    (control) => well !== null && !well.contains(control) && (well.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
  )
}
/** What the pane's own line says: the first status in it. */
const paneSays = (renderer: Shown): string => within(pane(renderer)).getAllByRole('status')[0]?.textContent ?? ''

/** The record whose note is `note` opened by a press on its row, and its form drawn. */
async function open(user: User, note: string): Promise<void> {
  await user.click(await cell(note))
  await waitFor(() => expect(notes().value).toBe(note), ARRIVES)
}

/** `text` typed as the open record's note, and Save pressed. */
async function saveNote(user: User, text: string): Promise<void> {
  await user.clear(notes())
  await user.type(notes(), text)
  await user.click(screen.getByRole('button', { name: 'Save' }))
}

describe.each([
  { page: 'classic', renderer: 'react' },
  { page: 'classic', renderer: 'angular' },
  { page: 'everyday', renderer: 'react' },
  { page: 'everyday', renderer: 'angular' },
] as const)('the last save on the $page page, under $renderer', ({ page, renderer }) => {
  // From Save to Undo and back, by the keyboard: the line was there before
  // it spoke, so that it is heard; Undo is the first thing after the list;
  // and the keyboard, whose button goes with the answer, is on the line, not
  // at the top of the page.
  test('is said under the list, and taken back from the keyboard', async () => {
    const data = memory()
    const user = await orders(data, { page, renderer })
    const before = line()
    expect({ said: before.textContent, offered: offered() }).toEqual({ said: '', offered: false })
    await open(user, 'note 1')
    await saveNote(user, 'typed')
    await says('Saved Order k1:1. Undo')
    expect(line()).toBe(before)
    expect(grid().compareDocumentPosition(line()) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0)
    expect(computeAccessibleDescription(undo())).toBe('Saved Order k1:1.')
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])

    // The next control after the grid, which a browser's Tab leaves in one stop (scripts/browser/taking-back.mjs) and jsdom's does not.
    expect(afterGrid()).toBe(undo())
    undo().focus()
    await user.keyboard('{Enter}')
    await says('Taken back.')
    expect(focusedName()).toBe('Last save')
    expect(document.activeElement?.contains(line())).toBe(true)
    expect(data.sent.map(({ version, answers }) => ({ version, notes: answers['notes'] }))).toEqual([
      { version: '1', notes: 'typed' },
      { version: '2', notes: 'note 1' },
    ])
    await waitFor(() => expect(notes().value).toBe('note 1'), ARRIVES)
    // The list shows it, and the form no longer says that the save it says nothing more of is saved.
    await cell('note 1')
    expect(paneSays(renderer)).toBe('')
    expect(offered()).toBe(false)
    expect(await audit()).toEqual([])
  })
})

describe('Undo', () => {
  // The line may arrive under the pointer that has just pressed Save: the
  // second press of that double press lands on Undo, and takes nothing back
  // -- nor the keyboard from where the first left it. Pressed twice itself,
  // it sends once.
  test('takes no second press of a double press, on Save or on itself', async () => {
    const data = memory()
    const user = await orders(data)
    await open(user, 'note 1')
    await saveNote(user, 'typed')
    await says('Saved Order k1:1. Undo')
    // fireEvent answers false where the press was told not to move the focus.
    expect(fireEvent.mouseDown(undo(), { detail: 2 })).toBe(false)
    fireEvent.click(undo(), { detail: 2 })
    expect(data.sent).toHaveLength(1)
    await user.dblClick(undo())
    await says('Taken back.')
    expect(data.sent).toHaveLength(2)
  })

  // Beside a save still out it waits, there and described, never gone: gone,
  // it would drop the keyboard of whoever had just come to it.
  test('waits while a save is out, and says why', async () => {
    const data = memory()
    const user = await orders(data)
    await open(user, 'note 1')
    await saveNote(user, 'typed')
    await says('Saved Order k1:1. Undo')
    data.hold()
    await saveNote(user, 'typed again')
    undo().focus()
    expect({ disabled: undo().getAttribute('aria-disabled'), description: computeAccessibleDescription(undo()) }).toEqual({
      disabled: 'true',
      description: `Saved Order k1:1. ${UNDO_WAITS}`,
    })
    await user.keyboard('{Enter}')
    expect(data.sent).toHaveLength(2)
    data.answer()
    await waitFor(() => expect(undo().getAttribute('aria-disabled')).toBeNull(), ARRIVES)
    // The Undo of the second save is another button: the keyboard, on the first one's, is beside it and not on it.
    expect(focusedName()).toBe('Last save')
  })

  // The next save's line may be drawn in the one step that takes the last
  // one's away: the same button would then stand for another save under a
  // keyboard that came to it for the first.
  test('is another button for another save, however soon it comes', async () => {
    const data = memory()
    const sessions: Session[] = []
    const last = createLastSave({ client: data.client, sessions: () => sessions })
    // Saved past the line's own client, so that nothing takes the first save's words away before the second's come.
    const session = createSession({ client: data.client, formId: 'order', definition: orderForm(), renderer: 'react' })
    sessions.push(session)
    session.open(data.stored('k1:1'))
    const saved = async (note: string): Promise<void> => {
      const { engine } = session.opened()
      engine.setValue(['notes'], note)
      await session.save({ ok: engine.submit().ok, data: engine.value() })
      last.saved(session)
    }
    render(
      <LastSaveContext.Provider value={last}>
        <LastSaveLine />
      </LastSaveContext.Provider>,
    )
    await act(() => saved('typed'))
    undo().focus()
    await act(() => saved('typed again'))
    expect({ offered: offered(), keyboard: focusedName() }).toEqual({ offered: true, keyboard: 'Last save' })
  })

  // What the person typed since stays in the form, and the line says that it
  // is there: they see the note they are writing, and the amount go back.
  test('leaves what was typed since in the form, and says so', async () => {
    const data = memory()
    const user = await orders(data)
    await open(user, 'note 1')
    const amount = screen.getByRole('textbox', { name: /^Amount/ })
    await user.clear(amount)
    await user.type(amount, '5.00')
    await saveNote(user, 'typed')
    await says('Saved Order k1:1. Undo')
    await user.type(notes(), ' since')
    await user.click(undo())
    await says(`Taken back. ${TYPED_SINCE}`)
    await waitFor(() => expect((amount as HTMLInputElement).value).toBe('1.00'), ARRIVES)
    expect(notes().value).toBe('typed since')
  })

  // A row saved as it is left (0179) is the same save. Its grid says it
  // nowhere else: the same sentence twice, one line apart, would be heard
  // twice and read as two saves.
  test('is offered for a row saved in the grid, which is said once', async () => {
    const data = memory()
    const user = await orders(data)
    await open(user, 'note 1')
    ;(await cell('note 1')).focus()
    await user.keyboard('{F2}')
    const editor = await screen.findByRole('textbox', { name: 'Notes, Order k1:1' }, ARRIVES)
    await user.clear(editor)
    await user.type(editor, 'in the row{Enter}')
    await says('Saved Order k1:1. Undo')
    expect(screen.getAllByRole('status').filter((status) => status.textContent?.startsWith('Saved Order'))).toHaveLength(1)
    await user.click(undo())
    await says('Taken back.')
    await cell('note 1')
    expect(data.stored('k1:1').answers['notes']).toBe('note 1')
  })

  // Looking around does nothing to a record, so it costs nobody their Undo:
  // another record, the next page, a sort, a layout, the other page -- the
  // same line in each. The record is not open by then, and its row is.
  test('stays through another record, a page, a sort, a layout and the other page', async () => {
    const data = memory({ count: 60 })
    const user = await orders(data)
    await open(user, 'note 1')
    await saveNote(user, 'typed')
    await says('Saved Order k1:1. Undo')
    const before = line()
    await open(user, 'note 2')
    await user.click(screen.getByRole('button', { name: 'Next rows' }))
    await cell('note 51')
    await user.click(screen.getByRole('button', { name: 'Previous rows' }))
    await cell('typed')
    await user.click(within(grid()).getByRole('columnheader', { name: /^Notes/ }))
    await waitFor(() => expect(screen.getAllByRole('status').some((status) => status.textContent === 'Rows 1–50; more follow.')).toBe(true), ARRIVES)
    await user.click(screen.getByRole('radio', { name: 'Side by side' }))
    await user.click(screen.getByRole('button', { name: 'Everyday page' }))
    await screen.findByRole('button', { name: 'Display' }, ARRIVES)
    expect({ said: line().textContent, same: line() === before }).toEqual({ said: 'Saved Order k1:1. Undo', same: true })
    expect(await audit()).toEqual([])
    const listed = data.listed.length
    await user.click(undo())
    await says('Taken back.')
    await waitFor(() => expect(data.listed.length).toBeGreaterThan(listed), ARRIVES)
    expect(data.stored('k1:1').answers['notes']).toBe('note 1')
    // The record open since is as it was.
    expect(notes().value).toBe('note 2')
  })

  // One view at a time: the line goes out of sight with the list while the
  // record is shown in its place, and is there, with its Undo, when the
  // person comes back to the records.
  test('is under the records when the person comes back to them in Separate views', async () => {
    const data = memory()
    const user = await orders(data)
    await user.click(screen.getByRole('radio', { name: 'Separate views' }))
    await user.click(await cell('note 1'))
    await waitFor(() => expect(notes().value).toBe('note 1'), ARRIVES)
    await saveNote(user, 'typed')
    await waitFor(() => expect(paneSays('react')).toBe('Saved.'), ARRIVES)
    expect(offered()).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Back to the records' }))
    await says('Saved Order k1:1. Undo')
    await user.click(undo())
    await says('Taken back.')
    await cell('note 1')
  })

  // A line of the order is a record like any other, saved in a form of its
  // own: the list's line says it, and its Undo reaches the line's form --
  // or, another line open there since, the order's own list of lines.
  test('is offered for a record saved under another, and its own list follows', async () => {
    const data = memory()
    const user = await orders(data)
    await open(user, 'note 1')
    await user.click(await screen.findByRole('tab', { name: 'Order line' }, ARRIVES))
    const lines = (): HTMLElement => screen.getByRole('region', { name: 'Order line' })
    const line = (quantity: string): Promise<HTMLElement> => within(lines()).findByRole('gridcell', { name: quantity }, ARRIVES)
    const quantity = (): HTMLInputElement => within(lines()).getByRole('textbox', { name: 'Quantity' })
    const change = async (from: string, to: string): Promise<void> => {
      await user.click(await line(from))
      await waitFor(() => expect(quantity().value).toBe(from), ARRIVES)
      await user.clear(quantity())
      await user.type(quantity(), to)
      await user.click(within(lines()).getByRole('button', { name: 'Save' }))
    }
    await change('1', '7')
    await says('Saved Order line k1:1,1. Undo')
    await line('7')
    await user.click(undo())
    await says('Taken back.')
    await line('1')
    await waitFor(() => expect(quantity().value).toBe('1'), ARRIVES)

    await change('1', '8')
    await says('Saved Order line k1:1,1. Undo')
    await user.click(await line('2'))
    await waitFor(() => expect(quantity().value).toBe('2'), ARRIVES)
    await user.click(undo())
    await says('Taken back.')
    await line('1')
    expect({ stored: data.stored('k1:1,1').answers['quantity'], open: quantity().value }).toEqual({ stored: '1', open: '2' })
  })

  // A new record is the next thing done, and says itself where it was made;
  // another form's page starts with nothing said.
  test('goes with the next record made, and with another form', async () => {
    const data = memory()
    const user = await orders(data)
    await open(user, 'note 1')
    await saveNote(user, 'typed')
    await says('Saved Order k1:1. Undo')
    await user.click(screen.getByRole('button', { name: 'New record' }))
    const amount = await screen.findByRole('textbox', { name: /^Amount/ }, ARRIVES)
    await user.type(amount, '9.00')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(paneSays('react')).toBe('Created record k1:4.'), ARRIVES)
    expect({ said: line().textContent, offered: offered() }).toEqual({ said: '', offered: false })

    await waitFor(() => expect(notes()).toBeTruthy())
    await saveNote(user, 'the new one')
    await says('Saved Order k1:4. Undo')
    await user.click(screen.getByRole('link', { name: /other$/ }))
    await screen.findByRole('heading', { level: 2, name: /Other order/ }, ARRIVES)
    await cell('note 2')
    expect({ said: line().textContent, offered: offered() }).toEqual({ said: '', offered: false })
  })
})

describe('an Undo whose answer was lost', () => {
  // It may have been stored: said, never sent again, and the way to find out
  // beside it with the keyboard near; signing out asks, as it asks about a
  // save. Stored, the form's own way to the record as it is now is offered.
  test('is said, asked about on the way out, and checked by one read', async () => {
    const data = memory()
    const user = await orders(data)
    await open(user, 'note 1')
    await saveNote(user, 'typed')
    await says('Saved Order k1:1. Undo')
    data.lose(true)
    await user.click(undo())
    await says(`${MAY_HAVE_GONE} Check whether it was taken back`)
    await waitFor(() => expect(focusedName()).toBe('Last save'))
    expect(await audit()).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    const asked = await screen.findByRole('region', { name: 'Unsaved changes' }, ARRIVES)
    expect(asked.textContent).toContain('Order k1:1')
    expect(asked.textContent).toContain('a save that may have been stored, not yet checked.')
    await user.click(within(asked).getByRole('button', { name: 'Keep editing' }))

    await user.tab({ shift: true })
    screen.getByRole('button', { name: 'Check whether it was taken back' }).focus()
    await user.keyboard('{Enter}')
    await says('The record has changed since, by this Undo or by someone else. Load the saved record')
    expect(focusedName()).toBe('Last save')
    expect(data.sent).toHaveLength(2)
    await user.click(within(line()).getByRole('button', { name: 'Load the saved record' }))
    await waitFor(() => expect(notes().value).toBe('note 1'), ARRIVES)
    expect({ said: line().textContent, pane: paneSays('react') }).toEqual({ said: '', pane: 'Loaded the saved record. Your changes were discarded.' })
  })
})
