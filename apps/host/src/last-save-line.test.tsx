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
import { LOADING_DROPS, MAY_HAVE_GONE, TYPED_SINCE, UNDO_WAITS } from './take-back.js'
import { audit, focusedName, unnamed } from './test-accessible.js'
import { MENU, memory, orderForm } from './test-memory.js'
import type { Memory } from './test-memory.js'
import { Workspace } from './workspace.js'

/*
 * The line that says what was saved last, with its Undo (0217), on the page
 * itself over records from memory: where it stands on both pages and in
 * each layout, what is heard, what a press sends under each renderer, where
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
/** The first control of the page that stands after `at`: after the grid's well, which holds whatever AG Grid draws of its own and has no role, or after Save. */
function after(at: Element | null): Element | undefined {
  return [...document.querySelectorAll('button, input, select, textarea, a[href]')].find(
    (control) => at !== null && !at.contains(control) && (at.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
  )
}
const afterGrid = (): Element | undefined => after(grid().closest('.grid-bench'))
const afterSave = (): Element | undefined => after(screen.getByRole('button', { name: 'Save' }))
const step = (name: string): Promise<HTMLElement> => screen.findByRole('button', { name }, ARRIVES)
/** What is said in the form where a step of the state was (0220); null while it is not said. */
const marked = (words: string): HTMLElement | null => screen.queryAllByRole('paragraph').find((paragraph) => paragraph.textContent === words) ?? null
/** The line of order 1's saved note, and of its Undo. */
const SAVED = 'Saved Order 1 (Notes). Undo'
const BACK = 'Taken back: Order 1 (Notes).'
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
  // it spoke, so that it is heard; Undo is the first thing after what was
  // saved from -- the list, beside the record on the everyday page, and Save
  // itself on the classic one, whose record is under the list; and the
  // keyboard, whose button goes with the answer, is on the line, not at the
  // top of the page.
  test('is said where the person saves, and taken back from the keyboard', async () => {
    const data = memory()
    const user = await orders(data, { page, renderer })
    const before = line()
    expect({ said: before.textContent, offered: offered() }).toEqual({ said: '', offered: false })
    await open(user, 'note 1')
    await saveNote(user, 'typed')
    await says(SAVED)
    expect(line()).toBe(before)
    expect(computeAccessibleDescription(undo())).toBe('Saved Order 1 (Notes).')
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])

    // The next control in the page: a browser's Tab leaves the grid in one stop (scripts/browser/taking-back.mjs), and jsdom's does not.
    expect(page === 'everyday' ? afterGrid() : afterSave()).toBe(undo())
    undo().focus()
    await user.keyboard('{Enter}')
    await says(BACK)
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

// A step that can be moved straight back is taken by its one press because
// Undo is there after it (0220): so Undo has to be, whichever way it is
// asked for, and the step offered again once it is taken back.
describe.each(['react', 'angular'] as const)('a step of the state and its Undo, under %s', (renderer) => {
  // By the line's button, and by Ctrl+Z from the sentence, where the
  // keyboard is after the step: gone with what it said, it leaves the
  // keyboard on the step.
  test('is taken at once, and back, by the button and by Ctrl+Z', async () => {
    const data = memory()
    const user = await orders(data, { renderer })
    await open(user, 'note 1')
    const PLACED = 'Saved Order 1 (Status). Undo'
    const TAKEN_BACK = 'Taken back: Order 1 (Status).'

    await user.click(await step('Mark as placed'))
    await says(PLACED)
    await waitFor(() => expect(document.activeElement).toBe(marked('Marked as placed.')))
    expect(data.stored('k1:1').answers['status']).toBe('placed')
    expect(await audit()).toEqual([])
    await user.click(undo())
    await says(TAKEN_BACK)
    expect({ stored: data.stored('k1:1').answers['status'], said: marked('Marked as placed.'), keyboard: focusedName() }).toEqual({
      stored: 'draft',
      said: null,
      keyboard: 'Last save',
    })

    await user.click(await step('Mark as placed'))
    await says(PLACED)
    await waitFor(() => expect(document.activeElement).toBe(marked('Marked as placed.')))
    await user.keyboard('{Control>}z{/Control}')
    await says(TAKEN_BACK)
    await waitFor(() => expect(focusedName()).toBe('Mark as placed'))
    expect({ stored: data.stored('k1:1').answers['status'], said: marked('Marked as placed.') }).toEqual({ stored: 'draft', said: null })
    expect(data.sent.map(({ answers }) => answers['status'])).toEqual(['placed', 'draft', 'placed', 'draft'])
  })

  // Nothing comes back from shipped: it asks, and what it asks about is so
  // -- no Undo after it, and Ctrl+Z does nothing.
  test('asks first where there is no way back, and offers none after', async () => {
    const data = memory()
    data.change('k1:1', { status: 'placed' })
    const user = await orders(data, { renderer })
    await open(user, 'note 1')
    await user.click(await step('Mark as shipped'))
    const question = await screen.findByRole('region', { name: `${NAMES[renderer]} Mark as shipped?` }, ARRIVES)
    expect(question.textContent).toContain('You cannot move it straight back.')
    expect(data.sent).toEqual([])
    await user.click(within(question).getByRole('button', { name: 'Mark it as shipped' }))
    await says('Saved Order 1 (Status). You cannot move it back from shipped.')
    await waitFor(() => expect(document.activeElement).toBe(marked('Marked as shipped.')))
    expect(offered()).toBe(false)
    await user.keyboard('{Control>}z{/Control}')
    expect({ sent: data.sent.length, stored: data.stored('k1:1').answers['status'] }).toEqual({ sent: 1, stored: 'shipped' })
  })
})

// The form follows its record's state (0220), whichever way it moved there:
// what is on the page is that form's still, and says so.
describe.each(['react', 'angular'] as const)('an order placed and then shipped, under %s', (renderer) => {
  const status = (): HTMLSelectElement => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Status' })
  const states = (): string[] =>
    within(status())
      .getAllByRole<HTMLOptionElement>('option')
      .map(({ value }) => value)
      .filter((value) => value !== '')

  // The next step is there at once, and so is everything the first one said:
  // the form's own line, the last save's and its Undo.
  test('is shipped without being opened again, and offers nothing after', async () => {
    const data = memory()
    const user = await orders(data, { renderer })
    await open(user, 'note 1')
    await user.click(await step('Mark as placed'))
    await says('Saved Order 1 (Status). Undo')
    const ship = await step('Mark as shipped')
    expect({ pane: paneSays(renderer), offered: offered() }).toEqual({ pane: 'Saved.', offered: true })
    await user.click(ship)
    await user.click(await screen.findByRole('button', { name: 'Mark it as shipped' }, ARRIVES))
    await says('Saved Order 1 (Status). You cannot move it back from shipped.')
    await waitFor(() => expect({ disabled: status().disabled, states: states() }).toEqual({ disabled: true, states: ['shipped'] }), ARRIVES)
    expect(data.stored('k1:1')).toMatchObject({ version: '3', answers: { status: 'shipped' } })
    expect(await audit()).toEqual([])
  })

  // Moved in its row of the grid (0179), whose draft the form is: the row is
  // the open record's still, its cell the keyboard's, and F2 there offers
  // what the state it is in now does.
  test('is followed from its row in the grid, and back by Undo', async () => {
    const data = memory()
    const user = await orders(data, { renderer })
    await open(user, 'note 1')
    const rowOf = (): HTMLElement => screen.getByRole('gridcell', { name: 'note 1' }).closest('[role="row"]') as HTMLElement
    const cellOf = (state: string): HTMLElement => within(rowOf()).getByRole('gridcell', { name: state })
    const editor = (): Promise<HTMLSelectElement> => screen.findByRole<HTMLSelectElement>('combobox', { name: 'Status, Order 1' }, ARRIVES)
    cellOf('draft').focus()
    await user.keyboard('{F2}')
    await user.selectOptions(await editor(), 'placed')
    await user.keyboard('{Enter}')
    await says('Saved Order 1 (Status). Undo')
    await waitFor(() => expect(states()).toEqual(['placed', 'draft', 'shipped']), ARRIVES)
    expect(await step('Mark as shipped')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(cellOf('placed')))
    await user.keyboard('{F2}')
    expect([...(await editor()).options].map(({ value }) => value).filter((value) => value !== '')).toEqual(['placed', 'draft', 'shipped'])
    await user.keyboard('{Escape}')
    await user.click(undo())
    await says('Taken back: Order 1 (Status).')
    await waitFor(() => expect(states()).toEqual(['draft', 'placed']), ARRIVES)
    expect(data.sent.map(({ version, answers }) => [version, answers['status']])).toEqual([
      ['1', 'placed'],
      ['2', 'draft'],
    ])
  })

  // A new order is a draft as soon as it is stored, and may be placed. The
  // detail holds it by its key then, and says so of the same form.
  test('is placed as soon as it is created', async () => {
    const data = memory()
    const user = await orders(data, { renderer })
    await user.click(screen.getByRole('button', { name: 'New record' }))
    await user.type(await screen.findByRole('textbox', { name: /^Amount/ }, ARRIVES), '9.00')
    await user.selectOptions(status(), 'draft')
    const save = screen.getByRole('button', { name: 'Save' })
    await user.click(save)
    await waitFor(() => expect(paneSays(renderer)).toBe('Created record 4.'), ARRIVES)
    expect(document.activeElement).toBe(save)
    await user.click(await step('Mark as placed'))
    await says('Saved Order 4 (Status). Undo')
    expect(data.stored('k1:4').answers['status']).toBe('placed')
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
    await says(SAVED)
    // fireEvent answers false where the press was told not to move the focus.
    expect(fireEvent.mouseDown(undo(), { detail: 2 })).toBe(false)
    fireEvent.click(undo(), { detail: 2 })
    expect(data.sent).toHaveLength(1)
    await user.dblClick(undo())
    await says(BACK)
    expect(data.sent).toHaveLength(2)
  })

  // Beside a save still out it waits, there and described, never gone: gone,
  // it would drop the keyboard of whoever had just come to it.
  test('waits while a save is out, and says why', async () => {
    const data = memory()
    const user = await orders(data)
    await open(user, 'note 1')
    await saveNote(user, 'typed')
    await says(SAVED)
    data.hold()
    await saveNote(user, 'typed again')
    undo().focus()
    expect({ disabled: undo().getAttribute('aria-disabled'), description: computeAccessibleDescription(undo()) }).toEqual({
      disabled: 'true',
      description: `Saved Order 1 (Notes). ${UNDO_WAITS}`,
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
    await says('Saved Order 1 (Amount, Notes). Undo')
    await user.type(notes(), ' since')
    await user.click(undo())
    await says(`Taken back: Order 1 (Amount, Notes). ${TYPED_SINCE}`)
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
    const editor = await screen.findByRole('textbox', { name: 'Notes, Order 1' }, ARRIVES)
    await user.clear(editor)
    await user.type(editor, 'in the row{Enter}')
    await says(SAVED)
    expect(screen.getAllByRole('status').filter((status) => status.textContent?.startsWith('Saved Order'))).toHaveLength(1)
    await user.click(undo())
    await says(BACK)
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
    await says(SAVED)
    await open(user, 'note 2')
    await user.click(screen.getByRole('button', { name: 'Next rows' }))
    await cell('note 51')
    await user.click(screen.getByRole('button', { name: 'Previous rows' }))
    await cell('typed')
    await user.click(within(grid()).getByRole('columnheader', { name: /^Notes/ }))
    await waitFor(() => expect(screen.getAllByRole('status').some((status) => status.textContent === 'Rows 1–50; more follow.')).toBe(true), ARRIVES)
    await user.click(screen.getByRole('radio', { name: 'Side by side' }))
    const before = line()
    await user.click(screen.getByRole('button', { name: 'Everyday page' }))
    await screen.findByRole('button', { name: 'Display' }, ARRIVES)
    expect({ said: line().textContent, same: line() === before }).toEqual({ said: SAVED, same: true })
    expect(await audit()).toEqual([])
    const listed = data.listed.length
    await user.click(undo())
    await says(BACK)
    await waitFor(() => expect(data.listed.length).toBeGreaterThan(listed), ARRIVES)
    expect(data.stored('k1:1').answers['notes']).toBe('note 1')
    // The record open since is as it was.
    expect(notes().value).toBe('note 2')
  })

  // One view at a time: under the list the line would be out of sight with
  // it while the record is shown in its place, and who saves there would
  // never learn that there is an Undo. It is with the record, and with the
  // records when the person comes back to them.
  test.each(['Separate views', 'Drill down'])('is with the record in %s, and with the records after', async (layout) => {
    const data = memory()
    const user = await orders(data)
    await user.click(screen.getByRole('radio', { name: layout }))
    await user.click(await cell('note 1'))
    await waitFor(() => expect(notes().value).toBe('note 1'), ARRIVES)
    await saveNote(user, 'typed')
    await says(SAVED)
    expect(afterSave()).toBe(undo())
    expect(await audit()).toEqual([])
    await user.click(screen.getByRole('button', { name: /^(Back to the records|Records)$/ }))
    await cell('typed')
    expect({ said: line().textContent, next: afterGrid() === undo() }).toEqual({ said: SAVED, next: true })
    await user.click(undo())
    await says(BACK)
    await cell('note 1')
  })

  // Somebody else's change since: the form would go on showing the person's
  // own value, and its next Save be refused too. The way out is where the
  // refusal is said, and leads to the record as it is now.
  test('refused as stale, offers the record as it is now', async () => {
    const data = memory()
    const user = await orders(data)
    await open(user, 'note 1')
    await saveNote(user, 'typed')
    await says(SAVED)
    data.change('k1:1', { notes: 'by somebody else' })
    await user.click(undo())
    // What the press costs is said before it.
    await says(`Not taken back: this record has changed since. ${LOADING_DROPS} Load the saved record`)
    expect(focusedName()).toBe('Last save')
    await user.click(within(line()).getByRole('button', { name: 'Load the saved record' }))
    await waitFor(() => expect(notes().value).toBe('by somebody else'), ARRIVES)
    // Nothing had been typed since, and nothing is said to have been lost.
    expect({ said: line().textContent, pane: paneSays('react') }).toEqual({ said: '', pane: 'Loaded the saved record.' })
  })

  // A state with no way back: every other save offers a button, so this one
  // says why it does not.
  test('is not offered for an order shipped, and says why', async () => {
    const data = memory()
    data.change('k1:1', { status: 'placed' })
    const user = await orders(data)
    await open(user, 'note 1')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'shipped')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await says('Saved Order 1 (Status). You cannot move it back from shipped.')
    expect(offered()).toBe(false)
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
    // Its form is named for the line too, by its key (0218): by its token, a screen reader said "k one colon".
    expect(within(lines()).getByRole('form', { name: 'Order line 1, 1, React' })).toBeTruthy()
    await says('Saved Order line 1, 1 (Quantity). Undo')
    await line('7')
    await user.click(undo())
    await says('Taken back: Order line 1, 1 (Quantity).')
    await line('1')
    await waitFor(() => expect(quantity().value).toBe('1'), ARRIVES)

    await change('1', '8')
    await says('Saved Order line 1, 1 (Quantity). Undo')
    await user.click(await line('2'))
    await waitFor(() => expect(quantity().value).toBe('2'), ARRIVES)
    await user.click(undo())
    await says('Taken back: Order line 1, 1 (Quantity).')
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
    await says(SAVED)
    await user.click(screen.getByRole('button', { name: 'New record' }))
    const amount = await screen.findByRole('textbox', { name: /^Amount/ }, ARRIVES)
    await user.type(amount, '9.00')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(paneSays('react')).toBe('Created record 4.'), ARRIVES)
    expect({ said: line().textContent, offered: offered() }).toEqual({ said: '', offered: false })

    await waitFor(() => expect(notes()).toBeTruthy())
    await saveNote(user, 'the new one')
    await says('Saved Order 4 (Notes). Undo')
    await user.click(screen.getByRole('link', { name: /other$/ }))
    await screen.findByRole('heading', { level: 2, name: /Other order/ }, ARRIVES)
    await cell('note 2')
    expect({ said: line().textContent, offered: offered() }).toEqual({ said: '', offered: false })
  })
})

describe('Ctrl+Z', () => {
  // On Save, or on a cell, the browser's own Ctrl+Z puts back the text last
  // typed into a field and leaves the record saved: the page would say the
  // opposite of what the press asked for. It is the line's Undo there, and
  // the keyboard stays where it is.
  test('takes the save back from Save and from a cell, and leaves the keyboard there', async () => {
    const data = memory()
    const user = await orders(data)
    await open(user, 'note 1')
    await saveNote(user, 'typed')
    await says(SAVED)
    expect(undo().getAttribute('aria-keyshortcuts')).toBe('Control+Z Meta+Z')
    const save = screen.getByRole('button', { name: 'Save' })
    expect(document.activeElement).toBe(save)
    // fireEvent answers false where the browser's own was kept from it.
    expect(fireEvent.keyDown(save, { key: 'z', ctrlKey: true })).toBe(false)
    await says(BACK)
    expect(document.activeElement).toBe(save)
    await saveNote(user, 'again')
    await says(SAVED)
    ;(await cell('again')).focus()
    await user.keyboard('{Meta>}z{/Meta}')
    await says(BACK)
    expect(data.stored('k1:1').answers['notes']).toBe('note 1')
  })

  // A choice takes no text either: the browser's own there would put the note
  // back in the form, unsent, and the record keep the wrong one. Nor does it
  // once there is nothing left to take back, pressed a second time.
  test('takes the save back from a choice, and does nothing more pressed again', async () => {
    const data = memory()
    const user = await orders(data)
    await open(user, 'note 1')
    await saveNote(user, 'typed')
    await says(SAVED)
    expect(fireEvent.keyDown(screen.getByRole('combobox', { name: 'Status' }), { key: 'z', ctrlKey: true })).toBe(false)
    await says(BACK)
    for (const at of [screen.getByRole('radio', { name: 'Stacked' }), screen.getByRole('button', { name: 'Save' })]) {
      expect(fireEvent.keyDown(at, { key: 'z', ctrlKey: true })).toBe(false)
    }
    expect({ sent: data.sent.length, said: line().textContent, notes: notes().value }).toEqual({ sent: 2, said: BACK, notes: 'note 1' })
  })

  // In a text field it is for the typing there; typed and not saved, that
  // typing is the last thing done wherever the keyboard is; and before
  // anything was saved here, or with Shift, which does again, it is nobody's.
  test('is the browser’s in a text field, over typing not saved, and before anything is saved', async () => {
    const data = memory()
    const user = await orders(data)
    await open(user, 'note 1')
    const save = screen.getByRole('button', { name: 'Save' })
    const left = (at: Element, more: object = {}): boolean => fireEvent.keyDown(at, { key: 'z', ctrlKey: true, ...more })
    expect(left(save)).toBe(true)
    await saveNote(user, 'typed')
    await says(SAVED)
    // A note of several lines, which the orders from memory have none of.
    const lines = document.body.appendChild(document.createElement('textarea'))
    expect([left(notes()), left(lines), left(save, { shiftKey: true }), left(save, { ctrlKey: false })]).toEqual([true, true, true, true])
    lines.remove()
    await user.type(notes(), ' since')
    expect(left(save)).toBe(true)
    expect(data.sent).toHaveLength(1)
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
    await says(SAVED)
    data.lose(true)
    await user.click(undo())
    await says(`${MAY_HAVE_GONE} Check whether it was taken back`)
    await waitFor(() => expect(focusedName()).toBe('Last save'))
    expect(await audit()).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    const asked = await screen.findByRole('region', { name: 'Unsaved changes' }, ARRIVES)
    expect(asked.textContent).toContain('Order 1')
    expect(asked.textContent).toContain('a save that may have been stored, not yet checked.')
    await user.click(within(asked).getByRole('button', { name: 'Keep editing' }))

    await user.tab({ shift: true })
    screen.getByRole('button', { name: 'Check whether it was taken back' }).focus()
    await user.keyboard('{Enter}')
    await says(`The record has changed since, by this Undo or by someone else. ${LOADING_DROPS} Load the saved record`)
    expect(focusedName()).toBe('Last save')
    expect(data.sent).toHaveLength(2)
    await user.click(within(line()).getByRole('button', { name: 'Load the saved record' }))
    await waitFor(() => expect(notes().value).toBe('note 1'), ARRIVES)
    expect({ said: line().textContent, pane: paneSays('react') }).toEqual({ said: '', pane: 'Loaded the saved record.' })
  })
})
