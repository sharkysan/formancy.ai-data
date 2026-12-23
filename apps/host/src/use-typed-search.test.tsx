import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { TYPING_PAUSE_MS } from './typing-pause.js'
import { useTypedSearch } from './use-typed-search.js'

/*
 * When what a person types into Search is applied (0199), under a clock the
 * test moves: the page's own suites run on the real clock, where a slow
 * machine could pause between two keys as a person does. That the grid then
 * lists it is search.test.tsx's, against the real server.
 */

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

/** The hook over a search held as form-view.tsx holds it, with every search it applied, in order. */
function box(first = ''): {
  applied: string[]
  typed: () => string
  type: (text: string) => void
  submit: () => void
  clear: () => void
  wait: (ms: number) => void
  leave: () => void
} {
  const applied: string[] = []
  const { result, unmount } = renderHook(() => {
    const [search, setSearch] = useState(first)
    const [apply] = useState(() => (words: string) => {
      applied.push(words)
      setSearch(words)
    })
    return useTypedSearch(search, apply)
  })
  return {
    applied,
    typed: () => result.current.typed,
    type: (text) => act(() => result.current.type(text)),
    submit: () => act(() => result.current.submit()),
    clear: () => act(() => result.current.clear()),
    wait: (ms) => {
      act(() => {
        vi.advanceTimersByTime(ms)
      })
    },
    leave: unmount,
  }
}

describe('what is typed into Search (0199)', () => {
  // One list for a word, not one per key: each key starts the pause again,
  // so a search applied while the person types on would list, and ask the
  // database for, a word nobody meant.
  test('is applied once, when the typing has stopped for the pause', () => {
    const search = box()
    for (const text of ['d', 'do', 'doc', 'dock']) {
      search.type(text)
      search.wait(TYPING_PAUSE_MS - 1)
    }
    expect(search.applied).toEqual([])
    search.wait(1)
    expect(search.applied).toEqual(['dock'])
    search.wait(10 * TYPING_PAUSE_MS)
    expect(search.applied).toEqual(['dock'])
  })

  // Enter is the person saying they are done: a pause after it would be a
  // wait for nothing, and the pause still running would list a second time.
  test('is applied at once by Enter, and not again by the pause', () => {
    const search = box()
    search.type('dock')
    search.submit()
    expect(search.applied).toEqual(['dock'])
    search.wait(10 * TYPING_PAUSE_MS)
    expect(search.applied).toEqual(['dock'])
  })

  // A space typed before the next word, or a letter typed and taken back,
  // names the list already shown: listing it again would dim the rows and
  // clear the records chosen for nothing.
  test('is not applied where it names the list already shown', () => {
    const search = box('dock')
    search.type('dock ')
    search.wait(10 * TYPING_PAUSE_MS)
    search.type('dock n')
    search.type('dock')
    search.wait(10 * TYPING_PAUSE_MS)
    expect(search.applied).toEqual([])
    search.type(' dock north ')
    search.wait(TYPING_PAUSE_MS)
    expect(search.applied).toEqual(['dock north'])
    // The box keeps what was typed: a space taken away under the person's hands would join their next word to this one.
    expect(search.typed()).toBe(' dock north ')
  })

  // Clear search empties the box and lists every record at once; a word
  // typed just before it must not come back a moment later.
  test('is dropped by Clear search, which lists every record at once', () => {
    const search = box('dock')
    search.type('dock nowhere')
    search.clear()
    expect({ typed: search.typed(), applied: search.applied }).toEqual({ typed: '', applied: [''] })
    search.wait(10 * TYPING_PAUSE_MS)
    expect(search.applied).toEqual([''])
  })

  // Another form opened within the pause: the panel is gone, and its word
  // is not a search of whatever took its place.
  test('is dropped when the panel leaves the page', () => {
    const search = box()
    search.type('dock')
    search.leave()
    vi.advanceTimersByTime(10 * TYPING_PAUSE_MS)
    expect(search.applied).toEqual([])
  })
})
