import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactElement } from 'react'
import { COUNT_BOUND, LIST_PAGE_SIZE } from '@formancy/data-client'
import { grouped, t } from './say.js'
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

/** Why there is no last page to go to, for the button and the number: past the bound a list is not counted, and a count may have been refused. */
const NOT_COUNTED = 'How many pages there are is not known.'
const TOO_LONG = 'This list is longer than {rows} rows: a number goes as far as page {page}, and Next page on from there.'

/**
 * The pages of a list (0237): the first and the one before, the page shown
 * as a number that can be typed over, of how many, then the one after and
 * the last. Drawn only where there is another page.
 *
 * How many there are is known once the list was counted. Until then, and
 * where the count was refused, the number is only read and the last page
 * cannot be asked for: the list is walked, as it was. A list longer than
 * was counted has no last page to go to, and says why.
 *
 * Every button stays where it is and is `aria-disabled` at its end of the
 * list, never `disabled`, which would drop the keyboard (0029). A page on
 * its way is where the person is as far as the pages go: its number is the
 * one shown, and Next pressed again goes on from it.
 *
 * A number typed goes to its page with Enter, and as it is left -- the
 * number pad of a phone may have no Enter -- a number past the last to the
 * last. Escape, or what is no page, puts back the page shown. The number is
 * chosen whole whenever the page's own is put in it, so that the next one
 * typed takes its place.
 */
export function Pages({
  page,
  going,
  hasMore,
  total,
  waits,
  describedBy,
  onPage,
}: {
  /** The page shown, from 0. */
  page: number
  /** The page turned to, while it is asked for. */
  going: number | null
  hasMore: boolean
  total: Total | null
  /** The pages wait for a list that was refused (0146). */
  waits: boolean
  /** Says why the pages wait. */
  describedBy: string | undefined
  onPage: (page: number) => void
}): ReactElement {
  const id = useId()
  const field = useRef<HTMLInputElement>(null)
  /** What is being typed, until it is sent or given up. */
  const [typed, setTyped] = useState<string | null>(null)
  const at = going ?? page
  /** How many pages there are, or null where that is not known. */
  const pages = total === null || total.more ? null : Math.max(1, Math.ceil(total.count / LIST_PAGE_SIZE))
  const reach = pages ?? Math.max(REACH, at + 1)
  const fixed = waits || total === null
  /** Whether a page follows: past one on its way, only the count says so. */
  const follows = pages !== null ? at < pages - 1 : going === null ? hasMore : total !== null && at < REACH - 1

  const own = typed === null
  useLayoutEffect(() => {
    if (own && field.current !== null && document.activeElement === field.current) field.current.select()
  }, [own, at])

  /** The number typed, sent where it is another page. */
  const send = (): void => {
    if (typed === null) return
    setTyped(null)
    const asked = /^\d+$/.test(typed.trim()) ? Number(typed) : 0
    const to = Math.min(asked, reach) - 1
    if (!fixed && to >= 0 && to !== at) onPage(to)
  }

  const onKey = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape' && typed !== null) {
      // The number's own: not also what Escape does around it.
      event.stopPropagation()
      setTyped(null)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      send()
    }
  }

  const unknown = total === null ? t(NOT_COUNTED) : total.more ? t(TOO_LONG, { rows: grouped(COUNT_BOUND), page: grouped(REACH) }) : null
  const why = `${id}-why`
  const button = (way: keyof typeof WAYS, name: string, to: number, there: boolean): ReactElement => {
    const reason = way === 'last' && !waits ? unknown : null
    return (
      <button
        type="button"
        className="button page-way"
        title={reason ?? name}
        aria-label={name}
        aria-disabled={there && !waits ? 'false' : 'true'}
        aria-describedby={reason === null ? describedBy : why}
        onClick={() => {
          if (there && !waits) onPage(to)
        }}
      >
        <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16">
          <path d={WAYS[way]} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    )
  }

  return (
    <div className="actions pages" role="group" aria-label={t('Pages')}>
      {button('first', t('First page'), 0, at > 0)}
      {button('previous', t('Previous page'), at - 1, at > 0)}
      <span className="page-at">
        <label htmlFor={`${id}-page`}>{t('Page')}</label>
        <input
          ref={field}
          id={`${id}-page`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="go"
          size={Math.max(2, String(pages ?? (total === null ? at + 1 : reach)).length)}
          value={typed ?? String(at + 1)}
          readOnly={fixed}
          aria-describedby={describedBy ?? (unknown === null ? `${id}-of` : `${id}-of ${why}`)}
          onChange={(event) => setTyped(event.target.value)}
          onFocus={(event) => event.target.select()}
          onBlur={(event) => {
            // The window left and not the number, which then keeps the keyboard: what was typed is still being typed.
            if (document.activeElement !== event.target) send()
          }}
          onKeyDown={onKey}
        />
        <span id={`${id}-of`} className="page-of">
          {total === null ? '' : pages === null ? t('of {pages}+', { pages: grouped(REACH) }) : t('of {pages}', { pages: grouped(pages) })}
        </span>
      </span>
      {button('next', t('Next page'), at + 1, follows)}
      {button('last', t('Last page'), reach - 1, pages !== null && at < pages - 1)}
      {unknown === null ? null : (
        <span id={why} hidden>
          {unknown}
        </span>
      )}
    </div>
  )
}
