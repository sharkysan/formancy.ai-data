/*
 * The live demo's Worker on Cloudflare (0070): its fetch, which is
 * worker/handle.ts with each visitor's Durable Object as their instance,
 * that Durable Object, DemoServer, which starts the visitor's container
 * with a key of its own, signs their tokens with it, forwards their
 * requests to it, and ends it and forgets its key an hour after its start; and the
 * one DemoPlaces, which counts who holds a place (0221).
 *
 * The only file that imports `cloudflare:workers`, and the only one this
 * package's suite does not run: wrangler@4.146.0 refused to run a local
 * container on Windows, and in WSL against Docker Desktop the sidecar it
 * reaches containers through failed at its first iptables rule, so the
 * container never answered (measured on 2026-10-16 and 2026-10-17).
 * `pnpm test:live-demo` runs this module, built to
 * dist/worker/cloudflare.mjs, in front of the real image over a stand-in
 * for Cloudflare's runtime written from its documentation
 * (scripts/live-demo-gate/cloudflare.mjs says what it is and is not), and
 * scripts/live-demo-gate/worker.test.mjs, in `pnpm test:repo`, runs it over
 * the same stand-in with containers that fail to start; that workerd and
 * Cloudflare's containers behave as documented is the first deploy's to
 * read (RELEASING.md), as 0069's Cloudflare behaviour was. It is excluded
 * from the suite's coverage for that reason. Everything it decides with --
 * the routes, the cookie, the refusals, the forwarded headers, the key and
 * the deadline -- is in worker/, tested in Node, and type-checked against
 * the Workers runtime's types by tsconfig.worker.json.
 *
 * It uses the Durable Object Container API (`ctx.container`), which
 * Cloudflare's documentation recommends for new applications, rather than
 * the `Container` class of @cloudflare/containers: no runtime package is
 * bundled into the Worker.
 */
import { DurableObject } from 'cloudflare:workers'
import { IDENTITY_SECRET_VARIABLE, SERVER_PORT } from './image/contract.js'
import { languageOf } from './language.js'
import { mintToken } from './token.js'
import { forwardFailed, notRunning } from './worker/answers.js'
import { markOf } from './worker/connection.js'
import { handle } from './worker/handle.js'
import { IDLE_MINUTES, PLACE_TOLD_MS, SERVER_MINUTES } from './worker/limits.js'
import { current, keep, release, stand, take } from './worker/places.js'
import type { Full, Held, PlacesNow } from './worker/places.js'
import { claimsFor, personaById } from './worker/session.js'
import type { SignInResult } from './worker/session.js'
import { failedStartLine, monitorRejected, newKey, noInstance, startedLine, untilStopped, waitUntilHealthy } from './worker/start.js'
import type { FailedStart } from './worker/start.js'

interface Env {
  DEMO: DurableObjectNamespace<DemoServer>
  PLACES: DurableObjectNamespace<DemoPlaces>
}

/** The one DemoPlaces there is. */
const places = (env: Env): DurableObjectStub<DemoPlaces> => env.PLACES.get(env.PLACES.idFromName('places'))

const IDLE_MS = IDLE_MINUTES * 60_000

/** What a DemoServer stores: the key its container was last started with, and the mark its place was taken under (0227), which it says again with every use. */
const KEY = 'key'
const FROM = 'from'

/** What DemoPlaces stores: who holds a place, until when and from which connection by its mark; and the secret those marks are made with (0227). */
const HELD = 'places'
const MARKS = 'marks'

/**
 * Who holds one of the demo's places (0221): one Durable Object for
 * everybody, whose requests Cloudflare runs one at a time, so that two
 * visitors never take the last place both. Every rule is worker/places.ts's;
 * this keeps the record, and forgets it once the last place is free.
 */
