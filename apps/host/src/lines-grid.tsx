import { useContext, useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import { AgGridReact } from 'ag-grid-react'
import type { ColDef, GridOptions, IDatasource } from 'ag-grid-community'
import { LIST_PAGE_SIZE } from '@formancy/data-client'
import type { CsvCell } from '@formancy/data-client'
import { DensityContext, GRID_HEIGHTS } from './density.js'
import { GRID_MODULES } from './grid-options.js'
import { wellHeight } from './grid-sizing.js'
import { roomGrid } from './grid-theme.js'
import type { LinesChecks } from './lines-flow.js'
import { ALL_LINES, LINE_COLUMN, REFUSED_LINES, refusedSaid, WILL_BE_COLUMN, willBe } from './lines-said.js'
import { grouped, t } from './say.js'
import { Segmented } from './segmented.js'

/*
 * The lines of a CSV file as they will be sent (0185), in the preview: a
 * read-only AG Grid Community grid in the room's theme (grid-theme.ts), a
 * Line column first -- each line numbered as a spreadsheet numbers its row,
 * the header's 1 -- the file's own columns under the names the mapping step
 * gives them, each cell as the file holds it, and a Will be column last,
 * "created" or "refused: " and why. Nothing in it edits, opens or sorts: it
 * answers no key but AG Grid's moves, and Tab leaves it in one stop, as
 * every grid of the page does (grid-keys.ts).
 *
 * A page of `LIST_PAGE_SIZE` lines at a time, from the page's memory --
 * the infinite row model the records grids use, its source the run's lines
 * rather than the server -- so a file of thousands of lines draws fifty
 * rows, every one of them in the document for a screen reader. Previous
 * lines and Next lines turn the page, `aria-disabled` at either end, never
 * `disabled`, which would drop the keyboard (0029); where some line is
 * refused, the page's segmented control shows All lines or Refused lines.
 */

/** One line as the grid draws it. */
interface LineRow {
  id: string
  line: number
  /** The cells as the file holds them; null for a line the reader refused, whose cells nobody knows. */
  cells: readonly CsvCell[] | null
  /** Whether the reader or the check refused it. */
  refused: boolean
  willBe: string
}

type Shown = 'all' | 'refused'

/** A cell that shows nothing while its block is asked for: AG Grid's skeleton would say so in words of its own. */
function Nothing(): null {
  return null
}

/** The grid's options for its life: no AG Grid words, nothing selected, edited or moved, and Tab out in one stop. */
const OPTIONS: GridOptions<LineRow> = {
  theme: roomGrid,
  defaultColDef: { sortable: false, suppressMovable: true, resizable: true, editable: false, width: 160, minWidth: 72 },
  rowModelType: 'infinite',
  cacheBlockSize: LIST_PAGE_SIZE,
  maxBlocksInCache: 1,
  getRowId: (params) => params.data.id,
  suppressOverlays: ['loading', 'noRows', 'noMatchingRows'],
  loadingCellRenderer: Nothing,
  suppressRowVirtualisation: true,
  suppressColumnVirtualisation: true,
  ensureDomOrder: true,
  animateRows: false,
  suppressAutoSize: true,
  scrollbarWidth: 16,
  tabToNextCell: () => false,
  tabToNextHeader: () => false,
}

/** Every line of `run`'s file, with what it will be. */
function rowsOf(run: LinesChecks, headings: ReadonlyMap<string, string>): LineRow[] {
  const will = willBe(run, headings)
  const refused = new Set(refusedSaid(run, headings).map(({ line }) => line))
  return run.file.lines.map((read): LineRow => ({
    id: String(read.line),
    line: read.line,
    cells: read.ok ? read.cells : null,
    refused: refused.has(read.line),
    willBe: will.get(read.line) ?? '',
  }))
}

/** A source of one page of `rows`, from memory: the page's whole length is the grid's, so it asks for no more. */
function sourceOf(rows: readonly LineRow[]): IDatasource {
  return {
    getRows: (params) => {
      params.successCallback(rows.slice(params.startRow, params.endRow), rows.length)
    },
  }
}

export function LinesGrid({
  run,
  headings,
  names,
  idBase,
}: {
  run: LinesChecks
  headings: ReadonlyMap<string, string>
  /** Each column of the file by the name the mapping step gives it: its header, told apart where empty or repeated. */
  names: readonly string[]
  idBase: string
}): ReactElement {
  const [shown, setShown] = useState<Shown>('all')
  const [page, setPage] = useState(0)
  const all = useMemo(() => rowsOf(run, headings), [run, headings])
  const rows = useMemo(() => (shown === 'all' ? all : all.filter((row) => row.refused)), [all, shown])
  const refused = all.some((row) => row.refused)
  const pages = Math.max(1, Math.ceil(rows.length / LIST_PAGE_SIZE))
  const at = Math.min(page, pages - 1)
  const slice = useMemo(() => rows.slice(at * LIST_PAGE_SIZE, (at + 1) * LIST_PAGE_SIZE), [rows, at])
  const source = useMemo(() => sourceOf(slice), [slice])
  const columnDefs = useMemo<Array<ColDef<LineRow>>>(
    () => [
      { colId: 'line', headerName: t(LINE_COLUMN), width: 88, valueGetter: (params) => (params.data === undefined ? '' : String(params.data.line)) },
      ...names.map((name, index): ColDef<LineRow> => ({
        colId: `column-${String(index)}`,
        headerName: name,
        valueGetter: (params) => params.data?.cells?.[index] ?? '',
      })),
      { colId: 'will-be', headerName: t(WILL_BE_COLUMN), width: 360, valueGetter: (params) => params.data?.willBe ?? '' },
    ],
    [names],
  )
  const heights = GRID_HEIGHTS[useContext(DensityContext)]
  const label = t('Lines of {file}', { file: run.file.name })
  const first = at * LIST_PAGE_SIZE + 1
  const last = at * LIST_PAGE_SIZE + slice.length

  return (
    <div className="lines-grid">
      {refused ? (
        <Segmented
          legend={t('Show')}
          name={`${idBase}-shown`}
          className="lines-shown"
          options={[
            { value: 'all', label: t(ALL_LINES) },
            { value: 'refused', label: t(REFUSED_LINES) },
          ]}
          value={shown}
          onChange={(value) => {
            setShown(value)
            setPage(0)
          }}
        />
      ) : null}
      <div
        className="grid-bench lines-bench"
        style={{ position: 'relative', height: wellHeight(heights.row, heights.header, slice.length, Number.POSITIVE_INFINITY) }}
      >
        <AgGridReact<LineRow>
          modules={[...GRID_MODULES]}
          gridOptions={OPTIONS}
          columnDefs={columnDefs}
          datasource={source}
          rowHeight={heights.row}
          headerHeight={heights.header}
          onGridReady={(event) => event.api.setGridAriaProperty('label', label)}
        />
      </div>
      {pages === 1 ? null : (
        <div className="pager lines-pager">
          <p role="status" className="status" aria-label={t('Lines shown')}>
            {t('Showing {first}–{last} of {count} lines.', { first: grouped(first), last: grouped(last), count: grouped(rows.length) })}
          </p>
          <div className="actions">
            <button type="button" className="button" aria-disabled={at === 0 ? 'true' : 'false'} onClick={() => setPage(Math.max(0, at - 1))}>
              {t('Previous lines')}
            </button>
            <button type="button" className="button" aria-disabled={at === pages - 1 ? 'true' : 'false'} onClick={() => setPage(Math.min(pages - 1, at + 1))}>
              {t('Next lines')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
