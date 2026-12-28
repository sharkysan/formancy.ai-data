import type { ReactElement } from 'react'
import { notCreatedOf } from './lines-file.js'
import { LinesDownload } from './lines-download.js'
import { CHECK_THEM, CLOSE, CONTINUE, DOWNLOAD_NOT_CREATED, outcomeSaid } from './lines-said.js'
import { t } from './say.js'
import type { Lines } from './use-lines.js'

/*
 * What became of each line of a run of a CSV file's lines (0185), once the
 * creates stopped, ended or lost an answer. Under the heading the keyboard
 * is taken to, and the line that says how many were created of how many:
 *
 * - each line not created, by its number, in the server's words -- a
 *   field by its heading, a trigger's reason said as the database's own
 *   (0156) -- or what Check them found of it;
 * - said together, the lines in doubt, those only a search can settle,
 *   and those not sent, which Continue sends.
 *
 * Stopped -- by Stop, or a page refused whole in the server's words --
 * offers Continue where lines are left to send, Download the lines not
 * created, and Close; done, the download where a line was not created, and
 * Close. In doubt, Check them alone, until no line is: sending the next
 * page would make none of them known, and the guard holds the region until
 * then. A second press of Check them while it reads sends nothing.
 */
export function LinesOutcome({ lines, idBase }: { lines: Lines; idBase: string }): ReactElement | null {
  const { run, runner, headings } = lines
  if (run.state !== 'stopped' && run.state !== 'done' && run.state !== 'in-doubt') return null
  const said = outcomeSaid(run, headings)
  const notCreated = notCreatedOf(run, headings).size > 0
  return (
    <>
      {said.lines.length === 0 ? null : (
        <ul id={`${idBase}-each`} className="notice-list">
          {said.lines.map(({ line, said: text }) => (
            <li key={line}>{text}</li>
          ))}
        </ul>
      )}
      {said.groups.map((group) => (
        <p key={group} className="notice-text">
          {group}
        </p>
      ))}
      <div className="notice-actions">
        {run.state === 'in-doubt' ? (
          <button type="button" className="primary" aria-disabled={run.reading ? 'true' : undefined} onClick={() => runner.checkDoubt()}>
            {t(CHECK_THEM)}
          </button>
        ) : (
          <>
            {run.state === 'stopped' && run.remaining.length > 0 ? (
              <button type="button" className="primary" onClick={() => runner.resume()}>
                {t(CONTINUE)}
              </button>
            ) : null}
            <button type="button" className="button" onClick={lines.close}>
              {t(CLOSE)}
            </button>
            {notCreated ? <LinesDownload run={run} headings={headings} label={t(DOWNLOAD_NOT_CREATED)} idBase={`${idBase}-not-created`} /> : null}
          </>
        )}
      </div>
    </>
  )
}
