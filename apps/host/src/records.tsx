import { useState } from 'react'
import type { ReactElement, ReactNode, RefObject } from 'react'
import type { DataClient, PublishedForm } from '@formancy/data-client'
import { ColumnsPanel } from './columns-panel.js'
import type { Laying } from './display.js'
import { DownloadCsv } from './download.js'
import { bothRefs, EverydayBar } from './everyday-bar.js'
import { panelShown } from './filter-terms.js'
import { HeaderFilterContext } from './header-filter.js'
import { LastSaveLine } from './last-save-line.js'
import { LinesButton } from './lines-button.js'
import { LinesRegion } from './lines-region.js'
import type { GridColumn } from './grid-datasource.js'
import { AsText, GridFilter } from './grid-filter.js'
import { RecordGrid } from './record-grid.js'
import type { OpenHow, RecordGridHandle, RowAt, RowDelete } from './record-grid.js'
import { RecordTree } from './record-tree.js'
import { RecordsSearch } from './records-search.js'
import { t } from './say.js'
import { Segmented } from './segmented.js'
import { SelectionBar } from './selection-bar.js'
import type { Selection } from './selection-bar.js'
import type { GridEdit } from './grid-edit-api.js'
import { PHONE, useMedia } from './use-media.js'
import { useRecords } from './use-records.js'
import { useViewPicker } from './view-picker.js'

