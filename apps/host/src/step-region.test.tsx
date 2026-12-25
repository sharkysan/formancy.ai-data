import { afterEach, beforeAll, describe, expect, test } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import type { DataClient, PublishedForm, WriteOutcome } from '@formancy/data-client'
import { SAVE_OUT } from './deletion.js'
import { GuardContext } from './guard.js'
import type { Guard } from './guard.js'
import { Pane } from './pane.js'
import { createSession } from './session.js'
import type { Renderer, Session } from './session.js'
import { audit, focusedName, paragraphs, unnamed } from './test-accessible.js'
import type { WithRows } from './with-rows.js'

/*
 * A record's next step beside its state (0213), on the pane that draws the
 * record, under each renderer: where the button is, what its question does
 * with the keyboard, what is sent, and what each of Save's answers does.
 * Without a database: the pane is given a session over a client of its own,
 * which keeps what it is asked to write and answers what the case says --
 * so an answer can be held, and two requests compared whole. next-step.test.tsx
 * holds the page to it against the real server, on both engines.
 *
 * Found by role and accessible name (formancy.ai 0034). Read off the DOM,
 * because the accessibility tree has nothing to say of it: the part a button
 * stands in, a theme's and with no role by design (formancy.ai 0233), and
 * `aria-disabled`, which Testing Library's role queries do not filter on.
 */

beforeAll(() => {
  // What index.html gives the page, which axe asks of every document.
  document.documentElement.lang = 'en'
  document.title = 'Orders'
})

afterEach(cleanup)

const ARRIVES = { timeout: 15_000 }

const MOVES: NonNullable<PublishedForm['moves']> = {
  field: 'status',
  moves: [
    { from: null, to: 'placed' },
    { from: 'placed', to: 'shipped' },
  ],
  labels: [
    { state: 'placed', label: 'Placed' },
    { state: 'shipped', label: 'Shipped' },
  ],
}

/** An order as the server serves it: its amount required, and its status, a select of the values its column's check lists (0152), held to `moves`. */
function definition(moves: PublishedForm['moves'] = MOVES, operations: PublishedForm['operations'] = ['read', 'create', 'update']): PublishedForm {
  const fields = ['amount', 'status', 'notes']
  return {
    form: {
      specVersion: '5',
      id: 'order',
      title: 'Order',
      model: {
        fields: [
          { key: 'amount', type: 'text', label: 'Amount', required: true },
          { key: 'status', type: 'select', label: 'Status', options: ['draft', 'placed', 'shipped'].map((value) => ({ value, label: value })) },
          { key: 'notes', type: 'text', label: 'Notes' },
        ],
      },
    },
    operations,
    readable: fields,
    list: null,
    versions: null,
    writable: { create: operations.includes('create') ? fields : null, update: operations.includes('update') ? fields : null },
    moves,
    opens: [],
  } as unknown as PublishedForm
}

const RECORD = { record: 'k1:7', version: '3', answers: { amount: '5', status: 'placed', notes: 'as stored' } }

type Update = Parameters<DataClient['update']>[1]

/** A client that keeps every update it is asked for and answers it with `outcome`, once `answer` lets it: at once, unless a case holds it. */
function recording(outcome: (sent: Update) => WriteOutcome): { client: DataClient; sent: Update[]; hold: () => void; answer: () => void } {
  const sent: Update[] = []
  const waiting: Array<() => void> = []
  let holding = false
  const client = {
    update: async (_form: string, request: Update): Promise<WriteOutcome> => {
      sent.push(structuredClone(request))
      if (holding) await new Promise<void>((resolve) => waiting.push(resolve))
      return outcome(request)
    },
  } as unknown as DataClient
  return { client, sent, hold: () => (holding = true), answer: () => waiting.shift()?.() }
}

/** Stored as sent, one version on. */
const stores = (sent: Update): WriteOutcome =>
  ({ ok: true, value: { record: sent.record, version: String(Number(sent.version) + 1), answers: sent.answers } }) as WriteOutcome

