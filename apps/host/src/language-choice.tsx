import type { ReactElement } from 'react'
import { LANGUAGES, language } from './language.js'
import type { Language } from './language.js'
import { t } from './say.js'

/** The id of the choice, which the keyboard goes back to once the workspace is drawn in another language. */
export const LANGUAGE_CHOICE = 'language-choice'

/**
 * The language the page speaks (0241): over Sign out, beside who is signed
 * in, and on the sign-in page. Each language is named in itself and marked
 * as itself, so that whoever reads only that one finds it and hears it said
 * right. Drawn nowhere where the page is offered in one.
 */
export function LanguageChoice({ offered, onLanguage }: { offered: readonly Language[]; onLanguage: (chosen: Language) => void }): ReactElement | null {
  if (offered.length < 2) return null
  return (
    <select
      id={LANGUAGE_CHOICE}
      className="language"
      aria-label={t('Language')}
      value={language()}
      onChange={(event) => {
        const chosen = offered.find((code) => code === event.target.value)
        if (chosen !== undefined) onLanguage(chosen)
      }}
    >
      {LANGUAGES.filter(({ code }) => offered.includes(code)).map(({ code, name }) => (
        <option key={code} value={code} lang={code}>
          {name}
        </option>
      ))}
    </select>
  )
}
