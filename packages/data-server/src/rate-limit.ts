/**
 * The per-address request limit, and the setting that changes it.
 *
 * `FORMANCY_DATA_RATE_LIMIT` is read by the composition root (main.ts) and
 * parsed here, so the rule is tested without starting a process.
 */

import { sentence } from '@formancy/data-core'
import type { Sentence } from '@formancy/data-core'

/** Requests per client address per window, unless the operator says otherwise: 600 a minute, as every earlier release had. */
export const DEFAULT_RATE_LIMIT = { max: 600, timeWindowMs: 60_000 } as const

/** What main.ts prints, and stops, when the setting is anything but a whole number of at least one. */
export const RATE_LIMIT_REFUSAL = 'FORMANCY_DATA_RATE_LIMIT is a whole number of requests a minute per client address, at least 1.'

export type RateLimitSetting = { ok: true; rateLimit: { max: number; timeWindowMs: number } } | { ok: false; problem: string }

/**
 * `FORMANCY_DATA_RATE_LIMIT` as written: unset is the default; otherwise
 * decimal digits only, no sign, no fraction, no exponent, no space, and a
 * value a JavaScript number holds exactly. The window is always a minute, so
 * the number an operator writes is the number of requests.
 */
export function rateLimitSetting(text: string | undefined): RateLimitSetting {
  if (text === undefined) return { ok: true, rateLimit: { ...DEFAULT_RATE_LIMIT } }
  const max = /^[0-9]+$/.test(text) ? Number(text) : Number.NaN
  if (!Number.isSafeInteger(max) || max < 1) return { ok: false, problem: RATE_LIMIT_REFUSAL }
  return { ok: true, rateLimit: { max, timeWindowMs: DEFAULT_RATE_LIMIT.timeWindowMs } }
}

const RETRY = {
  second: ['Rate limit exceeded, retry in {n} second', 'Rate limit exceeded, retry in {n} seconds'],
  minute: ['Rate limit exceeded, retry in {n} minute', 'Rate limit exceeded, retry in {n} minutes'],
} as const

/**
 * What a request past the limit is told: the limiter's own words, made
 * here so that a page can say them in another language (0243). `after` is
 * the limiter's, `59 seconds` or `1 minute`; a window an embedder gave in
 * hours is said as the limiter says it.
 */
export function rateLimited(after: string): Sentence {
  const [, n, unit] = /^([0-9]+) (second|minute)s?$/.exec(after) ?? []
  if (n === undefined) return { message: `Rate limit exceeded, retry in ${after}` }
  const [one, more] = RETRY[unit as keyof typeof RETRY]
  return sentence(n === '1' ? one : more, { n })
}
