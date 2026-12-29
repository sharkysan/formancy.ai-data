import { describe, expect, test } from 'vitest'
import { askedLanguage, LANGUAGE_LIMIT, languageProblem, nearest } from './language.js'

/*
 * The language a form's names are asked for in (0242): what a request may
 * say, what a translation is kept under, and which translation answers.
 */

describe('the language of a request', () => {
  // A browser's own tags, passed on as they are: one refused would leave
  // its person without their forms.
  test('is any language tag, a browser’s own among them, and none where it is left out', () => {
    expect(askedLanguage(undefined)).toEqual({ ok: true, language: undefined })
    for (const tag of ['de', 'de-CH', 'DE-ch', 'gsw', 'zh-Hant-TW', 'es-419', 'de-DE-u-co-phonebk']) {
      expect(askedLanguage(tag), tag).toEqual({ ok: true, language: tag })
    }
  })

  // Anything else is a mistake said, never read as no language: `?language=`
  // and a header's list with weights would otherwise answer in English
  // without a word. And a tag has a length: one of a million parts would be
  // looked up a million times. Watched failing with the limit left out.
  test('is refused where it is no tag, two of them, or longer than any tag', () => {
    for (const given of ['', ' de', 'de_CH', 'de,en;q=0.8', 'd', '*', 'de-', ['de', 'en'], 7, null, `de${'-a'.repeat(LANGUAGE_LIMIT)}`]) {
      expect(askedLanguage(given), JSON.stringify(given)).toMatchObject({ ok: false, code: 'invalid-request' })
    }
  })
})

describe('the language of a translation', () => {
  // One spelling: `DE` beside `de` would be two entries for one language,
  // and which of them answered would be the order they were stored in.
  test('is a language, or a language and a region, in the spelling BCP 47 recommends', () => {
    for (const tag of ['de', 'gsw', 'de-CH', 'es-419']) expect(languageProblem(tag), tag).toBeNull()
    for (const tag of ['DE', 'de-ch', 'de_CH', 'de-Latn-CH', 'german', '', 7, undefined])
      expect(languageProblem(tag), String(tag)).toMatch(/^must be a language/)
  })
})

describe('the translation that answers', () => {
  const KEPT = [{ language: 'de' }, { language: 'fr' }, { language: 'de-CH' }]
  const asked = (tag: string) => nearest(KEPT, tag).map(({ language }) => language)

  // The person's region first, then their language, and never another
  // region's: a Swiss reader of a form with German alone reads German.
  test('is the one of the whole tag first, then of the language', () => {
    expect(asked('de-CH')).toEqual(['de-CH', 'de'])
    expect(asked('DE-ch')).toEqual(['de-CH', 'de'])
    expect(asked('de-CH-1996')).toEqual(['de-CH', 'de'])
    expect(asked('de-AT')).toEqual(['de'])
    expect(asked('de')).toEqual(['de'])
    expect(asked('it-CH')).toEqual([])
    expect(asked('d')).toEqual([])
  })
})
