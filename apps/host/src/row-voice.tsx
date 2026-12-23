import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { ReactElement } from 'react'

/*
 * What a grid's row says as the keyboard reaches one of its cells -- what
 * Space, Enter and F2 do there (grid-keys.ts) -- heard and not seen, in a
 * polite live region of the page's own beside the grid (0201). AG Grid
 * said it in its own until its release 37, which speaks of Space only
 * where Space selects the row by AG Grid's own hand: here Space is the
 * page's, so AG Grid says nothing of it.
 *
 * It has no role and no name, as AG Grid's has none: a `status` would be
 * one more beside the grid's line, which is the one a person is sent to,
 * and a `<p>` with nothing to say is an empty paragraph before every grid
 * for whoever reads the page line by line.
 */

/**
 * How long the keyboard rests on a cell before its row is said, in
 * milliseconds: an arrow held down passes over rows that nobody hears.
 * The pause AG Grid's own live region takes, which said these words before
 * (`ANNOUNCE_DEBOUNCE`, ag-stack 37.0.0, and 36.2.0's the same).
 */
export const RESTS_MS = 200

export interface RowVoiceHandle {
  /** The row's words once the keyboard rests, over any still waiting; '' for a cell with nothing to say, which empties the region. */
  say(words: string): void
}

/** The region: in the page before it speaks, and each time it does a new element, so the same words said of the next cell are heard again. */
export const RowVoice = forwardRef<RowVoiceHandle, object>(function RowVoice(_, handle): ReactElement {
  const [said, setSaid] = useState({ words: '', time: 0 })
  const waiting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useImperativeHandle(
    handle,
    () => ({
      say(words) {
        clearTimeout(waiting.current)
        waiting.current = setTimeout(() => setSaid((last) => ({ words, time: last.time + 1 })), RESTS_MS)
      },
    }),
    [],
  )
  useEffect(() => () => clearTimeout(waiting.current), [])
  return (
    <div className="row-voice" aria-live="polite" aria-atomic="true">
      {/* A block, so its box is the region's own pixel: a span's is as wide as its words, past the window's edge on a phone. */}
      {said.words === '' ? null : <div key={said.time}>{said.words}</div>}
    </div>
  )
})
