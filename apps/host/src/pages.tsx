import { useEffect, useId, useState } from 'react'
import type { KeyboardEvent, ReactElement } from 'react'
import { COUNT_BOUND, LIST_PAGE_SIZE } from '@formancy/data-client'
import { grouped } from './grid-datasource.js'
import type { Total } from './use-list-total.js'

/** What each way to turn draws: a chevron, or one against a bar for the first and the last page. */
const WAYS = {
  first: 'M4.5 3.5v9M11.5 4 7.5 8l4 4',
  previous: 'M10 4 6 8l4 4',
  next: 'm6 4 4 4-4 4',
  last: 'M11.5 3.5v9M4.5 4l4 4-4 4',
} as const

/** The last page a number reaches in a list longer than was counted: the last of the rows a page can be asked for by its place in (0236). */
const REACH = COUNT_BOUND / LIST_PAGE_SIZE

/**
 * The pages of a list (0237): the first and the one before, the page shown
 * as a number that can be typed over, of how many, then the one after and
 * the last. Drawn only where there is another page.
 *
 * How many there are is known once the list was counted. Until then, and
 * where the count was refused, the number is words and the last page cannot
 * be asked for: the list is walked, as it was. A list longer than was
 * counted has no last page to go to, and the page reached by its number is
 * one within the count.
 *
 * Every button stays where it is and is `aria-disabled` at its end of the
 * list, never `disabled`, which would drop the keyboard (0029). In the
 * number, Enter turns to the page, a number past the last to the last;
 * Escape, leaving it, or what is no page puts back the page shown.
 */
export function Pages({
  page,
  hasMore,
  total,
  waits,
  settled,
  describedBy,
  onPage,
}: {
  /** The page shown, from 0. */
  page: number
  hasMore: boolean
  total: Total | null
  /** The pages wait for a list that was refused (0146). */
  waits: boolean
  /** No page is on its way: a number typed for one that came is the page's own again. */
  settled: boolean
  /** Says why the pages wait. */
  describedBy: string | undefined
  onPage: (page: number) => void
}): ReactElement {
  const id = useId()
  const [typed, setTyped] = useState<string | null>(null)
  useEffect(() => {
    if (settled) setTyped(null)
  }, [settled, page])

  /** How many pages there are, or null where that is not known. */
  const pages = total === null || total.more ? null : Math.max(1, Math.ceil(total.count / LIST_PAGE_SIZE))
  const reach = pages ?? Math.max(REACH, page + 1)

  const button = (way: keyof typeof WAYS, name: string, to: number, there: boolean): ReactElement => (
    <button
      type="button"
      className="button page-way"
      title={name}
      aria-label={name}
      aria-disabled={there && !waits ? 'false' : 'true'}
      aria-describedby={describedBy}
      onClick={() => {
        if (there && !waits) onPage(to)
      }}
    >
      <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16">
        <path d={WAYS[way]} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )

  const onKey = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape' && typed !== null) {
      // The number's own: not also what Escape does around it.
      event.stopPropagation()
      setTyped(null)
      return
    }
    if (event.key !== 'Enter') return
    event.preventDefault()
    const asked = /^\d+$/.test((typed ?? '').trim()) ? Number(typed) : 0
    const to = Math.min(asked, reach) - 1
    if (waits || to < 0 || to === page) setTyped(null)
    else {
      setTyped(String(to + 1))
      onPage(to)
    }
  }

  const of = total === null ? '' : pages === null ? `of ${grouped(REACH)}+` : `of ${grouped(pages)}`
  return (
    <div className="actions pages" role="group" aria-label="Pages">
      {button('first', 'First page', 0, page > 0)}
      {button('previous', 'Previous page', page - 1, page > 0)}
      <span className="page-at">
        {total === null ? (
          <span>Page {grouped(page + 1)}</span>
        ) : (
          <>
            <label htmlFor={`${id}-page`}>Page</label>
            <input
              id={`${id}-page`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="go"
              size={Math.max(2, String(reach).length)}
              value={typed ?? String(page + 1)}
              readOnly={waits}
              aria-describedby={describedBy ?? `${id}-of`}
              onChange={(event) => setTyped(event.target.value)}
              onFocus={(event) => event.target.select()}
              onBlur={() => setTyped(null)}
              onKeyDown={onKey}
            />
          </>
        )}
        <span id={`${id}-of`} className="page-of">
          {of}
        </span>
      </span>
      {button('next', 'Next page', page + 1, hasMore)}
      {button('last', 'Last page', reach - 1, pages !== null && page < pages - 1)}
    </div>
  )
}
