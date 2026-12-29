import { Fragment, createElement } from 'react'
import type { ReactNode } from 'react'
import type { Sentence } from '@formancy/data-client'
import { GERMAN, GERMAN_SERVER } from './german/index.js'
import { language, locale } from './language.js'
import type { Language } from './language.js'
import type { Said } from './leave.js'

/*
 * What the page says, in the language it speaks (0241).
 *
 * A text is written in English where it is said, and is its own key:
 * `t('Created record {record}.', { record })`. The other languages hold it by
 * those words (german/), so a text no language file has does not compile, and
 * an English sentence reworded is one its translations are read again for.
 *
 * Every function here puts a text into words as it is called: called while a
 * module loads, it would keep the language the page began in. So a sentence
 * said in more than one place is a constant holding the English, and `t()` is
 * where it is said.
 *
 * What the page does not write is not in those files: a form's title and its
 * labels are the document's, and a value is the database's. A refusal is
 * the server's sentence, data-client's, or data-core's where it reads a
 * filter or a file in the browser, and is said by `tSentence` (0243).
 */

/** Every text the page says, as English writes it. A `|context` at the end tells two meanings of one English word apart, and is never drawn. */
export type Text = keyof typeof GERMAN

const WORDS: Readonly<Record<Exclude<Language, 'en'>, Readonly<Record<Text, string>>>> = { de: GERMAN }

/** The same for the sentences the page did not write, which come to it as they are said: any text may, and one it has no words for is English. */
const SENTENCES: Readonly<Record<Exclude<Language, 'en'>, Readonly<Record<string, string>>>> = { de: GERMAN_SERVER }

/** The names of the gaps in a text: `record` in `Created record {record}.` */
type Gap<T> = T extends `${string}{${infer Name}}${infer Rest}` ? Name | Gap<Rest> : never

type Filled<T, Value> = { readonly [Name in Gap<T>]: Value }

type Values<T, Value> = [Gap<T>] extends [never] ? [] : [values: Filled<T, Value>]

const GAP = /\{(\w+)\}/

/** German as Switzerland and Liechtenstein write it: no ß, and «so» where Germany quotes „so“. */
const SWISS = /^de-(?:CH|LI)\b/i

/** German as the person's browser asks for it. */
const spelled = (german: string): string => (SWISS.test(locale()) ? german.replaceAll('ß', 'ss').replaceAll('„', '«').replaceAll('“', '»') : german)

/** The words of `text`, its gaps still open. */
function words(text: Text): string {
  const spoken = language()
  return spoken === 'en' ? text.replace(/\|[^|{}]*$/, '') : spelled(WORDS[spoken][text])
}

/**
 * A sentence the page did not write, in the language it speaks (0243): found
 * by its text where it has gaps, and by itself where it has none. In English
 * where the page has no words for it -- a server of a later release says
 * something else, or fills other gaps -- since a refusal unsaid would leave
 * a person with nothing. The one function the client is given (sign-in.tsx),
 * and what shows a sentence of data-core's own calls.
 */
export function tSentence({ message, said }: Sentence): string {
  const spoken = language()
  const text = said?.text ?? message
  if (spoken === 'en' || !Object.hasOwn(SENTENCES[spoken], text)) return message
  const parts = spelled(SENTENCES[spoken][text] as string).split(GAP)
  const filled = parts.map((part, at) => (at % 2 === 0 ? part : said?.values[part]))
  return filled.includes(undefined) ? message : filled.join('')
}

/** `text` cut at its gaps: words at the even places, the gaps' names at the odd. */
const pieces = (text: Text): string[] => words(text).split(GAP)

/** `text`, its gaps filled. */
export function t<T extends Text>(text: T, ...[values]: Values<T, string | number>): string {
  if (values === undefined) return words(text)
  const by = values as Readonly<Record<string, string | number>>
  return pieces(text)
    .map((piece, at) => (at % 2 === 0 ? piece : String(by[piece])))
    .join('')
}

/** `text` with its gaps filled by text or by records, each said as the key the list shows it by (0218). */
export function tSaid<T extends Text>(text: T, ...[values]: Values<T, string | number | { record: string } | Said>): Said {
  const by = values as Readonly<Record<string, string | number | { record: string } | Said>> | undefined
  const said: Array<string | { record: string }> = []
  const add = (part: string | { record: string }): void => {
    const last = said.at(-1)
    if (typeof part === 'string' && typeof last === 'string') said[said.length - 1] = last + part
    else if (part !== '') said.push(part)
  }
  for (const [at, piece] of pieces(text).entries()) {
    const value = at % 2 === 0 ? piece : by?.[piece]
    if (Array.isArray(value)) for (const part of value as Said) add(part)
    else add(typeof value === 'number' ? String(value) : (value as string | { record: string }))
  }
  return said
}

/** `text` with its gaps filled by what is drawn: a link, a key, a name in code. */
export function tNodes<T extends Text>(text: T, ...[values]: Values<T, ReactNode>): ReactNode {
  const by = values as Readonly<Record<string, ReactNode>> | undefined
  return createElement(Fragment, null, ...pieces(text).map((piece, at) => (at % 2 === 0 ? piece : by?.[piece])))
}

/**
 * The text for one or the text for another number of things, as the language
 * counts: `{n}` is filled with the number, and a text may leave it out.
 */
export function tCount<One extends Text, Other extends Text>(
  n: number,
  one: One,
  other: Other,
  ...[values]: [Exclude<Gap<One> | Gap<Other>, 'n'>] extends [never]
    ? []
    : [values: { readonly [Name in Exclude<Gap<One> | Gap<Other>, 'n'>]: string | number }]
): string {
  const text: Text = new Intl.PluralRules(language()).select(n) === 'one' ? one : other
  const by: Readonly<Record<string, string | number>> = { n, ...values }
  return pieces(text)
    .map((piece, at) => (at % 2 === 0 ? piece : String(by[piece])))
    .join('')
}

/** "a", "a and b", "a, b and c". */
export function listed(names: readonly string[]): string {
  return names.length < 2 ? (names[0] ?? '') : t('{names} and {last}', { names: names.slice(0, -1).join(', '), last: names.at(-1) ?? '' })
}

/** "a", "a or b", "a, b or c". */
export function either(names: readonly string[]): string {
  return names.length < 2 ? (names[0] ?? '') : t('{names} or {last}', { names: names.slice(0, -1).join(', '), last: names.at(-1) ?? '' })
}

/** A number as the page's language groups it: "10,000", or "10.000". */
export const grouped = (n: number): string => new Intl.NumberFormat(locale()).format(n)

/**
 * A label of the document's inside a sentence: its first letter small in
 * English, "Mark as shipped", and as it stands in German, where a noun keeps
 * its capital wherever it is.
 */
export const inSentence = (label: string): string => (language() === 'en' ? label.replace(/^\p{Lu}(?=\p{Ll})/u, (letter) => letter.toLowerCase()) : label)
