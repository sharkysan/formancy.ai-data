import { describe, expect, test, vi } from 'vitest'
import {
  fullSaid,
  MAX_INSTANCES,
  MAX_PER_CONNECTION,
  NOT_RUNNING,
  PLACE_HELD_MS,
  PLACE_TOLD_MS,
  PREFIX,
  SERVER_MINUTES,
  START_FAILED,
} from '../../apps/live-demo/dist/worker/pure.mjs'
import { durableObjects } from './cloudflare.mjs'

/**
 * The live demo's Worker as Cloudflare would run it (0070): its own module,
 * dist/worker/cloudflare.mjs, built from src/worker.ts (so `pnpm build`
 * first), its fetch and its DemoServer, over the gate's stand-in for
 * Cloudflare's runtime (cloudflare.mjs) -- here with containers that fail
 * the ways Cloudflare's documentation says a start may, which `pnpm
 * test:live-demo`'s Docker containers never do: start() throwing, as at
 * max_instances, where the documentation says only that the start "will
 * error"; setInactivityTimeout() throwing after a start; and a container
 * that stops before its server answers. No Docker and no image: what is
 * held is what the Durable Object leaves behind when a sign-in is refused.
 *
 * `cloudflare:workers` is the gate's own stand-in, workers.mjs, given here
 * through vi.mock because vitest resolves the Worker's imports itself,
 * where the gate maps the same specifier to the same file with a module
 * hook (hooks.mjs).
 */
vi.mock('cloudflare:workers', () => import('./workers.mjs'))
const { default: worker, DemoPlaces, DemoServer } = await import('../../apps/live-demo/dist/worker/cloudflare.mjs')

/**
 * A visitor's container as `ctx.container` gives it, which fails as told:
 * `refuse` makes start() throw before anything runs, `quotes` makes it
 * throw quoting the environment it was given, `timeout` makes
 * setInactivityTimeout() throw, `stops` stops it at its first /health,
 * which otherwise answers 200; `noInstance` is how many starts Cloudflare
 * has no instance for, which monitor() rejects with its sentence and which
 * never run, and `fails` makes monitor() reject a start that never runs.
 */
class Container {
  running = false
  starts = 0
  attempts = 0
  destroyed = 0
  #monitor = new Promise(() => {})
  #ended = () => {}
  constructor({ refuse = false, quotes = false, timeout = false, stops = false, noInstance = 0, fails = false } = {}) {
    this.options = { refuse, quotes, timeout, stops, noInstance, fails }
  }
  start(options) {
    if (this.running) throw new Error('start() was called while the container is running')
    if (this.options.refuse) throw new Error('the start was refused')
    if (this.options.quotes) throw new Error(`refused the environment ${JSON.stringify(options?.env)}`)
    this.attempts += 1
    if (this.attempts <= this.options.noInstance) {
      this.#monitor = Promise.reject(new Error('There is no container instance that can be provided to this Durable Object, try again later'))
      return
    }
    if (this.options.fails) {
      this.#monitor = Promise.reject(new Error('the image failed'))
      return
    }
    this.#monitor = new Promise((resolve) => {
      this.#ended = resolve
    })
    this.starts += 1
    this.running = true
  }
  monitor() {
    return this.#monitor
  }
  async setInactivityTimeout() {
    if (this.options.timeout) throw new Error('the inactivity timeout was refused')
  }
  getTcpPort() {
    return {
      fetch: async () => {
        if (!this.running) throw new Error('the container is not running')
        if (this.options.stops) {
          this.running = false
          throw new Error('Container is not listening to port 4390')
        }
        return new Response('{}', { status: 200 })
      },
    }
  }
  async destroy() {
    this.destroyed += 1
    this.running = false
    this.#ended()
  }
  /** It ends by itself, its idle time out, which monitor() settles for. */
  ends() {
    this.running = false
    this.#ended()
  }
}

/** A sign-in as the page's fetch sends it, Origin and Sec-Fetch-Site set and no cookie unless given: each one a new name, so a new Durable Object. */
const signIn = (stand, cookie, address) =>
  worker.fetch(
    new Request(`https://formancy.ai${PREFIX}/session`, {
      method: 'POST',
      headers: {
        origin: 'https://formancy.ai',
        'content-type': 'application/json',
        'sec-fetch-site': 'same-origin',
        ...(cookie === undefined ? {} : { cookie }),
        ...(address === undefined ? {} : { 'cf-connecting-ip': address }),
      },
      body: JSON.stringify({ persona: 'clara' }),
    }),
    stand.env,
  )

