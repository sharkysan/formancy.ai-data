import type { ReactElement } from 'react'
import { creatableOf } from './lines-flow.js'
import { LinesDownload } from './lines-download.js'
import { LinesGrid } from './lines-grid.js'
import { CHANGE_COLUMNS, columnsSaid, CREATE_THEM, DO_NOT_IMPORT, DOWNLOAD_REFUSED, refusedSaid } from './lines-said.js'
import { t } from './say.js'
import type { Lines } from './use-lines.js'

/*
 * The preview of a run of a CSV file's lines (0185): what will be written,
 * before anything is. Under the question its heading asks -- "Create 1,190
 * Order records?" -- and the line that says what was read, that nothing is
 * written yet and that each line is created on its own:
 *
 * - **what each column does**: written to a field, by its heading, or not
 *   written, in the server's sentence -- nothing in the file dropped
 *   unsaid;
 * - **the refused lines**, each by its number and every field's error in
 *   the server's words, the field by its heading;
 * - **the lines**, in a read-only grid whose last column says what each
 *   will be (lines-grid.tsx);
 * - **Create them**, where a line can be created, and Do not import the
 *   next Tab, as a confirmation's Keep is (0174); Change the columns; and
 *   Download the refused lines, a file of them with why, to mend and
 *   choose again.
 *
 * Create them sends the lines the check passed, once: the run leaves the
 * preview as it is pressed, so a second press, before the page is drawn
 * again, finds nothing to send (lines-flow.ts).
 */
export function LinesPreview({ lines, idBase }: { lines: Lines; idBase: string }): ReactElement | null {
  const { run, headings } = lines
  if (run.state !== 'preview') return null
  const names = run.mapping.columns.map((column) => column.name)
  const columns = columnsSaid(run.columns ?? [], names, headings)
  const refused = refusedSaid(run, headings)
  const creatable = creatableOf(run).length > 0
  return (
    <>
      {columns.length === 0 ? null : (
        <>
          <h5 id={`${idBase}-columns-heading`} className="lines-subheading">
            {t('What each column does')}
          </h5>
          <ul className="notice-list" aria-labelledby={`${idBase}-columns-heading`}>
            {columns.map((said, index) => (
              <li key={names[index] ?? said}>{said}</li>
            ))}
          </ul>
        </>
      )}
      {refused.length === 0 ? null : (
        <>
          <h5 id={`${idBase}-refused-heading`} className="lines-subheading">
            {t('The refused lines')}
          </h5>
          <ul className="notice-list" aria-labelledby={`${idBase}-refused-heading`}>
            {refused.map(({ line, said }) => (
              <li key={line}>{said}</li>
            ))}
          </ul>
        </>
      )}
      <LinesGrid run={run} headings={headings} names={names} idBase={idBase} />
      <div className="notice-actions">
        {creatable ? (
          <button type="button" className="primary" onClick={() => lines.runner.create()}>
            {t(CREATE_THEM)}
          </button>
        ) : null}
        <button type="button" className="button" onClick={lines.close}>
          {t(DO_NOT_IMPORT)}
        </button>
        <button type="button" className="button" onClick={() => lines.runner.changeColumns()}>
          {t(CHANGE_COLUMNS)}
        </button>
        {refused.length === 0 ? null : <LinesDownload run={run} headings={headings} label={t(DOWNLOAD_REFUSED)} idBase={`${idBase}-refused`} />}
      </div>
    </>
  )
}
