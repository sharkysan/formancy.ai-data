import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { audit, unnamed } from './test-accessible.js'
import { MENU, memory, orderForm } from './test-memory.js'
import { PHONE } from './use-media.js'
import { Workspace } from './workspace.js'

/*
 * The everyday page on a phone (0238), over records from memory: what its
 * bar holds and where the rest went. How little of the window it takes is
 * the browser gate's (scripts/browser/everyday.mjs), since jsdom draws
 * nothing.
 */
const clean = (): void => {
  localStorage.clear()
  window.history.replaceState(null, '', '/')
}
beforeEach(() => {
  clean()
  document.documentElement.lang = 'en'
  document.title = 'Orders'
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  clean()
})

/** The orders' form, whose notes a list may be filtered by. */
const FILTERED = orderForm({
  list: {
    searchable: ['notes'],
    sortable: ['notes'],
    filterable: [{ field: 'notes', operators: ['contains', 'null', 'not-null'], input: 'text', days: null, offered: true }],
    views: [],
    own: [],
  },
})

/** The orders listed on the everyday page, in a window that is a phone's or is not. */
async function orders(phone: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: phone && query === PHONE, addEventListener: () => {}, removeEventListener: () => {} }))
  window.history.replaceState(null, '', '#form=order')
  render(
    <>
      <header>
        <h1>Orders</h1>
      </header>
      <Workspace signedIn={{ client: memory({ definition: FILTERED }).client, menu: MENU }} onSignOut={() => undefined} page="everyday" />
    </>,
  )
  await screen.findByRole('gridcell', { name: 'note 1' }, { timeout: 15_000 })
  return userEvent.setup()
}

const line = (): HTMLElement | null => screen.queryByRole('combobox', { name: 'Filter' })

describe('the everyday page on a phone', () => {
  // The bar is one row for the search and what is pressed most. The filter
  // as text, which few use there, would be a row of its own over every
  // list; taken away, a filter set at the desk could not be typed on.
  test('has As text in Display and not in its bar, and shows the line from there', async () => {
    const user = await orders(true)
    expect(screen.queryByRole('button', { name: 'As text' })).toBeNull()
    expect(line()).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Display' }))
    const typed = within(screen.getByRole('dialog', { name: 'Display' })).getByRole('group', { name: 'Filter as text' })
    expect(within(typed).getByRole<HTMLInputElement>('radio', { name: 'Off' }).checked).toBe(true)
    await user.click(within(typed).getByRole('radio', { name: 'On' }))
    expect(await audit()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(line()).not.toBeNull()
    expect(unnamed()).toEqual([])
  })

  // The search's name is in its box, where its label has no room: named as
  // before for whoever hears it.
  test('has the search’s name in its box', async () => {
    await orders(true)
    expect(screen.getByRole('textbox', { name: 'Search' }).getAttribute('placeholder')).toBe('Search')
  })

  // A wider window has the room, and one way to a thing is enough.
  test('is as it was in a wider window', async () => {
    const user = await orders(false)
    expect(screen.getByRole('textbox', { name: 'Search' }).hasAttribute('placeholder')).toBe(false)
    expect(screen.getByRole('button', { name: 'As text' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Display' }))
    expect(screen.queryByRole('group', { name: 'Filter as text' })).toBeNull()
  })
})
