import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import type { DemoSession } from './demo.js'
import { TITLE } from './host.js'
import { arrivingLanguage, language, locale, speak } from './language.js'
import type { Language } from './language.js'
import { PREFERENCES } from './prefs.js'
import { either, grouped, inSentence, listed, t, tCount, tNodes, tSaid } from './say.js'
import { audit, focusedName, unnamed } from './test-accessible.js'
import { mount } from './test-host.js'
import { MENU, memory } from './test-memory.js'
import { Workspace } from './workspace.js'

/*
 * The language the page speaks (0241): which one a person arrives in, what
 * changing it does to what they were in the middle of, and how a text is put
 * into words. That no text goes round it is spoken.test.tsx's and
 * scripts/host-texts.test.mjs's.
 */

const clean = (): void => {
  localStorage.clear()
  window.history.replaceState(null, '', '/')
}
beforeEach(clean)
afterEach(() => {
  cleanup()
  clean()
  vi.restoreAllMocks()
  speak('en')
})

const BOTH: readonly Language[] = ['en', 'de']

describe('the language a person arrives in', () => {
  // The browser asks for its person's languages in their order: one the page has no words in is passed over, not answered in English at once.
  test.each<[string, readonly string[], Language]>([
    ['the first the browser asks for', ['de-CH', 'en'], 'de'],
    ['the next, where the page has no words in the first', ['it-CH', 'de-CH', 'en'], 'de'],
    ['English, where it has none of them', ['it', 'pt-BR'], 'en'],
    ['English, where the browser says nothing', [], 'en'],
  ])('is %s', (_, tags, expected) => {
    expect(arrivingLanguage(undefined, BOTH, tags)).toBe(expected)
  })

  // Somebody who chose English in a German browser chose it.
  test('is the one chosen here before, whatever the browser asks for', () => {
    localStorage.setItem(PREFERENCES.language, 'en')
    expect(arrivingLanguage(localStorage, BOTH, ['de'])).toBe('en')
  })

  // A choice kept from a page offered in more languages, or written by hand, must not leave the page without words.
  test('is never one the page is not offered in', () => {
    localStorage.setItem(PREFERENCES.language, 'de')
    expect(arrivingLanguage(localStorage, ['en'], ['de'])).toBe('en')
    localStorage.setItem(PREFERENCES.language, 'klingon')
    expect(arrivingLanguage(localStorage, BOTH, ['de'])).toBe('de')
  })
})

