import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import type { PublishedForm } from '@formancy/data-client'
import type { ListClient } from './grid-datasource.js'
import type { OpenHow } from './grid-keys.js'
import { RecordGrid } from './record-grid.js'

/*
 * What Space and a press do on a grid's row, over rows from memory: Space
 * leaves the list where it is, and in Separate views, where the record is
 * drawn in the records' place, a press says it wants the record shown
 * (0216). That the browser then scrolls nothing, and that a finger's press
 * is one, is the browser gate's (scripts/browser/touch.mjs).
 */

afterEach(cleanup)

const COLUMNS = [
  { key: 'id', label: 'Id', sortable: true, source: null },
  { key: 'notes', label: 'Notes', sortable: true, source: null },
]
const CHOICES = COLUMNS.map(({ key }) => ({ field: key, shown: true }))
const NONE: never[] = []
/** What the grid reads of a published form: an empty one, no list settings, read alone. */
const FORM = { form: { model: { fields: [] } }, list: null, operations: ['read'] } as unknown as PublishedForm

const ROWS = [1, 2, 3].map((id) => ({ record: `k1:${String(id)}`, version: '1', answers: { id, notes: `note ${String(id)}` } }))
const CLIENT = { list: () => Promise.resolve({ ok: true, value: { rows: ROWS, hasMore: false, next: null } }) } as unknown as ListClient

/** Each row the grid asked the page to open, and how. */
type Opened = Array<{ token: string; how: OpenHow }>

function Page({ opened }: { opened: Opened }): ReactElement {
  return (
    <main>
      <h3 id="records">Records</h3>
      <RecordGrid
        client={CLIENT}
        formId="orders"
        definition={FORM}
        columns={COLUMNS}
        choices={CHOICES}
        widths={NONE}
        labelledBy="records"
        parent={null}
        search=""
        filter={NONE}
        sort={NONE}
        openToken={null}
        canCreate={false}
        bench="master-bench"
        onOpen={(token, how) => opened.push({ token, how })}
        onSort={() => {}}
        onWidths={() => {}}
      />
    </main>
  )
}

describe('Space on a row', () => {
  // The browser scrolls a region by Space unless the key is prevented while
  // it is pressed. AG Grid tells the page of a key a moment after it, which
  // is too late: on the live demo the list ran on by a page, and the row
  // just opened left the screen (seen 2026-12-25, 369 pixels).
  test('opens the record and leaves the list where it is', async () => {
    const opened: Opened = []
    render(<Page opened={opened} />)
    const cell = await screen.findByRole('gridcell', { name: 'note 2' })
    cell.focus()
    // fireEvent answers false where the key was prevented as it was pressed.
    expect(fireEvent.keyDown(cell, { key: ' ', code: 'Space' })).toBe(false)
    await expect.poll(() => opened).toEqual([{ token: 'k1:2', how: 'space' }])
    // Every other key is AG Grid's or the browser's, as it was.
    expect(fireEvent.keyDown(cell, { key: 'a' })).toBe(true)
  })
})
