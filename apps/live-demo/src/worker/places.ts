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
import { MAX_INSTANCES, PLACE_HELD_MS } from './limits.js'

/** Each held place: the visitor's Durable Object by its id, and when it is free again at the latest, in milliseconds since the epoch. */
export type Held = Readonly<Record<string, number>>

/** No place is free: in how many minutes the next is, at the latest. */
export interface Full {
  freeInMinutes: number
}

/** `held` without the places whose time is up. */
export function current(held: Held, now: number): Held {
  return Object.fromEntries(Object.entries(held).filter(([, until]) => until > now))
}

/**
 * Whether `who` finds no place: every one is held, and none by them. A
 * visitor whose server runs signs in to it again, as somebody else too,
 * however full the demo is.
 */
export function look(held: Held, who: string | undefined, now: number): Full | null {
  const taken = current(held, now)
  const until = Object.values(taken)
  if (until.length < MAX_INSTANCES || (who !== undefined && who in taken)) return null
  return { freeInMinutes: Math.max(1, Math.ceil((Math.min(...until) - now) / 60_000)) }
}

/** `who`'s place, held from now: one already theirs, or a free one -- or none, and nothing is held for them. */
export function take(held: Held, who: string, now: number): { held: Held; full: Full | null } {
  const full = look(held, who, now)
  return { held: full === null ? keep(held, who, now) : current(held, now), full }
}

/** `who`'s server is in use: its place is theirs from now again, whether or not it was counted -- a running server holds one. */
export function keep(held: Held, who: string, now: number): Held {
  return { ...current(held, now), [who]: now + PLACE_HELD_MS }
}

/** `who`'s server stopped, or never started: its place is free. */
export function release(held: Held, who: string, now: number): Held {
  return Object.fromEntries(Object.entries(current(held, now)).filter(([id]) => id !== who))
}

/** What a visitor reads while every place is held. */
export function fullSaid({ freeInMinutes }: Full): string {
  return `All ${String(MAX_INSTANCES)} demo servers are in use. The next is free in about ${freeInMinutes === 1 ? 'a minute' : `${String(freeInMinutes)} minutes`}.`
}