export class DemoPlaces extends DurableObject<Env> {
  #held(): Held {
    return this.ctx.storage.kv.get<Held>(HELD) ?? {}
  }

  async #store(held: Held): Promise<void> {
    const until = Object.values(held).map((place) => place.until)
    if (until.length === 0) {
      await this.ctx.storage.deleteAlarm()
      await this.ctx.storage.deleteAll()
      return
    }
    this.ctx.storage.kv.put(HELD, held)
    await this.ctx.storage.setAlarm(Math.max(...until))
  }

  /** RPC: how the places stand for `who`; undefined, a visitor with no server yet. */
  look(who: string | undefined): PlacesNow {
    return stand(this.#held(), who, Date.now())
  }

  /** RPC: a place for `who`, from `connection`: `full` null, it is held, and `from` is the connection's mark; else that none is free, or none for that connection. */
  async take(who: string, connection?: string): Promise<{ full: Full | null; from?: string }> {
    // Making the mark is waited for, and a wait lets the next request in: it is
    // kept out until this one's place is written, or the last place given back
    // meanwhile would take the record and the secret with it.
    return this.ctx.blockConcurrencyWhile(async () => {
      const from = connection === undefined ? undefined : await this.#mark(connection)
      const taken = take(this.#held(), who, Date.now(), from)
      await this.#store(taken.held)
      return { full: taken.full, ...(from === undefined ? {} : { from }) }
    })
  }

  /** The mark of `connection`, by a secret made with the first and forgotten with the last place held. */
  #mark(connection: string): Promise<string> {
    const { kv } = this.ctx.storage
    const secret = kv.get<string>(MARKS) ?? newKey()
    kv.put(MARKS, secret)
    return markOf(connection, secret)
  }

  /** RPC: `who`'s server is in use, its place taken from the connection marked `from`. */
  async keep(who: string, from?: string): Promise<void> {
    await this.#store(keep(this.#held(), who, Date.now(), from))
  }

  /** RPC: `who`'s server runs no longer. */
  async release(who: string): Promise<void> {
    await this.#store(release(this.#held(), who, Date.now()))
  }

  /** Once the last place's time is up: whatever is over is forgotten. */
  override async alarm(): Promise<void> {
    await this.#store(current(this.#held(), Date.now()))
  }
}

/**
 * One visitor's server: a Durable Object named by their cookie, with the
 * container wrangler.json attaches to this class. Its container runs the
 * image's data server and PostgreSQL, started with a key made for that
 * start alone, so a token from before a restart is refused after it.
 */
export class DemoServer extends DurableObject<Env> {
  /**
   * The start under way, which every sign-in and forward that arrives
   * during it waits for, so two tabs pressing at once start one container
   * with one key. Not blockConcurrencyWhile: a start may take up to
   * START_DEADLINE_MS, 30 s, and a callback that runs past 30 s resets the
   * Durable Object (Cloudflare's DurableObjectState documentation).
   */
  #starting: Promise<string | undefined> | undefined

  /** When this server last said that it is in use (0221), in milliseconds since the epoch; 0, not since this object woke. */
  #told = 0

