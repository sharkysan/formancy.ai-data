import { useEffect, useMemo, useRef, useState } from 'react'
import type { GridSource } from './grid-datasource.js'

/*
 * How many rows a list holds, for its line and its pages (0237): said by
 * the list's last page, or counted by a request of its own (0236) once a
 * page has answered that more follow -- so a list that fits on one page is
 * never counted, no page waits for a count, and turning a page counts
 * nothing. A number is of what the list is narrowed by, not of its order: a
 * new sort keeps it.
 *
 * Counted again as the next page answers once the page changed something
 * itself -- a save, a delete, an action -- with the number there was left to
 * stand meanwhile, less the record a delete took, so that the line is right
 * at once and a count that agrees changes nothing on it. Counted again too
 * where a page shows more than the number said. A count the server refuses
 * -- past its deadline, or by a server from before counts -- leaves the line
 * saying that more follow, and is not asked again for that list until
 * something is changed.
 */

/** How many rows a list holds, exact unless there are `more`. */
export interface Total {
  count: number
  more: boolean
}

export interface ListTotal {
  /** What is known of the list the grid shows; null while it is asked for, and where it was refused. */
  total: Total | null
  /** A page of `from` has answered: the number known with it, or null, the count then asked for. */
  page: (from: GridSource, start: number, rows: number, hasMore: boolean) => Total | null
  /** The page changed the list: counted again as its next page answers. `by`, how many rows it is known to have gained. */
  changed: (by?: number) => void
}

/** `heard` is told a number that was asked for, once it is there, or null where it was refused. */
export function useListTotal(heard: (total: Total | null) => void): ListTotal {
  const [total, setTotal] = useState<Total | null>(null)
  const known = useRef<{ of: string; total: Total } | null>(null)
  const asking = useRef<{ of: string; controller: AbortController } | null>(null)
  /** The narrowing whose count was refused. */
  const refused = useRef<string | null>(null)
  const stale = useRef(false)
  const hear = useRef(heard)
  hear.current = heard

  useEffect(() => () => asking.current?.controller.abort(), [])

  const told = useMemo<Pick<ListTotal, 'page' | 'changed'>>(() => {
    const settle = (of: string, next: Total): void => {
      known.current = { of, total: next }
      setTotal((before) => (before?.count === next.count && before.more === next.more ? before : next))
    }
    const ask = (from: GridSource): void => {
      const of = from.narrowing
      asking.current?.controller.abort()
      const asked = { of, controller: new AbortController() }
      asking.current = asked
      stale.current = false
      void from.count(asked.controller.signal).then((counted) => {
        if (asking.current !== asked) return
        asking.current = null
        if (counted === null) {
          refused.current = of
          known.current = null
          setTotal(null)
          hear.current(null)
          return
        }
        settle(of, counted)
        hear.current(counted)
      })
    }
    return {
      page: (from, start, rows, hasMore) => {
        const of = from.narrowing
        const reached = start + rows
        if (!hasMore) {
          asking.current?.controller.abort()
          asking.current = null
          stale.current = false
          const last = { count: reached, more: false }
          settle(of, last)
          return last
        }
        const before = known.current?.of === of ? known.current.total : null
        // A number the page is past is of another moment.
        const holds = before !== null && (before.more || before.count > reached)
        if (!holds) {
          known.current = null
          setTotal(null)
        }
        const wanted = stale.current || (!holds && refused.current !== of && asking.current?.of !== of)
        if (wanted) ask(from)
        return holds ? before : null
      },
      changed: (by = 0) => {
        stale.current = true
        refused.current = null
        const now = known.current
        if (now !== null && !now.total.more && by !== 0) settle(now.of, { count: Math.max(0, now.total.count + by), more: false })
      },
    }
  }, [])
  return { total, ...told }
}