/** What each Durable Object kept: its stored keys, its alarm and its container. */
const left = (stand) =>
  [...stand.objects.values()].map(({ state }) => ({ stored: [...state.stored().keys()], alarm: state.alarm, running: state.container.running }))

describe("a refused sign-in leaves nothing behind (0070's costs)", () => {
  // At the cap Cloudflare's start errors. A Durable Object that stored its
  // key and set its alarm before starting kept both after the refusal, and
  // every scripted sign-in without a cookie names a new object: one more
  // stored key and one more alarm for each, bounded by nothing.
  test('a start that throws stores no key and leaves no alarm, however many are refused', async () => {
    const stand = durableObjects(DemoServer, DemoPlaces, () => new Container({ refuse: true }))
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const answer = await signIn(stand)
      expect(answer.status).toBe(503)
      expect((await answer.json()).message).toBe(START_FAILED)
      expect(answer.headers.get('set-cookie')).toBeNull()
    }
    expect(left(stand)).toEqual(Array.from({ length: 3 }, () => ({ stored: [], alarm: undefined, running: false })))
  })

  // A container that started, and whose inactivity timeout then could not
  // be set, was left running while the visitor was told "nothing was
  // started for you": one of max_instances' places held, with no cookie to
  // reach it by, until Cloudflare stopped it.
  test('a start whose inactivity timeout throws is destroyed, and stores nothing', async () => {
    const containers = []
    const stand = durableObjects(DemoServer, DemoPlaces, () => {
      containers.push(new Container({ timeout: true }))
      return containers.at(-1)
    })
    const answer = await signIn(stand)
    expect(answer.status).toBe(503)
    expect((await answer.json()).message).toBe(START_FAILED)
    expect(containers.map((container) => ({ starts: container.starts, running: container.running, destroyed: container.destroyed > 0 }))).toEqual([
      { starts: 1, running: false, destroyed: true },
    ])
    expect(left(stand)).toEqual([{ stored: [], alarm: undefined, running: false }])
  })

  // A container that stops before its server answers will never answer:
  // refused at once, and nothing of the start kept.
  test('a start whose container stops before it answers stores nothing', async () => {
    const stand = durableObjects(DemoServer, DemoPlaces, () => new Container({ stops: true }))
    const answer = await signIn(stand)
    expect(answer.status).toBe(503)
    expect(left(stand)).toEqual([{ stored: [], alarm: undefined, running: false }])
  })

  // A refusal after an earlier start whose container has since stopped
  // forgets that start's key too, rather than keeping it for its alarm.
  test("a refused start on a visitor's own instance forgets the key of the start before it", async () => {
    const container = new Container()
    const stand = durableObjects(DemoServer, DemoPlaces, () => container)
    const first = await signIn(stand)
    expect(first.status).toBe(200)
    const cookie = first.headers.get('set-cookie')?.split(';')[0]
    await container.destroy()
    container.options.refuse = true
    const again = await signIn(stand, cookie)
    expect(again.status).toBe(503)
    expect(left(stand)).toEqual([{ stored: [], alarm: undefined, running: false }])
  })

  // What a refusal must not undo: a start that answers stores its key, for
  // the tokens signed with it, and an alarm for the end of its hour.
  test('a start that answers stores its key and sets its alarm for the end of its hour', async () => {
    const stand = durableObjects(DemoServer, DemoPlaces, () => new Container())
    const before = Date.now()
    const answer = await signIn(stand)
    expect(answer.status).toBe(200)
    expect(typeof (await answer.json()).token).toBe('string')
    const [kept] = left(stand)
    expect(kept.stored).toEqual(['key'])
    expect(kept.running).toBe(true)
    expect(kept.alarm).toBeGreaterThanOrEqual(before + SERVER_MINUTES * 60_000)
    expect(kept.alarm).toBeLessThanOrEqual(Date.now() + SERVER_MINUTES * 60_000)
  })
})

