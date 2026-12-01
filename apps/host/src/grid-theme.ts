import { createPart, themeQuartz } from 'ag-grid-community'

/**
 * The grid in the room (0047, UX-SPEC §6.1): AG Grid Community's Quartz
 * theme, recoloured only through its parameters, each a variable of the
 * room's (@formancy/themes/room.css, the admin's palette, 0096) or an opaque mix of
 * parameters that are -- grid-theme.test.ts fails on anything else.
 *
 * - The well is the bench: `--ground`, opaque, as AG Grid requires.
 * - The header is a 4% mix of the text onto the ground, in `--muted`: the
 *   data carries the brightness.
 * - The open record is a 30% violet tint, and the shape that says "open" is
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
 * Sizes are AG Grid's pixels: 36px rows (the plugin's data-dense row), 14px
 * cells, a 13px header.
 *
 * And one rule that is no colour, a part of the theme's (`HIDDEN_VIEWPORT`,
 * 0180): a grid the page hides is 0px tall.
 */
export const ROOM_GRID = {
  backgroundColor: 'var(--ground)',
  foregroundColor: 'var(--text)',
  accentColor: 'var(--client)',
  borderColor: 'var(--edge-strong)',
  textColor: 'var(--text)',
  cellTextColor: 'var(--text)',
  subtleTextColor: 'var(--muted)',
  iconColor: 'var(--muted)',
  invalidColor: 'var(--invalid)',
  chromeBackgroundColor: { ref: 'foregroundColor', mix: 0.04, onto: 'backgroundColor' },
  headerBackgroundColor: { ref: 'foregroundColor', mix: 0.04, onto: 'backgroundColor' },
  headerTextColor: 'var(--muted)',
  headerCellHoverBackgroundColor: { ref: 'foregroundColor', mix: 0.08, onto: 'backgroundColor' },
  rowHoverColor: { ref: 'foregroundColor', mix: 0.06, onto: 'backgroundColor' },
  oddRowBackgroundColor: 'var(--ground)',
  selectedRowBackgroundColor: { ref: 'accentColor', mix: 0.3, onto: 'backgroundColor' },
  rangeSelectionBorderColor: 'var(--server)',
  cellEditingBorder: { style: 'solid', width: 2, color: 'var(--client)' },
  cellEditingShadow: false,
  inputBackgroundColor: 'var(--ground)',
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
  rowHeight: 36,
  headerHeight: 40,
  cellHorizontalPadding: 12,
  wrapperBorder: true,
  wrapperBorderRadius: 12,
  borderRadius: 8,
  rowBorder: { style: 'solid', width: 1, color: 'var(--edge)' },
  columnBorder: false,
  headerRowBorder: true,
  headerColumnBorder: false,
  browserColorScheme: 'dark',
} as const

/** The rows' height, said again as a grid option: a grid made inside a hidden view cannot measure its theme. */
export const ROW_HEIGHT = ROOM_GRID.rowHeight

/**
 * A grid's viewport under an element the page hides by its `hidden`
 * attribute -- a view, a Drill down level, a tab's panel (grid-sizing.ts's
 * `hiddenWell`) -- is 0px tall (0180). AG Grid Community 36.2.0 reads the
 * viewport's height from its computed style (`checkBodyHeight`), which a
 * browser gives an element drawn nowhere as "auto", and AG Grid as NaN,
 * which no earlier read equals: so it said the height changed and drew its
 * rows again; and with PinnedRowModule (0180) every drawing of rows asks
 * for that read in the next animation frame. A hidden grid that drew its
 * rows once -- a reload after a save, a row pinned, a page answered in a
 * hidden tab -- drew them at every frame for as long as it stayed hidden:
 * measured on 2026-12-01 against AG Grid's ESM build with the page's
 * options, 120 frames asked for a second in Chromium and 42 in Firefox
 * (Playwright 1.63.0), none without the module, and none with this rule. A
 * grid drawn has its own height, so the rule changes nothing there: the
 * same measurement found the viewport 698px tall with it and without it,
 * hidden and shown again.
 */
const HIDDEN_VIEWPORT = createPart({ feature: 'hiddenViewport', css: '[hidden] & .ag-grid-viewport { height: 0px; }' })

export const roomGrid = themeQuartz.withParams(ROOM_GRID).withPart(HIDDEN_VIEWPORT)
