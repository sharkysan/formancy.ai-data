import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import type { FilterDays, LineField, ListFilterTerm, LookupRow } from '@formancy/data-client'
import { conditionText } from '@formancy/data-client'
import { createPortal } from 'react-dom'
import { draftOf, edited, termOf } from './filter-draft.js'
import { FilterValues } from './filter-values.js'
import { t } from './say.js'
import { useLookupSearch } from './use-lookup-search.js'
import type { LookupFind } from './use-lookup-search.js'
import { useOver } from './use-over.js'
import type { CloseHow } from './use-over.js'

/*
 * A column's filter, opened from its header (0205): a small dialog under
 * the header, holding the controls that fit the column's values
 * (filter-values.tsx) and the column's condition as they show it.
 *
 * Only Done, Enter and Clear change the filter. Escape, Close and a press
 * outside give up what was typed; where the panel stands and what its keys
 * do is use-over.ts's, which Display shares (0210).
 *
 * It is drawn over the page and not in the grid, whose header would cut it
 * off, and where no rule of the page's stylesheet reaches: in the header's
 * own `<main>`, so it is in the page's landmarks as the header is.
 */

/** The widest the panel is, in CSS pixels: narrower only in a window that has no room for it. */
const WIDEST = 320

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
  /** The panel is done with: `back`, the keyboard goes to the header. */
  onClose: (how: CloseHow) => void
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

  const { place, keyDown } = useOver({ panel, anchor, widest: WIDEST, onClose })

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

  const kept = draft.kept === null ? null : t('{condition}. Done keeps it; what you set here takes its place.', { condition: said ?? field.label })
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
          {t('Filter {column}', { column: field.label })}
        </p>
        <button type="button" className="button quiet" onClick={() => onClose('back')}>
          {t('Close')}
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
              {t('Clear|a filter')}
            </button>
          )}
          <button type="submit" className="primary">
            {t('Done')}
          </button>
        </div>
      </form>
    </div>,
    anchor.closest('main') ?? document.body,
  )
}