describe('a server ends at the end of its hour, in use or not (0225)', () => {
  const cookieOf = (answer) => answer.headers.get('set-cookie')?.split(';')[0]
  const forms = (stand, cookie, query = '') =>
    worker.fetch(new Request(`https://formancy.ai${PREFIX}/v1/forms${query}`, { headers: { cookie, authorization: 'Bearer any' } }), stand.env)
  const free = async (stand) => (await (await worker.fetch(new Request(`https://formancy.ai${PREFIX}/session`), stand.env)).json()).free

  // One request every few minutes kept a server, and its place of the ten,
  // for as long as somebody sent it: nothing ended a server in use. Watched
  // failing with the alarm set again while the container runs: it ran on.
  test('its alarm ends it while it is in use, frees its place and forgets its key', async () => {
    const container = new Container()
    const stand = durableObjects(DemoServer, DemoPlaces, () => container)
    const cookie = cookieOf(await signIn(stand))
    expect((await forms(stand, cookie)).status).toBe(200)
    const [{ server, state }] = [...stand.objects.values()]
    await server.alarm()
    await state.settled()
    expect({ running: container.running, stored: [...state.stored().keys()], free: await free(stand) }).toEqual({
      running: false,
      stored: [],
      free: MAX_INSTANCES,
    })
    const after = await forms(stand, cookie)
    expect([after.status, (await after.json()).message]).toEqual([503, NOT_RUNNING])
    // Said by the Durable Object, in the language the page asks for its forms in (0244).
    expect((await (await forms(stand, cookie, '?language=de-CH')).json()).message).toMatch(/^Für Sie läuft kein Demo-Server: /)
    // And the visitor may start another, as they may after an idle one.
    expect((await signIn(stand, cookie)).status).toBe(200)
    expect(container.starts).toBe(2)
  })

  // The alarm of a server that ended by itself comes while its visitor's
  // next one starts: that one is not a server past its hour.
  test('the alarm of the server before leaves one that is starting alone', async () => {
    const container = new Container()
    const stand = durableObjects(DemoServer, DemoPlaces, () => container)
    const cookie = cookieOf(await signIn(stand))
    container.ends()
    // The next server answers /health once the case lets it: until then it starts.
    let healthy
    const held = new Promise((resolve) => (healthy = resolve))
    container.getTcpPort = () => ({ fetch: async () => held.then(() => new Response('{}', { status: 200 })) })
    const [{ server }] = [...stand.objects.values()]
    const starting = signIn(stand, cookie)
    while (container.starts < 2) await new Promise((resolve) => setTimeout(resolve, 0))
    await server.alarm()
    healthy()
    expect((await starting).status).toBe(200)
    expect({ running: container.running, destroyed: container.destroyed }).toEqual({ running: true, destroyed: 0 })
  })
})

