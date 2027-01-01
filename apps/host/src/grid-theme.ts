import { staticCssTheme } from 'ag-grid-community'
import { GRID_HEIGHTS } from './density.js'

/**
 * The grid in the room (0047, UX-SPEC §6.1): AG Grid Community's Quartz
 * theme, recoloured only through its parameters, each a variable of the
 * room's (@formancy/themes/room.css, the admin's palette, 0096) or an opaque mix of
 * parameters that are -- grid-theme.test.ts fails on anything else.
 *
 * The parameters are written as CSS custom properties on `.grid-bench`
 * (styles/grid-theme.css), because the grid loads AG Grid 37's static CSS
 * (`staticCssTheme`) and injects no style element: the host page's
 * Content-Security-Policy can keep `style-src 'self'` (0258). The test
 * holds that stylesheet to this object, converted as AG Grid converts a
 * parameter to CSS.
 *
 * - The well is the room's sheet: `--glass`, white and opaque, as AG Grid
 *   requires.
 * - The header is a 4% mix of the text onto the sheet, in `--muted`: the
 *   data carries the brightness. So is the index of a sort by more than one
 *   column, which AG Grid would draw at 70% of it, below 4.5:1 (0201).
 * - The open record is the room's `--chosen`, and the shape that says "open" is
 *   the bar the first column's cell draws (grid-options.tsx), not the fill.
 * - The focused cell's border and a focused header's ring are teal, the
 *   room's focus; AG Grid draws the cell's from `rangeSelectionBorderColor`,
 *   which otherwise follows the accent.
 * - Rows are ruled in the quieter `--edge`; columns are not ruled.
 * - A cell in edit (0179) is framed in the violet a person acts with, two
 *   pixels, with no shadow of AG Grid's; its editor is a native control of
 *   the page's own, drawn by its style attribute in the room's variables
 *   (cell-editors.tsx), and AG Grid's own inputs, which the page draws
 *   none of, are given the same ground, text and edges.
 *
 * Sizes are AG Grid's pixels: 14px cells and a 13px header at every
 * density. The rows' height and the header's here are compact's; each grid
 * is given its density's as grid options (density.ts, 0209), which AG Grid
 * takes over the theme's -- and which a grid made inside a hidden view
 * needs, since it cannot measure its theme.
 */
export const ROOM_GRID = {
  backgroundColor: 'var(--glass)',
  foregroundColor: 'var(--text)',
  accentColor: 'var(--client)',
  borderColor: 'var(--edge)',
  textColor: 'var(--text)',
  cellTextColor: 'var(--text)',
  subtleTextColor: 'var(--muted)',
  iconColor: 'var(--muted)',
  invalidColor: 'var(--invalid)',
  chromeBackgroundColor: { ref: 'foregroundColor', mix: 0.04, onto: 'backgroundColor' },
  headerBackgroundColor: { ref: 'foregroundColor', mix: 0.04, onto: 'backgroundColor' },
  headerTextColor: 'var(--muted)',
  headerSortIndexTextColor: 'var(--muted)',
  headerCellHoverBackgroundColor: { ref: 'foregroundColor', mix: 0.08, onto: 'backgroundColor' },
  rowHoverColor: { ref: 'foregroundColor', mix: 0.06, onto: 'backgroundColor' },
  oddRowBackgroundColor: 'var(--glass)',
  selectedRowBackgroundColor: 'var(--chosen)',
  rangeSelectionBorderColor: 'var(--server)',
  cellEditingBorder: { style: 'solid', width: 2, color: 'var(--client)' },
  cellEditingShadow: false,
  inputBackgroundColor: 'var(--glass)',
  inputTextColor: 'var(--text)',
  inputBorder: { style: 'solid', width: 1, color: 'var(--edge-strong)' },
  inputFocusBorder: { style: 'solid', width: 2, color: 'var(--server)' },
  inputInvalidBorder: { style: 'solid', width: 2, color: 'var(--invalid)' },
  focusShadow: { spread: 2, color: 'var(--server)' },
  fontFamily: 'var(--sans)',
  headerFontFamily: 'var(--sans)',
  fontSize: 14,
  dataFontSize: 14,
  headerFontSize: 13,
  headerFontWeight: 600,
  spacing: 6,
  rowHeight: GRID_HEIGHTS.compact.row,
  headerHeight: GRID_HEIGHTS.compact.header,
  cellHorizontalPadding: 12,
  wrapperBorder: true,
  wrapperBorderRadius: 12,
  borderRadius: 8,
  rowBorder: { style: 'solid', width: 1, color: 'var(--edge)' },
  columnBorder: false,
  headerRowBorder: true,
  headerColumnBorder: false,
  browserColorScheme: 'light',
} as const

/**
 * What a cell's control is drawn in, a row's box or its Delete: the whole
 * cell, the control in its middle whatever the density makes its height
 * (0209).
 */
export const CONTROL_CELL = { display: 'flex', alignItems: 'center', height: '100%' } as const

/** Quartz, light, from the static CSS the page loads: the grid injects no style. Parameters come from `.grid-bench` through AG Grid's inherit class. */
export const roomGrid = staticCssTheme({ theme: 'quartz', colorScheme: 'light' })
