import type { ReactElement } from 'react'
import { twice } from './lines-mapping.js'
import { CHECK_LINES, DO_NOT_IMPORT } from './lines-said.js'
import { t } from './say.js'
import type { Lines } from './use-lines.js'

/*
 * The mapping step of a run of a CSV file's lines (0185): each column of
 * the file a native select named by its header -- "Column 3" where it has
 * none, "Name (column 3)" where the file repeats it -- offering Not written
 * and every field the person may write on create, a lookup by its label and
 * by its key, each at what the server's default map gave it
 * (lines-mapping.ts). Native, so the keyboard and a screen reader work it
 * as they work every select, in every browser.
 *
 * A field chosen for two columns is said at each select that chose it --
 * described by the sentence, and invalid -- and Check the lines sends
 * nothing then, taking the keyboard to the first of them instead, where
 * that sentence is read. The server's own problems with the file's columns,
 * where it refused them as they were, are listed above the selects.
 */
export function LinesColumns({ lines, idBase }: { lines: Lines; idBase: string }): ReactElement | null {
  const { run } = lines
  if (run.state !== 'mapping') return null
  const { mapping, problems } = run
  const doubled = twice(mapping)
  const select = (index: number): string => `${idBase}-column-${String(index)}`

  function check(): void {
    const first = [...doubled.keys()][0]
    if (first === undefined) lines.runner.check()
    else document.getElementById(select(first))?.focus()
  }

  return (
    <>
      {problems.length === 0 ? null : (
        <ul id={`${idBase}-problems`} className="notice-list lines-problems">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
      <div className="lines-columns">
        {mapping.columns.map((column, index) => {
          const said = doubled.get(index)
          return (
            <div className="field lines-column" key={select(index)}>
              <label htmlFor={select(index)}>{column.name}</label>
              <select
                id={select(index)}
                value={column.chosen}
                aria-invalid={said === undefined ? undefined : 'true'}
                aria-describedby={said === undefined ? undefined : `${select(index)}-twice`}
                onChange={(event) => lines.runner.pick(index, event.target.value)}
              >
                {mapping.choices.map((choice) => (
                  <option key={choice.id} value={choice.id}>
                    {choice.label}
                  </option>
                ))}
              </select>
              {said === undefined ? null : (
                <p id={`${select(index)}-twice`} className="lines-twice">
                  {said}
                </p>
              )}
            </div>
          )
        })}
      </div>
      <div className="notice-actions">
        <button type="button" className="primary" onClick={check}>
          {t(CHECK_LINES)}
        </button>
        <button type="button" className="button" onClick={lines.close}>
          {t(DO_NOT_IMPORT)}
        </button>
      </div>
    </>
  )
}
