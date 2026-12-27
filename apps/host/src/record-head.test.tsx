import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import type { PublishedForm } from '@formancy/data-client'
import type { Page } from './page.js'
import { audit, focusedName, unnamed } from './test-accessible.js'
import { MENU, memory, orderForm } from './test-memory.js'
import { Workspace } from './workspace.js'

/*
 * What says which record is open, and which form (0239), on the page itself
 * over records from memory: once each on the everyday page, for the eye,
 * and all of it still for the ear. That the tabs and what is done with the
 * record stand on one row is the browser's to show.
 *
 * Read off the DOM, because the tree has nothing to say of it: whether
 * words are drawn or only heard, by the class that draws them for nobody.
 */
const ARRIVES = { timeout: 15_000 }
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
  clean()
})

async function orders(page: Page, name?: string, over: Partial<PublishedForm> = {}) {
  window.history.replaceState(null, '', '#form=order')
  render(
    <>
      <header>
        <h1>Formancy Data</h1>
      </header>
      <Workspace
        signedIn={{ client: memory({ definition: orderForm(over) }).client, menu: MENU, ...(name === undefined ? {} : { name }) }}
        onSignOut={() => undefined}
        page={page}
      />
    </>,
  )
  await screen.findByRole('gridcell', { name: 'note 1' }, ARRIVES)
  return userEvent.setup()
}

const heading = (): HTMLElement => screen.getByRole('heading', { level: 3, name: /^Order 1$/ })
const heard = (element: Element | null): boolean => element?.closest('.unseen') !== null
const forms = (): HTMLElement => screen.getByRole('navigation', { name: 'Forms' })

