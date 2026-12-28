import type { ReactElement, RefObject } from 'react'
import { listed, t } from './say.js'
import type { TypedSearch } from './use-typed-search.js'

/**
 * Search over a form's records (0199): applied once the typing stops, or at
 * once by Enter, never per keystroke. What it looks in -- the server's
 * `list.searchable`, by their labels -- is said under the box, or, in the
 * everyday page's bar (0210), heard with it and shown by nothing: the bar
 * is one row. On a phone its name stands in the box, until something is
 * typed there (0238).
 */
export function RecordsSearch({
  box,
  searchable,
  searchRef,
  bar = false,
  phone = false,
}: {
  box: TypedSearch
  searchable: readonly string[]
  searchRef: RefObject<HTMLInputElement | null>
  /** Drawn in the everyday page's bar. */
  bar?: boolean
  /** Drawn there on a phone: its label is heard and not seen. */
  phone?: boolean
}): ReactElement {
  return (
    <div className="search-block">
      <form
        role="search"
        aria-label={t('Search records')}
        className="search"
        onSubmit={(event) => {
          event.preventDefault()
          box.submit()
        }}
      >
        <label htmlFor="search">{t('Search')}</label>
        <input
          id="search"
          type="text"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder={phone ? t('Search') : undefined}
          aria-describedby="search-hint"
          ref={searchRef}
          value={box.typed}
          onChange={(event) => box.type(event.target.value)}
        />
      </form>
      <p className={bar ? 'unseen' : 'hint search-hint'} id="search-hint">
        {t('Looks in {fields}.', { fields: listed(searchable) })}
      </p>
    </div>
  )
}
