import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { PREFERENCES } from './prefs.js'
import { MENU, memory } from './test-memory.js'
import type { Memory } from './test-memory.js'
import { Workspace } from './workspace.js'

/*
 * Save, and the next thing at once (0223), on the page itself over records
 * from memory: a row, New record and Sign out pressed while the save is out
 * ask nothing and are carried out once it is stored; refused, or typed over
 * since, it is asked about then. What the guard decides in every case is
 * guard.test.tsx's; the same against the real server, on both engines, is
 * in-flight.test.tsx's. Found by role and accessible name.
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

const cell = (name: string): Promise<HTMLElement> => within(screen.getByRole('grid', { name: 'Records' })).findByRole('gridcell', { name }, ARRIVES)
const notes = (): HTMLInputElement => screen.getByRole('textbox', { name: 'Notes' })
const save = (): HTMLElement => screen.getByRole('button', { name: 'Save' })
const asked = (): HTMLElement | null => screen.queryByRole('region', { name: 'Unsaved changes' })
/** Whether the open record is `name`: the detail's heading says so, among the page's others. */
const shown = (name: string): boolean => screen.queryByRole('heading', { level: 3, name }) !== null
/** Whether the page says `words` somewhere it is heard. */
const says = (words: string): boolean => screen.getAllByRole('status').some((line) => line.textContent === words)
const paneSays = (renderer: Shown): string => within(screen.getByRole('region', { name: NAMES[renderer] })).getAllByRole('status')[0]?.textContent ?? ''

/** The orders over `data`, the first one open and its form drawn. */
async function order1(data: Memory, renderer: Shown, onSignOut: () => void = () => undefined): Promise<User> {
  localStorage.setItem(PREFERENCES.renderer, renderer)
  window.history.replaceState(null, '', '#form=order')
  render(
    <>
      <header>
        <h1>Orders</h1>
      </header>
      <Workspace signedIn={{ client: data.client, menu: MENU }} onSignOut={onSignOut} page="classic" />
    </>,
  )
  await screen.findByRole('grid', { name: 'Records' }, ARRIVES)
  const user = userEvent.setup()
  await user.click(await cell('note 1'))
  await waitFor(() => expect(notes().value).toBe('note 1'), ARRIVES)
  return user
}

/** `text` typed as the note and Save pressed, its answer held. */
async function saveHeld(user: User, data: Memory, text: string): Promise<void> {
  await user.clear(notes())
  await user.type(notes(), text)
  data.hold()
  await user.click(save())
  await waitFor(() => expect(data.sent).toHaveLength(1), ARRIVES)
}

/** Long enough for a question to be drawn that must not come. */
const moment = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 60))

describe.each(['react', 'angular'] as const)('the next thing pressed while a save is out, under %s', (renderer) => {
  // A clerk going down a list saves and presses the next row in one go: the
  // question came up for as long as the server took, over nothing at stake.
  test('a row opens once the save is stored, and nothing is asked', async () => {
    const data = memory()
    const user = await order1(data, renderer)
    await saveHeld(user, data, 'typed')
    await user.dblClick(await cell('note 2'))
    await moment()
    expect({ asked: asked(), first: shown('Order 1'), notes: notes().value }).toEqual({ asked: null, first: true, notes: 'typed' })
    data.answer()
    await waitFor(() => expect(notes().value).toBe('note 2'), ARRIVES)
    expect({ asked: asked(), second: shown('Order 2'), stored: data.stored('k1:1').answers['notes'] }).toEqual({ asked: null, second: true, stored: 'typed' })
  })

  // Refused, the words are in the form alone, and opening the row would take them.
  test('a row is asked about once the save is refused', async () => {
    const data = memory()
    const user = await order1(data, renderer)
    data.change('k1:1', { amount: '8.00' })
    await saveHeld(user, data, 'typed')
    await user.click(await cell('note 2'))
    await moment()
    expect(asked()).toBeNull()
    data.answer()
    await waitFor(() => expect(asked()).not.toBeNull(), ARRIVES)
    expect(within(asked() as HTMLElement).getByRole('listitem').textContent).toBe(`Order 1, ${NAMES[renderer]}: changes that are not saved.`)
    expect({ first: shown('Order 1'), notes: notes().value }).toEqual({ first: true, notes: 'typed' })
  })

  // Order after order: New before the last one is answered. Its key is all
  // the person has of it, and without it they may enter it again.
  test('New record opens an empty form once the last one is created, whose key is said', async () => {
    const data = memory()
    const user = await order1(data, renderer)
    const create = screen.getByRole('button', { name: 'New record' })
    await user.click(create)
    await user.type(await screen.findByRole('textbox', { name: /^Amount/ }, ARRIVES), '9.00')
    data.hold()
    await user.click(save())
    await waitFor(() => expect(paneSays(renderer)).toBe('Saving…'), ARRIVES)
    await user.click(create)
    await moment()
    expect({ asked: asked(), amount: screen.getByRole<HTMLInputElement>('textbox', { name: /^Amount/ }).value }).toEqual({ asked: null, amount: '9.00' })
    data.answer()
    await waitFor(() => expect(screen.getByRole<HTMLInputElement>('textbox', { name: /^Amount/ }).value).toBe(''), ARRIVES)
    expect({ asked: asked(), said: says('Created record 4. The form is empty, for a new record.'), stored: data.stored('k1:4').answers['amount'] }).toEqual({
      asked: null,
      said: true,
      stored: '9.00',
    })
  })
})

