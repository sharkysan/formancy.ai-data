import type { ReactElement } from 'react'
import { answeredSaid, CHANGE_COLUMNS, checkedSaid, CONTINUE, DO_NOT_IMPORT, progressOf, STOP } from './lines-said.js'
import { t } from './say.js'
import type { Lines } from './use-lines.js'

/*
 * A check or the creates of a run of a CSV file's lines, a page at a time
 * (0185): a progress bar named for what it counts -- "Checking the lines",
 * "Creating records" -- with the lines answered of how many, and Stop,
 * which stops after the page out: pressed, it says so and waits, and a
 * second press sends nothing. The bar is no live region: the run's own,
 * beside Import CSV, speaks when a check or the creates start, stop or end,
 * never for a page (lines-button.tsx).
 *
 * While the lines are checked, nothing is written, so the region can still
 * be closed, and its columns changed where they were matched by their
 * headers without the step; a check stopped -- by Stop, or a page refused
 * whole -- offers Continue. While the creates are out, Stop alone: the
 * guard holds the region until they are answered.
 */

/** What Stop says once it is pressed, until the page out is answered. */
export const STOPPING = 'Stops once the page out is answered.'

export function LinesProgress({ lines, idBase }: { lines: Lines; idBase: string }): ReactElement | null {
  const { run, runner } = lines
  if (run.state === 'check-stopped') {
    return (
      <div className="notice-actions">
        <button type="button" className="primary" onClick={() => runner.resume()}>
          {t(CONTINUE)}
        </button>
        <button type="button" className="button" onClick={() => runner.changeColumns()}>
          {t(CHANGE_COLUMNS)}
        </button>
        <button type="button" className="button" onClick={lines.close}>
          {t(DO_NOT_IMPORT)}
        </button>
      </div>
    )
  }
  if (run.state !== 'checking' && run.state !== 'creating') return null
  const progress = progressOf(run)
  if (progress === null) return null
  const checking = run.state === 'checking'
  return (
    <>
      <div className="lines-progress">
        <progress id={`${idBase}-progress`} aria-label={progress.name} max={progress.max} value={progress.value} />
        <p className="notice-text">{checking ? checkedSaid(progress.value, progress.max) : answeredSaid(progress.value, progress.max)}</p>
      </div>
      <p id={`${idBase}-stopping`} className="notice-text">
        {run.stopping ? t(STOPPING) : ''}
      </p>
      <div className="notice-actions">
        <button
          type="button"
          className="button"
          aria-disabled={run.stopping ? 'true' : undefined}
          aria-describedby={run.stopping ? `${idBase}-stopping` : undefined}
          onClick={() => runner.stop()}
        >
          {t(STOP)}
        </button>
        {checking && run.matched ? (
          <button type="button" className="button" onClick={() => runner.changeColumns()}>
            {t(CHANGE_COLUMNS)}
          </button>
        ) : null}
        {checking ? (
          <button type="button" className="button" onClick={lines.close}>
            {t(DO_NOT_IMPORT)}
          </button>
        ) : null}
      </div>
    </>
  )
}
