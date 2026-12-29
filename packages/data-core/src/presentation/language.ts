/*
 * The language a form's names are asked for in, and the one a translation
 * of them is in (0242): how each is spelled, and which of a form's
 * translations answers which question.
 *
 * Pure and isomorphic, as the presentation is.
 */

/** The tags a translation is kept under: a language, or a language and a region, each in the one spelling BCP 47 recommends -- `de`, `de-CH`, `es-419`. */
const KEPT = /^[a-z]{2,3}(?:-(?:[A-Z]{2}|[0-9]{3}))?$/

/** What a request may ask in: any language tag by its shape, a browser's own among them -- `de-CH`, `zh-Hant-TW`, `de-DE-u-co-phonebk` -- in whatever case it is written. */
const ASKED = /^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/i

/** The longest tag a request may ask in, in characters: as many as formancy's own `defaultLocale` holds. */
export const LANGUAGE_LIMIT = 35

/** Why `tag` is not one a translation is kept under, or `null`. A second spelling of a language would be a second entry for it. */
export function languageProblem(tag: unknown): string | null {
  return typeof tag === 'string' && KEPT.test(tag) ? null : 'must be a language, or a language and a region, spelled as "de" or "de-CH"'
}

/** What a request asks a form's names in: a tag, or none, which is as published. */
export type AskedLanguage = { ok: true; language: string | undefined } | { ok: false; code: 'invalid-request'; message: string }

/**
 * The language of a request, from what it carries as `language` (0242):
 * left out, the names are served as published. Whether any form has words
 * in it is not asked here: one that has none serves its own.
 */
export function askedLanguage(given: unknown): AskedLanguage {
  if (given === undefined) return { ok: true, language: undefined }
  if (typeof given === 'string' && given.length <= LANGUAGE_LIMIT && ASKED.test(given)) return { ok: true, language: given }
  return { ok: false, code: 'invalid-request', message: 'The language is one language tag, such as "de" or "de-CH".' }
}

/**
 * Those of `translations` that answer somebody who asks in `asked`, the
 * nearest first: the one of the whole tag, then of the tag less its last
 * part, down to the language alone -- `de-CH`, then `de` -- as BCP 47 looks
 * a language up. None is what was published, for each word on its own: a
 * `de-CH` that names one field takes every other from `de`.
 */
export function nearest<T extends { readonly language: string }>(translations: readonly T[], asked: string): T[] {
  const parts = asked.toLowerCase().split('-')
  return parts.flatMap((_, index) => {
    const tag = parts.slice(0, parts.length - index).join('-')
    return translations.filter((translation) => translation.language.toLowerCase() === tag)
  })
}
