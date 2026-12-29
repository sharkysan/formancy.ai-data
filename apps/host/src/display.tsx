import { useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { DENSITIES, DENSITY_LABELS } from './density.js'
import { LAYOUT_LABELS, LAYOUTS } from './layout.js'
import type { Layout } from './layout.js'
import { FrameContext, PAGE_LABELS, PAGES } from './page.js'
import { t } from './say.js'
import { Segmented } from './segmented.js'
import { useOver } from './use-over.js'
import type { CloseHow } from './use-over.js'

/** What a form's page is laid out as, and the way to lay it out otherwise. */
export interface Laying {
  layout: Layout
  onLayout: (layout: Layout) => void
  /** The window draws Side by side stacked, which Display says. */
  note: boolean
  /** The demo's controls, last in Display (0239): what tries the module out, and no way the page is drawn. */
  demo: ReactNode
}

/** The id of the button, which the keyboard goes to when the page becomes Everyday. */
export const DISPLAY_BUTTON = 'display-button'

/** The widest the dialog is: as wide as a column's line in Columns needs. */
const WIDEST = 560

/**
 * Display (0210): how the everyday page is drawn, in one place -- which page
 * it is, how close together, how the records and the record are laid out,
 * and what the records add: their columns, and a tree where the form has
 * one. Last the demo's controls (0239), whose Load moves the keyboard to
 * the record it opens: Display is then done with. Each takes effect as it
 * is chosen.
 */
export function Display({ laying, children }: { laying: Laying; children?: ReactNode }): ReactElement {
  const button = useRef<HTMLButtonElement>(null)
  const [anchor, setAnchor] = useState<Element | null>(null)
  return (
    <>
      <button
        type="button"
        id={DISPLAY_BUTTON}
        className="button"
        ref={button}
        aria-haspopup="dialog"
        aria-expanded={anchor !== null}
        onClick={(event) => setAnchor(anchor === null ? event.currentTarget : null)}
      >
        {t('Display')}
      </button>
      {anchor === null ? null : (
        <DisplayPanel
          laying={laying}
          anchor={anchor}
          onClose={(how) => {
            setAnchor(null)
            if (how === 'back') button.current?.focus()
          }}
        >
          {children}
        </DisplayPanel>
      )}
    </>
  )
}

function DisplayPanel({
  laying,
  anchor,
  onClose,
  children,
}: {
  laying: Laying
  anchor: Element
  onClose: (how: CloseHow) => void
  children?: ReactNode
}): ReactElement {
  const idBase = useId()
  const panel = useRef<HTMLDivElement>(null)
  const { page, onPage, density, onDensity } = useContext(FrameContext)
  const { place, keyDown } = useOver({ panel, anchor, widest: WIDEST, fills: true, onClose })
  const done = useRef(onClose)
  done.current = onClose
  useEffect(() => {
    const moved = (event: FocusEvent): void => {
      if (event.target instanceof Node && panel.current?.contains(event.target) === false && !anchor.contains(event.target)) done.current('left')
    }
    document.addEventListener('focusin', moved)
    return () => document.removeEventListener('focusin', moved)
  }, [anchor])
  useLayoutEffect(() => {
    panel.current?.querySelector<HTMLElement>('input:checked')?.focus()
  }, [])
  return createPortal(
    <div ref={panel} className="over display" role="dialog" aria-labelledby={`${idBase}-title`} style={place} onKeyDown={keyDown}>
      <div className="over-head">
        <p className="over-title" id={`${idBase}-title`}>
          {t('Display')}
        </p>
        <button type="button" className="button quiet" onClick={() => onClose('back')}>
          {t('Close')}
        </button>
      </div>
      <Segmented
        legend={t('Density')}
        name={`${idBase}-density`}
        className="display-choice"
        options={DENSITIES.map((value) => ({ value, label: t(DENSITY_LABELS[value]) }))}
        value={density}
        onChange={onDensity}
      />
      <Segmented
        legend={t('Layout')}
        name={`${idBase}-layout`}
        className="display-choice"
        options={LAYOUTS.map((value) => ({ value, label: t(LAYOUT_LABELS[value]) }))}
        value={laying.layout}
        onChange={laying.onLayout}
        describedBy={laying.note ? `${idBase}-note` : undefined}
      >
        {laying.note ? (
          <p className="hint" id={`${idBase}-note`}>
            {t('In a window this narrow, Side by side is drawn stacked.')}
          </p>
        ) : null}
      </Segmented>
      {children}
      <Segmented
        legend={t('Page|of the two')}
        name={`${idBase}-page`}
        className="display-choice"
        options={PAGES.map((value) => ({ value, label: t(PAGE_LABELS[value]) }))}
        value={page}
        onChange={onPage}
      />
      {laying.demo}
      <div className="actions">
        <button type="button" className="button" onClick={() => onClose('back')}>
          {t('Done')}
        </button>
      </div>
    </div>,
    anchor.closest('main') ?? document.body,
  )
}
