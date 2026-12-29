/*
 * The demo's places (0221): which visitors' servers hold one of
 * MAX_INSTANCES, and until when each counts as held. Pure, over a record the
 * one Durable Object of worker.ts keeps for everybody; whose place it is, is
 * said by the id of the visitor's own Durable Object, which is not their
 * cookie and from which nobody finds it.
 *
 * It counts what the servers say, and Cloudflare is not asked: nothing it
 * documents answers how many containers run. So it can be wrong for a few
 * minutes, after a deploy stopped every server at once, say, and Cloudflare's
 * own cap is still there behind it.
 */
import type { DemoLanguage } from '../language.js'
import { MAX_INSTANCES, MAX_PER_CONNECTION, PLACE_HELD_MS } from './limits.js'

/** A held place: when it is free again at the latest, in milliseconds since the epoch, and the mark of the connection it was taken from (`markOf` in connection.ts), where that is known. */
export interface Place {
  until: number
  from?: string
}

/** Each held place, by the id of its visitor's Durable Object. */
export type Held = Readonly<Record<string, Place>>

/** No place is free: in how many minutes the next is, at the latest. `yours`: none for this visitor's connection, which holds MAX_PER_CONNECTION (0227). */
export interface Full {
  freeInMinutes: number
  yours?: true
}

/** How the places stand for one visitor: how many are free, and, where that is none and they hold none, when the next is. */
export interface PlacesNow {
  free: number
  full: Full | null
}

/** `held` without the places whose time is up. */
export function current(held: Held, now: number): Held {
  return Object.fromEntries(Object.entries(held).filter(([, { until }]) => until > now))
}

/** In how many minutes the first of `held` is free, a minute at the least. */
const freeIn = (held: readonly Place[], now: number): number => Math.max(1, Math.ceil((Math.min(...held.map(({ until }) => until)) - now) / 60_000))

/**
 * Whether `who` finds no place: every one is held, and none by them. A
 * visitor whose server runs signs in to it again, as somebody else too,
 * however full the demo is.
 */
export function look(held: Held, who: string | undefined, now: number): Full | null {
  const taken = current(held, now)
  const every = Object.values(taken)
  if (every.length < MAX_INSTANCES || (who !== undefined && who in taken)) return null
  return { freeInMinutes: freeIn(every, now) }
}

/** How the places stand for `who`: a running server uncounted for a while may make them one more than there are, and none is free then. */
export function stand(held: Held, who: string | undefined, now: number): PlacesNow {
  return { free: Math.max(0, MAX_INSTANCES - Object.keys(current(held, now)).length), full: look(held, who, now) }
}

/** Whether the connection marked `from` holds as many places as one may, none of them `who`'s. A connection nothing is known of is held to nothing. */
function spent(held: Held, who: string, now: number, from: string | undefined): Full | null {
  const taken = current(held, now)
  const own = Object.values(taken).filter((place) => from !== undefined && place.from === from)
  return own.length < MAX_PER_CONNECTION || who in taken ? null : { freeInMinutes: freeIn(own, now), yours: true }
}

/** `who`'s place, held from now: one already theirs, or a free one, taken from the connection marked `from` -- or none, and nothing is held for them. */
export function take(held: Held, who: string, now: number, from?: string): { held: Held; full: Full | null } {
  const full = spent(held, who, now, from) ?? look(held, who, now)
  if (full !== null) return { held: current(held, now), full }
  return { held: keep(held, who, now, from), full }
}

/**
 * `who`'s server is in use: its place is theirs from now again, whether or
 * not it was counted -- a running server holds one -- and its connection's,
 * whose mark `from` the server says with it: a place the count had given up
 * would otherwise come back as nobody's.
 */
export function keep(held: Held, who: string, now: number, from?: string): Held {
  const mark = held[who]?.from ?? from
  return { ...current(held, now), [who]: { until: now + PLACE_HELD_MS, ...(mark === undefined ? {} : { from: mark }) } }
}

/** `who`'s server stopped, or never started: its place is free. */
export function release(held: Held, who: string, now: number): Held {
  return Object.fromEntries(Object.entries(current(held, now)).filter(([id]) => id !== who))
}

/** What a visitor reads while every place is held, or while their connection holds as many as one may, in the `language` they asked in. */
export const fullSaid = (full: Full, language: DemoLanguage = 'en'): string => (language === 'de' ? inGerman(full) : inEnglish(full))

function inEnglish({ freeInMinutes, yours }: Full): string {
  const soon = `in about ${freeInMinutes === 1 ? 'a minute' : `${String(freeInMinutes)} minutes`}`
  if (yours !== true) return `All ${String(MAX_INSTANCES)} demo servers are in use. The next is free ${soon}.`
  // Each use holds a place anew, and the page does not look again for this one: both are said.
  return `Your internet connection already has ${String(MAX_PER_CONNECTION)} demo servers, the most it can run at once. Others on your network count too. If nobody is using them, the first is free ${soon}: press the button again then. If one is yours and still running, sign in from the browser you started it in.`
}

function inGerman({ freeInMinutes, yours }: Full): string {
  const soon = `in etwa ${freeInMinutes === 1 ? 'einer Minute' : `${String(freeInMinutes)} Minuten`}`
  if (yours !== true) return `Alle ${String(MAX_INSTANCES)} Demo-Server sind belegt. Der nächste wird ${soon} frei.`
  return `Über Ihren Internetanschluss laufen schon ${String(MAX_PER_CONNECTION)} Demo-Server, mehr sind gleichzeitig nicht möglich. Auch andere in Ihrem Netzwerk zählen mit. Wenn niemand sie benutzt, wird der erste ${soon} frei: Versuchen Sie es dann noch einmal. Wenn einer davon Ihnen gehört und noch läuft, melden Sie sich in dem Browser an, in dem Sie ihn gestartet haben.`
}