describe('one connection holds a few of the places (0227)', () => {
  const cookieOf = (answer) => answer.headers.get('set-cookie')?.split(';')[0]
  const MINE = '203.0.113.7'
  /** A demo and the containers its visitors were given. */
  const opened = () => {
    const containers = []
    const stand = durableObjects(DemoServer, DemoPlaces, () => {
      containers.push(new Container())
      return containers.at(-1)
    })
    return { stand, containers }
  }

  // Ten sign-ins from one machine, one request each, were the whole demo.
  // Watched failing with the address not handed to the count: the fourth
  // started a server.
  test('its next sign-in starts nothing and says so, and others are let in', async () => {
    const { stand, containers } = opened()
    const cookies = []
    for (let at = 0; at < MAX_PER_CONNECTION; at += 1) {
      const answer = await signIn(stand, undefined, MINE)
      expect(answer.status).toBe(200)
      cookies.push(cookieOf(answer))
    }
    const refused = await signIn(stand, undefined, MINE)
    expect([refused.status, await refused.json()]).toEqual([
      429,
      { code: 'demo-connection-full', message: fullSaid({ freeInMinutes: Math.ceil(PLACE_HELD_MS / 60_000), yours: true }) },
    ])
    expect(refused.headers.get('set-cookie')).toBeNull()
    expect(containers.reduce((starts, container) => starts + container.attempts, 0)).toBe(MAX_PER_CONNECTION)
    // The browser that has one signs in to it again, as anybody.
    expect((await signIn(stand, cookies[0], MINE)).status).toBe(200)
    expect((await signIn(stand, undefined, '203.0.113.8')).status).toBe(200)
  })

  // What is kept says which places are one connection's, and not whose it
  // is; and nothing of it is left once no server runs. Watched failing with
  // the address itself for its mark.
  test('the count keeps a mark and never the address, and nothing once the last server ends', async () => {
    const { stand, containers } = opened()
    for (let at = 0; at < 2; at += 1) await signIn(stand, undefined, MINE)
    expect(JSON.stringify([...stand.count.stored()])).not.toContain(MINE)
    const marks = Object.values(stand.count.stored().get('places')).map(({ from }) => from)
    expect(marks).toEqual([expect.stringMatching(/^[0-9a-f]{64}$/), marks[0]])
    for (const container of containers) container.ends()
    await new Promise((resolve) => setTimeout(resolve, 0))
    for (const { state } of stand.objects.values()) await state.settled()
    expect([...stand.count.stored().keys()]).toEqual([])
    // Nor does a server that ended keep its own copy of the mark until its hour.
    expect([...stand.objects.values()].map(({ state }) => [...state.stored().keys()])).toEqual([['key'], ['key']])
  })

  // The visitor's other tab may still ask for the server that ended while
  // they sign in to the next: it finds none, which says nothing of the place
  // just taken. Given back there, it is open to one more of the connection.
  // Watched failing with that request freeing the place.
  test('a request that finds the server before ended gives back no place taken since', async () => {
    const { stand, containers } = opened()
    const cookie = cookieOf(await signIn(stand, undefined, MINE))
    const [[name, { server, state }]] = [...stand.objects]
    containers[0].ends()
    await new Promise((resolve) => setTimeout(resolve, 0))
    await state.settled()
    expect(stand.count.stored().get('places')).toBeUndefined()
    const reach = stand.env.PLACES.get
    let asked = 0
    stand.env.PLACES.get = (id) => {
      const count = reach(id)
      const take = async (...given) => {
        const taken = await count.take(...given)
        // Between the place taken and the start of the server it is for.
        const late = await server.fetch(new Request(`https://formancy.ai${PREFIX}/v1/forms`))
        expect(late.status).toBe(503)
        asked += 1
        return taken
      }
      return { ...count, take }
    }
    expect((await signIn(stand, cookie, MINE)).status).toBe(200)
    await state.settled()
    expect(asked).toBe(1)
    expect(Object.keys(stand.count.stored().get('places') ?? {})).toEqual([name])
  })

  // A place the count gave up under a server that runs on comes back with the
  // server's next use, and as its connection's: as nobody's, it would leave
  // room for a fourth. Watched failing with the use saying who alone.
  test('a place the count had given up comes back as its connection’s', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const { stand } = opened()
      const cookie = cookieOf(await signIn(stand, undefined, MINE))
      const [[name, { state }]] = [...stand.objects]
      const { from } = stand.count.stored().get('places')[name]
      stand.count.storage.kv.put('places', {})
      vi.advanceTimersByTime(PLACE_TOLD_MS)
      await worker.fetch(new Request(`https://formancy.ai${PREFIX}/v1/forms`, { headers: { cookie } }), stand.env)
      await state.settled()
      expect(stand.count.stored().get('places')).toEqual({ [name]: { until: Date.now() + PLACE_HELD_MS, from } })
      expect(from).toMatch(/^[0-9a-f]{64}$/)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('a failed start says why in the live log (0086)', () => {
  // On Cloudflare every start of the first deploy failed, on 2026-10-19, and
  // the Worker said nothing: the Durable Object turned each failure into the
  // visitor's 503 and kept no trace of the step that failed. Each way the
  // stand-in fails is said once, with its step and what it threw.
  test.each([
    ['refuse', /^live demo: a start failed: start threw Error: the start was refused$/],
    ['timeout', /^live demo: a start failed: inactivity-timeout threw Error: the inactivity timeout was refused$/],
    [
      'stops',
      /^live demo: a start failed: the container stopped after \d+ ms, before \/health answered, after 1 probe; the last threw Error: Container is not listening to port 4390$/,
    ],
  ])('a container that fails with %s', async (way, line) => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const stand = durableObjects(DemoServer, DemoPlaces, () => new Container({ [way]: true }))
      expect((await signIn(stand)).status).toBe(503)
      expect(said.mock.calls).toEqual([[expect.stringMatching(line)]])
    } finally {
      said.mockRestore()
    }
  })

  // The start's key signs every token of the visitor's server. A platform
  // error that quoted the container's environment would put it in the
  // line, which the live log shows to whoever tails it: cut out.
  test("never says the start's key, even when the platform's error quoted it", async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const stand = durableObjects(DemoServer, DemoPlaces, () => new Container({ quotes: true }))
      expect((await signIn(stand)).status).toBe(503)
      const [[line]] = said.mock.calls
      expect(line).toContain(':"<key>"')
      expect(line).not.toMatch(/[A-Za-z0-9_-]{43}/)
    } finally {
      said.mockRestore()
    }
  })
})

