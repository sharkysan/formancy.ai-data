/*
 * A sentence a person reads, and what it is made of (0243).
 *
 * A refusal is a sentence in English, and its English is what another
 * language finds it by. One without a gap is found by itself. One with a
 * gap -- a field's key, a name, a bound -- is a different sentence each time
 * it is said, so it carries its text and its values beside it, and the two
 * are made from one here: a message written on its own and a text written
 * beside it would be one sentence until somebody mends one of them.
 *
 * A value is one the sentence already shows: what is made of it is sent
 * where the sentence is sent, and says no more than it does (0011).
 */

/** What a sentence with gaps is made of: its text, `No form is called {id}.`, and what stands in each gap. */
export interface Said {
  text: string
  values: Readonly<Record<string, string>>
}

/** A sentence as it is handed on: in English, and what it is made of where it has gaps. */
export interface Sentence {
  message: string
  /** Absent from a sentence with no gap, whose `message` is its text. */
  said?: Said
}

/** The names of the gaps in a text: `id` in `No form is called {id}.` */
type Gap<T> = T extends `${string}{${infer Name}}${infer Rest}` ? Name | Gap<Rest> : never

type Filling<T> = [Gap<T>] extends [never] ? [] : [values: { readonly [Name in Gap<T>]: string | number }]

const GAPS = /\{(\w+)\}/g

/**
 * `text` with its gaps filled, and what it was made of. A value is put in
 * once and never read again for a gap: a field may be labelled `{field}`.
 */
export function sentence<T extends string>(text: T, ...[values]: Filling<T>): Sentence {
  if (values === undefined) return { message: text }
  const filled = Object.fromEntries(Object.entries<string | number>(values).map(([name, value]) => [name, String(value)]))
  return { message: text.replace(GAPS, (_gap, name: string) => filled[name] as string), said: { text, values: filled } }
}

/**
 * A refusal's sentence alone, for whoever hands it on under a code of its
 * own or in a body: copied by its `message`, it would be in English for
 * everybody.
 */
export const sentenceOf = ({ message, said }: Sentence): Sentence => (said === undefined ? { message } : { message, said })
