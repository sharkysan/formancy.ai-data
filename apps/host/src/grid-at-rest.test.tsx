import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { AgGridReact } from 'ag-grid-react'
import { useState } from 'react'
import type { ReactElement } from 'react'
import { LIST_PAGE_SIZE } from '@formancy/data-client'
import type { ArrangedColumn } from './columns.js'
import type { GridRow } from './grid-datasource.js'
import { columnDefsOf, gridOptionsFor } from './grid-options.js'
import { focusedName } from './test-accessible.js'
import { lookupCell, mountLookupGrid } from './test-lookup-grid.js'

/*
 * AG Grid as the page configures it does nothing while nothing changes, in
 * the suite's jsdom, without a server: a page of rows with more after it --
 * the infinite row model's last row unknown, as a form holding more than a
 * page lists it -- with nothing pinned under it and with the new record's
 * row pinned there (0180).
 *
 * Every file of the suite runs its page and the data server in one thread,
 * and a test waits for the page with `waitFor`, which runs its query again
 * at each change of the document. A grid that drew its rows again at every
 * animation frame -- jsdom's viewport height read as NaN, which is never
 * the height read before, and AG Grid's pinned rows asking for another read
 * after every drawing (test-setup.ts) -- took that thread for as long as it
 * was mounted: a list of two rows took 6.6 s to arrive, 0.7 s without it
 * (measured on 2026-11-30 over more than a page of orders), and CI run
 * 46216215980 failed 26 tests in 11 files, each waiting out a page or a
 * save the server could not answer within fifteen seconds.
 *
 * A grid under an element the page hides loops the same way in a browser,
 * which also reads a viewport drawn nowhere as "auto": the grid's theme
 * says that height as 0px (grid-theme.ts), and the browser gate holds it
 * (scripts/browser/drilling.mjs), since AG Grid puts none of its theme's
 * CSS into jsdom and the suite's setup says every viewport's height here.
 *
 * And a lookup's combobox (0181), which AG Grid draws as a popup over its
 * cell and keeps there on an interval of its own while it is open: opened
 * and closed, it leaves the grid at rest, its interval gone with it.
 *
 * Three reads the accessibility tree cannot answer, made where they are:
 * the document's changes, by a MutationObserver -- AG Grid measured its
 * scrollbar at each of those frames by a box it added to the body and took
 * away again, which has no role -- the animation frames asked for, by
 * `requestAnimationFrame`, and the intervals running, by `setInterval`,
 * neither of which is in the document at all.
 */

afterEach(cleanup)

const column = (key: string, label: string): ArrangedColumn => ({ key, label, sortable: true, source: null, shown: true })
const COLUMNS = [column('id', 'Id'), column('amount', 'Amount'), column('notes', 'Notes')]
const PAGE: GridRow[] = Array.from({ length: LIST_PAGE_SIZE }, (_, index) => ({
  id: `k1:${String(index + 1)}`,
  record: `k1:${String(index + 1)}`,
  version: null,
  answers: { id: index + 1, amount: '12.50', notes: 'rush' },
  labels: {},
}))
const NEW_ROW: GridRow = { id: 'new-1', record: null, version: null, answers: {}, labels: {} }

/** A page of rows with more after it, and `pinned` under it. */
function Grid({ pinned }: { pinned: readonly GridRow[] }): ReactElement {
  const [options] = useState(() =>
    gridOptionsFor({
      labelledBy: 'records',
      firstColumn: () => 'id',
      on: {
        openToken: () => null,
        ready: () => {},
        resized: () => {},
        asked: () => {},
        drilling: () => false,
        sorted: () => {},
        widthsSet: () => {},
        example: () => {},
      },
    }),
  )
  return (
    <>
      <h3 id="records">Records</h3>
      <AgGridReact<GridRow>
        gridOptions={options}
        columnDefs={columnDefsOf(COLUMNS)}
        pinnedBottomRowData={[...pinned]}
        // No last row: more follow the page.
        datasource={{ getRows: (params) => params.successCallback(PAGE, undefined) }}
      />
    </>
  )
}

