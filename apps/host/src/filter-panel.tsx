import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactElement } from 'react'
import type { FilterDays, LineField, ListFilterTerm, LookupRow } from '@formancy/data-client'
import { conditionText } from '@formancy/data-client'
import { createPortal } from 'react-dom'
import { draftOf, edited, termOf } from './filter-draft.js'
import { composing, FilterValues } from './filter-values.js'
import { useLookupSearch } from './use-lookup-search.js'
import type { LookupFind } from './use-lookup-search.js'

/*
 * A column's filter, opened from its header (0205): a small dialog under
 * the header, holding the controls that fit the column's values
 * (filter-values.tsx) and the column's condition as they show it.
 *
 * Only Done, Enter and Clear change the filter. Escape and Close give up
 * what was typed and give the keyboard back to the header; so does a press
 * outside, which leaves the keyboard where it pressed. Tab goes round inside
 * it. It is no modal dialog: the grid behind it can be seen and pressed.
 *
 * It is drawn over the page and not in the grid, whose header would cut it
 * off, and where no rule of the page's stylesheet reaches: in the header's
 * own `<main>`, so it is in the page's landmarks as the header is.
 */

/** What the panel keeps from the window's edges, and stands off its header, in CSS pixels. */
const MARGIN = 16
const GAP = 4
/** The widest the panel is: narrower only in a window that has no room for it. */
const WIDEST = 320
/** The least room under a header for the panel to open there, where there is more above it. */
const ROOM = 320

/** Where the panel stands for a header at `box`: under it, or over it where there is more room; from the header's left edge, or as near it as keeps the panel in the window. */
function placeOf(box: DOMRect): CSSProperties {
  const under = window.innerHeight - box.bottom - GAP - MARGIN
  const over = box.top - GAP - MARGIN
  const below = under >= ROOM || under >= over
  const width = Math.min(WIDEST, window.innerWidth - 2 * MARGIN)
  return {
    width: `${String(width)}px`,
    left: `${String(Math.max(MARGIN, Math.min(box.left, window.innerWidth - MARGIN - width)))}px`,
    ...(below ? { top: `${String(box.bottom + GAP)}px` } : { bottom: `${String(window.innerHeight - box.top + GAP)}px` }),
    maxHeight: `${String(Math.max(0, below ? under : over))}px`,
  }
}

export interface FilterPanelProps {
  field: LineField
  /** Whose clock a time's whole days are on; null for any other column. */
  days?: FilterDays | null
  /** The condition the column has. */
  term: ListFilterTerm | undefined
  /** `term` in the chips' words, for one the controls cannot show. */
  said: string | null
  /** The column's header, which the panel stands by. */
  anchor: Element
  /** A lookup's records by their labels. */
  records?: LookupFind | undefined
  /** The column's condition from here on, null for none, and the records picked for it, which the page has yet to hear of. */
  onApply: (term: ListFilterTerm | null, picked: readonly LookupRow[]) => void
  /** The panel is done with: `back`, the keyboard goes to the header, or `left`, it is where a press outside put it. */
  onClose: (how: 'back' | 'left') => void
}

