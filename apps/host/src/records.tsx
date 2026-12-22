import { useMemo, useState } from 'react'
import type { ReactElement, ReactNode, RefObject } from 'react'
import type { DataClient, PublishedForm } from '@formancy/data-client'
import { ColumnsPanel } from './columns-panel.js'
import { DownloadCsv } from './download.js'
import { lineFields, panelFields, panelShown, viewName, withRecords } from './filter-terms.js'
import { HeaderFilterContext } from './header-filter.js'
import { LinesButton } from './lines-button.js'
import { LinesRegion } from './lines-region.js'
import { useKnownRecords } from './known-records.js'
import type { HeaderFilters } from './header-filter.js'
import { listed } from './grid-datasource.js'
import type { GridColumn } from './grid-datasource.js'
import { GridFilter } from './grid-filter.js'
import { RecordGrid } from './record-grid.js'
import type { OpenHow, RecordGridHandle, RowAt, RowDelete } from './record-grid.js'
import type { GridSection } from './prefs.js'
import { RecordTree } from './record-tree.js'
import { Segmented } from './segmented.js'
import { SelectionBar } from './selection-bar.js'
import type { Selection } from './selection-bar.js'
import type { GridEdit } from './grid-edit-api.js'
import { useGridState } from './use-grid-state.js'
import { useLines } from './use-lines.js'
import { useOwnViews } from './use-own-views.js'
import { ViewPicker } from './view-picker.js'

/**
 * The Records panel (UX-SPEC §5.8): its heading, New record when the person
 * may create and Download CSV where the definition says the records can be
 * listed (0080), the search, the filter, and the grid with its pager. A
 * search is submitted with the Search button or Enter, never per keystroke,
 * and the hint names the fields it looks in -- the server's
 * `list.searchable`, by their labels. No search form when nothing is
 * searchable, and no filter when nothing is filterable (0104). The
 * views before the filter, a row of buttons where the server offers views
 * or the person keeps some (0105, 0196): the filter and the sort start as
 * the default view's, or empty, and a view pressed sets both. Columns
 * between them (0106), where the person orders
 * and hides the grid's columns. The columns, and the list as a view or a
 * sort, are kept in this browser for the form and start the panel the next
 * time it is opened (use-grid-state.ts). A file is of what the grid lists:
 * the search submitted, never what the box holds, the filter applied, and
 * the sort, with every column whatever the grid hides. None of it is
 * written into the address, as no filter is (0104). Where the form serves
 * this person an action over a selection, or a deletion or a change of the
 * records chosen, the grid has a column of boxes and what may be done with
 * the records chosen is a bar above its well (0166, 0174, 0176). The open
 * record's cells are edited in its row of the grid (0179), and a new
 * record's in a row pinned under the page (0180). Import CSV after Download
 * CSV, where the form serves this person a create from a file's lines,
 * opens the region that creates records from a CSV file, in place under
 * the head (0185); the grid's alone, never the tree's.
 */
/** The Records panel's grid, kept apart from every child section's (0106). */
const RECORDS: GridSection = { kind: 'records' }

