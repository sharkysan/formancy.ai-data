import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/*
 * From the sign-in to the workspace (0233), with the workspace itself
 * played, since what is held here is when it is asked for and what is seen
 * until it is there. The real one, after a real sign-in, is every other
 * suite's.
 */

const ARRIVES = { timeout: 15_000 }

/** How often the workspace was asked for, and what asking for it waits for. */
const chunk = { asked: 0, loads: (): Promise<unknown> => Promise.resolve() }

afterEach(() => {
  cleanup()
  vi.resetModules()
  chunk.asked = 0
  chunk.loads = () => Promise.resolve()
})

/** The page in front of a server that names no form, once `answers`; signed in to with a token. */
async function signIn(answers: Promise<void> = Promise.resolve()): Promise<string> {
  // The page's own import of the workspace is answered once for a page: each case is a page of its own.
  vi.doMock('./workspace.js', async () => {
    chunk.asked += 1
    await chunk.loads()
    return { Workspace: () => <main aria-label="The workspace" /> }
  })
  const { Host, NOT_LOADED } = await import('./host.js')
  const fetch: typeof globalThis.fetch = async () => {
    await answers
    return Response.json({ forms: [] })
  }
  render(<Host fetch={fetch} />)
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Host token'), 'a token')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  return NOT_LOADED
}

describe('the workspace', () => {
  // Asked for once the server had answered, it was a wait after a wait: a
  // grid of a megabyte, with nothing on the page meanwhile.
  test('is asked for as the person signs in, while the server has not answered', async () => {
    let answer = (): void => undefined
    await signIn(new Promise((resolve) => (answer = resolve)))
    await waitFor(() => expect(chunk.asked).toBe(1), ARRIVES)
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
    answer()
    await screen.findByRole('main', { name: 'The workspace' }, ARRIVES)
  })

  // The sign-in went as the server answered, and a white page with
  // "Opening the workspace…" in its corner stood in between.
  test('takes the sign-in page’s place, and nothing stands in between', async () => {
    let loaded = (): void => undefined
    chunk.loads = () => new Promise<void>((resolve) => (loaded = resolve))
    const seen = new Set<string>()
    const watching = new MutationObserver(() => {
      const [main] = document.querySelectorAll('main')
      seen.add(main?.getAttribute('aria-label') ?? main?.querySelector('h2')?.textContent ?? 'nothing')
    })
    watching.observe(document.body, { childList: true, subtree: true })
    await signIn()
    await waitFor(() => expect(chunk.asked).toBe(1), ARRIVES)
    expect(screen.getByRole('status').textContent).toBe('Asking the server for your forms…')
    loaded()
    await screen.findByRole('main', { name: 'The workspace' }, ARRIVES)
    watching.disconnect()
    // The document's own reads: a frame between the two has no name to find it by.
    expect([...seen]).toEqual(['Sign in', 'The workspace'])
  })

  // A deploy between the page and the press took the file away: React threw
  // it at a page with nothing to catch it, which went white.
  test('that cannot be loaded is said on the sign-in page', async () => {
    chunk.loads = () => Promise.reject(new Error('Failed to fetch dynamically imported module'))
    const said = await signIn()
    expect((await screen.findByRole('alert', {}, ARRIVES)).textContent).toBe(said)
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
  })
})
