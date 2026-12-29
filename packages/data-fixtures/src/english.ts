import { expect } from 'vitest'
import type { Said } from '@formancy/data-core'

/*
 * What a suite reads of an answer whose sentences have gaps (0243): the
 * English every client reads, with what each is made of left out, and held
 * to being what it is made of. data-core's own suites have one of their own
 * (`src/test-english.ts`), since this package is built on data-core.
 */

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/** `text` with its gaps filled. */
const filled = ({ text, values }: Said): string => text.replace(/\{(\w+)\}/g, (_gap, name: string) => values[name] ?? `{${name}}`)

/** `value`, an answer or a refusal, without any `said` in it, each held to its sentence's English on the way. */
export function english<T>(value: T): T {
  if (Array.isArray(value)) return value.map((each) => english<unknown>(each)) as T
  if (!isRecord(value)) return value
  const { said, problemsSaid, ...rest } = value
  if (said !== undefined) expect(filled(said as Said)).toBe(rest['message'])
  if (problemsSaid !== undefined) expect((problemsSaid as Array<Said | null>).map((each) => each && filled(each))).toEqual(rest['problems'])
  return Object.fromEntries(Object.entries(rest).map(([key, each]) => [key, english(each)])) as T
}
