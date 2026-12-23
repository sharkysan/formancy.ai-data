import { useEffect, useRef, useState } from 'react'
import type { LookupRow } from '@formancy/data-client'

/** A lookup's records whose labels match `text`, or the server's refusal in its words. */
export type LookupFind = (text: string, signal: AbortSignal) => Promise<readonly LookupRow[] | string>

/** A lookup's records as they are searched for by what is typed. */
export interface LookupSearch {
  found: readonly LookupRow[]
  /** Why the last search found nothing it could offer: the server's words; null where it answered. */
  refused: string | null
  /** Search for `text`, abandoning the search before it; nothing for empty text. */
  search: (text: string) => void
}

/**
 * Each keystroke's search abandons the one before it, which stops in the
 * database (0061) and whose rejection is heard here and dropped; so does
 * the control leaving the page.
 */
export function useLookupSearch(find: LookupFind | undefined): LookupSearch {
  const [answer, setAnswer] = useState<{ found: readonly LookupRow[]; refused: string | null }>({ found: [], refused: null })
  const searching = useRef<AbortController | null>(null)
  useEffect(() => () => searching.current?.abort(), [])
  function search(text: string): void {
    searching.current?.abort()
    if (text.trim() === '' || find === undefined) {
      setAnswer({ found: [], refused: null })
      return
    }
    const controller = new AbortController()
    searching.current = controller
    find(text, controller.signal).then(
      (rows) => {
        if (controller.signal.aborted) return
        setAnswer(typeof rows === 'string' ? { found: [], refused: rows } : { found: rows, refused: null })
      },
      // Abandoned for the next keystroke, or as the panel closed: nothing to say.
      () => {},
    )
  }
  return { ...answer, search }
}
