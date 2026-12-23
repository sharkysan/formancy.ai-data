import type { GridOptions } from 'ag-grid-community'
import type { GridRow } from './grid-datasource.js'
import { gridOptionsFor } from './grid-options.js'

/**
 * A record grid's options as the page makes them, for a test of what the
 * grid draws that asks nothing of its keys: options of the test's own
 * would hold a grid the page never shows -- its columns virtualised, its
 * boxes drawn by the filter API AG Grid 37 warns of (0201).
 */
export function quietOptions(): GridOptions<GridRow> {
  const nothing = (): void => {}
  return gridOptionsFor({
    labelledBy: 'records',
    firstColumn: () => 'id',
    on: {
      openToken: () => null,
      ready: nothing,
      resized: nothing,
      asked: nothing,
      drilling: () => false,
      sorted: nothing,
      widthsSet: nothing,
      example: nothing,
    },
  })
}