const STALE = 'This record was changed by someone else since it was read.'
const isStale = (): WriteOutcome => ({ ok: false, status: 409, code: 'stale', message: STALE })

const guard = { ask: (_request: unknown, run: (discarded: boolean) => void) => run(true) } as unknown as Guard

const NAMES = { react: 'React', angular: 'Angular' } as const

/** The pane over `session`, once its renderer has drawn the form. */
async function drawn(session: Session): Promise<ReturnType<typeof userEvent.setup>> {
  render(
    <main>
      <h1>Orders</h1>
      <h2>Order</h2>
      <h3>Order k1:7</h3>
      <GuardContext.Provider value={guard}>
        <Pane session={session} owner="master" title="Order" idBase="order" />
      </GuardContext.Provider>
    </main>,
  )
  await screen.findByRole('button', { name: 'Save' }, ARRIVES)
  return userEvent.setup()
}

const button = (name: string): HTMLElement => screen.getByRole('button', { name })
/** Every button that takes a step or asks for one. */
const steps = (): string[] =>
  screen
    .queryAllByRole('button')
    .map((each) => each.textContent ?? '')
    .filter((text) => / as /.test(text))
const status = (): HTMLSelectElement => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Status' })
const unavailable = (element: HTMLElement): boolean => element.getAttribute('aria-disabled') === 'true'

