import { useContext, useState } from 'react'
import type { ReactElement } from 'react'
import { notCreatedFile, notCreatedOf } from './lines-file.js'
import type { LinesChecks } from './lines-flow.js'
import { leftOutSaid } from './lines-said.js'
import { SaveContext } from './save-file.js'
import { t } from './say.js'

/*
 * Download the refused lines, in the preview, and Download the lines not
 * created, after the creates (0185): one file, the header and those lines
 * as the file held them with why in a last column (lines-file.ts), handed
 * to the browser to save as Download CSV's is (save-file.ts). Made in the
 * page from what it holds, so nothing is asked of the server and nothing
 * waits. Its line, a status the button names and is described by, says the
 * file was made, and which lines it leaves out because the reader could not
 * read them -- or, for a header the writer cannot write, why there is none.
 */
export function LinesDownload({
  run,
  headings,
  label,
  idBase,
}: {
  run: LinesChecks
  headings: ReadonlyMap<string, string>
  label: string
  idBase: string
}): ReactElement {
  const save = useContext(SaveContext)
  const [said, setSaid] = useState<{ n: number; text: string } | null>(null)

  function press(): void {
    const made = notCreatedFile(run.file, notCreatedOf(run, headings))
    if (!made.ok) {
      setSaid({ n: (said?.n ?? 0) + 1, text: made.message })
      return
    }
    save(made.file, made.name)
    const left = leftOutSaid(made.left, run.file.name)
    setSaid({ n: (said?.n ?? 0) + 1, text: [t('Made {name}; your browser saves it.', { name: made.name }), ...(left === null ? [] : [left])].join(' ') })
  }

  return (
    <>
      <button type="button" className="button" id={`${idBase}-button`} aria-describedby={`${idBase}-line`} onClick={press}>
        {label}
      </button>
      <p role="status" id={`${idBase}-line`} className="notice-text lines-file-line" aria-labelledby={`${idBase}-button`}>
        {/* A new element each press, so a sentence said again is heard again; the page made the file, so not the server's teal (0146). */}
        {said === null ? '' : <span key={said.n}>{said.text}</span>}
      </p>
    </>
  )
}