  /** The sign-ins under way: while one is, the place is theirs, and the server that ended before them frees nothing. */
  #signingIn = 0

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // A Durable Object that starts again -- after a deploy, or evicted while
    // its container ran on -- has no inactivity timeout until it sets one,
    // and without one Cloudflare stops the container shortly after the
    // object is inactive (Cloudflare's documentation of
    // setInactivityTimeout, which says to set it here too).
    const container = ctx.container
    if (container?.running === true) {
      void ctx.blockConcurrencyWhile(async () => {
        try {
          await container.setInactivityTimeout(IDLE_MS)
        } catch {
          // The container then stops sooner than IDLE_MINUTES; the visitor
          // signs in again. A throw here would reset this object.
        }
      })
    }
  }

  /** RPC from the Worker: a token for `personaId`, signed with the key the visitor's running server verifies, starting one when none runs. */
  async signIn(personaId: string, connection?: string): Promise<SignInResult> {
    const persona = personaById(personaId)
    if (persona === undefined) return { ok: false }
    let key: string | undefined
    this.#signingIn += 1
    try {
      const { full, from } = this.#runs() ? { full: null } : await this.#takePlace(connection)
      if (full !== null) return { ok: false, full }
      key = await this.#key()
      if (key !== undefined && from !== undefined) this.ctx.storage.kv.put(FROM, from)
    } finally {
      this.#signingIn -= 1
    }
    if (key === undefined) {
      this.#freePlace()
      return { ok: false }
    }
    this.#keepPlace()
    return { ok: true, ...(await mintToken(key, claimsFor(persona))) }
  }

  /** Whether the visitor's server runs, with the key a token is signed with: it holds a place whatever the count says. */
  #runs(): boolean {
    return this.ctx.container?.running === true && this.ctx.storage.kv.get<string>(KEY) !== undefined
  }

  /**
   * A place for this visitor's server to start in: said at once where there
   * is none, rather than after a start that Cloudflare
   * refuses until its deadline (0087). A count that cannot be asked turns
   * nobody away: Cloudflare's own cap is behind it.
   */
  async #takePlace(connection: string | undefined): Promise<{ full: Full | null; from?: string }> {
    try {
      const taken = await places(this.env).take(this.ctx.id.toString(), connection)
      this.#told = Date.now()
      return taken
    } catch {
      return { full: null }
    }
  }

  /** The server is in use, said at most once in PLACE_TOLD_MS. */
  #keepPlace(): void {
    if (Date.now() - this.#told < PLACE_TOLD_MS) return
    this.#told = Date.now()
    const from = this.ctx.storage.kv.get<string>(FROM)
    this.#tell((count, who) => count.keep(who, from))
  }

  /** The server runs no longer, or never did; said by the sign-in under way itself, where there is one. */
  #freePlace(): void {
    if (this.#signingIn > 0) return
    this.#told = 0
    this.ctx.storage.kv.delete(FROM)
    this.#tell((count, who) => count.release(who))
  }

  /** Tells the count without keeping the visitor waiting; untold, a place is free once its time is up. */
  #tell(what: (count: DurableObjectStub<DemoPlaces>, who: string) => Promise<void>): void {
    const telling = async (): Promise<void> => {
      try {
        await what(places(this.env), this.ctx.id.toString())
      } catch {
        // The count cannot be reached.
      }
    }
    this.ctx.waitUntil(telling())
  }

  /** The key the running server verifies with: the stored one while its container runs, or a new start's. */
  #key(): Promise<string | undefined> {
    if (this.#starting !== undefined) return this.#starting
    const container = this.ctx.container
    if (container === undefined) {
      console.error(failedStartLine({ step: 'other', error: 'no container is attached to this Durable Object' }, undefined))
      return Promise.resolve(undefined)
    }
    const held = this.ctx.storage.kv.get<string>(KEY)
    if (container.running && held !== undefined) return Promise.resolve(held)
    this.#starting = this.#startOrForget(container).finally(() => {
      this.#starting = undefined
    })
    return this.#starting
  }

  /**
   * A start, and after one that failed -- whatever threw, or no answer in
   * time -- everything it might have left forgotten, so that a refused
   * sign-in leaves nothing behind.
   */
  async #startOrForget(container: Container): Promise<string | undefined> {
    const made = newKey()
    let key: string | undefined
    try {
      key = await this.#start(container, made)
    } catch (error) {
      key = failed({ step: 'other', error }, made)
    }
    if (key === undefined) await this.#forget(container)
    return key
  }

  /**
   * Starts the container with `key` and waits for its server to answer
   * /health: the key, kept in storage with an alarm for the server's end (0225) only once the
   * server answers, or undefined when the container could not be started,
   * its inactivity timeout could not be set or it did not answer in time,
   * each said in the live log by the step that failed (0086).
   *
   * Cloudflare says a start it had no instance for, and a container that
   * failed, only by rejecting `monitor()`: a start with no instance is
   * started again within the deadline, as Cloudflare's own Container class
   * does, and any other rejection ends the wait with what it said (0087).
   */
  async #start(container: Container, key: string): Promise<string | undefined> {
    // A container running with a key this object no longer holds would
    // refuse every token signed here.
    if (container.running) await container.destroy()
    let refused: unknown
    let restarts = 0
    const launch = (): void => {
      refused = undefined
      container.start({ env: { [IDENTITY_SECRET_VARIABLE]: key }, enableInternet: false })
      container.monitor().then(
        // It ended, its idle time out: its place is free. One destroyed for a
        // new start says so too, and frees nothing: the place is the sign-in's.
        () => this.#freePlace(),
        (error: unknown) => {
          refused = error
        },
      )
    }
    try {
      launch()
    } catch (error) {
      return failed({ step: 'start', error }, key)
    }
    try {
      await container.setInactivityTimeout(IDLE_MS)
    } catch (error) {
      return failed({ step: 'inactivity-timeout', error }, key)
    }
    const port = container.getTcpPort(SERVER_PORT)
    const running = untilStopped(() => container.running)
    let failure: unknown
    const wait = await waitUntilHealthy(
      async (remaining) => {
        if (refused !== undefined) {
          if (!noInstance(refused) || container.running) {
            failure = refused
            throw new Error(monitorRejected(refused))
          }
          restarts += 1
          launch()
          throw new Error('Cloudflare had no container instance; started again')
        }
        const answer = await port.fetch('http://container/health', { signal: AbortSignal.timeout(remaining) })
        await answer.body?.cancel()
        // Said, so that a wait that gives up names what /health answered.
        if (answer.status !== 200) throw new Error(`/health answered ${String(answer.status)}`)
        return true
      },
      { alive: () => failure === undefined && running() },
    )
    if (!wait.healthy) return failed({ step: 'health', wait, restarts }, key)
    console.log(startedLine(wait, restarts))
    this.ctx.storage.kv.put(KEY, key)
    await this.ctx.storage.setAlarm(Date.now() + SERVER_MINUTES * 60_000)
    return key
  }

  /**
   * After a failed start: the container destroyed if it runs, so it keeps
   * none of max_instances' places, and the key and the alarm of any start
   * before it deleted, so this object keeps nothing and wakes for nothing.
   * The alarm is deleted by itself, not left to deleteAll().
   */
  async #forget(container: Container): Promise<void> {
    try {
      if (container.running) await container.destroy()
    } catch {
      // Already stopped.
    }
    try {
      await this.ctx.storage.deleteAlarm()
      await this.ctx.storage.deleteAll()
    } catch {
      // Storage refused: an alarm left behind deletes the key at its hour.
    }
  }

  /**
   * A request the Worker forwards: to the running server once any start
   * under way has finished; the not-running answer when none runs, since
   * only a sign-in starts one; a bare 502 when the forward fails, since it
   * may have reached the server.
   */
  override async fetch(request: Request): Promise<Response> {
    if (this.#starting !== undefined) await this.#starting
    const container = this.ctx.container
    if (container?.running !== true) {
      // Stopped while this object slept: a deploy, or its idle time.
      if (this.ctx.storage.kv.get<string>(KEY) !== undefined) this.#freePlace()
      return notRunning(languageOf(new URL(request.url)))
    }
    this.#keepPlace()
    try {
      return await container.getTcpPort(SERVER_PORT).fetch(request)
    } catch {
      return forwardFailed()
    }
  }

  /**
   * The server's hour is over (0225): it ends, in use or not, its place is
   * free and its key deleted. While a new start is under way this is the
   * hour of the server before it, which ended by itself: the start sets an
   * alarm of its own, or forgets everything. A destroy that throws leaves the
   * alarm to Cloudflare, which tries it again.
   */
  override async alarm(): Promise<void> {
    if (this.#starting !== undefined) return
    const container = this.ctx.container
    if (container?.running === true) await container.destroy()
    this.#freePlace()
    await this.ctx.storage.deleteAll()
  }
}

/** A failed start, said in the Worker's live log, which `wrangler tail` shows and nothing keeps (0086): undefined, the start's outcome. */
function failed(failure: FailedStart, key: string): undefined {
  console.error(failedStartLine(failure, key))
  return undefined
}

export default {
  fetch(request, env) {
    return handle(
      request,
      (name) => {
        const stub = env.DEMO.get(env.DEMO.idFromName(name))
        return { signIn: async (persona, connection) => await stub.signIn(persona, connection), fetch: (forwarded) => stub.fetch(forwarded) }
      },
      async (name) => await places(env).look(name === undefined ? undefined : env.DEMO.idFromName(name).toString()),
    )
  },
} satisfies ExportedHandler<Env>