export function Records({
  client,
  formId,
  definition,
  noun,
  columns,
  hidden,
  openToken,
  canCreate,
  gridRef: grid,
  headingRef,
  newRef,
  searchRef,
  search,
  refit,
  onSearch,
  onNew,
  onOpen,
  remove,
  after,
  selection,
  drilling,
  tree,
  onTreeOpen,
  edit,
  onNewRow,
}: {
  client: DataClient
  formId: string
  definition: PublishedForm
  /** The form's title: what a run of a file's lines calls its records (0185). */
  noun: string
  columns: readonly GridColumn[]
  hidden: boolean
  openToken: string | null
  canCreate: boolean
  gridRef: RefObject<RecordGridHandle | null>
  headingRef: RefObject<HTMLHeadingElement | null>
  newRef: RefObject<HTMLButtonElement | null>
  searchRef: RefObject<HTMLInputElement | null>
  search: string
  /** How many times the separator has been let go: the grid's columns fit again each time. */
  refit: number
  onSearch: (search: string) => void
  onNew: () => void
  onOpen: (token: string, how: OpenHow, at: RowAt) => void
  /** Where the form offers delete: each row's Delete (0053). */
  remove: RowDelete | undefined
  /** A row's delete confirmation, in place under the grid. */
  after: ReactNode
  /** The records grid's choice, and the actions over it (selection-bar.tsx, 0166): drawn where the form offers one. */
  selection: Selection
  /** Shown in Drill down: the grid's rows say so (0090). */
  drilling: boolean
  /** The lookup field through which the form is its own child, which offers its records as a tree (0110); null for none. */
  tree: string | null
  /** A record opened from the tree; `back` gives the keyboard back to its item. */
  onTreeOpen: (token: string, how: OpenHow, back: () => void) => void
  /** The open record's edit in its row (0179). */
  edit?: GridEdit
  /** Space, Enter or a press on the new record's row pinned under the page (0180). */
  onNewRow?: (how: OpenHow) => void
}): ReactElement {
  const [typed, setTyped] = useState(search)
  const [shape, setShape] = useState<'grid' | 'tree'>('grid')
  /** The records shown as a tree (0110), where Import CSV starts no run (0185). */
  const treeShown = tree !== null && shape === 'tree'
  /** Bumped each time a run of a file's lines creates: the tree, drawn anew, reads its roots again. */
  const [treeRead, setTreeRead] = useState(0)
  /**
   * A run of a CSV file's lines (0185): the grid, or the tree a run begun
   * in the grid went on under, read again once records were created.
   * Closed while the tree is shown, the keyboard goes to the panel's
   * heading, since no Import CSV is drawn there to go back to.
   */
  const lines = useLines({
    client,
    formId,
    definition,
    noun,
    onCreated: () => {
      grid.current?.reload()
      setTreeRead((read) => read + 1)
    },
    away: () => (treeShown ? headingRef.current : null),
  })
  const views = definition.list?.views ?? []
  const mine = useOwnViews(client, formId, definition)
  /** The filter as applied, the sort and the columns: the grid's, and the file's but for the columns, for this form, which mounts the panel again (form-view.tsx). */
  const state = useGridState({ formId, section: RECORDS, columns, list: definition.list })
  const { filter, sort } = state
  const labels = new Map(columns.map((column) => [column.key, column.label]))
  const searchable = (definition.list?.searchable ?? []).map((key) => labels.get(key) ?? key)
  /** The records each lookup field has heard of (0135), with which the line, the chips and the boxes say a lookup's condition. */
  const records = useKnownRecords(client, formId, definition, filter)
  const offers = useMemo(() => panelFields(definition), [definition])
  const filterable = useMemo(() => withRecords(offers, records.known), [offers, records.known])
  /** Whether the grid's first page under the filter came back with no rows. */
  const [unmatched, setUnmatched] = useState(false)
  /** What each column header's box reads and changes (0132): the line's fields, the filter, the grid's line for a refusal, and a lookup's search (0135). */
  const boxFields = useMemo(() => lineFields(filterable, definition.moves), [filterable, definition.moves])
  const headerFilters = useMemo<HeaderFilters>(
    () => ({
      fields: boxFields,
      filter,
      onFilter: state.setFilter,
      refused: (message) => grid.current?.say([message]),
      hint: 'records-filter-line-hint',
      records: records.records,
      heard: records.heard,
    }),
    [boxFields, filter, state.setFilter, grid, records.records, records.heard],
  )

  const searchBlock =
    searchable.length === 0 ? null : (
      <div className="search-block">
        <form
          role="search"
          aria-label="Search records"
          className="search"
          onSubmit={(event) => {
            event.preventDefault()
            onSearch(typed.trim())
          }}
        >
          <label htmlFor="search">Search</label>
          <input
            id="search"
            type="text"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            aria-describedby="search-hint"
            ref={searchRef}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <button type="submit" className="button">
            Search
          </button>
        </form>
        <p className="hint search-hint" id="search-hint">
          Looks in {listed(searchable)} when you press Search.
        </p>
      </div>
    )

  return (
    <section className="panel master" id="master" aria-labelledby="records-heading" hidden={hidden}>
      <div className="section-head">
        <h3 id="records-heading" className="section-heading" tabIndex={-1} ref={headingRef}>
          Records
        </h3>
        {canCreate ? (
          <button type="button" className="primary" ref={newRef} onClick={onNew}>
            New record
          </button>
        ) : null}
        {definition.list === null ? null : (
          <DownloadCsv client={client} formId={formId} idBase="records-export" query={() => ({ search, sort, parent: null, filter })} />
        )}
        {/* Never the tree's, but a run begun in the grid keeps its button and its live region while it is open. */}
        {treeShown && lines.run.state === 'closed' ? null : <LinesButton lines={lines} idBase="records-lines" />}
      </div>
      <LinesRegion lines={lines} idBase="records-lines" />
      {tree === null ? null : (
        <Segmented
          legend="Show the records as"
          name="records-shape"
          className="records-shape"
          options={[
            { value: 'grid', label: 'Grid' },
            { value: 'tree', label: 'Tree' },
          ]}
          value={shape}
          onChange={setShape}
        />
      )}
      {tree !== null && shape === 'tree' ? (
        <RecordTree
          key={treeRead}
          client={client}
          formId={formId}
          definition={definition}
          field={tree}
          labelledBy="records-heading"
          openToken={openToken}
          onOpen={onTreeOpen}
        />
      ) : (
        <HeaderFilterContext.Provider value={headerFilters}>
          <RecordGrid
            ref={grid}
            client={client}
            formId={formId}
            definition={definition}
            columns={columns}
            choices={state.choices}
            widths={state.widths}
            labelledBy="records-heading"
            parent={null}
            search={search}
            filter={filter}
            sort={sort}
            openToken={openToken}
            canCreate={canCreate}
            toolbarStart={
              <>
                {searchBlock}
                <ViewPicker
                  idBase="records"
                  views={views}
                  own={mine.own}
                  filter={filter}
                  sort={sort}
                  onPick={state.pick}
                  onSave={(name) => mine.save({ name, filter, sort })}
                  named={viewName(filter, filterable)}
                  onRemove={mine.remove}
                />
                <ColumnsPanel
                  idBase="records-columns"
                  columns={columns}
                  choices={state.choices}
                  onChoices={state.setChoices}
                  onReset={state.resetChoices}
                  measure={(field) => grid.current?.widthOf(field) ?? null}
                  onWidths={(changes) => grid.current?.setWidths(changes)}
                />
                {!panelShown(filterable, filter) ? null : (
                  <GridFilter
                    idBase="records-filter"
                    fields={filterable}
                    moves={definition.moves}
                    filter={filter}
                    onFilter={state.setFilter}
                    // Nothing matched a search: the search is the way out, which the grid's line offers.
                    empty={unmatched && search.trim() === ''}
                    slash
                    onLeave={() => grid.current?.focusFirst()}
                  />
                )}
              </>
            }
            refit={refit}
            bench="master-bench"
            {...(remove === undefined ? {} : { remove })}
            after={after}
            {...(selection.offered ? { choose: selection.rows, aboveWell: <SelectionBar selection={selection} idBase="records-choice" /> } : {})}
            drilling={drilling}
            {...(edit === undefined ? {} : { edit })}
            {...(onNewRow === undefined ? {} : { onNewRow })}
            onOpen={onOpen}
            onSort={state.setSort}
            onWidths={state.setWidths}
            onFiltered={setUnmatched}
            onClearSearch={() => {
              setTyped('')
              onSearch('')
              searchRef.current?.focus()
            }}
          />
        </HeaderFilterContext.Provider>
      )}
    </section>
  )
}
