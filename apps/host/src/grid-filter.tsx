import { useMemo, useState } from 'react'
import type { ReactElement } from 'react'
import { flushSync } from 'react-dom'
import type { ListFilterTerm, StateMoves } from '@formancy/data-client'
import { FilterChips, useUndo } from './filter-chips.js'
import { FilterLine } from './filter-line.js'
import { lineFields } from './filter-terms.js'
import type { PanelField } from './filter-terms.js'
import { t } from './say.js'

/*
 * A grid's filter in its toolbar (0205): how a column is filtered, said for
 * the grid too, and the chips that say each condition in words. A condition
 * is set in its column's header (header-cell.tsx) or typed, with every
 * other, as one line, which is behind As text until it is asked for -- by
 * its button or by `/` -- since it is the page's one syntax to learn. The
 * line, the chips and the headers' panels are one filter: each changes it,
 * and each shows it whatever changed it. One per grid, on a row of its own.
 */

/** As text: the button that shows a grid's filter as the line it is typed in, and hides it. */
export function AsText({ idBase, open, onToggle }: { idBase: string; open: boolean; onToggle: (open: boolean) => void }): ReactElement {
  return (
    <button type="button" className="button quiet disclosure" aria-expanded={open} aria-controls={`${idBase}-typed`} onClick={() => onToggle(!open)}>
      <svg aria-hidden="true" focusable="false" width="12" height="12" viewBox="0 0 12 12">
        <path d={open ? 'M2 4l4 4 4-4' : 'M4 2l4 4-4 4'} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {t('As text')}
    </button>
  )
}

export function GridFilter({
  idBase,
  fields,
  moves,
  filter,
  onFilter,
  empty,
  slash = false,
  onLeave,
  typed,
}: {
  idBase: string
  /** The fields the list is filtered by (`panelFields`), offered or not. */
  fields: readonly PanelField[]
  /** The form's state field and its states' labels, which the line offers as values. */
  moves: StateMoves | null
  filter: readonly ListFilterTerm[]
  onFilter: (next: ListFilterTerm[]) => void
  /** Whether the grid's first page under this filter came back with no rows. */
  empty: boolean
  /** Whether `/` opens this grid's line and puts the keyboard on it: the Records grid's. */
  slash?: boolean
  /** Where the keyboard goes when Esc leaves the line. */
  onLeave?: () => void
  /** Whether the line is shown, and showing it, where the everyday page's bar holds As text (0210): the hint is then heard, not seen. */
  typed?: readonly [boolean, (open: boolean) => void]
}): ReactElement {
  const line = useMemo(() => lineFields(fields, moves), [fields, moves])
  const undoing = useUndo(filter, onFilter)
  const own = useState(false)
  const [typing, setTyping] = typed ?? own
  return (
    <div className="filter-block">
      {line.length === 0 ? null : (
        <>
          <div className={typed === undefined ? 'filter-bar' : undefined}>
            <p className={typed === undefined ? 'hint filter-hint' : 'unseen'} id={`${idBase}-hint`}>
              {t('Filter a column by its funnel, or by Alt+Down on its header. On a cell, = keeps the rows with its value.')}
            </p>
            {typed === undefined ? <AsText idBase={idBase} open={typing} onToggle={setTyping} /> : null}
          </div>
          <div id={`${idBase}-typed`} hidden={!typing}>
            <FilterLine
              idBase={`${idBase}-line`}
              fields={line}
              filter={filter}
              onFilter={onFilter}
              onClear={() => undoing.removing([], t('Undo clearing the filter'))}
              slash={slash}
              // At once, in the key's own press: a line still hidden takes no focus.
              onReveal={() => flushSync(() => setTyping(true))}
              {...(onLeave === undefined ? {} : { onLeave })}
            />
          </div>
        </>
      )}
      <FilterChips idBase={idBase} fields={fields} filter={filter} undoing={undoing} empty={empty} />
    </div>
  )
}
