import { expect } from 'vitest'
import type { Said } from './sentence.js'

/*
 * What a suite reads of a refusal that is a sentence with a gap (0243): the
 * English every client reads, with what it is made of left out -- and held,
 * wherever one stands, to being what the English is made of. So a case that
 * is about which refusal is made says its sentence whole, as before, and
 * none of them can pass on a text that makes another sentence.
 */

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

/** `text` with its gaps filled. */
export const filled = ({ text, values }: Said): string => text.replace(/\{(\w+)\}/g, (_gap, name: string) => values[name] ?? `{${name}}`)

/** `value` without any `said` in it, each held to its sentence's English on the way. */
export function english<T>(value: T): T {
  if (Array.isArray(value)) return value.map((each) => english<unknown>(each)) as T
  if (!isRecord(value) || value instanceof Map || value instanceof Set) return value
  const { said, problemsSaid, ...rest } = value
  if (said !== undefined) expect(filled(said as Said)).toBe(rest['message'] ?? rest['hint'])
  if (problemsSaid !== undefined) expect((problemsSaid as Array<Said | null>).map((each) => each && filled(each))).toEqual(rest['problems'])
  return Object.fromEntries(Object.entries(rest).map(([key, each]) => [key, english(each)])) as T
}
