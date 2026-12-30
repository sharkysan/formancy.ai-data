import { PREFERENCES, readPreference, writePreference } from './prefs.js'

/*
 * The language the page speaks (0241): one at a time, the one the person
 * chose, else the one the link they came by names (0249), else the first of
 * their browser's the page has, else English.
 *
 * It is held here rather than in React: what the page says is composed in
 * sessions, flows and grid callbacks as much as in components, and a sentence
 * is put into words where it is composed (say.ts). So a change of language
 * draws the workspace anew (host.tsx), as signing in does, instead of asking
 * each of them to say again what it has said.
 */

/** The languages the page has words in, each named in itself, as the person who reads it looks for it. */
export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'de', name: 'Deutsch' },
] as const

export type Language = (typeof LANGUAGES)[number]['code']

const FIRST: Language = 'en'

let spoken: { language: Language; locale: string } = { language: FIRST, locale: FIRST }

/** The language the page speaks now. */
export const language = (): Language => spoken.language

/** The locale a number is grouped in, words are sorted by and the server is asked for a form's names in (0242): the language as the person's browser asks for it, `de-CH` for `de`, or the language alone. */
export const locale = (): string => spoken.locale

/** The language part of a browser's tag: `de` of `de-CH`. */
const languageOf = (tag: string): string => tag.split('-')[0]?.toLowerCase() ?? ''

/** The browser's tags, in the order the person prefers them. */
export const browserTags = (): readonly string[] => (typeof navigator === 'undefined' ? [] : navigator.languages)

/** Whether `Intl` takes the tag: a browser may be set to one it does not know. */
function known(tag: string): boolean {
  try {
    return Intl.NumberFormat.supportedLocalesOf(tag).length > 0
  } catch {
    return false
  }
}

/** What makes a form's engine speak it: formancy's own words around the answers, its hints and what it says of a wrong one. Nothing in English, which a document with no language of its own is in. */
export const engineLocale = (): { locale?: string } => (spoken.language === FIRST ? {} : { locale: spoken.language })

/** The page speaks `next` from here on. What is drawn already stays as it is until it is drawn again. */
export function speak(next: Language, tags: readonly string[] = browserTags()): void {
  spoken = { language: next, locale: tags.find((tag) => languageOf(tag) === next && known(tag)) ?? next }
}

/** The language kept for this viewer, where it is one `offered`. */
export function readLanguage(storage: Storage | undefined, offered: readonly Language[]): Language | null {
  const kept = readPreference(storage, PREFERENCES.language)
  return offered.find((code) => code === kept) ?? null
}

export function writeLanguage(storage: Storage | undefined, chosen: Language): void {
  writePreference(storage, PREFERENCES.language, chosen)
}

/** The languages a link names, `?lang=en` or `?lang=en-GB`: none where it names none. Never kept: the next link may name another. */
const linkTags = (): readonly string[] => (typeof location === 'undefined' ? [] : new URLSearchParams(location.search).getAll('lang'))

/** The language a person arrives in: the one they chose, else the first that is `offered` of the link's and then their browser's, else English. */
export function arrivingLanguage(storage: Storage | undefined, offered: readonly Language[], tags: readonly string[] = browserTags()): Language {
  const asked = [...linkTags(), ...tags].map(languageOf)
  return readLanguage(storage, offered) ?? asked.flatMap((code) => offered.filter((one) => one === code))[0] ?? offered[0] ?? FIRST
}
