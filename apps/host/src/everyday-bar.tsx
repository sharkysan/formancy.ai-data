import type { ReactElement, ReactNode, RefObject } from 'react'
import { Display } from './display.js'
import type { Laying } from './display.js'

/**
 * The everyday page's one bar (0210): the form's title, which names the page,
 * then what is done with its records in the order it is reached for -- the
 * views, the search, the filter as text, Display -- and New at its end. The
 * page draws it once: over the records and the record while the records are
 * shown, by the Records panel, whose controls are in it; and by the form's
 * page itself, title and Display alone, where a layout shows a record in
 * their place.
 */
export function EverydayBar({
  title,
  headingRef,
  laying,
  display,
  end,
  children,
}: {
  title: string
  headingRef: (element: HTMLHeadingElement | null) => void
  laying: Laying
  /** What the records add to Display: their columns, their shape. */
  display?: ReactNode
  /** What the bar ends with: New. */
  end?: ReactNode
  children?: ReactNode
}): ReactElement {
  return (
    <div className="bar">
      <h2 id="form-heading" className="bar-title" tabIndex={-1} ref={headingRef}>
        {title}
      </h2>
      {children}
      <span className="bar-end">
        <Display laying={laying}>{display}</Display>
        {end}
      </span>
    </div>
  )
}

/** One element under two refs: the bar's title is the form's heading, and where the keyboard goes when it is sent to the records. */
export function bothRefs(...refs: ReadonlyArray<RefObject<HTMLHeadingElement | null>>): (element: HTMLHeadingElement | null) => void {
  return (element) => {
    for (const ref of refs) ref.current = element
  }
}
