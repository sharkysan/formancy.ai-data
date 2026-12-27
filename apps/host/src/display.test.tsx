import { useState } from 'react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { Display } from './display.js'
import { useDensity } from './density.js'
import type { Layout } from './layout.js'
import { FrameContext, readPage, usePage } from './page.js'
import type { Page } from './page.js'
import { PREFERENCES } from './prefs.js'
import { audit, focusedName, unnamed } from './test-accessible.js'

/*
 * Which page the workspace is drawn as, and Display, where the everyday page
 * keeps how it is drawn (0210), without a server: what is kept and what is
 * drawn while nothing is, and the dialog's keyboard, which it shares with a
 * column's filter (use-over.ts). That the page changes under a person's work
 * is everyday.test.tsx's, on the page itself.
 *
 * `localStorage` is read directly: it is the browser's, not the tree's.
 */

beforeEach(() => {
  localStorage.clear()
  document.documentElement.lang = 'en'
  document.title = 'Display'
})
afterEach(cleanup)

/** Display over what the workspace gives it, a button before and after it, and what was laid out. */
function Page_({ otherwise = 'everyday', laid = [], note = false }: { otherwise?: Page; laid?: Layout[]; note?: boolean }): ReactElement {
  const { page, choose } = usePage(otherwise)
  const { density, choose: chooseDensity } = useDensity()
  const [layout, setLayout] = useState<Layout>('side-by-side')
  return (
    <FrameContext.Provider value={{ page, onPage: choose, density, onDensity: chooseDensity }}>
      <main>
        <h1>Orders</h1>
        <button type="button">Before</button>
        <Display
          laying={{
            layout,
            onLayout: (next) => {
              laid.push(next)
              setLayout(next)
            },
            note,
            demo: null,
          }}
        >
          <button type="button">Columns</button>
        </Display>
        <button type="button">After</button>
        <p>The page is {page}.</p>
      </main>
    </FrameContext.Provider>
  )
}

const opened = async (): Promise<{ user: ReturnType<typeof userEvent.setup>; dialog: HTMLElement }> => {
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Display' }))
  return { user, dialog: screen.getByRole('dialog', { name: 'Display' }) }
}

describe('the page drawn', () => {
  // The deployment's until the person chooses, and theirs after: a host
  // application that updates must not find its people on another page, and
  // a person who chose must not find the deployment's again.
  test('is the deployment’s until the viewer chooses, and theirs the next time', async () => {
    const first = render(<Page_ otherwise="classic" />)
    expect(screen.getByText('The page is classic.')).toBeTruthy()
    expect(localStorage.getItem(PREFERENCES.page)).toBeNull()
    const { user } = await opened()
    await user.click(screen.getByRole('radio', { name: 'Everyday' }))
    expect(screen.getByText('The page is everyday.')).toBeTruthy()
    first.unmount()
    render(<Page_ otherwise="classic" />)
    expect(screen.getByText('The page is everyday.')).toBeTruthy()
  })

  // A value the page did not write is not trusted to name a page: taken as
  // written, neither frame would be drawn.
  test('ignores a kept value it does not know', () => {
    localStorage.setItem(PREFERENCES.page, 'modern')
    expect(readPage(localStorage)).toBeNull()
    localStorage.setItem(PREFERENCES.page, 'classic')
    expect(readPage(localStorage)).toBe('classic')
  })
})

describe('Display', () => {
  // A dialog that does not take the keyboard leaves it behind on the page,
  // and one that does not give it back drops it at the top.
  test('takes the keyboard, goes round, and gives it back by Escape, Close and Done', async () => {
    render(<Page_ />)
    const button = screen.getByRole('button', { name: 'Display' })
    for (const close of ['Escape', 'Close', 'Done']) {
      const { user, dialog } = await opened()
      expect({ close, on: focusedName(), expanded: button.getAttribute('aria-expanded') }).toEqual({ close, on: 'Compact', expanded: 'true' })
      within(dialog).getByRole('button', { name: 'Done' }).focus()
      await user.tab()
      expect({ close, on: focusedName() }).toEqual({ close, on: 'Close' })
      await user.tab({ shift: true })
      expect({ close, on: focusedName() }).toEqual({ close, on: 'Done' })
      if (close === 'Escape') await user.keyboard('{Escape}')
      else await user.click(within(dialog).getByRole('button', { name: close }))
      expect({ close, open: screen.queryByRole('dialog'), on: focusedName(), expanded: button.getAttribute('aria-expanded') }).toEqual({
        close,
        open: null,
        on: 'Display',
        expanded: 'false',
      })
    }
  })

  // Safari gives a button no focus when it is pressed, so a person who
  // pressed one in the dialog has the keyboard nowhere: heard by the dialog
  // alone, their Escape would do nothing.
  test('is closed by Escape with the keyboard nowhere, and gives it back', async () => {
    render(<Page_ />)
    const { user, dialog } = await opened()
    await user.click(within(dialog).getByRole('button', { name: 'Columns' }))
    ;(document.activeElement as HTMLElement).blur()
    await user.keyboard('{Escape}')
    expect({ open: screen.queryByRole('dialog'), on: focusedName() }).toEqual({ open: null, on: 'Display' })
  })

  // A press outside is the person going on with something else: the keyboard
  // stays where they pressed. The button itself closes what it opened,
  // rather than closing and opening it again in one press.
  test('is closed by a press outside, which keeps the keyboard, and by its own button', async () => {
    render(<Page_ />)
    const { user } = await opened()
    await user.click(screen.getByRole('button', { name: 'After' }))
    expect({ open: screen.queryByRole('dialog'), on: focusedName() }).toEqual({ open: null, on: 'After' })
    await opened()
    await user.click(screen.getByRole('button', { name: 'Display' }))
    expect({ open: screen.queryByRole('dialog'), on: focusedName() }).toEqual({ open: null, on: 'Display' })
  })

  // Each choice is there as it is made, the dialog open for the next: a
  // person who tries the three densities sees each one drawn.
  test('draws each choice at once and stays open', async () => {
    const laid: Layout[] = []
    render(<Page_ laid={laid} />)
    const { user } = await opened()
    await user.click(screen.getByRole('radio', { name: 'Dense' }))
    await user.click(screen.getByRole('radio', { name: 'Stacked' }))
    expect({
      density: localStorage.getItem(PREFERENCES.density),
      laid,
      checked: screen.getAllByRole<HTMLInputElement>('radio').flatMap((radio) => (radio.checked ? [radio.value] : [])),
      open: screen.queryByRole('dialog', { name: 'Display' }) !== null,
    }).toEqual({ density: 'dense', laid: ['stacked'], checked: ['dense', 'stacked', 'everyday'], open: true })
  })

  test('names every control and passes axe, with the note a narrow window needs', async () => {
    render(<Page_ note />)
    await opened()
    expect(screen.getByText('In a window this narrow, Side by side is drawn stacked.')).toBeTruthy()
    expect({ axe: await audit(), unnamed: unnamed() }).toEqual({ axe: [], unnamed: [] })
  })
})
