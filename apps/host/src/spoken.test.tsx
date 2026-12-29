import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import type { LineField } from '@formancy/data-client'
import type { DemoSession } from './demo.js'
import { FilterLine } from './filter-line.js'
import { speak } from './language.js'
import { MENU, memory, orderForm } from './test-memory.js'
import { mount } from './test-host.js'
import type { Page } from './page.js'
import { Workspace } from './workspace.js'

/*
 * The page read in a language nobody speaks (0241): every text of a language
 * file between two brackets, the server's sentences among them (0243), so
 * whatever stands outside them was drawn as it is written, in English,
 * whichever way it got there -- a constant drawn without `t()` above all,
 * which neither the type check nor scripts/host-texts.test.mjs sees, or a
 * refusal of data-core's own shown as it came. What is outside and allowed
 * is said below: the document's titles and labels, and the records' values.
 *
 * The page is walked over records from memory, through what a person meets
 * most; the states it does not reach are the sources' guard's.
 */
vi.mock('./german/index.js', async (original) => {
  const files = await original<Readonly<Record<'GERMAN' | 'GERMAN_SERVER', Readonly<Record<string, string>>>>>()
  const bracketed = (texts: Readonly<Record<string, string>>) => Object.fromEntries(Object.entries(texts).map(([text, german]) => [text, `⟦${german}⟧`]))
  return { GERMAN: bracketed(files.GERMAN), GERMAN_SERVER: bracketed(files.GERMAN_SERVER) }
})

const clean = (): void => {
  localStorage.clear()
  window.history.replaceState(null, '', '/')
}
beforeEach(() => {
  clean()
  speak('de', [])
})
afterEach(() => {
  cleanup()
  clean()
  speak('en')
})

/** What the page draws and did not write: the document's, the records', names, and formancy's own German. */
const NOT_THE_PAGES = new Set([
  ...['Order', 'Order line', 'Other order', 'order', 'line', 'other', 'Amount', 'Status', 'Notes', 'Changed', 'Quantity'],
  // What the typed filter calls the fields, in a notation of its own (0131).
  ...['notes', 'status'],
  ...['draft', 'placed', 'shipped', 'note', 'at', 'more', 'Clara', 'A', 'clerk'],
  ...['React', 'Angular', 'Formancy Data', 'English', 'Deutsch', 'sharkysan/formancy.ai-data', 'erforderlich'],
  ...['@formancy/react', '@formancy/angular', '@formancy/data-client'],
])

/** `text` without what stands between brackets, `open` of them open before it; and how many are open after it. */
function outside(text: string, open: number): { left: string; open: number } {
  let left = ''
  let depth = open
  for (const letter of text) {
    if (letter === '⟦') depth += 1
    else if (letter === '⟧') depth -= 1
    else if (depth === 0) left += letter
  }
  return { left, open: depth }
}

/** The words of `left` that the page wrote: no number, no sign, nothing allowed, or allowed here. */
function pages(left: string, here: readonly string[]): string | null {
  const words = left
    .replace(/[\d.,:()“”*–…]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!/\p{L}/u.test(words) || NOT_THE_PAGES.has(words)) return null
  return words.split(' ').every((word) => NOT_THE_PAGES.has(word) || here.includes(word)) ? null : words
}

const READ = ['aria-label', 'aria-description', 'aria-valuetext', 'aria-roledescription', 'title', 'placeholder']

/** What AG Grid makes and never shows: the paging panel the page has its own for. */
const undrawn = (element: Element): boolean => element.classList.contains('ag-hidden')

