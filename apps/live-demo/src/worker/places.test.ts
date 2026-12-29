import { describe, expect, test } from 'vitest'
import { IDLE_MINUTES, MAX_INSTANCES, MAX_PER_CONNECTION, PLACE_HELD_MS, PLACE_TOLD_MS } from './limits.js'
import { current, fullSaid, keep, look, release, stand, take } from './places.js'
import type { Held } from './places.js'

/**
 * Who holds one of the demo's places (0221), by the rules alone: the Durable
 * Object that keeps the record is worker.ts's, run by
 * scripts/live-demo-gate/worker.test.mjs.
 */
const NOW = 1_800_000_000_000
const MINUTE = 60_000

/** Every place held by others, each a minute later than the one before. */
const crowded = (): Held => Object.fromEntries(Array.from({ length: MAX_INSTANCES }, (_, at) => [`other-${String(at)}`, { until: NOW + (at + 3) * MINUTE }]))

describe('a place', () => {
  // The last place goes to one of two who ask at once: counted a step late,
  // both would be let in, and the second told so by Cloudflare a minute on.
  test('is taken while one is free, and refused once all are held', () => {
    let held: Held = {}
    for (let at = 0; at < MAX_INSTANCES; at += 1) {
      const taken = take(held, `visitor-${String(at)}`, NOW)
      expect(taken.full).toBeNull()
      held = taken.held
    }
    const late = take(held, 'late', NOW)
    expect(late.full).toEqual({ freeInMinutes: Math.ceil(PLACE_HELD_MS / MINUTE) })
    expect(Object.keys(late.held)).not.toContain('late')
  })

  // Somebody whose server runs comes back as Otto: told that the demo is
  // full, they would lose a server that is theirs.
  test('is its holder’s, however full the demo is', () => {
    const held = crowded()
    expect(look(held, 'other-4', NOW)).toBeNull()
    expect(take(held, 'other-4', NOW).full).toBeNull()
    expect(look(held, undefined, NOW)).toEqual({ freeInMinutes: 3 })
    expect(look(held, 'late', NOW)).toEqual({ freeInMinutes: 3 })
  })

  // A server that went without saying so -- its object asleep, a deploy --
  // gives its place back when its time is up, or ten of them would close
  // the demo for good.
  test('is free again once its time is up, or its server says that it stopped', () => {
    const held = crowded()
    expect(look(held, undefined, NOW + 3 * MINUTE)).toBeNull()
    expect(Object.keys(current(held, NOW + 5 * MINUTE))).toHaveLength(MAX_INSTANCES - 3)
    expect(look(release(held, 'other-7', NOW), undefined, NOW)).toBeNull()
    expect(release(held, 'nobody', NOW)).toEqual(held)
  })

  // A running server holds a place whatever the count says: forgotten in
  // it, one more visitor would be let in than there are places.
  test('is counted for a server in use, from its last use', () => {
    const kept = keep(crowded(), 'forgotten', NOW)
    expect(kept['forgotten']).toEqual({ until: NOW + PLACE_HELD_MS })
    expect(Object.keys(kept)).toHaveLength(MAX_INSTANCES + 1)
    expect(keep(kept, 'forgotten', NOW + MINUTE)['forgotten']).toEqual({ until: NOW + MINUTE + PLACE_HELD_MS })
  })

  // The one sign outside the demo that the count counts: whoever runs it
  // reads there how many are free, long before none is.
  test('is one fewer free with each held, and never fewer than none', () => {
    expect(stand({}, undefined, NOW)).toEqual({ free: MAX_INSTANCES, full: null })
    const one = keep({}, 'one', NOW)
    expect(stand(one, undefined, NOW).free).toBe(MAX_INSTANCES - 1)
    expect(stand(one, undefined, NOW + PLACE_HELD_MS).free).toBe(MAX_INSTANCES)
    expect(stand(keep(crowded(), 'forgotten', NOW), 'other-4', NOW)).toEqual({ free: 0, full: null })
  })

  // Counted free while its container still runs, a place is offered that
  // Cloudflare refuses: it is held for the idle time, for as long as
  // Cloudflare may take to start counting it, and for a use not yet told.
  test('is held for longer than its server can go unheard', () => {
    expect(PLACE_HELD_MS).toBeGreaterThanOrEqual(IDLE_MINUTES * MINUTE + 140_000 + PLACE_TOLD_MS)
  })
})

