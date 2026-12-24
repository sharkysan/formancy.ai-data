import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import type { ReactElement } from 'react'
import type { PublishedForm, RecordListQuery } from '@formancy/data-client'
import { DensityChoice } from './density-choice.js'
import { DensityContext, densityShown, DENSITIES, GRID_HEIGHTS, readDensity, useDensity } from './density.js'
import type { ListClient } from './grid-datasource.js'
import { PREFERENCES } from './prefs.js'
import { RecordGrid } from './record-grid.js'

/*
 * How close together the page draws its records (0209), without a server:
 * what is kept and what is drawn while nothing is, and a grid that takes
 * another density's heights where it stands.
 *
 * Three reads the accessibility tree cannot answer, made where they are: a
 * row's height and the well's, from their style attributes, which AG Grid
 * and the page write -- jsdom lays nothing out -- and what the browser
 * keeps, from `localStorage`. What the densities look like, and that
 * nothing pressed is too small to hit in them, is the browser gate's
 * (scripts/browser/density.mjs).
 */

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** A browser whose main pointer is a finger, or not. */
function pointer(coarse: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(pointer: coarse)' && coarse,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

describe('the density drawn', () => {
  // A finger needs the room a mouse does not: a phone opened on 32 pixel
  // rows would be harder to hit than the page was before, and a desk opened
  // on 40 would be larger than it was.
  test('is comfortable under a finger and compact under a mouse, until the viewer chooses', () => {
    expect(densityShown(null, true)).toBe('comfortable')
    expect(densityShown(null, false)).toBe('compact')
    for (const density of DENSITIES) expect([densityShown(density, true), densityShown(density, false)]).toEqual([density, density])
  })

  // A value the page did not write is not trusted to name a density: taken
  // as written, a grid would be given a height that is none.
  test('ignores a kept value it does not know', () => {
    expect(readDensity(localStorage)).toBeNull()
    localStorage.setItem(PREFERENCES.density, 'dense')
    expect(readDensity(localStorage)).toBe('dense')
    localStorage.setItem(PREFERENCES.density, 'tiny')
    expect(readDensity(localStorage)).toBeNull()
  })

  // A row holds a 24 pixel target and its rule: a density added below that
  // would cut a row's box or its Delete, or make them smaller than WCAG
  // 2.5.8 asks. And they are in the order their names say.
  test('leaves a 24 pixel target room in every row, and shrinks from one to the next', () => {
    const rows = DENSITIES.map((density) => GRID_HEIGHTS[density].row)
    expect(Math.min(...rows)).toBeGreaterThanOrEqual(24 + 2)
    expect([...rows].sort((a, b) => b - a)).toEqual(rows)
    expect(new Set(rows).size).toBe(rows.length)
    for (const density of DENSITIES) expect(GRID_HEIGHTS[density].header).toBeGreaterThanOrEqual(GRID_HEIGHTS[density].row)
  })
})

const COLUMNS = [
  { key: 'id', label: 'Id', sortable: true, source: null },
  { key: 'notes', label: 'Notes', sortable: true, source: null },
]
const CHOICES = COLUMNS.map(({ key }) => ({ field: key, shown: true }))
const NONE: never[] = []
/** What the grid reads of a published form: an empty one, no list settings, read alone. */
const FORM = { form: { model: { fields: [] } }, list: null, operations: ['read'] } as unknown as PublishedForm

/** A list of three records, and how often it was asked for. */
function listing(): { client: ListClient; asked: () => number } {
  let asked = 0
  const rows = [1, 2, 3].map((id) => ({ record: `k1:${String(id)}`, version: '1', answers: { id, notes: 'rush' } }))
  const list = (_formId: string, _query: RecordListQuery): Promise<unknown> => {
    asked += 1
    return Promise.resolve({ ok: true, value: { rows, hasMore: false, next: null } })
  }
  return { client: { list } as unknown as ListClient, asked: () => asked }
}

/** A grid under the page's density, and the choice of it. */
function Page({ client }: { client: ListClient }): ReactElement {
  const { density, choose } = useDensity()
  return (
    <DensityContext.Provider value={density}>
      <DensityChoice density={density} onDensity={choose} />
      <h3 id="records">Records</h3>
      <RecordGrid
        client={client}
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
        onOpen={() => {}}
        onSort={() => {}}
        onWidths={() => {}}
      />
    </DensityContext.Provider>
  )
}

const choice = (): HTMLSelectElement => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Density' })

/** The heights the grid is drawn at now: each row of records', and its well's least. */
async function heights(): Promise<{ rows: string[]; least: string }> {
  const grid = await screen.findByRole('grid', { name: 'Records' })
  const cell = await within(grid).findAllByRole('gridcell', { name: 'rush' })
  const rows = cell.map((each) => each.closest<HTMLElement>('[role="row"]')?.style.height ?? 'none')
  return { rows, least: grid.closest<HTMLElement>('.grid-bench')?.style.minHeight ?? 'none' }
}

/** What `heights` reads at a density: three rows, and a well no shorter than its header, one row, its scrollbar and its frame. */
const at = ({ row, header }: { row: number; header: number }): { rows: string[]; least: string } => ({
  rows: [1, 2, 3].map(() => `${String(row)}px`),
  least: `${String(header + row + 18)}px`,
})

describe('a grid', () => {
  // Chosen while a page is shown, a density redraws the rows there: asked of
  // the server again, the page would lose the row the keyboard is on and
  // the place it was scrolled to for a change of spacing. The well follows,
  // or its last row is cut off or a band of it is empty.
  test('takes the density chosen where it stands, asking the server for nothing', async () => {
    pointer(false)
    const { client, asked } = listing()
    render(<Page client={client} />)
    await waitFor(async () => expect(await heights()).toEqual(at(GRID_HEIGHTS.compact)))
    const before = asked()
    const user = userEvent.setup()
    for (const density of ['dense', 'comfortable', 'compact'] as const) {
      await user.selectOptions(choice(), density)
      await waitFor(async () => expect(await heights()).toEqual(at(GRID_HEIGHTS[density])))
      expect(localStorage.getItem(PREFERENCES.density)).toBe(density)
    }
    expect(asked()).toBe(before)
  })

  // What the viewer chose is there the next time, whatever the pointer; and
  // nothing is kept until they choose, so a laptop that becomes a tablet
  // still follows its pointer.
  test('opens at the density the viewer chose last, and keeps nothing before', async () => {
    pointer(true)
    const first = render(<Page client={listing().client} />)
    await waitFor(async () => expect(await heights()).toEqual(at(GRID_HEIGHTS.comfortable)))
    expect(localStorage.getItem(PREFERENCES.density)).toBeNull()
    await userEvent.setup().selectOptions(choice(), 'Dense')
    first.unmount()
    render(<Page client={listing().client} />)
    expect(choice().value).toBe('dense')
    await waitFor(async () => expect(await heights()).toEqual(at(GRID_HEIGHTS.dense)))
  })
})
