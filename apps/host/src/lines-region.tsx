import type { KeyboardEvent, ReactElement } from 'react'
import { LinesChoose } from './lines-choose.js'
import { LinesColumns } from './lines-columns.js'
import type { LinesRun } from './lines-flow.js'
import { LinesOutcome } from './lines-outcome.js'
import { LinesPreview } from './lines-preview.js'
import { LinesProgress } from './lines-progress.js'
import { headingOf, statusSaid } from './lines-said.js'
import type { Lines } from './use-lines.js'

/*
 * The region of a run of a CSV file's lines (0185), in place under the
 * Records panel's head, as a question over the records chosen is drawn
 * under its bar (0174): no overlay, nothing of the page covered. One region
 * through every step, its heading the step's -- "Create Order records from
 * a CSV file", "Give each column of orders.csv its field", "Check the
 * lines of orders.csv", "Create 1,190 Order records?", "Create 1,190 Order
 * records" -- which the keyboard is taken to at each step (use-lines.ts),
 * described by the line under it, which says where the run is. Under them
 * the step: the file (lines-choose.tsx), the columns (lines-columns.tsx),
 * the check or the creates (lines-progress.tsx), the preview
 * (lines-preview.tsx), or what became of each line (lines-outcome.tsx).
 *
 * Framed as a question in the room's edge while it asks; in the warm colour
 * of a refusal where the server refused the file or a page whole; in teal,
 * what the server did, once records were created, and where lines may
 * have been. Escape is Do not import, or Close, wherever either is: the
 * guard keeps the region open while creates are out or in doubt.
 */

/** The region's frame: a question, a refusal, what the server did, or what may have been done. */
function frameOf(run: LinesRun): string | undefined {
  const created = 'fates' in run ? [...run.fates.values()].some((fate) => fate.kind === 'created') : false
  switch (run.state) {
    case 'refused':
      return undefined
    case 'check-stopped':
      return run.refusal === null ? 'ask' : undefined
    case 'stopped':
      return run.refusal !== null ? undefined : created ? 'done' : 'ask'
    case 'done':
      return created ? 'done' : undefined
    case 'in-doubt':
      return 'unknown'
    default:
      return 'ask'
  }
}

export function LinesRegion({ lines, idBase }: { lines: Lines; idBase: string }): ReactElement | null {
  const { run } = lines
  if (run.state === 'closed') return null
  const status = statusSaid(run)
  const escapes = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    event.preventDefault()
    lines.close()
  }
  return (
    <section
      id={`${idBase}-region`}
      className="notice lines-region"
      data-kind={frameOf(run)}
      aria-labelledby={`${idBase}-heading`}
      ref={lines.regionRef}
      onKeyDown={escapes}
    >
      <h4
        id={`${idBase}-heading`}
        className="notice-heading"
        tabIndex={-1}
        ref={lines.headingRef}
        aria-describedby={status === '' ? undefined : `${idBase}-status`}
      >
        {headingOf(run, lines.noun)}
      </h4>
      {status === '' ? null : (
        <p id={`${idBase}-status`} className="notice-text">
          {status}
        </p>
      )}
      <LinesChoose lines={lines} idBase={`${idBase}-file`} />
      <LinesColumns lines={lines} idBase={idBase} />
      <LinesProgress lines={lines} idBase={idBase} />
      <LinesPreview lines={lines} idBase={idBase} />
      <LinesOutcome lines={lines} idBase={idBase} />
    </section>
  )
}
