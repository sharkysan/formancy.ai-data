import { act, cleanup, screen, waitFor } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { computeAccessibleDescription } from 'dom-accessibility-api'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { fullSaid, PERSONAS, PREFIX, sessionIndex } from '@formancy/data-live-demo/worker'
import { DEMO_LANGUAGES, demoSession } from './demo.js'
import { speak } from './language.js'
import { audit, focusedName, unnamed } from './test-accessible.js'
import { demoDoor } from './test-demo.js'
import type { DemoDoor } from './test-demo.js'
import { mount } from './test-host.js'
// The page's own chunk, loaded before a case waits for it: AG Grid and both renderers take longer than a case may the first time.
import './workspace.js'

/*
 * The live demo's sign-in read in one language and then another (0244): the
 * people and what stands in a visitor's way are the Worker's sentences, so
 * the page asks for them again and does not hold a German page around
 * English ones. The Worker is its own code (test-demo.ts); no database, since
 * nobody here gets as far as one.
 *
 * By role and accessible name (formancy.ai 0034); `aria-disabled` is read
 * off the DOM, as persona-full.test.tsx says.
 */
beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
  speak('en')
})

const saidOf = (language: 'en' | 'de'): string[] => sessionIndex(null, language).personas.map(({ description }) => description)
const described = (): string[] => PERSONAS.map(({ name }) => computeAccessibleDescription(screen.getByRole('button', { name: new RegExp(name) })))
const turnTo = (user: UserEvent, name: string): Promise<void> => user.selectOptions(screen.getByRole('combobox', { name: /Language|Sprache/ }), name)

/** The demo's page in front of its Worker, whose answers in German wait once `hold` was called, until what it gave is; the list of forms is empty. */
async function page(): Promise<{ user: UserEvent; door: DemoDoor; hold: () => () => void }> {
  const door = demoDoor({ demoKey: 'k'.repeat(43), fetch: async () => Response.json({ forms: [] }) })
  let held: Promise<void> = Promise.resolve()
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const answer = await door.fetch(input, init)
    if ((input instanceof Request ? input.url : String(input)).includes('language=de')) await held
    return answer
  }
  const user = mount(fetch, { base: PREFIX, session: demoSession(fetch, PREFIX), languages: DEMO_LANGUAGES })
  await screen.findByRole('list')
  return {
    user,
    door,
    hold: () => {
      let release = (): void => undefined
      held = new Promise((resolve) => (release = resolve))
      return release
    },
  }
}