describe('a text of the page', () => {
  test('is filled in the order its language has', () => {
    expect(t('New {title}', { title: 'Order' })).toBe('New Order')
    speak('de', [])
    expect(t('New {title}', { title: 'Auftrag' })).toBe('Auftrag (neu)')
  })

  // A record is said by the key the list shows it by, so it stays a record until it is drawn (0218).
  test('holds a record where its language has it, and joins the words beside it', () => {
    expect(tSaid('Opened {record}.', { record: { record: 'k1:4' } })).toEqual(['Opened ', { record: 'k1:4' }, '.'])
    speak('de', [])
    expect(tSaid('Saved {record}.', { record: tSaid('{title} {record}', { title: 'Auftrag', record: { record: 'k1:4' } }) })).toEqual([
      'Auftrag ',
      { record: 'k1:4' },
      ' gespeichert.',
    ])
  })

  // What tells two meanings of one English word apart is for whoever translates it.
  test('never shows the context it carries', () => {
    expect(t('Page|of the two')).toBe('Page')
    expect(tNodes('Page|of the two')).toMatchObject({ props: { children: 'Page' } })
  })

  // Swiss German has no ß; a value a person typed keeps the one it has.
  test('has no ß where the browser asks for Swiss German, and leaves a value as it is', () => {
    speak('de', ['de-CH'])
    expect(t('Close')).toBe('Schliessen')
    expect(t('New {title}', { title: 'Straße' })).toBe('Straße (neu)')
    speak('de', ['de-DE'])
    expect(t('Close')).toBe('Schließen')
  })

  test('counts, lists and groups as its language does', () => {
    expect([listed(['a']), listed(['a', 'b', 'c']), either(['a', 'b']), grouped(12_345)]).toEqual(['a', 'a, b and c', 'a or b', '12,345'])
    speak('de', ['de-DE'])
    expect([listed([]), listed(['a', 'b', 'c']), either(['a', 'b']), grouped(12_345)]).toEqual(['', 'a, b und c', 'a oder b', '12.345'])
    expect([1, 2].map((n) => tCount(n, '{n} of these rows cannot be opened.|one', '{n} of these rows cannot be opened.'))).toEqual([
      '1 dieser Zeilen lässt sich nicht öffnen.',
      '2 dieser Zeilen lassen sich nicht öffnen.',
    ])
    speak('de', ['de-CH'])
    expect(grouped(12_345)).toMatch(/^12['’]345$/)
  })

  // "Als Versandt" is no German for the state "versandt", and "als entwurf" none for "Entwurf": only English makes a label small.
  test('leaves a label its capital in German', () => {
    expect(inSentence('Shipped')).toBe('shipped')
    speak('de', [])
    expect(inSentence('Entwurf')).toBe('Entwurf')
  })
})

describe('the page', () => {
  /** A person who may read no form: what a sign-in answers without a server. */
  const session = {
    personas: () =>
      Promise.resolve({
        ok: true,
        value: {
          personas: [{ id: 'clara', name: 'Clara', description: 'A clerk.' }],
          idleMinutes: 5,
          serverMinutes: 60,
          connectionServers: 3,
          free: 10,
          full: null,
        },
      }),
    signIn: () => Promise.resolve({ ok: true, value: { token: 'token', expiresAt: 1 } }),
  } as unknown as DemoSession
  const nobody: typeof fetch = () =>
    Promise.resolve(new Response(JSON.stringify({ forms: [] }), { status: 200, headers: { 'content-type': 'application/json' } }))

  // The person reads the sign-in first, and it is where a German reader of an English page looks for theirs.
  test('is read in the browser’s language from the sign-in on, and says so to a screen reader', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE'])
    mount(nobody, { session })
    expect(await screen.findByRole('button', { name: 'Als Clara anmelden' })).toBeTruthy()
    expect(document.documentElement.lang).toBe('de')
    expect(document.title).not.toBe(TITLE)
    expect(unnamed()).toEqual([])
    expect(await audit()).toEqual([])
  })

  test('changes its language on the sign-in, and keeps the choice for the next arrival', async () => {
    const user = mount(nobody, { session })
    await screen.findByRole('button', { name: 'Sign in as Clara' })
    await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'Deutsch')
    expect(screen.getByRole('button', { name: 'Als Clara anmelden' })).toBeTruthy()
    expect(localStorage.getItem(PREFERENCES.language)).toBe('de')
    cleanup()
    mount(nobody, { session })
    expect(await screen.findByRole('button', { name: 'Als Clara anmelden' })).toBeTruthy()
  })

  // Signed in, the workspace is drawn anew: the person stays signed in, and the keyboard is where they changed it.
  test('changes its language signed in, with the keyboard still on the choice', async () => {
    const user = mount(nobody, { session })
    await user.click(await screen.findByRole('button', { name: 'Sign in as Clara' }))
    await screen.findByRole('button', { name: 'Sign out' })
    await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'Deutsch')
    expect(await screen.findByRole('button', { name: 'Abmelden' })).toBeTruthy()
    expect(screen.getByText('Clara')).toBeTruthy()
    expect(focusedName()).toBe('Sprache')
    expect(document.documentElement.lang).toBe('de')
  })

  // The live demo is in English until its forms and its people have German: half a page in each is worse than either.
  test('offers no choice where it is offered in one language, whatever the browser asks for', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE'])
    mount(nobody, { session, languages: ['en'] })
    expect(await screen.findByRole('button', { name: 'Sign in as Clara' })).toBeTruthy()
    expect(screen.queryByRole('combobox', { name: 'Language' })).toBeNull()
  })

  // index.html has a title before any script runs, and the page puts the English of its own there: two titles would flicker one after the other.
  test('has the title index.html has', () => {
    expect(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'index.html'), 'utf8')).toContain(`<title>${TITLE}</title>`)
  })
})

describe('changing the language over a form', () => {
  // The workspace is drawn anew, so a form typed into would be lost without a word.
  test('asks before it drops what was typed, and changes nothing while it asks', async () => {
    window.history.replaceState(null, '', '#form=order')
    const onLanguage = vi.fn<(chosen: Language) => void>()
    render(
      <Workspace signedIn={{ client: memory().client, menu: MENU }} onSignOut={() => undefined} page="everyday" languages={BOTH} onLanguage={onLanguage} />,
    )
    const user = userEvent.setup()
    await user.click(await screen.findByRole('gridcell', { name: 'note 1' }))
    const notes = await within(await screen.findByRole('region', { name: 'React' })).findByRole('textbox', { name: 'Notes' })
    await user.type(notes, ' more')
    const choice = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Language' })
    await user.selectOptions(choice, 'Deutsch')
    const asked = screen.getByRole('region', { name: 'Unsaved changes' })
    expect(asked.textContent).toContain('Changing the language closes these forms:')
    expect(onLanguage).not.toHaveBeenCalled()
    await user.click(within(asked).getByRole('button', { name: 'Keep editing' }))
    expect(focusedName()).toBe('Language')
    expect(choice.value).toBe('en')
    await user.selectOptions(choice, 'Deutsch')
    await user.click(screen.getByRole('button', { name: 'Discard and continue' }))
    expect(onLanguage).toHaveBeenCalledExactlyOnceWith('de')
    expect(language()).toBe('en')
    expect(locale()).toMatch(/^en/)
  })
})