/** Everything on the page, drawn or only heard, that is in no language of the page's. */
function unspoken(here: readonly string[] = []): string[] {
  const found = new Set<string>()
  const add = (left: string): void => {
    const words = pages(left, here)
    if (words !== null) found.add(words)
  }
  let open = 0
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) =>
    node instanceof Element ? (undrawn(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP) : NodeFilter.FILTER_ACCEPT,
  )
  for (let node = texts.nextNode(); node !== null; node = texts.nextNode()) {
    const read = outside(node.textContent ?? '', open)
    open = read.open
    add(read.left)
  }
  expect(open, 'a text was cut').toBe(0)
  for (const element of document.body.querySelectorAll('*:not(.ag-hidden, .ag-hidden *)'))
    for (const name of READ) add(outside(element.getAttribute(name) ?? '', 0).left)
  return [...found]
}

const LISTED = orderForm({
  operations: ['read', 'create', 'update', 'delete'],
  deleting: { references: [] },
  copied: { left: [] },
  list: {
    searchable: ['notes'],
    sortable: ['amount', 'notes'],
    filterable: [
      { field: 'notes', operators: ['contains', 'null', 'not-null'], input: 'text', days: null, offered: true },
      { field: 'status', operators: ['=', 'in', 'null', 'not-null'], input: 'choice', days: null, offered: true },
    ],
    views: [],
    own: [],
  },
} as never)

const german = (text: string): RegExp => new RegExp(`⟦${text}⟧`)

async function workspace(page: Page) {
  window.history.replaceState(null, '', '#form=order')
  const orders = memory({ definition: LISTED })
  render(<Workspace signedIn={{ client: orders.client, menu: MENU, name: 'Clara' }} onSignOut={() => undefined} page={page} languages={['en', 'de']} />)
  await screen.findByRole('gridcell', { name: 'note 1' })
  return { user: userEvent.setup(), orders }
}