describe.each(['react', 'angular'] as const)('a record’s next step under %s', (renderer: Renderer) => {
  const name = NAMES[renderer]
  /** The question by its name: the pane's, then its own words. */
  const question = (words = 'Mark as shipped?'): HTMLElement => screen.getByRole('region', { name: `${name} ${words}` })
  /** What the question says while its answer waits, in the status line that is there before it speaks. */
  const waiting = (): string => within(question()).getByRole('status').textContent ?? ''
  const noQuestion = (): void => expect(screen.queryByRole('region', { name: /\?$/ })).toBeNull()
  /** The pane's line, the first status in it. */
  const line = (): string => within(screen.getByRole('region', { name })).getAllByRole('status')[0]?.textContent ?? ''

  const opened = (client: DataClient, moves: PublishedForm['moves'] = MOVES, operations?: PublishedForm['operations'], rows?: WithRows): Session => {
    const session = createSession({ client, formId: 'order', definition: definition(moves, operations), renderer, ...(rows === undefined ? {} : { rows }) })
    session.open(RECORD)
    return session
  }

  // The button belongs to the state: under its control, in the place the
  // renderer gives a host there, where the theme dresses it and the page
  // styles nothing -- and not in Save's place, where a double press on Save
  // took the step.
  test('stands under the state’s control, and not where Save is', async () => {
    await drawn(opened(recording(stores).client))
    const step = await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES)
    const field = step.closest('[data-formancy-part="field"]')
    expect({
      place: step.closest('[data-formancy-part="field-addition"]') !== null,
      field: field?.getAttribute('data-formancy-field-path'),
      save: field?.contains(button('Save')),
      type: step.getAttribute('type'),
      dressed: [step, ...step.querySelectorAll('*')].filter((element) => element.hasAttribute('style') || element.hasAttribute('class')).length,
    }).toEqual({ place: true, field: 'status', save: false, type: 'button', dressed: 0 })
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
  })

  // A new record and the next version of one (0115) are not stored yet, a
  // person who may not update moves nothing, and a form whose policy holds
  // no field to moves has no step: a button there would be refused on every
  // press, or would create a record.
  test('is not there for a new record, a reader, or a form without moves', async () => {
    const { client } = recording(stores)
    const fresh = createSession({ client, formId: 'order', definition: definition(), renderer })
    fresh.open()
    const next = createSession({ client, formId: 'order', definition: definition(), renderer })
    next.open({ record: null, version: null, answers: RECORD.answers }, { record: 'k1:7', version: '3' })
    for (const session of [fresh, next, opened(client, MOVES, ['read']), opened(client, null)]) {
      await drawn(session)
      await screen.findByLabelText('Status', {}, ARRIVES)
      expect(steps()).toEqual([])
      cleanup()
    }
  })

  // It asks before anything is sent: the keyboard on the question, the
  // first Tab on the harmless answer and the next on the one that takes the
  // step, Escape and Keep it both giving the keyboard back to the button.
  test('asks first, in place, and Keep it and Escape send nothing', async () => {
    const { client, sent } = recording(stores)
    const user = await drawn(opened(client))
    await user.click(await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES))
    await waitFor(() => expect(document.activeElement).toBe(question()))
    expect(question().closest('[data-formancy-field-path="status"]')).not.toBeNull()
    expect(paragraphs(question())).toContain('Status goes from Placed to Shipped, and the record is saved at once. You cannot move it straight back.')
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
    await user.tab()
    expect(focusedName()).toBe('Keep it')
    await user.tab()
    expect(focusedName()).toBe('Mark it as shipped')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(button('Mark as shipped')))
    noQuestion()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(document.activeElement).toBe(question()))
    await user.click(button('Keep it'))
    await waitFor(() => expect(document.activeElement).toBe(button('Mark as shipped')))
    noQuestion()
    expect({ sent, status: status().value }).toEqual({ sent: [], status: 'placed' })
  })

  // A double press on the button: the second lands on the button again,
  // which has not moved -- or, where the browser scrolled the question into
  // view under the pointer, on the answer, as the second press the browser
  // counts it as -- and from the keyboard the second Enter is the
  // question's, which does nothing. None of them takes the step.
  test('is never taken by a double press', async () => {
    const { client, sent } = recording(stores)
    const user = await drawn(opened(client))
    const step = await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES)
    await user.dblClick(step)
    await waitFor(() => expect(document.activeElement).toBe(question()))
    expect(button('Mark as shipped')).toBe(step)
    expect(step.compareDocumentPosition(question()) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0)
    fireEvent.click(button('Mark it as shipped'), { detail: 2 })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(step))
    await user.keyboard('{Enter}{Enter}')
    await waitFor(() => expect(document.activeElement).toBe(question()))
    expect(sent).toEqual([])
  })

  // The browser scrolls the question into view as it takes the keyboard, so
  // the second press of the double press that asked may land on anything: on
  // bare paper, which took the keyboard from the question (Chromium, CI run
  // 51681295399), or on Save. It does nothing anywhere; the person's next
  // press does what it says.
  test('keeps the keyboard on the question, and does nothing, wherever the second press lands', async () => {
    const { client, sent } = recording(stores)
    await drawn(opened(client))
    const step = await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES)
    // fireEvent answers false where the press was told not to move the focus.
    const press = (on: HTMLElement, detail: number): boolean => {
      const moves = fireEvent.mouseDown(on, { detail })
      fireEvent.mouseUp(on, { detail })
      fireEvent.click(on, { detail })
      return moves
    }
    expect(press(step, 1)).toBe(true)
    await waitFor(() => expect(document.activeElement).toBe(question()))
    expect(press(button('Save'), 2)).toBe(false)
    expect(document.activeElement).toBe(question())
    expect(sent).toEqual([])
    expect(press(button('Save'), 1)).toBe(true)
    await waitFor(() => expect(sent).toHaveLength(1))
  })

  // Only that one press: a word chosen later by a double press in a field,
  // with the question open, is chosen as in any form.
  test('leaves every later double press alone', async () => {
    await drawn(opened(recording(stores).client))
    const step = await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES)
    fireEvent.mouseDown(step, { detail: 1 })
    fireEvent.click(step, { detail: 1 })
    await waitFor(() => expect(document.activeElement).toBe(question()))
    const notes = screen.getByRole('textbox', { name: 'Notes' })
    expect(fireEvent.mouseDown(notes, { detail: 1 })).toBe(true)
    expect(fireEvent.mouseDown(notes, { detail: 2 })).toBe(true)
  })

  // What goes is what choosing the state and pressing Save sends, the two
  // requests compared whole, and the page says what it says of that save;
  // the keyboard, whose question is gone, is on the state it moved.
  test('sends what choosing the state and pressing Save sends', async () => {
    const byHand = recording(stores)
    const user = await drawn(opened(byHand.client))
    await waitFor(() => expect(status().value).toBe('placed'), ARRIVES)
    await user.selectOptions(status(), 'shipped')
    await user.click(button('Save'))
    await waitFor(() => expect(line()).toBe('Saved.'))
    cleanup()

    const byStep = recording(stores)
    const again = await drawn(opened(byStep.client))
    await again.click(await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES))
    await again.click(await screen.findByRole('button', { name: 'Mark it as shipped' }))
    await waitFor(() => expect(line()).toBe('Saved.'))
    expect(byStep.sent).toHaveLength(1)
    expect(byStep.sent).toEqual(byHand.sent)
    await waitFor(() => expect(document.activeElement).toBe(status()))
    expect({ steps: steps(), status: status().value }).toEqual({ steps: [], status: 'shipped' })
    noQuestion()
  })

  // With work typed the button says that it saves it, before it is pressed,
  // and stops saying so once the work is typed away; one save carries both.
  test('says that it saves typed work, and one save carries both', async () => {
    const { client, sent } = recording(stores)
    const user = await drawn(opened(client))
    await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES)
    const notes = screen.getByRole('textbox', { name: 'Notes' })
    await user.type(notes, '!')
    await waitFor(() => expect(steps()).toEqual(['Save and mark as shipped']))
    await user.type(notes, '{Backspace}')
    await waitFor(() => expect(steps()).toEqual(['Mark as shipped']))
    await user.type(notes, '!')
    await user.click(await screen.findByRole('button', { name: 'Save and mark as shipped' }))
    expect(paragraphs(question('Save and mark as shipped?')).join(' ')).toContain('Your other changes to the record are saved with it.')
    await user.click(button('Save and mark it as shipped'))
    await waitFor(() => expect(line()).toBe('Saved.'))
    expect(sent.map(({ answers }) => answers)).toEqual([{ amount: '5', status: 'shipped', notes: 'as stored!' }])
  })

  // Rows saved with the record (0155) are work its Save carries too, typed
  // in another tab: the button says so as they change.
  test('says so of rows the save carries', async () => {
    let carries = false
    const listeners = new Set<() => void>()
    const rows = {
      carries: () => carries,
      held: () => null,
      subscribe: (listener: () => void) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    } as unknown as WithRows
    await drawn(opened(recording(stores).client, MOVES, undefined, rows))
    await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES)
    act(() => {
      carries = true
      for (const listener of listeners) listener()
    })
    expect(steps()).toEqual(['Save and mark as shipped'])
  })

  // While the save is out the question stays and says so, and a second press
  // on its answer sends nothing: a question gone at once would leave the
  // second press of a double press to land on whatever moved up under it.
  test('is taken once, however often its answer is pressed', async () => {
    const { client, sent, hold, answer } = recording(stores)
    hold()
    const user = await drawn(opened(client))
    await user.click(await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES))
    await user.dblClick(await screen.findByRole('button', { name: 'Mark it as shipped' }))
    await waitFor(() => expect(paragraphs(question())).toContain('Saving…'))
    expect(['Keep it', 'Mark it as shipped'].map((each) => unavailable(button(each)))).toEqual([true, true])
    await user.click(button('Mark it as shipped'))
    await user.keyboard('{Escape}')
    expect(question()).not.toBeNull()
    answer()
    await waitFor(() => expect(line()).toBe('Saved.'))
    await waitFor(noQuestion)
    expect(sent).toHaveLength(1)
  })

  // A stale step is a stale save: Save's notice with the keyboard on it,
  // and the draft kept in the form, the state chosen in it as after a Save.
  test('answered stale, opens the notice Save opens and keeps the draft', async () => {
    const user = await drawn(opened(recording(isStale).client))
    await user.click(await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES))
    await user.click(await screen.findByRole('button', { name: 'Mark it as shipped' }))
    const notice = await screen.findByRole('region', { name: `${name} Not saved` }, ARRIVES)
    expect(paragraphs(notice)[0]).toBe(STALE)
    await waitFor(() => expect(document.activeElement).toBe(notice))
    noQuestion()
    expect(status().value).toBe('shipped')
  })

  // A required field emptied: the form refuses and nothing is sent, so the
  // state goes back to where the record is. Left at Shipped, the Save that
  // stores the corrected amount would ship the order unasked.
  test('refused by the form, sends nothing and leaves the state where the record is', async () => {
    const { client, sent } = recording(stores)
    const user = await drawn(opened(client))
    await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES)
    await user.clear(screen.getByRole('textbox', { name: /^Amount/ }))
    await user.click(await screen.findByRole('button', { name: 'Save and mark as shipped' }))
    await user.click(await screen.findByRole('button', { name: 'Save and mark it as shipped' }))
    const problem = await screen.findByRole('link', { name: /Amount/ }, ARRIVES)
    await waitFor(() => expect(document.activeElement?.contains(problem)).toBe(true), ARRIVES)
    noQuestion()
    expect({ sent, status: status().value, steps: steps() }).toEqual({ sent: [], status: 'placed', steps: ['Save and mark as shipped'] })
  })

  // While the record's deletion is out Save sends nothing and says why
  // (0053); a step does the same, and leaves nothing for the next Save.
  test('held as Save is held, says why, and leaves the state where the record is', async () => {
    const { client, sent } = recording(stores)
    const session = opened(client)
    const user = await drawn(session)
    session.hold('A deletion of this record has not been answered yet; nothing was sent.')
    await user.click(await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES))
    await user.click(await screen.findByRole('button', { name: 'Mark it as shipped' }))
    await waitFor(() => expect(line()).toBe('A deletion of this record has not been answered yet; nothing was sent.'))
    await waitFor(() => expect(document.activeElement).toBe(button('Mark as shipped')))
    expect({ sent, status: status().value }).toEqual({ sent: [], status: 'placed' })
  })

  // Another save of the form out: the step would name a version that save is
  // moving past, so its answer waits and says so, and is there once it is in.
  test('waits for a save of the record that is out', async () => {
    const { client, sent, hold, answer } = recording(stores)
    hold()
    const user = await drawn(opened(client))
    await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES)
    await user.click(button('Save'))
    await waitFor(() => expect(sent).toHaveLength(1))
    await user.click(button('Mark as shipped'))
    await waitFor(() => expect(waiting()).toBe(SAVE_OUT))
    expect(unavailable(button('Mark it as shipped'))).toBe(true)
    await user.click(button('Mark it as shipped'))
    expect({ sent: sent.length, status: status().value }).toEqual({ sent: 1, status: 'placed' })
    answer()
    await waitFor(() => expect(unavailable(button('Mark it as shipped'))).toBe(false))
    expect(waiting()).toBe('')
  })

  // The state chosen in the select is Save's: a step beside it would say
  // from where the record no longer stands in the form, and a question left
  // open would answer for a state nobody chose there.
  test('goes, its question with it, once the person chooses a state themselves', async () => {
    const user = await drawn(opened(recording(stores).client))
    await user.click(await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES))
    await waitFor(() => expect(document.activeElement).toBe(question()))
    await user.selectOptions(status(), 'shipped')
    await waitFor(() => expect(steps()).toEqual([]))
    noQuestion()
    await user.selectOptions(status(), 'placed')
    await waitFor(() => expect(steps()).toEqual(['Mark as shipped']))
    noQuestion()
  })
})
