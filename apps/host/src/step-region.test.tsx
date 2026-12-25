import { afterEach, beforeAll, describe, expect, test } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import type { DataClient, PublishedForm, WriteOutcome } from '@formancy/data-client'
import { SAVE_OUT } from './deletion.js'
import { GuardContext } from './guard.js'
import type { Guard } from './guard.js'
import { Pane } from './pane.js'
import { createSession, SAVING } from './session.js'
import type { Renderer, Session } from './session.js'
import { audit, focusedName, paragraphs, unnamed } from './test-accessible.js'
import type { WithRows } from './with-rows.js'

/*
 * A record's next step beside its state (0213), on the pane that draws the
 * record, under each renderer: where the button is, which step asks first and
 * which is taken by its one press (0220), what the question does with the
 * keyboard, what is sent, what each of Save's answers does, what is said
 * where the step was, and that the form then offers what the state it is in
 * does, with nothing on it drawn anew.
 * Without a database: the pane is given a session over a client of its own,
 * which keeps what it is asked to write and answers what the case says --
 * so an answer can be held, and two requests compared whole. next-step.test.tsx
 * holds the page to it against the real server, on both engines.
 *
 * Found by role and accessible name (formancy.ai 0034). Read off the DOM,
 * because the accessibility tree has nothing to say of it: the part a button
 * stands in, a theme's and with no role by design (formancy.ai 0233),
 * `aria-disabled`, which Testing Library's role queries do not filter on, and
 * that a sentence is in no live region and in nobody's Tab order.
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

/** The live demo's moves: a draft is placed and a placed order is a draft again, and nothing comes back from shipped. */
const BOTH_WAYS: NonNullable<PublishedForm['moves']> = {
  ...MOVES,
  moves: [
    { from: null, to: 'draft' },
    { from: 'draft', to: 'placed' },
    { from: 'placed', to: 'draft' },
    ...MOVES.moves.filter(({ from }) => from === 'placed'),
  ],
  labels: [{ state: 'draft', label: 'Draft' }, ...MOVES.labels],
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
const DRAFT = { ...RECORD, answers: { ...RECORD.answers, status: 'draft' } }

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
      <h3>Order 7</h3>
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
/** The states the select offers, but the empty one a choice starts with. */
const offers = (): string[] =>
  within(status())
    .getAllByRole<HTMLOptionElement>('option')
    .map(({ value }) => value)
    .filter((value) => value !== '')
/** What is said where the step was, once it is stored; null while it is not said. */
const marked = (words = 'Marked as placed.'): HTMLElement | null =>
  screen.queryAllByRole('paragraph').find((paragraph) => paragraph.textContent === words) ?? null
/** One press of the mouse, the browser counting it as the `detail`th of its place. False where it was told not to move the focus. */
function press(on: HTMLElement, detail: number): boolean {
  const moves = fireEvent.mouseDown(on, { detail })
  fireEvent.mouseUp(on, { detail })
  fireEvent.click(on, { detail })
  return moves
}

describe.each(['react', 'angular'] as const)('a record’s next step under %s', (renderer: Renderer) => {
  const name = NAMES[renderer]
  /** The question by its name: the pane's, then its own words. */
  const question = (words = 'Mark as shipped?'): HTMLElement => screen.getByRole('region', { name: `${name} ${words}` })
  /** What the question says while its answer waits, in the status line that is there before it speaks. */
  const waiting = (words?: string): string => within(question(words)).getByRole('status').textContent ?? ''
  const noQuestion = (): void => expect(screen.queryByRole('region', { name: /\?$/ })).toBeNull()
  /** The pane's line, the first status in it. */
  const line = (): string => within(screen.getByRole('region', { name })).getAllByRole('status')[0]?.textContent ?? ''

  const opened = (client: DataClient, moves: PublishedForm['moves'] = MOVES, operations?: PublishedForm['operations'], rows?: WithRows): Session => {
    const session = createSession({ client, formId: 'order', definition: definition(moves, operations), renderer, ...(rows === undefined ? {} : { rows }) })
    session.open(RECORD)
    return session
  }
  /** A draft, whose one step its person may take back. */
  const returning = (client: DataClient): Session => {
    const session = opened(client, BOTH_WAYS)
    session.open(DRAFT)
    return session
  }
  const place = (): Promise<HTMLElement> => screen.findByRole('button', { name: 'Mark as placed' }, ARRIVES)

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

  // With no way back it asks before anything is sent: the keyboard on the question, the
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
  // requests compared whole, and the page says what it says of that save.
  // The keyboard, whose question is gone, is on what is said where the
  // button was: on the state, where it went before, Arrow Down moved the
  // order on unasked.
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
    await waitFor(() => expect(marked('Marked as shipped.')).not.toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(marked('Marked as shipped.')))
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
    expect({ status: status().value, said: marked('Marked as shipped.') }).toEqual({ status: 'shipped', said: null })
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

  // A step this person may move straight back is taken by its one press:
  // Undo is there for the one taken by mistake (0217), and a question before
  // each of forty is what the button was to spare. What goes is Save's own
  // request. Said under the button, for who reads there: over it, it would
  // move what the pointer is on. And once: a live region would say it a third
  // time, after the pane's line and the last save's.
  test('with a way back, is taken by its one press, and said where it was', async () => {
    const byHand = recording(stores)
    const user = await drawn(returning(byHand.client))
    await waitFor(() => expect(status().value).toBe('draft'), ARRIVES)
    await user.selectOptions(status(), 'placed')
    await user.click(button('Save'))
    await waitFor(() => expect(line()).toBe('Saved.'))
    cleanup()

    const byStep = recording(stores)
    const again = await drawn(returning(byStep.client))
    await again.click(await place())
    noQuestion()
    await waitFor(() => expect(line()).toBe('Saved.'))
    expect(byStep.sent).toHaveLength(1)
    expect(byStep.sent).toEqual(byHand.sent)
    await waitFor(() => expect(marked()).not.toBeNull())
    const said = marked() as HTMLElement
    await waitFor(() => expect(document.activeElement).toBe(said))
    expect({
      under: said.closest('[data-formancy-field-path="status"]') !== null,
      live: said.closest('[role="status"], [role="alert"], [aria-live]') !== null,
      tab: said.tabIndex,
      status: status().value,
      steps: steps(),
      after: said.compareDocumentPosition(button('Mark as shipped')) & Node.DOCUMENT_POSITION_PRECEDING,
    }).toEqual({
      under: true,
      live: false,
      tab: -1,
      status: 'placed',
      steps: ['Mark as draft', 'Mark as shipped'],
      after: Node.DOCUMENT_POSITION_PRECEDING,
    })
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
  })

  // The button has said that it saves the typed work too, as Save does, and
  // Save never asked.
  test('with a way back, saves typed work with its one press', async () => {
    const { client, sent } = recording(stores)
    const user = await drawn(returning(client))
    await place()
    await user.type(screen.getByRole('textbox', { name: 'Notes' }), '!')
    await user.click(await screen.findByRole('button', { name: 'Save and mark as placed' }))
    noQuestion()
    await waitFor(() => expect(document.activeElement).toBe(marked()))
    expect(sent.map(({ answers }) => answers)).toEqual([{ amount: '5', status: 'placed', notes: 'as stored!' }])
  })

  // While its save is out the button stays under the pointer and does
  // nothing: gone, the second press of a double press would land on what
  // moved up; and pressed again, it would send the version its own save is
  // moving past.
  test('with a way back, is taken once, however often it is pressed', async () => {
    const { client, sent, hold, answer } = recording(stores)
    hold()
    const user = await drawn(returning(client))
    const step = await place()
    await user.dblClick(step)
    await waitFor(() => expect(sent).toHaveLength(1))
    // Said where it was pressed: the pane's line is off a phone's screen, and the button alone looks only focused. Read there, and not live.
    const saving = marked(SAVING) as HTMLElement
    expect({
      same: button('Mark as placed') === step,
      unavailable: unavailable(step),
      after: saving.compareDocumentPosition(step) & Node.DOCUMENT_POSITION_PRECEDING,
      live: saving.closest('[role="status"], [role="alert"], [aria-live]') !== null,
      said: marked(),
    }).toEqual({ same: true, unavailable: true, after: Node.DOCUMENT_POSITION_PRECEDING, live: false, said: null })
    await user.click(step)
    expect(document.activeElement).toBe(step)
    await user.keyboard('{Enter>3/}')
    noQuestion()
    answer()
    await waitFor(() => expect(document.activeElement).toBe(marked()))
    expect({ sent: sent.length, saving: marked(SAVING) }).toEqual({ sent: 1, saving: null })
  })

  // Answered before the double press is over, the second press lands where
  // the page has changed: on the next step, which is offered in the same
  // place, or on Save. It does nothing anywhere, and leaves the keyboard on
  // what was said; the person's next press does what it says.
  test('with a way back, does nothing at the second press, wherever it lands', async () => {
    const { client, sent } = recording(stores)
    await drawn(returning(client))
    for (const at of ['Mark as draft', 'Save']) {
      expect(press(await place(), 1)).toBe(true)
      await waitFor(() => expect(document.activeElement).toBe(marked()))
      const before = sent.length
      expect(press(button(at), 2)).toBe(false)
      expect({ sent: sent.length, keyboard: document.activeElement === marked() }).toEqual({ sent: before, keyboard: true })
      expect(press(button('Mark as draft'), 1)).toBe(true)
      await waitFor(() => expect(document.activeElement).toBe(marked('Marked as draft.')))
      expect(marked()).toBeNull()
    }
    expect(sent.map(({ answers }) => answers['status'])).toEqual(['placed', 'draft', 'placed', 'draft'])
  })

  // The first press of a double press may be another control's -- a row's,
  // which shows its record where the list was, or Save's, which had the step
  // drawn where it stood -- and its second land here.
  test('takes no press the browser counts as a second one, and asks nothing for it', async () => {
    const { client, sent } = recording(stores)
    await drawn(returning(client))
    press(await place(), 2)
    noQuestion()
    expect({ sent, status: status().value }).toEqual({ sent: [], status: 'draft' })
    cleanup()
    await drawn(opened(client))
    press(await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES), 2)
    noQuestion()
  })

  // Enter held down on Keep it: the question goes, and the keyboard is on
  // the button with the key still down. One press takes the step now, so
  // the answer that keeps the record as it is would move it.
  test('with a way back, is not taken by the Enter that kept it', async () => {
    const { client, sent, hold, answer } = recording(stores)
    hold()
    const user = await drawn(returning(client))
    await place()
    await user.click(button('Save'))
    await user.click(button('Mark as placed'))
    answer()
    await waitFor(() => expect(unavailable(button('Mark it as placed'))).toBe(false))
    button('Keep it').focus()
    await user.keyboard('{Enter>4/}')
    await waitFor(() => expect(document.activeElement).toBe(button('Mark as placed')))
    noQuestion()
    expect(sent).toHaveLength(1)
  })

  // Another save out: the step cannot go yet, and a button that did nothing
  // would look broken. Its question has a place to say that it waits, and
  // says nothing of a move that cannot be taken back.
  test('with a way back, asks while another save of the record is out', async () => {
    const { client, sent, hold, answer } = recording(stores)
    hold()
    const user = await drawn(returning(client))
    await place()
    await user.click(button('Save'))
    await waitFor(() => expect(sent).toHaveLength(1))
    await user.click(button('Mark as placed'))
    await waitFor(() => expect(waiting('Mark as placed?')).toBe(SAVE_OUT))
    expect(paragraphs(question('Mark as placed?'))).toContain('Status goes from Draft to Placed, and the record is saved at once.')
    expect(sent).toHaveLength(1)
    answer()
    await waitFor(() => expect(unavailable(button('Mark it as placed'))).toBe(false))
    await user.click(button('Mark it as placed'))
    await waitFor(() => expect(sent).toHaveLength(2))
    answer()
    await waitFor(() => expect(marked()).not.toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(marked()))
    noQuestion()
    expect(sent.map(({ answers }) => answers['status'])).toEqual(['draft', 'placed'])
  })

  // A placed order may be shipped, which asks, or be a draft again, which
  // does not. The question left open would say "Saving…" of the shipping
  // while the order goes the other way.
  test('with a way back, closes the question asked about the other', async () => {
    const { client, sent, hold, answer } = recording(stores)
    hold()
    const user = await drawn(opened(client, BOTH_WAYS))
    await user.click(await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES))
    await waitFor(() => expect(document.activeElement).toBe(question()))
    await user.click(button('Mark as draft'))
    noQuestion()
    expect(['Mark as draft', 'Mark as shipped'].map((each) => unavailable(button(each)))).toEqual([true, true])
    answer()
    await waitFor(() => expect(document.activeElement).toBe(marked('Marked as draft.')))
    expect(sent.map(({ answers }) => answers['status'])).toEqual(['draft'])
  })

  // Not stored, nothing is said to be, and each of Save's answers leaves the
  // keyboard where Save's does: on the notice, and the draft kept.
  test('with a way back, answered stale, opens the notice Save opens', async () => {
    const user = await drawn(returning(recording(isStale).client))
    await user.click(await place())
    const notice = await screen.findByRole('region', { name: `${name} Not saved` }, ARRIVES)
    await waitFor(() => expect(document.activeElement).toBe(notice))
    expect({ status: status().value, said: marked() }).toEqual({ status: 'placed', said: null })
  })

  // Refused by the form, nothing is sent and the state goes back: left at
  // Placed, the Save that stores the corrected amount would place the order.
  test('with a way back, refused by the form, sends nothing and leaves the state where it is', async () => {
    const { client, sent } = recording(stores)
    const user = await drawn(returning(client))
    await place()
    await user.clear(screen.getByRole('textbox', { name: /^Amount/ }))
    await user.click(await screen.findByRole('button', { name: 'Save and mark as placed' }))
    const problem = await screen.findByRole('link', { name: /Amount/ }, ARRIVES)
    await waitFor(() => expect(document.activeElement?.contains(problem)).toBe(true), ARRIVES)
    expect({ sent, status: status().value, steps: steps(), said: marked() }).toEqual({
      sent: [],
      status: 'draft',
      steps: ['Save and mark as placed'],
      said: null,
    })
  })

  // Held as Save is held (0053): the line says why, and the keyboard is
  // still on the button, which is still there.
  test('with a way back, held as Save is held, leaves the keyboard on its button', async () => {
    const { client, sent } = recording(stores)
    const session = returning(client)
    const user = await drawn(session)
    session.hold('A deletion of this record has not been answered yet; nothing was sent.')
    const step = await place()
    await user.click(step)
    await waitFor(() => expect(line()).toBe('A deletion of this record has not been answered yet; nothing was sent.'))
    await waitFor(() => expect(unavailable(step)).toBe(false))
    expect(document.activeElement).toBe(step)
    expect({ sent, status: status().value, said: marked() }).toEqual({ sent: [], status: 'draft', said: null })
  })

  // Safari gives a button pressed with the mouse no keyboard: it is on
  // whatever holds the button, the page's main, and the next Tab would start
  // from the top of the page.
  test('with a way back, has the keyboard after a press that gave its button none', async () => {
    await drawn(returning(recording(stores).client))
    const step = await place()
    screen.getByRole('textbox', { name: 'Notes' }).focus()
    fireEvent.click(step, { detail: 1 })
    await waitFor(() => expect(marked()).not.toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(marked()))
  })

  // Taken elsewhere by the person while the save was out, the keyboard is
  // theirs: moved to the sentence, the rest of the word would be lost.
  test('with a way back, leaves the keyboard where the person has gone on', async () => {
    const { client, hold, answer } = recording(stores)
    hold()
    const user = await drawn(returning(client))
    await user.click(await place())
    const notes = screen.getByRole('textbox', { name: 'Notes' })
    await user.type(notes, '!')
    answer()
    await waitFor(() => expect(marked()).not.toBeNull())
    expect(document.activeElement).toBe(notes)
  })

  // Said only while it is true. The state chosen anew in the form: the
  // sentence would stand under a select that says Draft -- and it does not
  // come back with the state, as no question does.
  test('is said no more once the state is chosen anew', async () => {
    const user = await drawn(returning(recording(stores).client))
    await user.click(await place())
    await waitFor(() => expect(marked()).not.toBeNull())
    await user.selectOptions(status(), 'draft')
    await waitFor(() => expect(marked()).toBeNull())
    expect(document.activeElement).toBe(status())
    await user.selectOptions(status(), 'placed')
    await waitFor(() => expect(steps()).toEqual(['Mark as draft', 'Mark as shipped']))
    expect(marked()).toBeNull()
  })

  // And for as long as it is: a note saved since, or the next step refused by
  // the form, which sent nothing, leaves the order placed.
  test('is still said after another save, and after a step that sent nothing', async () => {
    const { client, sent } = recording(stores)
    const user = await drawn(returning(client))
    await user.click(await place())
    await waitFor(() => expect(marked()).not.toBeNull())
    await user.type(screen.getByRole('textbox', { name: 'Notes' }), '!')
    await user.click(button('Save'))
    await waitFor(() => expect(sent).toHaveLength(2))
    await waitFor(() => expect(steps()).toEqual(['Mark as draft', 'Mark as shipped']))
    expect(marked()).not.toBeNull()
    await user.clear(screen.getByRole('textbox', { name: /^Amount/ }))
    await user.click(await screen.findByRole('button', { name: 'Save and mark as draft' }))
    await screen.findByRole('link', { name: /Amount/ }, ARRIVES)
    expect({ said: marked() !== null, status: status().value, sent: sent.length }).toEqual({ said: true, status: 'placed', sent: 2 })
  })

  // Taken back (0217) by somebody whose keyboard is on the sentence, by
  // Ctrl+Z: it goes with what it said, and the keyboard is on the step,
  // offered again, not at the top of the page.
  test('is said no more once the save is taken back, and the keyboard is on the step', async () => {
    const session = returning(recording(stores).client)
    const user = await drawn(session)
    await user.click(await place())
    await waitFor(() => expect(document.activeElement).toBe(marked()))
    act(() => void session.restored({ ...DRAFT, version: '5' }))
    await waitFor(() => expect(marked()).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(button('Mark as placed')))
  })

  // The record opened again is a form nothing was done in yet.
  test('is said no more once the record is opened again', async () => {
    const session = returning(recording(stores).client)
    const user = await drawn(session)
    await user.click(await place())
    await waitFor(() => expect(marked()).not.toBeNull())
    act(() => void session.open({ ...RECORD, version: '4' }))
    await screen.findByRole('button', { name: 'Mark as shipped' }, ARRIVES)
    expect(marked()).toBeNull()
  })

  // Stored, and in another state than was asked for: a trigger keeps an
  // order with no line a draft. "Marked as placed." would be untrue.
  test('is not said of a record the database keeps in another state', async () => {
    const { client, sent } = recording((request) => stores({ ...request, answers: { ...request.answers, status: 'draft' } }))
    const user = await drawn(returning(client))
    const step = await place()
    await user.click(step)
    await waitFor(() => expect(line()).toBe('Saved.'))
    await waitFor(() => expect(unavailable(step)).toBe(false))
    expect({ sent: sent.length, status: status().value, said: marked(), keyboard: document.activeElement === step }).toEqual({
      sent: 1,
      status: 'draft',
      said: null,
      keyboard: true,
    })
  })

  // An order placed is an order to ship: it was opened as a draft, and the
  // form offered a draft's choice until the order was opened again. Shipped,
  // it goes nowhere: a select that went on offering draft and placed had each
  // of them refused by the server.
  test('offers what the state it moved to does, without opening the record again', async () => {
    const { client, sent } = recording(stores)
    const user = await drawn(returning(client))
    await user.click(await place())
    await waitFor(() => expect(steps()).toEqual(['Mark as draft', 'Mark as shipped']))
    expect(offers()).toEqual(['placed', 'draft', 'shipped'])
    await user.click(button('Mark as shipped'))
    await user.click(await screen.findByRole('button', { name: 'Mark it as shipped' }))
    await waitFor(() => expect(document.activeElement).toBe(marked('Marked as shipped.')))
    expect({ steps: steps(), offers: offers(), disabled: status().disabled, reads: status().selectedOptions[0]?.textContent }).toEqual({
      steps: [],
      offers: ['shipped'],
      disabled: true,
      reads: 'Shipped',
    })
    expect(sent.map(({ version, answers }) => [version, answers['status']])).toEqual([
      ['3', 'placed'],
      ['4', 'shipped'],
    ])
    expect(await audit()).toEqual([])
  })

  // The same of a state chosen in the select and saved. Nothing on the paper
  // is drawn anew for it: the keyboard is on the Save it pressed, the very
  // element -- under Angular too, which would start again and leave the
  // sheet empty meanwhile -- and what the form says of its save still stands.
  test('follows a state saved by Save, and leaves everything on the paper where it was', async () => {
    const user = await drawn(returning(recording(stores).client))
    await waitFor(() => expect(status().value).toBe('draft'), ARRIVES)
    const before = { save: button('Save'), status: status(), notes: screen.getByRole('textbox', { name: 'Notes' }) }
    await user.selectOptions(status(), 'placed')
    await user.click(before.save)
    await waitFor(() => expect(offers()).toEqual(['placed', 'draft', 'shipped']))
    await waitFor(() => expect(steps()).toEqual(['Mark as draft', 'Mark as shipped']))
    expect({
      save: button('Save') === before.save,
      status: status() === before.status,
      notes: screen.getByRole('textbox', { name: 'Notes' }) === before.notes,
      keyboard: document.activeElement === before.save,
      line: line(),
      said: marked(),
    }).toEqual({ save: true, status: true, notes: true, keyboard: true, line: 'Saved.', said: null })
  })

  // Typed while the save was out, a note is newer than what was stored: the
  // form stays as it is with it, and follows once it is saved too.
  test('keeps what was typed since, and follows once that is saved', async () => {
    const { client, sent, hold, answer } = recording(stores)
    hold()
    const user = await drawn(returning(client))
    await user.click(await place())
    await user.type(screen.getByRole('textbox', { name: 'Notes' }), '!')
    answer()
    await waitFor(() => expect(line()).toContain('Saved.'))
    expect({ offers: offers(), notes: screen.getByRole<HTMLInputElement>('textbox', { name: 'Notes' }).value }).toEqual({
      offers: ['draft', 'placed'],
      notes: 'as stored!',
    })
    await user.click(button('Save'))
    await waitFor(() => expect(sent).toHaveLength(2))
    answer()
    await waitFor(() => expect(offers()).toEqual(['placed', 'draft', 'shipped']))
    expect(steps()).toEqual(['Mark as draft', 'Mark as shipped'])
  })

  // A state with more than two moves has no buttons, and so no place for
  // them when the form was opened -- an empty one is a gap under the field.
  // Moved on, the record has a next step, and the place is there.
  test('has a step where the state it was opened in had none', async () => {
    const many: NonNullable<PublishedForm['moves']> = {
      ...BOTH_WAYS,
      moves: [...BOTH_WAYS.moves, { from: 'draft', to: 'shipped' }, { from: 'draft', to: 'held' }],
    }
    const session = opened(recording(stores).client, many)
    session.open(DRAFT)
    const user = await drawn(session)
    await waitFor(() => expect(offers()).toEqual(['draft', 'placed', 'shipped', 'held']), ARRIVES)
    const kept = (): boolean => status().closest('[data-formancy-part="field"]')?.querySelector('[data-formancy-part="field-addition"]') !== null
    expect({ steps: steps(), place: kept() }).toEqual({ steps: [], place: false })
    await user.selectOptions(status(), 'placed')
    await user.click(button('Save'))
    await waitFor(() => expect(steps()).toEqual(['Mark as draft', 'Mark as shipped']))
    await user.click(button('Mark as draft'))
    await waitFor(() => expect(marked('Marked as draft.')).not.toBeNull())
    expect(steps()).toEqual([])
  })
})