describe('a start Cloudflare has no instance for is started again (0087)', () => {
  // On Cloudflare every start of the first deploy waited out its deadline
  // with nothing running: Cloudflare says a start it has no instance for
  // only by rejecting monitor(), which the Durable Object never asked, so
  // it waited for a container that would never run. It now starts again,
  // and the start that answers says how long it took and how often.
  test('a start with no instance the first two times is started again and answers', async () => {
    const said = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      const container = new Container({ noInstance: 2 })
      const stand = durableObjects(DemoServer, DemoPlaces, () => container)
      const answer = await signIn(stand)
      expect(answer.status).toBe(200)
      expect({ attempts: container.attempts, starts: container.starts }).toEqual({ attempts: 3, starts: 1 })
      expect(said.mock.calls).toEqual([
        [expect.stringMatching(/^live demo: a start answered after \d+ ms, after \d+ probes?, started again 2 times after Cloudflare had no instance$/)],
      ])
    } finally {
      said.mockRestore()
    }
  })

  // Any other rejection is a container that failed: not started again,
  // and said at once rather than after the deadline.
  test("a container that failed is said with monitor()'s words, at once, and not started again", async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const container = new Container({ fails: true })
      const stand = durableObjects(DemoServer, DemoPlaces, () => container)
      const started = Date.now()
      expect((await signIn(stand)).status).toBe(503)
      expect(Date.now() - started).toBeLessThan(5_000)
      expect(container.attempts).toBe(1)
      expect(said.mock.calls).toEqual([
        [
          expect.stringMatching(
            /^live demo: a start failed: the container stopped after \d+ ms, before \/health answered, after 1 probe; the last threw Error: monitor\(\) rejected: the image failed$/,
          ),
        ],
      ])
    } finally {
      said.mockRestore()
    }
  })
})

