import type { ReactElement } from 'react'
import type { Page } from './page.js'
import { t } from './say.js'

/**
 * The way to the other page (0210), one press, at the foot of Forms over
 * Density: from the classic page always, and from the everyday one while no
 * form is open, whose bar would hold Display. One button in both, so the
 * keyboard stays on it.
 */
export function PageChoice({ id, page, onPage }: { id: string; page: Page; onPage: (page: Page) => void }): ReactElement {
  const other: Page = page === 'everyday' ? 'classic' : 'everyday'
  return (
    <button type="button" id={id} className="button quiet" onClick={() => onPage(other)}>
      {t(other === 'everyday' ? 'Everyday page' : 'Classic page')}
    </button>
  )
}
