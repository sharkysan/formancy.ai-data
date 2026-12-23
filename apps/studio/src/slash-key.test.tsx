import { afterEach, expect, test } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { useLayoutEffect } from 'react'
import type { ReactElement } from 'react'
import { FilterLine } from './browse-line.js'

/*
 * `/` pressed as a browsed table's rows and its filter line appear, without a server. The
 * two are drawn together when a page answers, and a person -- or the
 * browser gate, which failed once on it in WebKit on 2026-12-23 -- can
 * press the key from the grid before the browser has painted them. Every
 * other key of the line is browse-line.test.tsx's.
 */

afterEach(cleanup)

/** The line, and `/` pressed in the commit that draws it: after the line's own layout effects, before any effect React leaves until after the paint. */
function Drawn(): ReactElement {
  useLayoutEffect(() => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }))
  }, [])
  return <FilterLine fields={[]} filter={[]} onFilter={() => {}} onClear={() => {}} onLeave={() => {}} />
}

// Heard an effect later, the key did nothing: it was typed into a grid,
// which has no use for it, and the next keys with it (watched failing with
// the listener added in `useEffect`: the focus was still on the body).
test('is heard from the moment the line is drawn', () => {
  render(<Drawn />)
  expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Filter' }))
})