describe('an open record on the everyday page', () => {
  // "Order 3", "Opened 3.", the tab "Order 3": three rows that say one
  // thing, over a form that says "Order" again. The tab says it for the
  // eye; the heading and the line are for whoever hears the page. The
  // keyboard is put on the tab, which is seen to have it: on the heading it
  // was nowhere to be seen, and the lane stayed scrolled to the last
  // record's Save.
  test('is named by its tab, and by its heading for whoever hears it', async () => {
    const user = await orders('everyday')
    screen.getByRole('gridcell', { name: 'note 1' }).focus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(focusedName()).toBe('Order 1'), ARRIVES)
    const row = screen.getByRole('tablist', { name: 'Order 1' })
    const tab = within(row).getByRole('tab', { name: 'Order 1' })
    expect(document.activeElement).toBe(tab)
    expect(tab.getAttribute('aria-selected')).toBe('true')
    expect(heard(heading())).toBe(true)
    const opened = screen.getAllByRole('status').find((status) => status.textContent === 'Opened 1.')
    expect(heard(opened ?? null)).toBe(true)
    expect(await audit()).toEqual([])
    expect(unnamed()).toEqual([])
  })

  // Close is one of what is done with the record, on its tabs' row, and
  // each is named for whoever hears it as it was.
  test('has what is done with it on the row of its tabs', async () => {
    const user = await orders('everyday')
    await user.click(screen.getByRole('gridcell', { name: 'note 1' }))
    const close = await screen.findByRole('button', { name: 'Close record' }, ARRIVES)
    expect(close.parentElement?.previousElementSibling).toBe(screen.getByRole('tablist'))
    await user.click(close)
    await waitFor(() => expect(screen.queryByRole('tablist')).toBeNull())
  })

  // Asked over the row, the question pushed the row it was asked from down
  // under the pointer, and stood above the name of what it would delete.
  test('is asked about under that row, and keeps the keyboard where it was', async () => {
    const user = await orders('everyday', undefined, {
      operations: ['read', 'create', 'update', 'delete'],
      deleting: { cascades: false, clears: false, restricted: false },
    } as unknown as Partial<PublishedForm>)
    await user.click(screen.getByRole('gridcell', { name: 'note 1' }))
    const remove = await screen.findByRole('button', { name: 'Delete record' }, ARRIVES)
    await user.click(remove)
    const question = await screen.findByRole('region', { name: 'Delete Order 1?' })
    expect(screen.getByRole('tablist').compareDocumentPosition(question)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(question.compareDocumentPosition(screen.getByRole('tabpanel'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    await user.click(within(question).getByRole('button', { name: 'Keep it' }))
    expect(document.activeElement).toBe(remove)
  })

  // A record that is not stored yet has no number to be named by.
  test('says a new record as one', async () => {
    const user = await orders('everyday')
    await user.click(screen.getByRole('button', { name: 'New record' }))
    const title = await screen.findByRole('heading', { level: 3, name: 'New record' }, ARRIVES)
    expect(heard(title)).toBe(true)
    expect(screen.getByRole('tab', { name: 'New record' })).toBeTruthy()
  })

  // What tries the module out is not what an order is worked on with: it
  // stood over every record's form.
  test('has the demo’s controls in Display, and is left for the record they load', async () => {
    const user = await orders('everyday')
    expect(screen.queryByRole('button', { name: 'For the demo' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Display' }))
    const display = screen.getByRole('dialog', { name: 'Display' })
    await user.click(within(display).getByRole('button', { name: 'For the demo' }))
    await user.type(within(display).getByRole('textbox', { name: 'Record token' }), 'k1:2{Enter}')
    await waitFor(() => expect(focusedName()).toBe('Order 2'), ARRIVES)
    expect(screen.queryByRole('dialog', { name: 'Display' })).toBeNull()
  })

  // Display is put away as the question about typing is asked: with it went
  // the button the keyboard came from, and the place a refusal is said in.
  test('gives the keyboard back to Display where the typing is kept', async () => {
    const user = await orders('everyday')
    await user.click(screen.getByRole('gridcell', { name: 'note 1' }))
    const notes = await within(screen.getByRole('region', { name: /React$/ })).findByRole('textbox', { name: /^Notes/ }, ARRIVES)
    await user.type(notes, ' more')
    await user.click(screen.getByRole('button', { name: 'Display' }))
    await user.click(screen.getByRole('button', { name: 'For the demo' }))
    await user.type(screen.getByRole('textbox', { name: 'Record token' }), 'k1:2{Enter}')
    await user.click(await screen.findByRole('button', { name: 'Keep editing' }, ARRIVES))
    expect(focusedName()).toBe('Display')
    expect((notes as HTMLInputElement).value).toBe('note 1 more')

    // The renderer asked for there asks the same, and gives it back the same.
    await user.click(screen.getByRole('button', { name: 'Display' }))
    await user.click(screen.getByRole('radio', { name: 'Angular' }))
    await user.click(await screen.findByRole('button', { name: 'Keep editing' }, ARRIVES))
    expect(focusedName()).toBe('Display')
  })
})

describe('the forms on the everyday page', () => {
  // "Order line, order-line", and under Linked to Order the same form a
  // second time with a sentence about foreign keys: each form is there
  // once, by its name. What is linked is the open record's tabs.
  test('are each there once, by their names, with who is signed in', async () => {
    await orders('everyday', 'Clara')
    const links = within(forms()).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([...new Set(links.map((link) => link.textContent))])
    expect(links.map((link) => link.querySelector('code'))).toEqual(links.map(() => null))
    expect(within(forms()).queryByRole('heading', { name: /^Linked to/ })).toBeNull()
    expect(within(forms()).getByText('Clara')).toBeTruthy()
  })
})

describe('the classic page', () => {
  // It has every tool in sight, for whoever builds with it: ids, links and
  // the record's own header.
  test('is as it was', async () => {
    const user = await orders('classic')
    expect(within(forms()).getAllByRole('link')[0]?.querySelector('code')).not.toBeNull()
    await user.click(screen.getByRole('gridcell', { name: 'note 1' }))
    await waitFor(() => expect(heard(heading())).toBe(false), ARRIVES)
    expect(screen.getByRole('button', { name: 'For the demo' })).toBeTruthy()
  })
})