export function FilterPanel({ field, days = null, term, said, anchor, records, onApply, onClose }: FilterPanelProps): ReactElement {
  const idBase = useId()
  const panel = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState(() => draftOf(field, term))
  const [touched, setTouched] = useState(false)
  const [problem, setProblem] = useState<{ at: 'text' | 'from' | 'to'; message: string } | null>(null)
  const [picked, setPicked] = useState<readonly LookupRow[]>([])
  const lookup = useLookupSearch(records)
  // A filter changed elsewhere -- a chip, a view -- is what a panel nobody
  // has typed in shows; typing in it is kept. Followed while rendering,
  // React's way to follow a value.
  const now = JSON.stringify(term ?? null)
  const [followed, setFollowed] = useState(now)
  if (followed !== now) {
    setFollowed(now)
    if (!touched) setDraft(draftOf(field, term))
  }

  const [place, setPlace] = useState<CSSProperties>(() => placeOf(anchor.getBoundingClientRect()))
  useEffect(() => {
    let frame = 0
    // In the next frame: AG Grid moves its header after its rows have scrolled.
    const follow = (event: Event): void => {
      if (event.target instanceof Node && panel.current?.contains(event.target) === true) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setPlace(placeOf(anchor.getBoundingClientRect())))
    }
    window.addEventListener('scroll', follow, true)
    window.addEventListener('resize', follow)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', follow, true)
      window.removeEventListener('resize', follow)
    }
  }, [anchor])

  // A box to type in, or the first value ticked, or the first there is, or the choice made: before the paint, so no key
  // pressed as the panel appears is the header's.
  useLayoutEffect(() => {
    const first = (selector: string): HTMLElement | null => panel.current?.querySelector<HTMLElement>(selector) ?? null
    const control =
      first('input:not([type="radio"], [type="checkbox"])') ??
      first('input[type="checkbox"]:checked') ??
      first('input[type="checkbox"]') ??
      first('input:checked')
    control?.focus()
  }, [])

  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const pressed = (event: PointerEvent): void => {
      const target = event.target instanceof Element ? event.target : null
      if (target === null || panel.current?.contains(target) === true) return
      // The button that opened it closes it itself.
      if (anchor.contains(target) && target.closest('button') !== null) return
      close.current('left')
    }
    document.addEventListener('pointerdown', pressed, true)
    return () => document.removeEventListener('pointerdown', pressed, true)
  }, [anchor])

  function done(): void {
    const read = termOf(field, draft)
    if (!read.ok) {
      setProblem(read)
      panel.current?.querySelector<HTMLElement>(`#${CSS.escape(`${idBase}-${read.at}`)}`)?.focus()
      return
    }
    // The same values in another order are the same condition (0206), and ask the server for nothing.
    const [before, after] = [term ?? null, read.term].map((each) => (each === null ? '' : conditionText(each)))
    const named = read.term?.op === 'equals' ? [read.term.value] : read.term?.op === 'any-of' ? read.term.values : []
    if (before !== after)
      onApply(
        read.term,
        picked.filter((row) => named.includes(row.token)),
      )
    onClose('back')
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (composing(event.nativeEvent)) return
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose('back')
      return
    }
    if (event.key !== 'Tab') return
    // Round from the last button to the first and back; between them Tab is
    // the browser's, which also takes it from part to part of a date.
    const buttons = [...(panel.current?.querySelectorAll('button') ?? [])]
    const from = event.shiftKey ? buttons[0] : buttons.at(-1)
    if (event.target !== from) return
    event.preventDefault()
    ;(event.shiftKey ? buttons.at(-1) : buttons[0])?.focus()
  }

  const kept = draft.kept === null ? null : `${said ?? field.label}. Done keeps it; what you set here takes its place.`
  const refusal = problem?.message ?? lookup.refused
  return createPortal(
    <div
      ref={panel}
      className="filter-panel"
      role="dialog"
      aria-labelledby={`${idBase}-title`}
      aria-describedby={kept === null ? undefined : `${idBase}-kept`}
      style={place}
      onKeyDown={keyDown}
    >
      <div className="filter-panel-head">
        <p className="filter-panel-title" id={`${idBase}-title`}>
          {`Filter ${field.label}`}
        </p>
        <button type="button" className="button quiet" onClick={() => onClose('back')}>
          Close
        </button>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          done()
        }}
        noValidate
      >
        {kept === null ? null : (
          <p className="hint" id={`${idBase}-kept`}>
            {kept}
          </p>
        )}
        <FilterValues
          idBase={idBase}
          field={field}
          days={days}
          draft={draft}
          refused={problem?.at ?? null}
          onEdit={(change) => {
            setDraft((last) => edited(last, change))
            setTouched(true)
            setProblem(null)
          }}
          lookup={lookup}
          picked={picked}
          onPick={(row) => setPicked((last) => [...last.filter((each) => each.token !== row.token), row])}
        />
        <p role="status" className="status filter-problem" data-kind="refused" id={`${idBase}-problem`} aria-labelledby={`${idBase}-title`}>
          {refusal ?? ''}
        </p>
        <div className="actions">
          {term === undefined ? null : (
            <button
              type="button"
              className="button"
              onClick={() => {
                onApply(null, [])
                onClose('back')
              }}
            >
              Clear
            </button>
          )}
          <button type="submit" className="primary">
            Done
          </button>
        </div>
      </form>
    </div>,
    anchor.closest('main') ?? document.body,
  )
}