describe('the demo’s places are counted, and a visitor told at once when none is free (0221)', () => {
  const cookieOf = (answer) => answer.headers.get('set-cookie')?.split(';')[0]
  /** The page's list, for whoever holds `cookie`. */
  const list = async (stand, cookie) =>
    (await worker.fetch(new Request(`https://formancy.ai${PREFIX}/session`, { headers: cookie === undefined ? {} : { cookie } }), stand.env)).json()
  /** What the page's list says of the places, for whoever holds `cookie`. */
  const full = async (stand, cookie) => (await list(stand, cookie)).full
  const settled = async (stand) => {
    for (const { state } of stand.objects.values()) await state.settled()
  }
  /** A demo with every place taken, one visitor's container each. */
  const crowd = async () => {
    const containers = []
    const stand = durableObjects(DemoServer, DemoPlaces, () => {
      containers.push(new Container())
      return containers.at(-1)
    })
    const cookies = []
    for (let visitor = 0; visitor < MAX_INSTANCES; visitor += 1) {
      const answer = await signIn(stand)
      expect(answer.status).toBe(200)
      cookies.push(cookieOf(answer))
    }
    return { stand, containers, cookies }
  }

  // The one sign, before all are taken, that the count counts at all: a
  // binding that answers nothing would say null here, and let everybody in.
  test('the list says how many are free, and that the count did not answer', async () => {
    const stand = durableObjects(DemoServer, DemoPlaces, () => new Container())
    expect((await list(stand)).free).toBe(MAX_INSTANCES)
    await signIn(stand)
    expect((await list(stand)).free).toBe(MAX_INSTANCES - 1)
    stand.env.PLACES.get = () => {
      throw new Error('the count is gone')
    }
    expect((await list(stand)).free).toBeNull()
  })

  // Cloudflare refuses the eleventh start only by never giving it an
  // instance, which the Worker waits a minute for: the page now says so
  // before a press, and a press that comes all the same starts nothing.
  test('the visitor after the last place starts nothing, and reads so in the list and the refusal', async () => {
    const { stand, containers, cookies } = await crowd()
    const said = await full(stand)
    expect(said).toBe(fullSaid({ freeInMinutes: Math.ceil(PLACE_HELD_MS / 60_000) }))
    const late = await signIn(stand)
    expect([late.status, await late.json()]).toEqual([503, { code: 'demo-full', message: said }])
    expect(late.headers.get('set-cookie')).toBeNull()
    expect(containers.reduce((starts, container) => starts + container.attempts, 0)).toBe(MAX_INSTANCES)
    // Whoever has a server has it still, as another person too.
    expect(await full(stand, cookies[3])).toBeNull()
    expect((await signIn(stand, cookies[3])).status).toBe(200)
  })

  // A container that ends -- its idle time out -- gives its place back then,
  // not when the count would have given it up.
  test('a server that ends frees its place', async () => {
    const { stand, containers } = await crowd()
    containers[0].ends()
    await new Promise((resolve) => setTimeout(resolve, 0))
    await settled(stand)
    expect(await full(stand)).toBeNull()
    expect((await signIn(stand)).status).toBe(200)
    expect(await full(stand)).not.toBeNull()
  })

  // Stopped while nobody looked -- a deploy stops them all, their objects
  // asleep -- a server's place is free once its visitor comes back to it.
  test('a server found stopped frees its place', async () => {
    const { stand, containers, cookies } = await crowd()
    containers[4].running = false
    const answer = await worker.fetch(new Request(`https://formancy.ai${PREFIX}/v1/forms`, { headers: { cookie: cookies[4] } }), stand.env)
    expect(answer.status).toBe(503)
    await settled(stand)
    expect(await full(stand)).toBeNull()
  })

  // Every start of the first deploy failed: each would have kept a place
  // nobody uses, and ten of them the demo.
  test('a start that failed keeps no place, and nothing is stored once none is held', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const stand = durableObjects(DemoServer, DemoPlaces, () => new Container({ refuse: true }))
      for (let visitor = 0; visitor < MAX_INSTANCES + 1; visitor += 1) {
        expect((await (await signIn(stand)).json()).message).toBe(START_FAILED)
        await settled(stand)
      }
      expect(await full(stand)).toBeNull()
      expect({ stored: [...stand.count.stored().keys()], alarm: stand.count.alarm }).toEqual({ stored: [], alarm: undefined })
    } finally {
      quiet.mockRestore()
    }
  })

  // A server is told of as in use while its visitor works, once a minute
  // and no more: untold, its place would be given away under them; told with
  // every request, each would cost another.
  test('a server in use keeps its place, told of once a minute', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const { stand, cookies } = await crowd()
      const forms = async () => {
        await worker.fetch(new Request(`https://formancy.ai${PREFIX}/v1/forms`, { headers: { cookie: cookies[0] } }), stand.env)
        await settled(stand)
      }
      const longest = () => Math.max(...Object.values(stand.count.stored().get('places')).map(({ until }) => until))
      const before = longest()
      vi.advanceTimersByTime(PLACE_TOLD_MS - 1)
      await forms()
      expect(longest()).toBe(before)
      vi.advanceTimersByTime(1)
      await forms()
      expect(longest()).toBe(before + PLACE_TOLD_MS)
      // The others went without a word: theirs are free once their time is up, and only then.
      vi.advanceTimersByTime(PLACE_HELD_MS - PLACE_TOLD_MS - 1)
      expect(await full(stand)).not.toBeNull()
      vi.advanceTimersByTime(1)
      expect(await full(stand)).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  // A container whose key is gone is destroyed for a new one: that it ended
  // is no news of the new one's place, which would be given away under it.
  test('a server started anew keeps its place as the one before it ends', async () => {
    const { stand, containers, cookies } = await crowd()
    const [mine] = [...stand.objects.values()]
    mine.state.storage.kv.delete('key')
    expect((await signIn(stand, cookies[0])).status).toBe(200)
    await new Promise((resolve) => setTimeout(resolve, 0))
    await settled(stand)
    expect({ starts: containers[0].starts, destroyed: containers[0].destroyed, free: (await full(stand)) === null }).toEqual({
      starts: 2,
      destroyed: 1,
      free: false,
    })
  })

  // A visitor who works on past a count that forgot them -- untold for want
  // of an answer -- signs in to a server that runs, whoever holds the ten.
  test('a visitor whose server runs signs in to it, counted or not', async () => {
    const { stand, cookies } = await crowd()
    const held = stand.count.stored().get('places')
    const [mine, ...others] = Object.keys(held)
    stand.count.storage.kv.put('places', { ...Object.fromEntries(others.map((who) => [who, held[who]])), somebody: { until: Date.now() + PLACE_HELD_MS } })
    expect(cookies[0]).toContain(mine)
    expect((await signIn(stand, cookies[0])).status).toBe(200)
  })

  // The count is a courtesy: with it gone the demo starts servers as before
  // it was there, up to Cloudflare's own cap.
  test('a count that cannot be asked turns nobody away', async () => {
    const { stand } = await crowd()
    stand.env.PLACES.get = () => {
      throw new Error('the count is gone')
    }
    expect(await full(stand)).toBeNull()
    expect((await signIn(stand)).status).toBe(200)
  })
})
