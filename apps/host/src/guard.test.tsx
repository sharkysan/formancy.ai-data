import { afterEach, describe, expect, test, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import type { DataClient, PublishedForm, WriteOutcome } from '@formancy/data-client'
import { paneEntry, PATIENCE, useGuard } from './guard.js'
import type { Guard } from './guard.js'
import type { LeaveRequest } from './leave.js'
import { createSession } from './session.js'
import type { Renderer, SaveResult, Session } from './session.js'

/*
 * A request made while a save is out (0223): held, not asked about, and
 * carried out once the save is answered -- and asked about where something
 * would still be lost, or where the person asks again. What each request
 * drops is leave.test.ts's; the page's rows, New and Back over it are
 * in-flight.test.tsx's, against the real server on both engines.
 *
 * Without a database: real sessions, over a client that keeps each update
 * until the case answers it.
 */

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const FIELDS = ['amount', 'notes']
const DEFINITION = {
  form: {
    specVersion: '5',
    id: 'order',
    title: 'Order',
    model: { fields: FIELDS.map((key) => ({ key, type: 'text', label: key })) },
  },
  operations: ['read', 'create', 'update'],
  readable: FIELDS,
  list: null,
  versions: null,
  moves: null,
  writable: { create: FIELDS, update: FIELDS },
  opens: [],
} as unknown as PublishedForm

const STORED = (version: string): WriteOutcome => ({ ok: true, value: { record: 'k1:7', version, answers: { amount: '6', notes: null } } }) as WriteOutcome
const STALE = { ok: false, status: 409, code: 'stale', message: 'This record was changed by someone else since it was read.' } as WriteOutcome

const ROW: LeaveRequest = { kind: 'row', record: 'k1:8' }

interface Workspace {
  guard: () => Guard
  sessions: Record<Renderer, Session>
  /** Each request carried out or given up, in order, as the case names it. */
  done: string[]
  ask: (request?: LeaveRequest, name?: string) => void
  /** A changed amount saved in a pane; settles with the save. */
  save: (renderer?: Renderer) => Promise<SaveResult | null>
  /** The oldest update still out answered, and everything that follows from it run. */
  answer: (outcome: WriteOutcome) => Promise<void>
  unmount: () => void
}

/** The guard over order 7, open in both renderers' panes. */
function workspace(): Workspace {
  const out: Array<(outcome: WriteOutcome) => void> = []
  const client = { update: () => new Promise<WriteOutcome>((resolve) => out.push(resolve)) } as unknown as DataClient
  const { result, unmount } = renderHook(() => useGuard())
  const guard = (): Guard => result.current
  const pane = (renderer: Renderer): Session => {
    const session = createSession({ client, formId: 'order', definition: DEFINITION, renderer })
    session.open({ record: 'k1:7', version: '3', answers: { amount: '5', notes: null } })
    guard().registry.add(paneEntry('master', session, () => ['Order ', { record: 'k1:7' }]))
    return session
  }
  const sessions = { react: pane('react'), angular: pane('angular') }
  const done: string[] = []
  return {
    guard,
    sessions,
    done,
    ask: (request = ROW, name = 'row 8') =>
      act(() =>
        guard().ask(
          request,
          (discarded) => done.push(`${name}${discarded ? ', work dropped' : ''}`),
          () => done.push(`${name}: keyboard back`),
          () => done.push(`${name}: given up`),
        ),
      ),
    save: (renderer = 'react') => {
      const { engine } = sessions[renderer].opened()
      engine.setValue(['amount'], '6')
      return sessions[renderer].save({ ok: true, data: engine.value() })
    },
    answer: (outcome) =>
      act(async () => {
        out.shift()?.(outcome)
        await new Promise((resolve) => setTimeout(resolve, 20))
      }),
    unmount,
  }
}

/** What the question lists, or null where nothing is asked. */
const asks = (guard: Guard): string[] | null => guard.pending?.risky.map((pane) => `${String(pane.renderer)}: ${String(pane.work)}`) ?? null

describe('a request made while a save is out (0223)', () => {
  // Save, then the next row, as fast as a clerk does it all day: the save is
  // answered a moment later and nothing is lost, so a question that comes up
  // meanwhile asks about nothing, and stops the work at every record.
  test('asks nothing, and is carried out once the save is stored', async () => {
    const page = workspace()
    void page.save()
    page.ask()
    expect({ asks: asks(page.guard()), done: page.done, waiting: page.guard().waiting() }).toEqual({ asks: null, done: [], waiting: true })
    await page.answer(STORED('4'))
    expect({ asks: asks(page.guard()), done: page.done, waiting: page.guard().waiting() }).toEqual({ asks: null, done: ['row 8'], waiting: false })
  })

  // A save the server refused leaves the person's words in the form alone: a
  // request carried out over them would drop them with nobody asked.
  test('asks once the save is answered and not stored', async () => {
    const page = workspace()
    void page.save()
    page.ask()
    await page.answer(STALE)
    expect({ asks: asks(page.guard()), done: page.done }).toEqual({ asks: ['react: changed'], done: [] })
    act(() => page.guard().discard())
    expect(page.done).toEqual(['row 8, work dropped'])
  })

  // The save stores what it was sent, not what was typed after it.
  test('asks once the save is stored, where something was typed since', async () => {
    const page = workspace()
    void page.save()
    page.sessions.react.opened().engine.setValue(['notes'], 'typed while saving')
    page.ask()
    await page.answer(STORED('4'))
    expect({ asks: asks(page.guard()), done: page.done }).toEqual({ asks: ['react: changed'], done: [] })
  })

  // Waiting would not save the other pane's words, so the person is asked at once, with both forms named.
  test('asks at once where another pane holds changes no save has sent', () => {
    const page = workspace()
    void page.save()
    page.sessions.angular.opened().engine.setValue(['notes'], 'only here')
    page.ask()
    expect(asks(page.guard())).toEqual(['react: saving', 'angular: changed'])
  })

  // The second press of a double press is no second thought. A press a
  // second later is: the person sees that nothing happened, and without the
  // question a server that does not answer would hold them where they are.
  test('is not asked about for a double press, and is for a press a second later', async () => {
    const page = workspace()
    const clock = vi.spyOn(performance, 'now').mockReturnValue(5000)
    void page.save()
    page.ask()
    clock.mockReturnValue(5000 + PATIENCE - 1)
    page.ask()
    expect(asks(page.guard())).toBeNull()
    clock.mockReturnValue(5000 + PATIENCE)
    page.ask()
    expect(asks(page.guard())).toEqual(['react: saving'])
    // Stored while the question is up: it stays for the person to answer, never gone from under the pointer, and nothing is dropped by the answer.
    await page.answer(STORED('4'))
    expect(asks(page.guard())).toEqual(['react: saving'])
    act(() => page.guard().discard())
    expect(page.done.filter((each) => !each.endsWith('given up'))).toEqual(['row 8'])
  })

  // Two rows pressed: the one pressed last opens, and the first never does.
  test('gives way to the next request, which is held in its place', async () => {
    const page = workspace()
    void page.save()
    page.ask()
    page.ask({ kind: 'row', record: 'k1:9' }, 'row 9')
    expect(asks(page.guard())).toBeNull()
    await page.answer(STORED('4'))
    expect(page.done).toEqual(['row 8: given up', 'row 9'])
  })

  // Both panes' saves are waited for, the second sent while the request was already held.
  test('waits for a save sent since, too', async () => {
    const page = workspace()
    void page.save('react')
    page.ask()
    void page.save('angular')
    await page.answer(STORED('4'))
    expect({ asks: asks(page.guard()), done: page.done }).toEqual({ asks: null, done: [] })
    await page.answer(STORED('5'))
    expect({ asks: asks(page.guard()), done: page.done }).toEqual({ asks: null, done: ['row 8'] })
  })

  // What a save's own answer opens -- a record created is every pane's --
  // comes before the request, and does not take its place: the person would
  // press New, and stay on the record they just created.
  test('is carried out after what the answer itself asks for', async () => {
    const page = workspace()
    const created = page.save().then(() =>
      page.guard().askOnAnswer(
        { kind: 'created', owner: 'master', record: 'k1:7', by: 'react' },
        () => page.done.push('created'),
        () => {},
        () => page.done.push('created: given up'),
      ),
    )
    page.ask({ kind: 'new' }, 'new')
    await page.answer(STORED('4'))
    await created
    expect(page.done).toEqual(['created', 'new'])
  })

  // Back, then Forward before the answer: the person is where they were, and an answer that then went back would move them again.
  test('is given up by Keep editing, and what waited for it runs', async () => {
    const page = workspace()
    void page.save()
    page.ask({ kind: 'history', direction: 'back' }, 'back')
    act(() => page.guard().afterWaiting(() => page.done.push('read again')))
    expect(page.done).toEqual([])
    act(() => page.guard().keep())
    expect(page.done).toEqual(['back: given up', 'back: keyboard back', 'read again'])
    await page.answer(STORED('4'))
    expect(page.done).toHaveLength(3)
  })

  // The workspace gone, its token with it: nothing is left to open a row in.
  test('is not carried out in a workspace that has gone', async () => {
    const page = workspace()
    void page.save()
    page.ask()
    page.unmount()
    await page.answer(STORED('4'))
    expect(page.done).toEqual([])
  })
})
