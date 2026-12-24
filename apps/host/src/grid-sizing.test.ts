import { describe, expect, test } from 'vitest'
import { hiddenWell, pinnedRoom, sizedToContent, sizing, wellHeight, wellLeast } from './grid-sizing.js'
import type { SizeState } from './grid-sizing.js'

/*
 * When a grid sizes its columns to its rows (0047), now that a grid can be
 * drawn in a tab another hides (0142): AG Grid measures a cell in a hidden
 * panel as nothing, so a grid sized there set every column to its least
 * width, its header's longest word, and kept it -- a date cut to "2026-1…".
 * Sized only where it is drawn; where it is not, it owes the size, paid
 * when it is shown.
 */

const page = (state: Partial<SizeState> = {}): SizeState => ({ loaded: true, rows: 3, sized: false, owed: false, ...state })

describe('sizing', () => {
  // The first page with rows, landing after the person moved to another
  // tab: sized there, its columns would keep their least widths, since a
  // grid is sized once. It owes the size instead, and pays it when shown.
  test('owes the first page’s size while hidden, and pays it once shown', () => {
    expect(sizing(page(), 'page', true)).toEqual({ size: false, owed: true })
    expect(sizing(page({ owed: true }), 'shown', false)).toEqual({ size: true, owed: false })
    expect(sizing(page(), 'page', false)).toEqual({ size: true, owed: false })
  })

  // Letting go of the separator fits every grid of the lanes again, a
  // hidden tab's too: fitted there, it collapsed; it owes it instead.
  test('owes a refit while hidden, and pays it once shown', () => {
    expect(sizing(page({ sized: true }), 'refit', true)).toEqual({ size: false, owed: true })
    expect(sizing(page({ sized: true, owed: true }), 'shown', false)).toEqual({ size: true, owed: false })
    expect(sizing(page({ sized: true }), 'refit', false)).toEqual({ size: true, owed: false })
  })

  // Columns shown while nothing was listed are sized to the next page's
  // rows; hidden then, the whole grid owes its size.
  test('owes the columns shown while nothing was listed, while hidden', () => {
    expect(sizing(page({ sized: true }), 'added', true)).toEqual({ size: false, owed: true })
    expect(sizing(page({ sized: true }), 'added', false)).toEqual({ size: true, owed: false })
  })

  // Paging never makes the columns jump: a later page sizes nothing, and a
  // grid resized with nothing owed -- its well fitted to a page, a window
  // made narrower -- keeps its columns as they are.
  test('sizes nothing for a later page, or a resize with nothing owed', () => {
    expect(sizing(page({ sized: true }), 'page', false)).toEqual({ size: false, owed: false })
    expect(sizing(page({ sized: true }), 'shown', false)).toEqual({ size: false, owed: false })
    expect(sizing(page({ owed: true }), 'shown', true)).toEqual({ size: false, owed: true })
  })

  // Nothing to size to: no page yet, or one with no rows. What is owed
  // waits for rows.
  test('sizes nothing with no rows to size to', () => {
    expect(sizing(page({ loaded: false }), 'page', false)).toEqual({ size: false, owed: false })
    expect(sizing(page({ rows: 0 }), 'refit', false)).toEqual({ size: false, owed: false })
    expect(sizing(page({ rows: 0, owed: true }), 'shown', false)).toEqual({ size: false, owed: true })
  })
})

describe('hiddenWell', () => {
  // The page hides a view, a Drill down level and a tab's panel by the
  // `hidden` attribute (workspace.css makes it display: none): a well
  // under any of them is drawn nowhere, however deep it is.
  test('is a well under a hidden element, and no other', () => {
    document.body.innerHTML = '<div id="panel"><section><div id="well"></div></section></div><div id="shown"><div id="other"></div></div>'
    const well = document.getElementById('well')
    expect(hiddenWell(well)).toBe(false)
    document.getElementById('panel')?.setAttribute('hidden', '')
    expect(hiddenWell(well)).toBe(true)
    expect(hiddenWell(document.getElementById('other'))).toBe(false)
    expect(hiddenWell(null)).toBe(true)
  })
})

describe('sizedToContent', () => {
  // A column whose width a person set is never sized to its content,
  // whatever asks -- the first page, the separator let go, a well drawn
  // again, a column shown again: sized, the width they set would be gone
  // under them (0151) (watched failing with every column given back:
  // Notes, kept at 480, among those sized).
  test('leaves out every column with a kept width', () => {
    expect(sizedToContent(['id', 'notes', 'amount', '~delete'], [{ field: 'notes', width: 480 }])).toEqual(['id', 'amount', '~delete'])
    expect(sizedToContent(['notes'], [{ field: 'notes', width: 480 }])).toEqual([])
    expect(sizedToContent(['id', 'notes'], [])).toEqual(['id', 'notes'])
  })
})

describe('how tall a well is, with rows pinned under its page (0180)', () => {
  // A well sized for its page alone, with a row pinned under it, put the
  // page's last row under the scrollbar's band and the pinned band, and a
  // vertical scrollbar where none was needed: measured in Chromium, where
  // each pinned row is a 36px band and its 1px edge, and AG Grid draws the
  // 16px scrollbar between the page and the pinned rows.
  test('counts each pinned row and its edge, and keeps whole rows of the page under its cap', () => {
    expect(wellHeight(36, 40, 3, Number.NaN)).toBe(40 + 3 * 36 + 16 + 2)
    expect(wellHeight(36, 40, 3, Number.NaN, 1)).toBe(40 + 3 * 36 + 16 + 2 + 37)
    expect(wellHeight(36, 40, 0, Number.NaN, 1)).toBe(40 + 2 * 36 + 16 + 2 + 37)
    // Capped at 480: whole rows of the page in what the pinned rows leave.
    expect(wellHeight(36, 40, 50, 480, 2)).toBe(40 + 9 * 36 + 16 + 2 + 74)
    expect(wellHeight(36, 40, 50, 480)).toBe(40 + 11 * 36 + 16 + 2)
  })

  // How many rows may be pinned under a page in a well of a given cap,
  // with two of the page's own rows kept above them: at the narrow
  // layouts' least cap, 14rem, more would cut the new row off.
  test('leaves room for two of the page’s rows, and for one pinned row whatever the cap', () => {
    expect(pinnedRoom(36, 40, Number.NaN)).toBe(Number.POSITIVE_INFINITY)
    expect(pinnedRoom(36, 40, 480)).toBe(9)
    expect(pinnedRoom(36, 40, 224)).toBe(2)
    expect(pinnedRoom(36, 80, 150)).toBe(1)
  })

  // Sized at another density's height, a well capped at 480 cut its last
  // row or left a band empty, and a panel short of room shrank it below a
  // whole row (0209): the same well at each density's own height.
  test('counts in rows of the page’s density', () => {
    expect([40, 32, 26].map((row) => wellHeight(row, 36, 50, 480))).toEqual([36 + 10 * 40 + 18, 36 + 13 * 32 + 18, 36 + 16 * 26 + 18])
    expect([40, 32, 26].map((row) => pinnedRoom(row, 36, 224))).toEqual([2, 3, 4])
    expect([40, 32, 26].map((row) => wellLeast(row, 36, 1))).toEqual([36 + 40 + 18 + 41, 36 + 32 + 18 + 33, 36 + 26 + 18 + 27])
  })
})
