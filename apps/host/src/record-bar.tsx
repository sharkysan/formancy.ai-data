import { useState } from 'react'
import type { FormEvent, ReactElement, RefObject } from 'react'
import { t, tNodes } from './say.js'

/**
 * Opening a record by its token: a tool few need beside the grid, one of
 * the demo's controls (demo-tools.tsx, 0146), which open themselves when a
 * Load is refused, so the refusal is seen (UX-SPEC D10). The guide's "No
 * such record." step needs it, and so does a person handed a token by
 * somebody else.
 *
 * Records are addressed by token only (0012, 0029), and the page names them
 * by their keys (0218), so the field says how the one is typed from the
 * other. Load goes through the unsaved-changes guard: it replaces the forms
 * on screen.
 */
export function RecordBar({
  refusal,
  loadRef,
  onLoad,
}: {
  /** The server's sentence for the last Load, in an alert under the tool. */
  refusal: string | null
  loadRef: RefObject<HTMLButtonElement | null>
  onLoad: (token: string) => void
}): ReactElement {
  const [record, setRecord] = useState('')

  function load(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    onLoad(record.trim())
  }

  return (
    <div className="token-open">
      <form className="record-bar" onSubmit={load}>
        <label htmlFor="record-token">{t('Record token')}</label>
        <input
          id="record-token"
          type="text"
          autoComplete="off"
          spellCheck={false}
          aria-describedby="record-token-example"
          value={record}
          onChange={(event) => setRecord(event.target.value)}
        />
        <button type="submit" className="button" ref={loadRef}>
          {t('Load')}
        </button>
        <p id="record-token-example" className="hint">
          {tNodes('For example {one} for the record called 38, or {two} for the one called 1, 2.', { one: <code>k1:38</code>, two: <code>k1:1,2</code> })}
        </p>
      </form>
      {refusal === null ? null : (
        <p role="alert" className="problem-box">
          {refusal}
        </p>
      )}
    </div>
  )
}
