import { createRef } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { FormMenuEntry } from '@formancy/data-client'
import { DensityContext, GRID_HEIGHTS } from './density.js'
import { FormOpening } from './form-opening.js'
import { audit } from './test-accessible.js'

/*
 * What stands where a form's list will, while the server is asked for the
 * form (0231). What jsdom cannot see -- that the title does not move as the
 * form comes, and the words' third of a second -- is the browser gate's
 * (scripts/browser/waiting.mjs).
 */
const ORDER = { id: 'order', title: 'Order', group: null, children: [] } as unknown as FormMenuEntry

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** The preference for reduced motion as `matches` has it, and no other media query's answer. */
function motion(reduced: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query.includes('reduced-motion'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

describe('a form on its way', () => {
  // A second and more of blank page, two grey lines in its corner, was what a
  // press under Forms answered with. The lines of the list to come are drawn
  // at the rows' height, and say nothing: what they hold is not known.
  test('has its title, says that it is opened, and draws the list’s lines at the rows’ height', async () => {
    motion(false)
    // The page's own, which axe asks for and index.html gives.
    document.documentElement.lang = 'en'
    document.title = 'Order'
    const { container } = render(
      <main>
        <DensityContext.Provider value="dense">
          <FormOpening entry={ORDER} headingRef={createRef()} />
        </DensityContext.Provider>
      </main>,
    )
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Order order')
    expect(screen.getByRole('status').textContent).toBe('Opening Order…')
    const lines = container.querySelector<HTMLElement>('.opening-rows')
    expect([lines?.getAttribute('aria-hidden'), lines?.style.backgroundSize]).toEqual(['true', `100% ${String(GRID_HEIGHTS.dense.row)}px`])
    expect(container.querySelectorAll('.ring[aria-hidden="true"]')).toHaveLength(1)
    expect(await audit()).toEqual([])
  })

  // Somebody whom motion makes ill reads the words alone.
  test('turns no ring where less motion is asked for, and says the same', () => {
    motion(true)
    const { container } = render(<FormOpening entry={ORDER} headingRef={createRef()} />)
    expect(container.querySelector('.ring')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Opening Order…')
  })

  // A refusal is the server's sentence in the same place, and waits no more.
  test('gives its place to a refusal', () => {
    motion(false)
    const { container } = render(<FormOpening entry={ORDER} headingRef={createRef()} refusal="No form is called order." />)
    expect(screen.getByRole('alert').textContent).toBe('No form is called order.')
    expect([screen.queryByRole('status'), container.querySelector('.opening-rows, .ring')]).toEqual([null, null])
  })
})
