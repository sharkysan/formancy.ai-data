import { createContext, useContext, useEffect, useLayoutEffect, useRef } from 'react'
import type { ReactElement } from 'react'
import type { IHeaderParams, SuppressHeaderKeyboardEventParams } from 'ag-grid-community'
import { HeaderFilterContext } from './header-filter.js'
import { t } from './say.js'

/*
 * The inside of a filterable column's header (0205): the column's name and
 * a funnel, which opens the column's filter panel (use-filter-panel.tsx).
 * The header around it is AG Grid's -- its sort, its edge, its keys -- so a
 * press on the name still sorts, and one on the funnel does not, by a mouse
 * or a finger.
 *
 * The header is the grid's one stop for the keyboard, so the funnel is out
 * of the Tab order and Alt+Down on the header presses it: the key AG Grid
 * itself opens a header's menu with, and the page has none.
 *
 * Nothing of the page's stylesheet reaches into a grid: the funnel is drawn
 * by its own style attribute, in the room's variables (grid-theme.ts).
 */

/** A grid's panel, as its headers press it: the column whose panel is open, if any, and a press on one's funnel. */
export interface FunnelControl {
  open: string | null
  toggle: (colId: string, header: Element) => void
}

export const FunnelContext = createContext<FunnelControl | null>(null)

/** The funnel's side, in CSS pixels: the least a target may be (WCAG 2.5.8). What it takes of a header's floor is widths.ts's. */
export const FUNNEL = 24

const LOOK = { inside: { display: 'flex', alignItems: 'center', gap: '4px' } } as const

export function HeaderCell({ displayName, column, eGridHeader }: Pick<IHeaderParams, 'displayName' | 'column' | 'eGridHeader'>): ReactElement {
  const headers = useContext(HeaderFilterContext)
  const funnels = useContext(FunnelContext)
  const colId = column.getColId()
  const filtered = headers?.filter.some((term) => term.field === colId) === true
  const open = funnels?.open === colId
  // A header is named from what is in it, "Amount Filter Amount", which is
  // read with every cell of the column: named for the column alone, and its
  // key said with it, on the element AG Grid hands over for that.
  useLayoutEffect(() => {
    eGridHeader.setAttribute('aria-label', displayName)
    eGridHeader.setAttribute('aria-keyshortcuts', 'Alt+ArrowDown')
    return () => {
      eGridHeader.removeAttribute('aria-label')
      eGridHeader.removeAttribute('aria-keyshortcuts')
    }
  }, [eGridHeader, displayName])
  // AG Grid sorts from a finger's touch it hears on the header, and prevents
  // the click that would follow, so the funnel would never be pressed on a
  // phone (0216). Heard here first, on the button itself: React hears a
  // touch only at the page's root, after the header has.
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const funnel = button.current
    const keep = (touch: TouchEvent): void => touch.stopPropagation()
    funnel?.addEventListener('touchstart', keep, { passive: true })
    return () => funnel?.removeEventListener('touchstart', keep)
  }, [])
  const name = t('Filter {column}', { column: displayName })
  return (
    <span style={LOOK.inside}>
      <span>{displayName}</span>
      <button
        type="button"
        ref={button}
        tabIndex={-1}
        title={name}
        aria-label={filtered ? t('Filter {column}, filtered', { column: displayName }) : name}
        aria-haspopup="dialog"
        aria-expanded={open}
        style={{
          flex: 'none',
          width: `${String(FUNNEL)}px`,
          height: `${String(FUNNEL)}px`,
          padding: 0,
          border: '1px solid transparent',
          borderRadius: '6px',
          background: open ? 'var(--chosen)' : 'transparent',
          color: filtered ? 'var(--client)' : 'inherit',
          cursor: 'pointer',
        }}
        // AG Grid sorts from a click it hears on the header around this.
        onClick={(event) => {
          event.stopPropagation()
          funnels?.toggle(colId, eGridHeader)
        }}
      >
        <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 14 14" style={{ display: 'block', margin: 'auto' }}>
          <path d="M1 2h12L8.5 7.5V12l-3 1V7.5z" fill={filtered ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      </button>
    </span>
  )
}

/** Alt+Down on a filterable column's header: its funnel pressed, and the key kept from AG Grid. Every other key is AG Grid's. */
export function funnelKey({ event }: SuppressHeaderKeyboardEventParams): boolean {
  if (event.key !== 'ArrowDown' || !event.altKey) return false
  event.preventDefault()
  if (event.target instanceof Element) event.target.closest('[role="columnheader"]')?.querySelector('button')?.click()
  return true
}
