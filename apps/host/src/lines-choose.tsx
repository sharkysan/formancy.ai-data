import type { ReactElement } from 'react'
import { CHOOSE_ANOTHER, DO_NOT_IMPORT, FILE_HINT, FILE_LABEL } from './lines-said.js'
import { t } from './say.js'
import type { Lines } from './use-lines.js'

/*
 * The file of a run of a CSV file's lines (0185): a native file input,
 * "CSV file", described by one hint, so Enter and Space open the browser's
 * chooser in every browser and a screen reader names it -- no drop zone,
 * since every drag needs a keyboard path (formancy.ai 0046) and the input
 * is that path. Choosing reads the file in the browser and sends nothing
 * until it is read. A file the reader refuses is said at once in a status
 * the input is described by, the lines it could not read listed, and the
 * keyboard stays on the input to choose again; the input is emptied each
 * time, so the same file chosen again once mended is read again. A file
 * chosen while another is read, or its columns asked, takes its place.
 *
 * And the columns refused whole by the server, for a reason no mapping
 * mends: said in the region's line, with Choose another file.
 */
/** The name of the status that says why a file is refused: a status of the Records panel's with no name would be taken for its grid's line. */
const FILE_REFUSAL = 'Why the file is refused'

export function LinesChoose({ lines, idBase }: { lines: Lines; idBase: string }): ReactElement | null {
  const { run } = lines
  if (run.state === 'refused') return <ChooseAgain lines={lines} />
  if (run.state !== 'choosing' && run.state !== 'reading') return null
  const refusal = run.state === 'choosing' ? run.refusal : null
  return (
    <>
      <div className="field lines-file">
        <label htmlFor={`${idBase}-input`}>{t(FILE_LABEL)}</label>
        <input
          id={`${idBase}-input`}
          type="file"
          accept=".csv,text/csv"
          aria-describedby={`${idBase}-hint ${idBase}-refusal`}
          aria-invalid={refusal === null ? undefined : 'true'}
          onChange={(event) => {
            const file = event.target.files?.[0]
            // Emptied at once: choosing the same file again, once mended, is a change the browser reports.
            event.target.value = ''
            if (file !== undefined) lines.runner.choose(file, file.name)
          }}
        />
        <p id={`${idBase}-hint`} className="hint">
          {t(FILE_HINT)}
        </p>
        <p role="status" id={`${idBase}-refusal`} className="notice-text lines-refusal" aria-label={t(FILE_REFUSAL)}>
          {refusal?.message ?? ''}
        </p>
        {refusal === null || refusal.lines.length === 0 ? null : (
          <ul className="notice-list">
            {refusal.lines.map(({ line, message }) => (
              <li key={line}>{message}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="notice-actions">
        <button type="button" className="button" onClick={lines.close}>
          {t(DO_NOT_IMPORT)}
        </button>
      </div>
    </>
  )
}

/** The columns refused whole: another file, or none. */
function ChooseAgain({ lines }: { lines: Lines }): ReactElement {
  return (
    <div className="notice-actions">
      <button type="button" className="button" onClick={() => lines.runner.chooseAgain()}>
        {t(CHOOSE_ANOTHER)}
      </button>
      <button type="button" className="button" onClick={lines.close}>
        {t(DO_NOT_IMPORT)}
      </button>
    </div>
  )
}
