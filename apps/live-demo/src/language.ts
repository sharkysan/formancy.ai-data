import { askedLanguage } from '@formancy/data-core'

/*
 * The language the live demo answers in (0244): what its Worker says to a
 * visitor, the sentence of each of its people included. Its forms' words are
 * image/german-words.ts's, served by the server itself (0242).
 */

/** The languages the demo has its words in, the one it answers in where no other is asked for first. */
export const LANGUAGES = ['en', 'de'] as const
export type DemoLanguage = (typeof LANGUAGES)[number]

/**
 * The language a request to `url` asks in, from its `language` as the
 * server reads it (0242), and never from a header: `de` and `de-CH` are
 * German. One the demo has no words in is English, and so is what is no
 * language tag at all, which the server refuses: a sign-in is worth more
 * than the language it is answered in.
 */
export function languageOf(url: URL): DemoLanguage {
  const asked = askedLanguage(url.searchParams.get('language') ?? undefined)
  const tag = asked.ok ? asked.language?.split('-')[0]?.toLowerCase() : undefined
  return LANGUAGES.find((language) => language === tag) ?? 'en'
}
