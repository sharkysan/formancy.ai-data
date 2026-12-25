import { describe, expect, test } from 'vitest'
import { IDLE_MINUTES, MAX_INSTANCES, PLACE_HELD_MS, PLACE_TOLD_MS } from './limits.js'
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
const crowded = (): Held => Object.fromEntries(Array.from({ length: MAX_INSTANCES }, (_, at) => [`other-${String(at)}`, NOW + (at + 3) * MINUTE]))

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
    expect(kept['forgotten']).toBe(NOW + PLACE_HELD_MS)
    expect(Object.keys(kept)).toHaveLength(MAX_INSTANCES + 1)
    expect(keep(kept, 'forgotten', NOW + MINUTE)['forgotten']).toBe(NOW + MINUTE + PLACE_HELD_MS)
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

describe('what a visitor reads', () => {
  // "In about 0 minutes" is what a rounding down says of the last half minute.
  test('says when the next place is free, a minute at the least', () => {
    expect(fullSaid({ freeInMinutes: 4 })).toBe(`All ${String(MAX_INSTANCES)} demo servers are in use. The next is free in about 4 minutes.`)
    const last = look(crowded(), undefined, NOW + 3 * MINUTE - 1000)
    expect(last).toEqual({ freeInMinutes: 1 })
    expect(fullSaid(last ?? { freeInMinutes: 0 })).toBe(`All ${String(MAX_INSTANCES)} demo servers are in use. The next is free in about a minute.`)
  })
})
