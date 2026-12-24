import type { ColumnWidth } from './widths.js'

/*
 * When a grid sizes its columns to the rows it shows (0047). AG Grid sizes
 * a column by measuring its cells, and a cell in a hidden panel measures
 * nothing: sized there, every column took its least width, its header's
 * longest word, and kept it, since paging never sizes again. A grid in a
 * tab another hides (0142), in Separate views' hidden view or on a Drill
 * down level not shown, so sizes only where it is drawn, and otherwise
 * owes the size, which it pays when it is shown. A column whose width a
 * person set is never sized (`sizedToContent`, 0151). And how tall a grid's
 * well is for the rows its page holds (`wellHeight`).
 */

/** What a grid knows of its page and its columns. */
export interface SizeState {
  /** A page has answered. */
  loaded: boolean
  /** How many rows that page drew: nothing to size to without one. */
  rows: number
  /** The columns were sized to a page: a later one leaves them. */
  sized: boolean
  /** A size it could not make while hidden, made once it is shown. */
  owed: boolean
}

/**
 * Why the grid would size now: `page`, a page with rows answered; `refit`,
 * the separator let go; `added`, columns shown while nothing was listed,
 * sized to the rows that came; `shown`, its well's size changed, as it does
 * when the well is drawn again.
 */
export type SizeWant = 'page' | 'refit' | 'added' | 'shown'

/** Whether to size now, and whether a size is owed after. */
export function sizing(state: SizeState, want: SizeWant, hidden: boolean): { size: boolean; owed: boolean } {
  const keep = { size: false, owed: state.owed }
  if (!state.loaded || state.rows === 0) return keep
  if (want === 'shown') return hidden || !state.owed ? keep : { size: true, owed: false }
  if (want === 'page' && state.sized) return keep
  if (hidden) return { size: false, owed: true }
  return { size: true, owed: want === 'added' ? state.owed : false }
}

/**
 * Which of `columns` the grid sizes to their content: every one but those
 * whose width a person set (0151), which keep it whatever asks for a size.
 */
export function sizedToContent(columns: readonly string[], widths: readonly ColumnWidth[]): string[] {
  const kept = new Set(widths.map((each) => each.field))
  return columns.filter((column) => !kept.has(column))
}

/**
 * Whether a grid's well is drawn nowhere: under an element the page hides
 * by its `hidden` attribute, which workspace.css makes `display: none` -- a
 * view, a Drill down level, a tab's panel. Read from the document rather
 * than from a measured box, which jsdom, having no layout, gives every
 * element as empty.
 */
export function hiddenWell(well: Element | null): boolean {
  return well === null || well.closest('[hidden]') !== null
}

/** The 16px scrollbar AG Grid keeps under a page, and the well's 2px frame. */
const SCROLLBAR = 16
const FRAME = 2

/**
 * The scrollbar under a grid's page in a band of its own, which `wellHeight`
 * has counted. Where the browser draws scrollbars over what scrolls, as
 * phones and tablets do, AG Grid lays its bar over the last 16 pixels of the
 * page: scrolled to its end, the middle of the last row's box, or of its
 * Delete, was the bar's and could not be pressed in a compact or a dense row
 * (0209). So the element the bar is placed in ends above it, and the bar goes
 * to its foot, under the rows pinned there, which AG Grid lifts it over
 * (0180). DOM reads: whether the bar lies over the page, from its position,
 * and by how much it is lifted. Where it has room of its own, as with a
 * mouse on most desks, nothing is set.
 */
export function scrollbarBand(container: HTMLElement): void {
  const bar = container.querySelector<HTMLElement>('.ag-body-horizontal-scroll')
  const root = bar?.offsetParent
  if (bar === null || !(root instanceof HTMLElement)) return
  const over = getComputedStyle(bar).position === 'absolute'
  root.style.paddingBottom = over ? `${String(SCROLLBAR)}px` : ''
  bar.style.translate = over && bar.style.bottom !== '' ? `0 ${bar.style.bottom}` : ''
}

/** What a row pinned under the page (0180) takes over its band: the 1px edge AG Grid draws with it, measured in Chromium on 2026-11-28. */
const PINNED_EDGE = 1

/**
 * How tall a well is for `rows` rows, each `row` pixels at the page's
 * density (0209), and `pinned` rows pinned under them (0180): the header, a band each (two when there are none), the 16px
 * scrollbar AG Grid keeps, each pinned row and its edge, and the frame --
 * and where the well's own max-height caps it, whole rows of the page only
 * in what the pinned rows leave, so no row is cut by the scrollbar's band
 * (UX-SPEC §3).
 */
export function wellHeight(row: number, header: number, rows: number, cap: number, pinned = 0): number {
  const under = pinned * (row + PINNED_EDGE)
  let bands = Math.max(rows, 2)
  if (Number.isFinite(cap)) bands = Math.max(2, Math.min(bands, Math.floor((cap - header - SCROLLBAR - FRAME - under) / row)))
  return Math.ceil(header + bands * row + SCROLLBAR + FRAME + under)
}

/**
 * The least a well may be, whatever shrinks it: its header, one whole row
 * of `row` pixels, the scrollbar and the frame, and the rows pinned under
 * the page, the new one among them (0180).
 */
export function wellLeast(row: number, header: number, pinned: number): number {
  return Math.ceil(header + row + SCROLLBAR + FRAME + pinned * (row + PINNED_EDGE))
}

/**
 * How many rows a well capped at `cap` can pin under its page (0180) with
 * two of the page's own rows kept above them -- never fewer than one, the
 * new row -- or no bound where nothing caps it. More, and the pinned rows
 * pass the well's cap and the last of them, the one the keyboard is in, is
 * cut off.
 */
export function pinnedRoom(row: number, header: number, cap: number): number {
  if (!Number.isFinite(cap)) return Number.POSITIVE_INFINITY
  return Math.max(1, Math.floor((cap - header - SCROLLBAR - FRAME - 2 * row) / (row + PINNED_EDGE)))
}
