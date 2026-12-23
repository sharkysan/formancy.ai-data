import { afterEach, describe, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import type { GridApi } from 'ag-grid-community'
import { AgGridReact } from 'ag-grid-react'
import { createRef, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import type { ArrangedColumn } from './columns.js'
import type { GridRow } from './grid-datasource.js'
import { columnDefsOf, gridOptionsFor, select } from './grid-options.js'
import { RESTS_MS, RowVoice } from './row-voice.js'
import type { RowVoiceHandle } from './row-voice.js'

/*
 * What a grid's row says as the keyboard reaches one of its cells (0201):
 * the region beside the grid, and when the grid speaks through it, without
 * a server. Which words a box, a Delete and an edited cell have is
 * choose-column.test.tsx's and cell-editors.test.tsx's, and Drill down's
 * drill.test.tsx's.
 *
 * Read from the region's own element, by its class: it has no role and no
 * name, so the accessibility tree cannot give it. A cell is found by its
 * text.
 */

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const region = (): HTMLElement => document.querySelector<HTMLElement>('.row-voice') as HTMLElement
const rowSays = (): string => region().textContent ?? ''

describe('the region', () => {
  // An arrow held down passes a cell every few milliseconds: only the one
  // it stops on is said (watched failing with each said as it came: the
  // first row's words were in the region before the second's).
  test('says the last words once the keyboard rests', () => {
    vi.useFakeTimers()
    const voice = createRef<RowVoiceHandle>()
    render(<RowVoice ref={voice} />)
    act(() => {
      voice.current?.say('first')
      vi.advanceTimersByTime(RESTS_MS - 1)
      voice.current?.say('second')
      vi.advanceTimersByTime(RESTS_MS - 1)
    })
    expect(rowSays()).toBe('')
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(rowSays()).toBe('second')
  })

  // The next row down has the same words, and a region whose text does not
  // change is not heard: each time is a new element (watched failing with
  // the element kept: "expected <span> not to be <span>"). And a cell with
  // nothing to say leaves no words of the cell before it to be read.
  test('says the same words again as new ones, and nothing where there are none', () => {
    vi.useFakeTimers()
    const voice = createRef<RowVoiceHandle>()
    render(<RowVoice ref={voice} />)
    const say = (words: string): void => {
      act(() => {
        voice.current?.say(words)
        vi.advanceTimersByTime(RESTS_MS)
      })
    }
    say('Space opens this record.')
    const first = region().firstElementChild
    say('Space opens this record.')
    expect(rowSays()).toBe('Space opens this record.')
    expect(region().firstElementChild).not.toBe(first)
    say('')
    expect(region().childNodes).toHaveLength(0)
    // Nor is the region itself anything to a reader then (watched failing as a `<p>`: an empty paragraph beside every grid).
    expect(screen.queryByRole('paragraph')).toBeNull()
  })
})

const column = (key: string, label: string): ArrangedColumn => ({ key, label, sortable: false, source: null, shown: true })
const row = (record: string | null, name: string): GridRow => ({ id: record ?? name, record, version: '1', answers: { name }, labels: {} })
const ROWS = [row('k1:1', 'Ada'), row('k1:2', 'Grace'), row(null, 'Nameless')]

/** A grid of three rows, the last with no token, and a row pinned under them; its API given to `ready`. */
function Grid({ ready }: { ready: (api: GridApi<GridRow>) => void }): ReactElement {
  const voice = useRef<RowVoiceHandle>(null)
  const [options] = useState(() =>
    gridOptionsFor({
      labelledBy: 'records',
      firstColumn: () => 'name',
      on: {
        openToken: () => null,
        ready,
        resized: () => {},
        asked: () => {},
        drilling: () => false,
        sorted: () => {},
        widthsSet: () => {},
        example: () => {},
        rowSaid: (words) => voice.current?.say(words),
      },
    }),
  )
  return (
    <>
      <h3 id="records">Records</h3>
      <AgGridReact<GridRow>
        gridOptions={options}
        columnDefs={columnDefsOf([column('name', 'Name')])}
        pinnedBottomRowData={[row(null, 'Pinned')]}
        datasource={{ getRows: (params) => params.successCallback(ROWS, ROWS.length) }}
      />
      <RowVoice ref={voice} />
      <button type="button">After the grid</button>
    </>
  )
}

const cellOf = async (name: string): Promise<HTMLElement> => within(await screen.findByRole('grid', { name: 'Records' })).findByRole('gridcell', { name })

async function mount(): Promise<{ grid: GridApi<GridRow> }> {
  const made: { grid?: GridApi<GridRow> } = {}
  render(<Grid ready={(api) => (made.grid = api)} />)
  await cellOf('Grace')
  return { grid: made.grid as GridApi<GridRow> }
}

describe('a grid through it', () => {
  // Space opens the record and leaves the keyboard on its row: the row is
  // said again, as the open one, or nothing would tell a screen reader user
  // that the key did anything there (watched failing with rows selected and
  // nothing said: the closed row's words stayed). Opened with the keyboard
  // out of the grid -- from the record's own pane, a link -- the row it
  // last stood on says nothing, over what the person is doing.
  test('says the row again as its record opens under the keyboard, and not once the keyboard has left', async () => {
    const { grid } = await mount()
    const user = userEvent.setup()
    await user.click(await cellOf('Grace'))
    await waitFor(() => expect(rowSays()).toBe('Space opens this record. Enter opens it and moves to it.'))
    act(() => void select(grid, 'k1:2'))
    await waitFor(() => expect(rowSays()).toBe('This record is open.'))
    act(() => screen.getByRole('button', { name: 'After the grid' }).focus())
    act(() => void select(grid, 'k1:1'))
    await new Promise((resolve) => setTimeout(resolve, RESTS_MS * 2))
    expect(rowSays()).toBe('This record is open.')
  })

  // A row with no token cannot be opened, and a row pinned under the page
  // is said by the grid's line (0180): what the row before them said is
  // taken away, not left to be read as theirs (watched failing with the
  // region left as it was, and with the words said of every row).
  test('says nothing of a row that cannot be opened, nor of one pinned under the page', async () => {
    await mount()
    const user = userEvent.setup()
    await user.click(await cellOf('Grace'))
    await waitFor(() => expect(rowSays()).not.toBe(''))
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement?.textContent).toContain('Nameless')
    await waitFor(() => expect(rowSays()).toBe(''))
    await user.keyboard('{ArrowUp}')
    await waitFor(() => expect(rowSays()).not.toBe(''))
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(document.activeElement?.textContent).toContain('Pinned')
    await waitFor(() => expect(rowSays()).toBe(''))
  })
})
