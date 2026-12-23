import { useEffect, useState } from 'react'
import { TYPING_PAUSE_MS } from './typing-pause.js'

/*
 * What a person types into the Records panel's Search, and when it becomes
 * the search the grid lists (0199): once the typing has stopped for
 * `TYPING_PAUSE_MS`, or at once by Enter or Clear search. The box holds what
 * was typed as it was typed; the search is its words without the spaces
 * around them, and words that name the list already shown apply nothing.
 *
 * It asks nothing itself. A search applied is a new list, which abandons
 * the one before it (record-grid.tsx).
 */

export interface TypedSearch {
  /** What the box holds. */
  typed: string
  type: (text: string) => void
  /** Enter: what the box holds, applied at once. */
  submit: () => void
  /** Clear search: the box emptied, and every record listed at once. */
  clear: () => void
}

/** The box over `search`, the search applied; `onSearch` is the same function on every render, or each render starts the pause again. */
export function useTypedSearch(search: string, onSearch: (search: string) => void): TypedSearch {
  const [typed, setTyped] = useState(search)
  const words = typed.trim()
  useEffect(() => {
    if (words === search) return undefined
    const timer = setTimeout(() => onSearch(words), TYPING_PAUSE_MS)
    return () => clearTimeout(timer)
    // `typed` and not its words alone: a space is typing too, and starts the pause again.
  }, [typed, words, search, onSearch])
  return {
    typed,
    type: setTyped,
    submit: () => onSearch(words),
    clear: () => {
      setTyped('')
      onSearch('')
    },
  }
}
