import type { ReactElement } from 'react'
import { IMPORT_CSV, spoken } from './lines-said.js'
import { t } from './say.js'
import type { Lines } from './use-lines.js'

/*
 * Import CSV (0185), in the Records panel's head after Download CSV, where
 * the form serves this person a create from a file's lines, and the polite
 * live region a run speaks through. Only this button and Do not import say
 * "import": a published version's import is another thing here (0062).
 *
 * The live region is in the page from the button on, before it speaks,
 * and out of sight: what it says the region shows too. It holds the same
 * text through every page of a check or of the creates, so it speaks only
 * when one starts, stops or ends (`spoken`), never a hundred times for a
 * long file. Named by the button, as Download CSV's line is by its own, so
 * no suite takes it for the grid's line.
 */
export function LinesButton({ lines, idBase }: { lines: Lines; idBase: string }): ReactElement | null {
  if (!lines.offered) return null
  // Pressed while the region is open, it takes the keyboard to the step's heading again, never closes it: no disclosure's state to say.
  return (
    <>
      <button type="button" className="button" id={`${idBase}-button`} ref={lines.buttonRef} onClick={lines.open}>
        {t(IMPORT_CSV)}
      </button>
      <p role="status" id={`${idBase}-said`} className="lines-said" aria-labelledby={`${idBase}-button`}>
        {spoken(lines.run, lines.noun)}
      </p>
    </>
  )
}