describe('the page says nothing in English to a German reader', () => {
  test('signing in, with a token and as one of the demo’s people', async () => {
    const never: typeof fetch = () => new Promise(() => undefined)
    mount(never, { languages: ['de'] })
    expect(unspoken()).toEqual([])
    cleanup()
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
      signIn: () => new Promise(() => undefined),
    } as unknown as DemoSession
    const user = mount(never, { session, languages: ['de'] })
    expect(unspoken()).toEqual([])
    await user.click(await screen.findByRole('button', { name: german('Als Clara anmelden') }))
    expect(unspoken()).toEqual([])
  })

  // The page makes its client in two places, and each has to give it the function that says a refusal: one that did not
  // would refuse every later save in English too (0243).
  test('a token the server refuses, pasted or a person of the demo’s', async () => {
    const refusing: typeof fetch = async () =>
      new Response(JSON.stringify({ code: 'unauthenticated', message: 'A valid host token is required.' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      })
    const user = mount(refusing, { languages: ['de'] })
    await user.type(screen.getByLabelText(german('Token des Hosts')), 'expired')
    await user.click(screen.getByRole('button', { name: german('Anmelden') }))
    await screen.findByText(german('Ein gültiges Token des Hosts ist erforderlich.'))
    expect(unspoken()).toEqual([])
    cleanup()
    const index = {
      personas: [{ id: 'clara', name: 'Clara', description: 'A clerk.' }],
      idleMinutes: 5,
      serverMinutes: 60,
      connectionServers: 3,
      free: 10,
      full: null,
    }
    const session = {
      personas: () => Promise.resolve({ ok: true, value: index }),
      signIn: () => Promise.resolve({ ok: true, value: { token: 'expired', expiresAt: Date.now() } }),
    } as unknown as DemoSession
    await mount(refusing, { session, languages: ['de'] }).click(await screen.findByRole('button', { name: german('Als Clara anmelden') }))
    await screen.findByText(german('Ein gültiges Token des Hosts ist erforderlich.'))
    expect(unspoken()).toEqual([])
  })

  // The typed filter is read in the browser, so what it refuses never passes the client: its words are said where they
  // are shown, and what may come next with them. Its notation stays as it is typed.
  test('the typed filter, what may come next in it and what it cannot read', async () => {
    const fields: LineField[] = [
      { field: 'amount', label: 'Amount', operators: ['equals', 'any-of', 'range', 'null', 'not-null'], input: 'decimal' },
      { field: 'changed', label: 'Changed', operators: ['range'], input: 'date' },
    ]
    const NOTATION = ['amount', 'changed', 'and', 'or', 'is', 'not', 'empty', '>']
    render(<FilterLine idBase="typed" fields={fields} filter={[]} onFilter={() => undefined} />)
    const user = userEvent.setup()
    const line = screen.getByRole('combobox')
    for (const [typed, hint] of [
      ['amount ', 'ist mindestens'],
      ['changed ', 'ist frühestens am'],
      ['amount is ', 'hat keinen Wert'],
      ['amount = 1 ', 'oder ein weiterer Wert von Amount'],
    ] as const) {
      await user.clear(line)
      await user.type(line, typed)
      screen.getByText(german(hint))
      expect(unspoken(NOTATION), typed).toEqual([])
    }
    await user.clear(line)
    await user.type(line, "amount > 1'000{Enter}")
    screen.getByText(german('Schreiben Sie Zahlen mit Punkt und ohne Trennzeichen, zum Beispiel 1000.'))
    expect(unspoken(NOTATION)).toEqual([])
  })

  test.each<[Page]>([['everyday'], ['classic']])('a list and its tools on the %s page', async (page) => {
    const { user } = await workspace(page)
    expect(unspoken()).toEqual([])
    if (page === 'everyday') {
      await user.click(screen.getByRole('button', { name: german('Darstellung') }))
      expect(unspoken()).toEqual([])
      await user.click(screen.getByRole('button', { name: german('Fertig') }))
    }
    await user.click(screen.getAllByRole('button', { name: /filtern/i })[0] as HTMLElement)
    expect(unspoken()).toEqual([])
  })

  test('a record opened, changed, saved, refused as stale, left and deleted', async () => {
    const { user, orders } = await workspace('everyday')
    await user.click(screen.getByRole('gridcell', { name: 'note 1' }))
    const form = await screen.findByRole('region', { name: 'React' })
    const notes = await within(form).findByRole('textbox', { name: 'Notes' })
    expect(unspoken()).toEqual([])
    const save = (): HTMLElement => within(form).getByRole('button', { name: german('Speichern') })
    await user.type(notes, ' more')
    await user.click(save())
    await waitFor(() => expect(orders.stored('k1:1').answers['notes']).toBe('note 1 more'))
    await screen.findByRole('button', { name: german('Rückgängig') })
    expect(unspoken()).toEqual([])
    orders.change('k1:1', { notes: 'note' })
    await user.type(notes, ' more')
    await user.click(save())
    await screen.findByRole('button', { name: german('Gespeicherten Stand laden') })
    screen.getByText(/⟦Der Datensatz wurde inzwischen geändert\. Laden Sie ihn neu/)
    expect(unspoken()).toEqual([])
    await user.click(screen.getByRole('gridcell', { name: 'note 2' }))
    await screen.findByRole('region', { name: german('Ungespeicherte Änderungen') })
    expect(unspoken()).toEqual([])
    await user.click(screen.getByRole('button', { name: german('Verwerfen und fortfahren') }))
    await user.click(await screen.findByRole('button', { name: german('Datensatz löschen') }))
    expect(unspoken()).toEqual([])
  })

  test('a new record, and one that is a record’s row', async () => {
    const { user } = await workspace('everyday')
    await user.click(screen.getByRole('button', { name: german('Neuer Datensatz') }))
    await within(await screen.findByRole('region', { name: 'React' })).findByRole('textbox', { name: 'Notes' })
    expect(unspoken()).toEqual([])
    await user.click(screen.getByRole('gridcell', { name: 'note 1' }))
    await user.click(await screen.findByRole('tab', { name: 'Order line' }))
    await screen.findAllByRole('gridcell', { name: '1' })
    expect(unspoken()).toEqual([])
  })
})