describe('a row left in the grid, and New record pressed after it', () => {
  // A row edited in the grid waits for its save by itself (0179), and so
  // does New: the one asked for last is carried out, whichever waits where.
  test.each([
    ['New after the row', ['row', 'new'], 'New record'],
    ['the row after New', ['new', 'row'], 'Order 2'],
  ])('%s: the last asked for is carried out', async (_name, order, opens) => {
    const data = memory()
    const user = await order1(data, 'react')
    ;(await cell('note 1')).focus()
    await user.keyboard('{F2}')
    const editor = await screen.findByRole('textbox', { name: 'Notes, Order 1' }, ARRIVES)
    await user.clear(editor)
    data.hold()
    await user.type(editor, 'in the row{Enter}')
    await waitFor(() => expect(data.sent).toHaveLength(1), ARRIVES)
    for (const next of order) {
      if (next === 'row') await user.click(await cell('note 2'))
      else await user.click(screen.getByRole('button', { name: 'New record' }))
    }
    await moment()
    expect({ asked: asked(), first: shown('Order 1') }).toEqual({ asked: null, first: true })
    data.answer()
    await waitFor(() => expect(shown(opens)).toBe(true), ARRIVES)
    await moment()
    expect({ asked: asked(), still: shown(opens), stored: data.stored('k1:1').answers['notes'] }).toEqual({ asked: null, still: true, stored: 'in the row' })
  })
})

describe('another record asked for while a create is out', () => {
  // The pane that said "Created record 4." holds another record a moment
  // later: said there alone, the key would be gone before it was read.
  test.each([
    ['its row pressed', async (user: User) => user.click(await cell('note 2')), 'Created record 4. Opened 2.'],
    [
      'its token loaded',
      async (user: User) => {
        await user.click(screen.getByRole('button', { name: 'For the demo' }))
        await user.type(screen.getByRole('textbox', { name: 'Record token' }), 'k1:2')
        await user.click(screen.getByRole('button', { name: 'Load' }))
      },
      'Created record 4. Loaded record 2 into the form.',
    ],
  ])('%s: the record created is said first', async (_how, ask, words) => {
    const data = memory()
    const user = await order1(data, 'react')
    await user.click(screen.getByRole('button', { name: 'New record' }))
    await user.type(await screen.findByRole('textbox', { name: /^Amount/ }, ARRIVES), '9.00')
    data.hold()
    await user.click(save())
    await waitFor(() => expect(paneSays('react')).toBe('Saving…'), ARRIVES)
    await ask(user)
    data.answer()
    await waitFor(() => expect(says(words)).toBe(true), ARRIVES)
    expect({ asked: asked(), notes: notes().value }).toEqual({ asked: null, notes: 'note 2' })
  })
})

describe('Sign out pressed while a save is out', () => {
  // Signed out at once, the person would never hear whether their last save was stored.
  test('signs out once it is stored', async () => {
    const data = memory()
    const signedOut = vi.fn()
    const user = await order1(data, 'react', signedOut)
    await saveHeld(user, data, 'the last one today')
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    await moment()
    expect({ asked: asked(), signedOut: signedOut.mock.calls.length }).toEqual({ asked: null, signedOut: 0 })
    data.answer()
    await waitFor(() => expect(signedOut).toHaveBeenCalledTimes(1), ARRIVES)
    expect(data.stored('k1:1').answers['notes']).toBe('the last one today')
  })
})