describe('the demo’s sign-in, turned to another language', () => {
  // Firms of the sample sound like real ones, and only the guide and the privacy notice, both in English, said that nothing real belongs in here.
  test('says in both that nobody in it is real, and asks for nothing real', async () => {
    const { user } = await page()
    expect(screen.getByText('The companies and people here are invented. Please type nothing real.')).toBeTruthy()
    await turnTo(user, 'Deutsch')
    expect(screen.getByText('Firmen und Personen sind hier erfunden. Bitte geben Sie nichts Echtes ein.')).toBeTruthy()
  })

  // The demo that goes on to the invoice is at an address for each language: a German reader was sent to an English page (0248).
  test('leads to the demo of Data and Report in the language it is in', async () => {
    const { user } = await page()
    expect(screen.getByRole('link', { name: 'the demo of Data and Report together' }).getAttribute('href')).toBe('https://formancy.ai/report/demo/en/')
    await turnTo(user, 'Deutsch')
    expect(screen.getByRole('link', { name: 'die Demo von Data und Report zusammen' }).getAttribute('href')).toBe('https://formancy.ai/report/demo/')
  })

  // The page spoke German at once and its people English until it was
  // loaded again: the sentence that says who somebody is, the one thing to
  // read before choosing. Nobody is taken off the page meanwhile, or the
  // choice of a language would throw it back to its first empty second.
  test('says who one may be in it, and keeps the people while it asks', async () => {
    const { user, hold } = await page()
    expect(described()).toEqual(saidOf('en'))
    const release = hold()
    await turnTo(user, 'Deutsch')
    expect(screen.getByRole('button', { name: 'Als Clara anmelden' })).toBeTruthy()
    expect(described()).toEqual(saidOf('en'))
    release()
    await waitFor(() => expect(described()).toEqual(saidOf('de')))
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
    await turnTo(user, 'English')
    await waitFor(() => expect(described()).toEqual(saidOf('en')))
  })

  // A German browser reads German from the first sentence on.
  test('is in the browser’s language to begin with', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-CH', 'en'])
    await page()
    expect(described()).toEqual(saidOf('de'))
  })

  // While every place is taken the Worker's sentence is all there is to do,
  // and the looking again must go on in the language it is read in: a look
  // begun in the one before, answered late, would put its German back.
  test('says in it that no place is free, and looks again in it', async () => {
    const { user, door, hold } = await page()
    door.fill(4)
    await turnTo(user, 'Deutsch')
    await screen.findByText(new RegExp(fullSaid({ freeInMinutes: 4 }, 'de')))
    const release = hold()
    await act(async () => void (await vi.advanceTimersByTimeAsync(20_000)))
    await turnTo(user, 'English')
    await screen.findByText(new RegExp(fullSaid({ freeInMinutes: 4 })))
    release()
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)))
    expect(screen.queryByText(/sind belegt/)).toBeNull()
    expect(described().every((said, at) => said.endsWith(saidOf('en')[at] ?? '?'))).toBe(true)
    door.fill(null)
    await act(async () => void (await vi.advanceTimersByTimeAsync(20_000)))
    await waitFor(() => expect(described()).toEqual(saidOf('en')))
  })

  // What a press was refused with was said in the language before, and the
  // press is there to be made again: left, it is one English sentence on a
  // German page, over buttons that would answer in German.
  test('takes a refusal in the language before with it', async () => {
    const { user, door } = await page()
    door.failNextStart()
    await user.click(screen.getByRole('button', { name: 'Sign in as Clara' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/^No demo server could be started/)
    await turnTo(user, 'Deutsch')
    expect(screen.queryByRole('alert')).toBeNull()
    door.failNextStart()
    await user.click(screen.getByRole('button', { name: 'Als Clara anmelden' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/^Im Moment konnte kein Demo-Server gestartet werden/)
  })

  // The keyboard goes to the first person when the question comes back after
  // Sign out, and only then: taken there again by the list in another
  // language, whoever turns the page with the arrow keys loses the choice.
  test('leaves the keyboard on the choice, after a Sign out too', async () => {
    const { user } = await page()
    await user.click(screen.getByRole('button', { name: 'Sign in as Clara' }))
    await user.click(await screen.findByRole('button', { name: 'Sign out' }, { timeout: 15_000 }))
    await waitFor(() => expect(focusedName()).toBe('Sign in as Clara'))
    await turnTo(user, 'Deutsch')
    await waitFor(() => expect(described()).toEqual(saidOf('de')))
    expect(focusedName()).toBe('Sprache / Language')
  })

  // The Worker may be gone by then, or the network: the people are who they
  // were, and a page that dropped them for the want of a translation would
  // have nobody left to sign in as.
  test('keeps the people it has where the Worker does not answer', async () => {
    const door = demoDoor({ demoKey: 'k'.repeat(43), fetch: async () => Response.json({ forms: [] }) })
    let down = false
    const fetch: typeof globalThis.fetch = async (input, init) => {
      if (down) throw new TypeError('Failed to fetch')
      return door.fetch(input, init)
    }
    const user = mount(fetch, { base: PREFIX, session: demoSession(fetch, PREFIX), languages: DEMO_LANGUAGES })
    await screen.findByRole('button', { name: 'Sign in as Clara' })
    down = true
    await turnTo(user, 'Deutsch')
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)))
    expect(described()).toEqual(saidOf('en'))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