// A lookup asks the server for its label, or its list, as it is drawn: drawn
// anew after every step, a form of five lookups would ask five times more.
describe.each(['react', 'angular'] as const)('following the state under %s', (renderer: Renderer) => {
  test('asks the server for nothing more', async () => {
    const { client, sent } = recording(stores)
    const asked: string[] = []
    const answers = {
      query: async () => {
        asked.push('query')
        return { ok: true, value: { rows: [{ token: 'k1:1', label: 'Muster AG' }], hasMore: false, omitted: 0 } }
      },
      resolve: async () => {
        asked.push('resolve')
        return { ok: true, value: [{ token: 'k1:1', label: 'Muster AG' }] }
      },
    }
    const base = definition(BOTH_WAYS)
    const looked = {
      ...base,
      form: {
        ...base.form,
        model: {
          fields: [
            ...base.form.model.fields,
            { key: 'customer', type: 'select', widget: 'typeahead', label: 'Customer', optionsSource: 'order.customer' },
            { key: 'agent', type: 'select', label: 'Agent', optionsSource: 'order.agent' },
          ],
        },
      },
      writable: { create: null, update: ['amount', 'status', 'notes', 'customer', 'agent'] },
    } as unknown as PublishedForm
    const session = createSession({ client: { ...client, ...answers } as unknown as DataClient, formId: 'order', definition: looked, renderer })
    session.open({ ...DRAFT, answers: { ...DRAFT.answers, customer: 'k1:1', agent: 'k1:1' } })
    const user = await drawn(session)
    const customer = (): HTMLInputElement => screen.getByRole<HTMLInputElement>('combobox', { name: 'Customer' })
    await waitFor(() => expect(customer().value).toBe('Muster AG'), ARRIVES)
    // Agent's list, asked as the select is drawn, after the renderer's own pause.
    await waitFor(() => expect(asked).toContain('query'), ARRIVES)
    // Longer than that pause, so that a list asked for again would have been.
    const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 600))
    // Everything the form asks as it is drawn, counted once nothing more has come: on a busy runner one came after the count, and was taken for the step's (CI, 2026-12-25).
    let before: number
    do {
      before = asked.length
      await pause()
    } while (asked.length !== before)
    await user.click(await screen.findByRole('button', { name: 'Mark as placed' }))
    await waitFor(() => expect(offers()).toEqual(['placed', 'draft', 'shipped']))
    await pause()
    expect({ asked: asked.length, customer: customer().value, sent: sent.length }).toEqual({ asked: before, customer: 'Muster AG', sent: 1 })
  })
})
