import type { ReactElement, RefObject } from 'react'
import { useId } from 'react'
import type { Said } from './leave.js'
import { Pages } from './pages.js'
import { t } from './say.js'
import { ServerDid } from './server-did.js'
import type { Total } from './use-list-total.js'
import { Words } from './words.js'

/** What a grid's status line says, and the help and recovery that belong to it. */
export interface Status {
  kind: 'loading' | 'answer' | 'refused'
  text: Said
  help: string | null
  /** Clear search: nothing matched what was searched for. */
  clear: boolean
  /** Ask again: the server refused the page. */
  retry: boolean
  /** The how-manyth answer of the server the line says, whose words are drawn in its teal for a moment (0146); null for the page's own words. */
  said: number | null
  /** The how-manyth sentence about the open row's save (0179): drawn as a new element, so one said again is heard again. */
  fresh?: number
  /** Where the line says a page: what it said before the page's own sentence, whose number of rows may come after it (0237). */
  before?: Said
}

/**
 * A grid's pager (UX-SPEC §5.8): the status line, read as one unit with its
 * help and its one recovery, then the list's pages (pages.tsx, 0237), which
 * a list that fits on one has none of. Ask again is `aria-disabled` while it
 * is asking, never `disabled`, which would drop the keyboard (0029). While a
 * refused new list stands (`waits`, 0146) the pages wait, described by the
 * line and its help, which say why: the rows shown are the list before.
 */
export function Pager({
  status,
  page,
  going = null,
  hasMore,
  total,
  waits = false,
  asking,
  retryRef,
  onClear,
  onRetry,
  onPage,
  alone = false,
}: {
  status: Status
  /** The page shown, from 0, and whether rows follow it. */
  page: number
  /** The page turned to, while it is asked for. */
  going?: number | null
  hasMore: boolean
  /** How many rows the list holds, where that is known. */
  total: Total | null
  /** A refused new list stands: the pages wait for it. */
  waits?: boolean
  asking: boolean
  retryRef: RefObject<HTMLButtonElement | null>
  onClear: (() => void) | undefined
  onRetry: () => void
  /** A page turned to, from 0. */
  onPage: (page: number) => void
  /** A set the page holds, one page of it (0155): no pager, the section's own line saying what it holds. */
  alone?: boolean
}): ReactElement | null {
  const id = useId()
  if (alone) return null
  const why = waits ? (status.help === null ? `${id}-line` : `${id}-line ${id}-help`) : undefined
  return (
    <div className="pager">
      <div className="status-cell">
        <p role="status" id={`${id}-line`} className="status" data-kind={status.kind}>
          {status.said === null ? (
            status.fresh === undefined ? (
              <Words said={status.text} />
            ) : (
              <span key={status.fresh}>
                <Words said={status.text} />
              </span>
            )
          ) : (
            <ServerDid said={status.said}>
              <Words said={status.text} />
            </ServerDid>
          )}
        </p>
        {status.help === null ? null : (
          <p id={`${id}-help`} className="hint">
            {status.help}
          </p>
        )}
        {status.clear ? (
          <button type="button" className="button" onClick={onClear}>
            {t('Clear search')}
          </button>
        ) : null}
        {status.retry ? (
          <button type="button" className="button" ref={retryRef} aria-disabled={asking ? 'true' : undefined} onClick={onRetry}>
            {t('Ask again')}
          </button>
        ) : null}
      </div>
      {page === 0 && !hasMore ? null : <Pages page={page} going={going} hasMore={hasMore} total={total} waits={waits} describedBy={why} onPage={onPage} />}
    </div>
  )
}
