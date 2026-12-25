import { act, cleanup, screen, waitFor } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { computeAccessibleDescription } from 'dom-accessibility-api'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { IDLE_MINUTES, MAX_INSTANCES, PERSONAS, PREFIX } from '@formancy/data-live-demo/worker'
import { demoSession } from './demo.js'
import { audit, focusedName, unnamed } from './test-accessible.js'
import { demoDoor } from './test-demo.js'
import type { DemoDoor } from './test-demo.js'
import { mount } from './test-host.js'
// The page's own chunk, loaded before a case waits for it: AG Grid and both renderers take longer than a case may the first time.
import './workspace.js'

/*
 * The live demo's page while every place is taken (0221): what a visitor
 * reads and may press, and that the page looks again by itself. The Worker
 * is its own code (test-demo.ts), so each sentence but the page's own is one
 * it says; no database, since nobody here gets as far as one --
 * persona-sign-in.test.tsx signs in over the real server.
 *
 * By role and accessible name (formancy.ai 0034). Read off the DOM, because
 * the tree has nothing to say of it: `aria-disabled`, which Testing Library's
 * role queries do not filter on.
 */
beforeEach(() => {
  document.documentElement.lang = 'en'
  document.title = 'The demo'
  // The page's own wait alone: everything else keeps its clock.
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  localStorage.clear()
})

const CLARA = PERSONAS[0]?.name ?? ''
const FULL = `All ${String(MAX_INSTANCES)} demo servers are in use. The next is free in about 4 minutes.`
const WAITS = 'This page looks again by itself: the buttons work as soon as one is free.'

/** The demo's page in front of a server that serves an empty menu, and how often it asked for the list of people. */
async function page(fill: number | null = null): Promise<{ user: UserEvent; door: DemoDoor; looks: () => number }> {
  const door = demoDoor({ demoKey: 'k'.repeat(43), fetch: async () => Response.json({ forms: [] }) })
  door.fill(fill)
  const user = mount(door.fetch, { base: PREFIX, session: demoSession(door.fetch, PREFIX) })
  await screen.findByRole('button', { name: `Sign in as ${CLARA}` })
  return { user, door, looks: () => door.sent.filter(({ method, path }) => method === 'GET' && path === `${PREFIX}/session`).length }
}

const button = (name = CLARA): HTMLElement => screen.getByRole('button', { name: `Sign in as ${name}` })
const unavailable = (): boolean[] => PERSONAS.map(({ name }) => button(name).getAttribute('aria-disabled') === 'true')
const signIns = (door: DemoDoor): number => door.sent.filter(({ method }) => method === 'POST').length
const looksAgain = (): Promise<void> => act(async () => void (await vi.advanceTimersByTimeAsync(20_000)))

describe('while every place is taken', () => {
  // A visitor pressed a name, waited a minute and read that no server could
  // be started: now they read it before the press, with when to expect one,
  // and a press sends nothing. The buttons keep the keyboard, as every
  // control here that cannot be pressed yet does.
  test('says so before a press, and a press sends nothing', async () => {
    const { user, door } = await page(4)
    expect(screen.getByText(`${FULL} ${WAITS}`)).toBeTruthy()
    expect(unavailable()).toEqual(PERSONAS.map(() => true))
    expect(computeAccessibleDescription(button())).toBe(`${FULL} ${WAITS} ${PERSONAS[0]?.description ?? ''}`)
    await user.click(button())
    await user.keyboard('{Enter}')
    expect({ sent: signIns(door), keyboard: focusedName() }).toEqual({ sent: 0, keyboard: `Sign in as ${CLARA}` })
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
  })

  // Nobody reloads a page to find out: it looks again by itself, says how
  // long it still is, and once a place is free says that and stops looking.
  test('looks again by itself, and gives the buttons back once a place is free', async () => {
    const { user, door, looks } = await page(4)
    expect(looks()).toBe(1)
    door.fill(1)
    await looksAgain()
    await screen.findByText(/^All \d+ demo servers are in use\. The next is free in about a minute\./)
    door.fill(null)
    await looksAgain()
    await waitFor(() => expect(unavailable()).toEqual(PERSONAS.map(() => false)))
    expect(screen.queryByText(/demo servers are in use/)).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('A demo server is free: choose who to be.')
    expect(computeAccessibleDescription(button())).toBe(PERSONAS[0]?.description)
    const looked = looks()
    await looksAgain()
    expect(looks()).toBe(looked)
    await user.click(button())
    await waitFor(() => expect(signIns(door)).toBe(1))
  })

  // The last place went to somebody else since the page last looked: the
  // press is refused, and the page waits as if it had known, rather than
  // leaving a button that would be refused again.
  test('waits after a press that came too late, the keyboard where it was', async () => {
    const { user, door } = await page()
    expect(unavailable()).toEqual(PERSONAS.map(() => false))
    door.fill(4)
    await user.click(button())
    await screen.findByText(`${FULL} ${WAITS}`)
    expect({ unavailable: unavailable()[0], alert: screen.queryByRole('alert'), keyboard: focusedName() }).toEqual({
      unavailable: true,
      alert: null,
      keyboard: `Sign in as ${CLARA}`,
    })
    door.fill(null)
    await looksAgain()
    await waitFor(() => expect(unavailable()[0]).toBe(false))
  })

  // Somebody whose server still runs signs out to come back as Otto: their
  // place is their own, however many wait for one.
  test('lets a visitor back in to the server they have', async () => {
    const { user, door } = await page()
    await user.click(button())
    await user.click(await screen.findByRole('button', { name: 'Sign out' }, { timeout: 15_000 }))
    door.fill(4)
    const otto = PERSONAS[1]?.name ?? ''
    await user.click(await screen.findByRole('button', { name: `Sign in as ${otto}` }))
    await screen.findByRole('button', { name: 'Sign out' }, { timeout: 15_000 })
    expect(signIns(door)).toBe(2)
  })
})

// Five minutes is short for somebody called away: the page says it where the
// server is chosen, in the Worker's own number.
test('says how long a server is kept', async () => {
  await page()
  expect(screen.getByText(new RegExp(`They stop ${String(IDLE_MINUTES)} minutes after your last request`))).toBeTruthy()
})
