import { useMemo, useState } from 'react'
import type { RefObject } from 'react'
import type { DataClient, PublishedForm } from '@formancy/data-client'
import { lineFields, panelFields, viewName, withRecords } from './filter-terms.js'
import type { PanelField } from './filter-terms.js'
import type { GridColumn } from './grid-datasource.js'
import type { HeaderFilters } from './header-filter.js'
import { useKnownRecords } from './known-records.js'
import type { GridSection } from './prefs.js'
import type { RecordGridHandle } from './record-grid.js'
import { useGridState } from './use-grid-state.js'
import type { SectionGrid } from './use-grid-state.js'
import { useLines } from './use-lines.js'
import type { Lines } from './use-lines.js'
import { useOwnViews } from './use-own-views.js'
import type { OwnViewsHeld } from './use-own-views.js'
import { useTypedSearch } from './use-typed-search.js'
import type { TypedSearch } from './use-typed-search.js'

/** The Records panel's grid, kept apart from every child section's (0106). */
const RECORDS: GridSection = { kind: 'records' }

/** What the Records grid lists and how it is asked for, whatever frame draws it. */
export interface RecordsList {
  /** The search as typed, and as applied (0199). */
  box: TypedSearch
  search: string
  /** The labels of the fields a search looks in: none, no search. */
  searchable: string[]
  /** The filter, the sort and the columns, kept for the form (0106). */
  state: SectionGrid
  /** The person's own views, and saving and removing them (0126). */
  mine: OwnViewsHeld
  /** What a view of the filter as it is now would be called. */
  named: string
  /** The fields the list is filtered by, a lookup's with the records it has heard of (0135). */
  filterable: readonly PanelField[]
  /** What each column header's funnel reads and changes (0205). */
  headers: HeaderFilters
  /** Whether the grid's first page under the filter came back with no rows. */
  unmatched: boolean
  setUnmatched: (empty: boolean) => void
  /** Records from a CSV file (0185). */
  lines: Lines
  /** The records as a grid, or as a tree where the form is its own child (0110). */
  shape: 'grid' | 'tree'
  setShape: (shape: 'grid' | 'tree') => void
  treeShown: boolean
  /** Bumped each time a run of a file's lines creates: the tree, drawn anew, reads its roots again. */
  treeRead: number
}

/**
 * The Records grid's list, apart from the frame that draws it (0210): what is
 * searched for, filtered by, sorted and shown, the views, and a run of a CSV
 * file's lines. A frame puts the controls where it wants them, and each is
 * the same control over the same list, so that changing the frame changes
 * nothing that is listed or typed.
 */
export function useRecords({
  client,
  formId,
  definition,
  noun,
  columns,
  tree,
  grid,
  headingRef,
  search,
  onSearch,
}: {
  client: DataClient
  formId: string
  definition: PublishedForm
  /** The form's title: what a run of a file's lines calls its records (0185). */
  noun: string
  columns: readonly GridColumn[]
  /** The lookup field through which the form is its own child, which offers its records as a tree (0110); null for none. */
  tree: string | null
  grid: RefObject<RecordGridHandle | null>
  headingRef: RefObject<HTMLHeadingElement | null>
  search: string
  onSearch: (search: string) => void
}): RecordsList {
  const box = useTypedSearch(search, onSearch)
  const [shape, setShape] = useState<'grid' | 'tree'>('grid')
  /** The records shown as a tree (0110), where Import CSV starts no run (0185). */
  const treeShown = tree !== null && shape === 'tree'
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
  const mine = useOwnViews(client, formId, definition)
  /** The filter as applied, the sort and the columns: the grid's, and the file's but for the columns, for this form, which mounts the panel again (form-view.tsx). */
  const state = useGridState({ formId, section: RECORDS, columns, list: definition.list })
  const { filter } = state
  const labels = new Map(columns.map((column) => [column.key, column.label]))
  const searchable = (definition.list?.searchable ?? []).map((key) => labels.get(key) ?? key)
  /** The records each lookup field has heard of (0135), with which the line, the chips and the panels say a lookup's condition. */
  const records = useKnownRecords(client, formId, definition, filter)
  const offers = useMemo(() => panelFields(definition), [definition])
  const filterable = useMemo(() => withRecords(offers, records.known), [offers, records.known])
  const [unmatched, setUnmatched] = useState(false)
  /** The line's fields and their words, the filter, the grid's line for a refusal of `=`, and a lookup's search (0135, 0205). */
  const fields = useMemo(() => lineFields(filterable, definition.moves), [filterable, definition.moves])
  const headers = useMemo<HeaderFilters>(
    () => ({
      fields,
      offers: filterable,
      filter,
      onFilter: state.setFilter,
      refused: (message) => grid.current?.say([message]),
      hint: 'records-filter-hint',
      records: records.records,
      heard: records.heard,
    }),
    [fields, filterable, filter, state.setFilter, grid, records.records, records.heard],
  )
  return {
    box,
    search,
    searchable,
    state,
    mine,
    named: viewName(filter, filterable),
    filterable,
    headers,
    unmatched,
    setUnmatched,
    lines,
    shape,
    setShape,
    treeShown,
    treeRead,
  }
}