/**
 * The Records panel (UX-SPEC §5.8): its heading, New record when the person
 * may create and Download CSV where the definition says the records can be
 * listed (0080), the search, the filter, and the grid with its pager. A
 * search is applied once the typing stops, or at once by Enter, never per
 * keystroke (0199, use-typed-search.ts), and the hint names the fields it
 * looks in -- the server's `list.searchable`, by their labels. No search
 * form when nothing is searchable, and no filter when nothing is filterable
 * (0104). The
 * views before the filter, a row of buttons where the server offers views
 * or the person keeps some (0105, 0196): the filter and the sort start as
 * the default view's, or empty, and a view pressed sets both. Columns
 * between them (0106), where the person orders
 * and hides the grid's columns. The columns, and the list as a view or a
 * sort, are kept in this browser for the form and start the panel the next
 * time it is opened (use-grid-state.ts). A file is of what the grid lists:
 * the search applied, never what the box holds, the filter applied, and
 * the sort, with every column whatever the grid hides. None of it is
 * written into the address, as no filter is (0104). Where the form serves
 * this person an action over a selection, or a deletion or a change of the
 * records chosen, the grid has a column of boxes and what may be done with
 * the records chosen is a bar above its well (0166, 0174, 0176). The open
 * record's cells are edited in its row of the grid (0179), and a new
 * record's in a row pinned under the page (0180). Import CSV after Download
 * CSV, where the form serves this person a create from a file's lines,
 * opens the region that creates records from a CSV file, in place under
 * the head (0185); the grid's alone, never the tree's. What was saved last
 * is said right under the list on either page, where the list is in sight
 * of who saves, with Undo until the next thing is done (0217). What is
 * listed, and every control's state, is use-records.ts's.
 */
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
  turning,
  tree,
  onTreeOpen,
  edit,
  onNewRow,
  bar,
  saidHere,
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
  /** Shown in Separate views, where a press on a row shows its record in the records' place (0216). */
  turning: boolean
  /** The lookup field through which the form is its own child, which offers its records as a tree (0110); null for none. */
  tree: string | null
  /** A record opened from the tree; `back` gives the keyboard back to its item. */
  onTreeOpen: (token: string, how: OpenHow, back: () => void) => void
  /** The open record's edit in its row (0179). */
  edit?: GridEdit
  /** Space, Enter or a press on the new record's row pinned under the page (0180). */
  onNewRow?: (how: OpenHow) => void
  /** The everyday page's frame (0210): the form's title is this panel's, in its bar, with Display. None on the classic page. */
  bar?: { titleRef: RefObject<HTMLHeadingElement | null>; laying: Laying } | undefined
  /** Whether what was saved last is said right under the list, and not at the window's foot (0217, form-view.tsx). */
  saidHere: boolean
}): ReactElement {
  const list = useRecords({ client, formId, definition, noun, columns, tree, grid, headingRef, search, onSearch })
  const { box, searchable, state, mine, filterable, lines, treeShown } = list
  const { filter, sort } = state

  const views = useViewPicker({
    idBase: 'records',
    views: definition.list?.views ?? [],
    own: mine.own,
    filter,
    sort,
    onPick: state.pick,
    onSave: (name) => mine.save({ name, filter, sort }),
    named: list.named,
    onRemove: mine.remove,
  })
  /** The line the filter is typed in, shown: the everyday page's bar holds its button. */
  const typed = useState(false)
  const everyday = bar !== undefined
  /** Where the everyday page's bar has no room for As text, which is then in Display (0238). */
  const phone = useMedia(PHONE)
  const filters = panelShown(filterable, filter)

  const searchTool =
    searchable.length === 0 ? null : <RecordsSearch box={box} searchable={searchable} searchRef={searchRef} bar={everyday} phone={everyday && phone} />
  const columnsTool = (
    <ColumnsPanel
      idBase="records-columns"
      columns={columns}
      choices={state.choices}
      onChoices={state.setChoices}
      onReset={state.resetChoices}
      measure={(field) => grid.current?.widthOf(field) ?? null}
      onWidths={(changes) => grid.current?.setWidths(changes)}
    />
  )
  const filterTool = !filters ? null : (
    <GridFilter
      idBase="records-filter"
      fields={filterable}
      moves={definition.moves}
      filter={filter}
      onFilter={state.setFilter}
      // Nothing matched a search: the search is the way out, which the grid's line offers.
      empty={list.unmatched && search.trim() === ''}
      slash
      onLeave={() => grid.current?.focusFirst()}
      {...(everyday ? { typed } : {})}
    />
  )
  const newRecord = canCreate ? (
    <button type="button" className={everyday ? 'button' : 'primary'} ref={newRef} aria-label={t('New record')} onClick={onNew}>
      {t(everyday && phone ? 'New record|on a phone' : 'New record')}
    </button>
  ) : null
  const files = (
    <>
      {definition.list === null ? null : (
        <DownloadCsv client={client} formId={formId} idBase="records-export" query={() => ({ search, sort, parent: null, filter })} />
      )}
      {/* Never the tree's, but a run begun in the grid keeps its button and its live region while it is open. */}
      {treeShown && lines.run.state === 'closed' ? null : <LinesButton lines={lines} idBase="records-lines" />}
    </>
  )
  const shape =
    tree === null ? null : (
      <Segmented
        legend={t('Show the records as')}
        name="records-shape"
        className="records-shape"
        options={[
          { value: 'grid', label: t('Grid') },
          { value: 'tree', label: t('Tree') },
        ]}
        value={list.shape}
        onChange={list.setShape}
      />
    )

  return (
    <section className="panel master" id="master" aria-labelledby="records-heading" hidden={hidden}>
      {everyday ? (
        <>
          <EverydayBar
            title={noun}
            headingRef={bothRefs(headingRef, bar.titleRef)}
            laying={bar.laying}
            display={
              <>
                {shape}
                {phone && !treeShown && filters ? (
                  <Segmented
                    legend={t('Filter as text')}
                    name="records-typed"
                    className="display-choice"
                    options={[
                      { value: 'off', label: t('Off') },
                      { value: 'on', label: t('On') },
                    ]}
                    value={typed[0] ? 'on' : 'off'}
                    onChange={(value) => typed[1](value === 'on')}
                  />
                ) : null}
                {treeShown ? null : columnsTool}
              </>
            }
            end={newRecord}
          >
            {treeShown ? null : views?.row}
            {treeShown ? null : searchTool}
            {treeShown || !filters || phone ? null : <AsText idBase="records-filter" open={typed[0]} onToggle={typed[1]} />}
          </EverydayBar>
          <span id="records-heading" className="unseen">
            {t('Records')}
          </span>
        </>
      ) : (
        <div className="section-head">
          <h3 id="records-heading" className="section-heading" tabIndex={-1} ref={headingRef}>
            {t('Records')}
          </h3>
          {newRecord}
          {files}
        </div>
      )}
      {/* One element in both frames: what is under it, the grid first, is the same when the page changes, and is never made again. */}
      <div className="list">
        <LinesRegion lines={lines} idBase="records-lines" />
        {everyday ? null : shape}
        {tree !== null && treeShown ? (
          <>
            <RecordTree
              key={list.treeRead}
              client={client}
              formId={formId}
              definition={definition}
              field={tree}
              labelledBy="records-heading"
              openToken={openToken}
              onOpen={onTreeOpen}
            />
            {saidHere ? <LastSaveLine /> : null}
          </>
        ) : (
          <HeaderFilterContext.Provider value={list.headers}>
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
                everyday ? (
                  <>
                    {filterTool}
                    {views?.own}
                  </>
                ) : (
                  <>
                    {searchTool}
                    {views === null ? null : (
                      <div className="view-picker">
                        {views.row}
                        {views.own}
                      </div>
                    )}
                    {columnsTool}
                    {filterTool}
                  </>
                )
              }
              under={saidHere ? <LastSaveLine /> : null}
              {...(everyday ? { foot: files } : {})}
              refit={refit}
              bench="master-bench"
              {...(remove === undefined ? {} : { remove })}
              after={after}
              {...(selection.offered
                ? { choose: selection.rows, aboveWell: <SelectionBar selection={selection} idBase="records-choice" foot={everyday} /> }
                : {})}
              drilling={drilling}
              turning={turning}
              {...(edit === undefined ? {} : { edit })}
              {...(onNewRow === undefined ? {} : { onNewRow })}
              onOpen={onOpen}
              onSort={state.setSort}
              onWidths={state.setWidths}
              onFiltered={list.setUnmatched}
              onClearSearch={() => {
                box.clear()
                searchRef.current?.focus()
              }}
            />
          </HeaderFilterContext.Provider>
        )}
      </div>
    </section>
  )
}