/** How many changes the document saw, and how many animation frames were asked for, in `ms`. */
async function during(ms: number): Promise<{ changes: number; frames: number }> {
  let changes = 0
  const observer = new MutationObserver((records) => {
    changes += records.length
  })
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })
  let frames = 0
  const ask = window.requestAnimationFrame
  window.requestAnimationFrame = (callback) => {
    frames += 1
    return ask.call(window, callback)
  }
  try {
    await new Promise((resolve) => setTimeout(resolve, ms))
  } finally {
    window.requestAnimationFrame = ask
    observer.disconnect()
  }
  return { changes, frames }
}

/** The intervals set and not cleared since `counting`: AG Grid keeps a popup on its cell by one (ag-stack's `keepPopupPositionedRelativeTo`). */
function counting(): { live: () => number; stop: () => void } {
  const live = new Set<unknown>()
  const set = window.setInterval
  const clear = window.clearInterval
  const counted = (...args: unknown[]): unknown => {
    const id = (set as (...given: unknown[]) => unknown).apply(window, args)
    live.add(id)
    return id
  }
  window.setInterval = counted as typeof window.setInterval
  window.clearInterval = (id?: unknown) => {
    live.delete(id)
    ;(clear as (given?: unknown) => void).call(window, id)
  }
  return {
    live: () => live.size,
    stop: () => {
      window.setInterval = set
      window.clearInterval = clear
    },
  }
}

describe('a grid at rest', () => {
  // Drawn, a page with more after it asks for no frame and changes nothing
  // until something changes it: a grid that drew its rows again at every
  // frame took the thread its file's server answers in, and a test's wait
  // ran its query at each frame (watched failing without test-setup.ts's
  // viewport height: 36 frames and as many changes in the counted half
  // second with nothing pinned, 42 with the new row, PinnedRowModule
  // registered; none on main's code, without the module).
  // The first second is AG Grid settling once its rows are drawn -- its
  // scrollbars sized, the last of them some 400 ms after -- and is not
  // counted.
  test.each([
    ['nothing pinned under it', []],
    ['the new record’s row pinned under it (0180)', [NEW_ROW]],
  ] as const)('a page with more after it, %s, asks for no frame and changes nothing', async (_, pinned) => {
    render(<Grid pinned={pinned} />)
    const grid = await screen.findByRole('grid', { name: 'Records' })
    await waitFor(() => expect(within(grid).getAllByRole('row').length).toBeGreaterThan(LIST_PAGE_SIZE + pinned.length))
    await during(1000)
    expect(await during(500)).toEqual({ changes: 0, frames: 0 })
  })

  // A lookup's combobox open asks for no frame -- AG Grid keeps its popup on
  // the cell by an interval, one while it is open -- and closed, leaves the
  // grid as it found it: nothing changing, no frame asked for, and no
  // interval of AG Grid's left running, which would read the cell's box
  // five times a second for as long as the page is open.
  test('a lookup’s combobox opened and closed leaves the grid at rest, its interval gone with it', async () => {
    const intervals = counting()
    try {
      mountLookupGrid()
      const user = userEvent.setup()
      const cell = await lookupCell('1', 'customer')
      await during(1000)
      const before = intervals.live()
      cell.focus()
      await user.keyboard('{F2}')
      await waitFor(() => expect(focusedName()).toBe('Customer, Order k1:1'))
      await during(1000)
      expect({ frames: (await during(500)).frames, intervals: intervals.live() - before }).toEqual({ frames: 0, intervals: 1 })
      await user.keyboard('{Escape}')
      await waitFor(() => expect(document.activeElement).toBe(cell))
      await during(1000)
      expect({ ...(await during(500)), intervals: intervals.live() - before }).toEqual({ changes: 0, frames: 0, intervals: 0 })
    } finally {
      intervals.stop()
    }
  })
})