describe('the places of one connection (0227)', () => {
  /** `count` visitors from the connection marked `from`, each a minute after the one before. */
  const from = (mark: string, count: number, held: Held = {}): Held => {
    let now = held
    for (let at = 0; at < count; at += 1) now = take(now, `${mark}-${String(at)}`, NOW + at * MINUTE, mark).held
    return now
  }

  // Ten sign-ins from one machine were the whole demo, and nobody else came
  // in: a connection holds a few places, and the others stay for others.
  test('are as many as one may have, and the rest are for others', () => {
    const held = from('a', MAX_PER_CONNECTION)
    const more = take(held, 'a-more', NOW + MAX_PER_CONNECTION * MINUTE, 'a')
    expect(more.full).toEqual({ freeInMinutes: Math.ceil((PLACE_HELD_MS - MAX_PER_CONNECTION * MINUTE) / MINUTE), yours: true })
    expect(Object.keys(more.held)).toHaveLength(MAX_PER_CONNECTION)
    expect(take(held, 'b-0', NOW, 'b').full).toBeNull()
  })

  // Whose server runs signs in to it again: refused as a fourth, they would
  // lose what they changed.
  test('are their holders’, and free again as any is', () => {
    const held = from('a', MAX_PER_CONNECTION)
    expect(take(held, 'a-1', NOW + MINUTE, 'a').full).toBeNull()
    expect(take(release(held, 'a-0', NOW), 'a-more', NOW, 'a').full).toBeNull()
    expect(take(held, 'a-more', NOW + PLACE_HELD_MS, 'a').full).toBeNull()
  })

  // A use tells the count who, and not from where: a place that forgot its
  // connection on the first of them would be nobody's by the second minute.
  test('stay marked as they are used, and one that is known by nothing is held to nothing', () => {
    let held = from('a', MAX_PER_CONNECTION)
    for (const who of Object.keys(held)) held = keep(held, who, NOW + 4 * MINUTE)
    expect(take(held, 'a-more', NOW + 4 * MINUTE, 'a').full).toMatchObject({ yours: true })
    // Given up by the count and in use still: the server says whose it is.
    let back: Held = {}
    for (const who of Object.keys(held)) back = keep(back, who, NOW, 'a')
    expect(take(back, 'a-more', NOW, 'a').full).toMatchObject({ yours: true })
    let unknown: Held = {}
    for (let at = 0; at < MAX_INSTANCES; at += 1) {
      const taken = take(unknown, `unknown-${String(at)}`, NOW)
      expect(taken.full).toBeNull()
      unknown = taken.held
    }
  })
})

describe('what a visitor reads', () => {
  // "In about 0 minutes" is what a rounding down says of the last half minute.
  test('says when the next place is free, a minute at the least', () => {
    expect(fullSaid({ freeInMinutes: 4 })).toBe(`All ${String(MAX_INSTANCES)} demo servers are in use. The next is free in about 4 minutes.`)
    expect(fullSaid({ freeInMinutes: 4, yours: true })).toBe(
      `Your internet connection already has ${String(MAX_PER_CONNECTION)} demo servers, the most it can run at once. Others on your network count too. If nobody is using them, the first is free in about 4 minutes: press the button again then. If one is yours and still running, sign in from the browser you started it in.`,
    )
    const last = look(crowded(), undefined, NOW + 3 * MINUTE - 1000)
    expect(last).toEqual({ freeInMinutes: 1 })
    expect(fullSaid(last ?? { freeInMinutes: 0 })).toBe(`All ${String(MAX_INSTANCES)} demo servers are in use. The next is free in about a minute.`)
  })

  // In German a minute is not "1 Minuten" either, and both sentences say in
  // it what to do next (0244).
  test('says the same in German', () => {
    expect([4, 1].map((freeInMinutes) => fullSaid({ freeInMinutes }, 'de'))).toEqual([
      `Alle ${String(MAX_INSTANCES)} Demo-Server sind belegt. Der nächste wird in etwa 4 Minuten frei.`,
      `Alle ${String(MAX_INSTANCES)} Demo-Server sind belegt. Der nächste wird in etwa einer Minute frei.`,
    ])
    expect(fullSaid({ freeInMinutes: 4, yours: true }, 'de')).toBe(
      `Über Ihren Internetanschluss laufen schon ${String(MAX_PER_CONNECTION)} Demo-Server, mehr sind gleichzeitig nicht möglich. Auch andere in Ihrem Netzwerk zählen mit. Wenn niemand sie benutzt, wird der erste in etwa 4 Minuten frei: Versuchen Sie es dann noch einmal. Wenn einer davon Ihnen gehört und noch läuft, melden Sie sich in dem Browser an, in dem Sie ihn gestartet haben.`,
    )
  })
})
