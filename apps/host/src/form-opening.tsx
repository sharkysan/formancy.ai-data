import { useContext } from 'react'
import type { ReactElement, RefObject } from 'react'
import type { FormMenuEntry } from '@formancy/data-client'
import { DensityContext, GRID_HEIGHTS } from './density.js'
import { Ring } from './ring.js'
import { t } from './say.js'

/**
 * A form chosen under Forms, until the page can draw it (0231): its title
 * where the form's own will stand, so that it does not move, and under it
 * the lines of a list with no words in them, at the rows' height, so that a
 * second's wait on the server is not a second of blank page. No cell is
 * drawn, since what the columns are is what the page is waiting for.
 *
 * The words come a third of a second late (`opening` in
 * styles/workspace.css): an answer quicker than that is not worth a flash of
 * them. They are in the page from the start, for a screen reader, which
 * hears them once.
 *
 * `refusal`: the server's sentence, in place of the wait.
 */
export function FormOpening({
  entry,
  headingRef,
  refusal = null,
}: {
  entry: FormMenuEntry
  headingRef: RefObject<HTMLHeadingElement | null>
  refusal?: string | null
}): ReactElement {
  const { row } = GRID_HEIGHTS[useContext(DensityContext)]
  return (
    <section className="panel opening" aria-labelledby="form-heading">
      <h2 id="form-heading" className="form-title" tabIndex={-1} ref={headingRef}>
        <span>{entry.title}</span> <code>{entry.id}</code>
      </h2>
      {refusal === null ? (
        <>
          <p role="status" className="status opening-said" data-kind="loading">
            <Ring />
            {t('Opening {title}…', { title: entry.title })}
          </p>
          <div className="opening-rows" aria-hidden="true" style={{ backgroundSize: `100% ${String(row)}px` }} />
        </>
      ) : (
        <p role="alert" className="problem-box">
          {refusal}
        </p>
      )}
    </section>
  )
}
