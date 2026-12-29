import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fullSaid, PERSONAS, PREFIX, sessionIndex, signInAnswer } from '@formancy/data-live-demo/worker'
import type { Full, SignInResult } from '@formancy/data-live-demo/worker'
import { demoSession } from './demo.js'
import { PersonaSignIn } from './persona-sign-in.js'

/*
 * Where the live demo's page says what became of a sign-in (0227). The
 * answers are the Worker's own functions' and no server is asked, since none
 * starts: what a visitor meets with one is persona-sign-in.test.tsx's.
 */

const scrolled = vi.fn<(this: Element, options?: ScrollIntoViewOptions) => void>()
const LAST = PERSONAS.at(-1)?.name ?? ''

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  scrolled.mockReset()
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
})

/** The page in front of a Worker that lists the people and answers each sign-in with `result`, once `after` is over. */
async function page(result: SignInResult, after: Promise<void> = Promise.resolve()): Promise<HTMLElement> {
  // jsdom has no layout and so no scrollIntoView: what is asked of a browser is what a case can see.
  Element.prototype.scrollIntoView = scrolled
  const fetch: typeof globalThis.fetch = async (_input, init) => {
    if (init?.method !== 'POST') return Response.json(sessionIndex({ free: 7, full: null }))
    await after
    return signInAnswer(result)
  }
  render(
    <PersonaSignIn
      session={demoSession(fetch, PREFIX)}
      fetch={fetch}
      base={PREFIX}
      onSigningIn={() => undefined}
      onSignedIn={() => Promise.resolve(null)}
      focus={false}
    />,
  )
  return screen.findByRole('list', { name: 'People' })
}

/** Whether a reader who goes down the page meets `one` before `other`. */
const before = (one: Element, other: Element): boolean => (one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0

describe('what became of a sign-in', () => {
  // It stood under the people and three paragraphs of small print, 1135 px
  // down a window of 768 as measured on 2026-12-26: a press on a button at
  // 398 seemed to do nothing. Watched failing with it under them.
  test('is said above the people and brought into view where it is refused, and in the pressed person’s row while their server starts', async () => {
    let answer = (): void => undefined
    const held = new Promise<void>((resolve) => (answer = resolve))
    const full: Full = { freeInMinutes: 4, yours: true }
    const people = await page({ ok: false, full }, held)
    expect(scrolled).not.toHaveBeenCalled()
    await userEvent.setup().click(screen.getByRole('button', { name: `Sign in as ${LAST}` }))
    const status = screen.getByRole('status')
    expect(status.textContent).toMatch(/^Starting your own server/)
    expect(before(status, people)).toBe(true)
    // The start is seen where the press was, and moves nothing: nothing is scrolled for it (0231).
    const pressed = screen.getByRole('button', { name: `Sign in as ${LAST}` })
    expect([pressed.getAttribute('aria-busy'), pressed.closest('li')?.textContent]).toEqual(['true', expect.stringContaining(status.textContent)])
    const others = within(people)
      .getAllByRole('button')
      .filter((button) => button !== pressed)
    expect(others.map((button) => [button.getAttribute('aria-disabled'), button.getAttribute('aria-busy')])).toEqual(others.map(() => ['true', null]))
    expect(scrolled).not.toHaveBeenCalled()
    answer()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(fullSaid(full))
    expect(before(alert, people)).toBe(true)
    expect(pressed.getAttribute('aria-busy')).toBeNull()
    // After the alert is drawn, never with it: an effect scrolls, and a reader of the page may come before it.
    await waitFor(() => expect(scrolled.mock.contexts.at(-1)?.contains(alert)).toBe(true))
    expect(scrolled.mock.calls.every(([options]) => options?.block === 'nearest')).toBe(true)
  })

  // Places are free for others, so the page does not wait for one: the
  // buttons stay, and what a press may do next is in the sentence.
  test('leaves the people to press again where the connection has its three', async () => {
    await page({ ok: false, full: { freeInMinutes: 4, yours: true } })
    const button = screen.getByRole('button', { name: `Sign in as ${LAST}` })
    await userEvent.setup().click(button)
    expect((await screen.findByRole('alert')).textContent).toContain('press the button again then')
    expect(button.getAttribute('aria-disabled')).toBeNull()
  })
})
