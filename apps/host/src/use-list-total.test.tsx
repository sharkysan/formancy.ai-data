import { act, renderHook } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import type { GridSource } from './grid-datasource.js'
import { useListTotal } from './use-list-total.js'
import type { Total } from './use-list-total.js'

/*
 * When a list's rows are counted, and which number is said meanwhile
 * (0237): the hook's own decisions. The list is a stand-in that answers a
 * count when the test says; what the server counts is its own suites'.
 */

/** A list narrowed by `narrowing`, whose counts are answered when the test says, oldest first. */
function list(narrowing: string): { source: GridSource; asked: AbortSignal[]; answer: (total: Total | null) => Promise<void> } {
  const asked: AbortSignal[] = []
  const waiting: Array<(total: Total | null) => void> = []
  const count = (signal: AbortSignal): Promise<Total | null> => {
    asked.push(signal)
    return new Promise((resolve) => waiting.push(resolve))
  }
  return {
    source: { narrowing, count } as unknown as GridSource,
    asked,
    answer: (total) =>
      act(async () => {
        waiting.shift()?.(total)
        await Promise.resolve()
      }),
  }
}

function hook() {
  const heard = vi.fn<(total: Total | null) => void>()
  const { result, unmount } = renderHook(() => useListTotal(heard))
  const page = (of: { source: GridSource }, start: number, rows: number, hasMore: boolean): Total | null => {
    let said: Total | null = null
    act(() => {
      said = result.current.page(of.source, start, rows, hasMore)
    })
    return said
  }
  return { heard, page, total: () => result.current.total, changed: (by?: number) => act(() => result.current.changed(by)), unmount }
}

const of = (count: number, more = false): Total => ({ count, more })

describe('how many rows a list holds', () => {
  // A page that is the last says the number itself: a count of a list of
  // twelve rows would be a second statement for what is on the screen.
  test('is said by the last page, and nothing is counted', () => {
    const orders = list('')
    const { page, total } = hook()
    expect(page(orders, 0, 12, false)).toEqual(of(12))
    expect({ total: total(), asked: orders.asked.length }).toEqual({ total: of(12), asked: 0 })
  })

  // Counted once for a list, whichever pages are turned and in whatever
  // order: a count on every page is what 0044 would not pay for.
  test('is counted once, after the first page that has more', async () => {
    const orders = list('')
    const resorted = { ...orders, source: { ...orders.source } }
    const { page, total, heard } = hook()
    expect(page(orders, 0, 50, true)).toBeNull()
    expect(page(orders, 50, 50, true)).toBeNull()
    expect(orders.asked).toHaveLength(1)
    await orders.answer(of(420))
    expect({ heard: heard.mock.calls, total: total() }).toEqual({ heard: [[of(420)]], total: of(420) })
    expect(page(orders, 200, 50, true)).toEqual(of(420))
    expect(page(resorted, 0, 50, true)).toEqual(of(420))
    expect(orders.asked).toHaveLength(1)
  })

  // Another search is another number, and the one asked for before is
  // nobody's: said for the new list, it would be wrong for as long as the
  // new count takes, or for good where it comes last.
  test('is of the list shown, never of the one before', async () => {
    const orders = list('')
    const found = list('leak')
    const { page, total, heard } = hook()
    page(orders, 0, 50, true)
    expect(page(found, 0, 50, true)).toBeNull()
    expect(orders.asked[0]?.aborted).toBe(true)
    await orders.answer(of(420))
    expect({ total: total(), heard: heard.mock.calls }).toEqual({ total: null, heard: [] })
    await found.answer(of(88))
    expect(total()).toEqual(of(88))
  })

  // After a delete the number is one less at once, and the count that
  // agrees changes nothing on the line, which a screen reader would read
  // again.
  test('is one less at once after a delete, and counted again', async () => {
    const orders = list('')
    const { page, total, changed } = hook()
    page(orders, 0, 50, true)
    await orders.answer(of(420))
    changed(-1)
    const less = page(orders, 0, 50, true)
    expect({ less, asked: orders.asked.length }).toEqual({ less: of(419), asked: 2 })
    const before = total()
    await orders.answer(of(419))
    expect(total()).toBe(before)
    // A save: the number stands until it is counted, and one the count corrects is said.
    changed()
    expect(page(orders, 0, 50, true)).toEqual(of(419))
    await orders.answer(of(421))
    expect(total()).toEqual(of(421))
    // A bound is no number to take one from.
    changed()
    page(orders, 0, 50, true)
    await orders.answer(of(10_000, true))
    changed(-1)
    expect(page(orders, 0, 50, true)).toEqual(of(10_000, true))
  })

  // "Rows 401–450 of 420" would be the page saying two things: a page past
  // the number has another counted.
  test('is counted again where a page is past it', async () => {
    const orders = list('')
    const { page } = hook()
    page(orders, 0, 50, true)
    await orders.answer(of(420))
    expect(page(orders, 400, 50, true)).toBeNull()
    expect(orders.asked).toHaveLength(2)
  })

  // A count that ran into the deadline would run into it again on every
  // page turned: asked again once something was changed, or for another list.
  test('is not asked for again once it was refused, until something is changed', async () => {
    const orders = list('')
    const { page, total, changed, heard } = hook()
    page(orders, 0, 50, true)
    await orders.answer(null)
    expect(page(orders, 50, 50, true)).toBeNull()
    expect({ asked: orders.asked.length, total: total(), heard: heard.mock.calls }).toEqual({ asked: 1, total: null, heard: [[null]] })
    changed()
    page(orders, 50, 50, true)
    expect(orders.asked).toHaveLength(2)
    await orders.answer(of(420))
    // Refused after a change, the number from before it is not said on.
    changed()
    expect(page(orders, 0, 50, true)).toEqual(of(420))
    await orders.answer(null)
    expect({ total: total(), heard: heard.mock.calls.at(-1), next: page(orders, 50, 50, true) }).toEqual({ total: null, heard: [null], next: null })
  })

  // The grid gone, its count is for nobody, and the database is told so (0198).
  test('is given up on with the grid', () => {
    const orders = list('')
    const { page, unmount } = hook()
    page(orders, 0, 50, true)
    unmount()
    expect(orders.asked[0]?.aborted).toBe(true)
  })
})
