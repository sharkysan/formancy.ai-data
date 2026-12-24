import { useMemo, useRef, useState } from 'react'
import type { ReactElement, RefObject } from 'react'
import type { GridApi } from 'ag-grid-community'
import type { ArrangedColumn } from './columns.js'
import { FilterPanel } from './filter-panel.js'
import { summaryOf } from './filter-terms.js'
import type { GridRow } from './grid-datasource.js'
import type { FunnelControl } from './header-cell.js'
import { withCondition } from './header-filter.js'
import type { HeaderFilters } from './header-filter.js'

/**
 * A grid's filter panel (0205): at most one open, for the column whose
 * funnel was pressed, closed by the same funnel and gone with its column --
 * hidden, or no longer one the filter offers. Closed by anything but a
 * press outside, the keyboard is back on the column's header, where it came
 * from.
 */
export function useFilterPanel(
  api: RefObject<GridApi<GridRow> | null>,
  headers: HeaderFilters | null,
  arranged: readonly ArrangedColumn[],
): { funnels: FunnelControl; panel: ReactElement | null } {
  const [open, setOpen] = useState<{ colId: string; header: Element } | null>(null)
  const field = open === null ? undefined : headers?.fields.find((each) => each.field === open.colId)
  const drawn = open !== null && arranged.some((column) => column.key === open.colId && column.shown)
  // Forgotten, not only undrawn: a column shown again must not open by itself. While rendering, React's way to follow a value.
  if (open !== null && (field === undefined || !drawn)) setOpen(null)

  const back = useRef((colId: string): void => {
    const grid = api.current
    if (grid !== null && !grid.isDestroyed()) grid.setFocusedHeader(colId)
  })
  const colId = open?.colId ?? null
  const funnels = useMemo<FunnelControl>(
    () => ({
      open: colId,
      toggle: (pressed, header) => {
        if (pressed !== colId) setOpen({ colId: pressed, header })
        else {
          setOpen(null)
          back.current(pressed)
        }
      },
    }),
    [colId],
  )
  if (open === null || field === undefined || !drawn || headers === null) return { funnels, panel: null }

  const offer = headers.offers.find((each) => each.field === field.field)
  const term = headers.filter.find((each) => each.field === field.field)
  const { records } = headers
  return {
    funnels,
    panel: (
      <FilterPanel
        key={field.field}
        field={field}
        days={offer?.days ?? null}
        term={term}
        said={term === undefined ? null : summaryOf(term, offer)}
        anchor={open.header}
        records={records === undefined ? undefined : (text, signal) => records(field.field, text, signal)}
        onApply={(next, picked) => {
          // Heard first, so the chip the filter draws says the record by its label.
          if (picked.length > 0) headers.heard?.(field.field, picked)
          headers.onFilter(withCondition(headers.filter, field.field, next))
        }}
        onClose={(how) => {
          setOpen(null)
          if (how === 'back') back.current(field.field)
        }}
      />
    ),
  }
}
