import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, RefObject } from 'react'
import { composing } from './filter-values.js'

/*
 * A small dialog drawn over the page beside the control that opened it: a
 * column's filter under its header (0205), Display under its button (0210).
 * It is no modal: the page behind it can be seen and pressed. Escape and its
 * Close give the keyboard back to what opened it, a press outside leaves it
 * where it pressed, and Tab goes round inside it, whose first and last
 * controls are buttons. Escape is heard with the keyboard nowhere too: a
 * button pressed in Safari takes no focus.
 */

/** What the dialog keeps from the window's edges, and stands off what opened it, in CSS pixels. */
const MARGIN = 16
const GAP = 4
/** The least room under its control for the dialog to open there, where there is more above it. */
const ROOM = 320

/**
 * Where the dialog stands for a control at `box`: under it, or over it where
 * there is more room; from the control's left edge, or as near it as keeps
 * the dialog in the window. One that `fills` a window too narrow for it goes
 * from edge to edge: a strip of the page beside it shows nothing whole.
 */
function placeOf(box: DOMRect, widest: number, fills: boolean): CSSProperties {
  const under = window.innerHeight - box.bottom - GAP - MARGIN
  const over = box.top - GAP - MARGIN
  const below = under >= ROOM || under >= over
  const narrow = window.innerWidth - 2 * MARGIN < widest
  const margin = fills && narrow ? 0 : MARGIN
  const width = Math.min(widest, window.innerWidth - 2 * margin)
  return {
    width: `${String(width)}px`,
    left: `${String(Math.max(margin, Math.min(box.left, window.innerWidth - margin - width)))}px`,
    ...(below ? { top: `${String(box.bottom + GAP)}px` } : { bottom: `${String(window.innerHeight - box.top + GAP)}px` }),
    maxHeight: `${String(Math.max(0, below ? under : over))}px`,
  }
}

/** The dialog is done with: `back`, the keyboard goes to what opened it, or `left`, it is where a press outside put it. */
export type CloseHow = 'back' | 'left'

export function useOver({
  panel,
  anchor,
  widest,
  fills = false,
  onClose,
}: {
  panel: RefObject<HTMLElement | null>
  /** What opened it, which it stands by. */
  anchor: Element
  /** The widest it is, in CSS pixels: narrower only in a window that has no room for it. */
  widest: number
  /** From edge to edge in a window too narrow for that. */
  fills?: boolean
  onClose: (how: CloseHow) => void
}): { place: CSSProperties; keyDown: (event: KeyboardEvent) => void } {
  const [place, setPlace] = useState<CSSProperties>(() => placeOf(anchor.getBoundingClientRect(), widest, fills))
  useEffect(() => {
    let frame = 0
    // In the next frame: AG Grid moves its header after its rows have scrolled.
    const follow = (event: Event): void => {
      if (event.target instanceof Node && panel.current?.contains(event.target) === true) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setPlace(placeOf(anchor.getBoundingClientRect(), widest, fills)))
    }
    window.addEventListener('scroll', follow, true)
    window.addEventListener('resize', follow)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', follow, true)
      window.removeEventListener('resize', follow)
    }
  }, [anchor, panel, widest, fills])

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
    const nowhere = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.target !== document.body || composing(event)) return
      event.preventDefault()
      close.current('back')
    }
    document.addEventListener('pointerdown', pressed, true)
    document.addEventListener('keydown', nowhere)
    return () => {
      document.removeEventListener('pointerdown', pressed, true)
      document.removeEventListener('keydown', nowhere)
    }
  }, [anchor, panel])

  function keyDown(event: KeyboardEvent): void {
    if (composing(event.nativeEvent)) return
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose('back')
      return
    }
    if (event.key !== 'Tab') return
    // Round from the last button to the first and back; between them Tab is
    // the browser's, which also takes it from part to part of a date.
    const buttons = [...(panel.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])].filter((button) => button.closest('[hidden]') === null)
    const from = event.shiftKey ? buttons[0] : buttons.at(-1)
    if (event.target !== from) return
    event.preventDefault()
    ;(event.shiftKey ? buttons.at(-1) : buttons[0])?.focus()
  }
  return { place, keyDown }
}
