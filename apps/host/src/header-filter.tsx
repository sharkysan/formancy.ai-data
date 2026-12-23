import { createContext } from 'react'
import type { LineField, ListFilterTerm, LookupRow } from '@formancy/data-client'
import type { PanelField } from './filter-terms.js'
import { withTerm } from './filter-terms.js'

/*
 * What a grid's headers read and change of its section's filter (0205): the
 * columns a funnel is drawn for (header-cell.tsx) and what its panel shows
 * (use-filter-panel.tsx), and `=` on a cell (cell-example.tsx, 0133). The
 * line, the chips and the panels are one filter, held by the section.
 */
export interface HeaderFilters {
  /** The fields the line may name, each with a funnel in its column's header. */
  fields: readonly LineField[]
  /** The same fields as the chips say them: the words of a condition, and the clock a time's days are on. */
  offers: readonly PanelField[]
  filter: readonly ListFilterTerm[]
  onFilter: (next: ListFilterTerm[]) => void
  /** A refusal of `=` on a cell, said where the grid speaks: a panel says its own. */
  refused: (message: string) => void
  /** The id of the hint that names the funnel's key and `=` on a cell: the grid is described by it. */
  hint?: string
  /** A lookup field's records whose labels match `search` (0135), or the server's refusal; none where the grid has no search of its lookups. */
  records?: (field: string, search: string, signal: AbortSignal) => Promise<readonly LookupRow[] | string>
  /** Records a panel picked, which the chips and the line then say by their labels. */
  heard?: (field: string, rows: readonly LookupRow[]) => void
}

/** A grid's filter, for its headers, which AG Grid draws. */
export const HeaderFilterContext = createContext<HeaderFilters | null>(null)

/** `filter` with `field`'s condition replaced by `term`, or left out for none. */
export const withCondition = (filter: readonly ListFilterTerm[], field: string, term: ListFilterTerm | null): ListFilterTerm[] =>
  term === null ? filter.filter((given) => given.field !== field) : withTerm(filter, term)
