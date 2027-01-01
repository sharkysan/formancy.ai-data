import rateLimit, { normalizeIP } from '@fastify/rate-limit'
import { DEFAULT_LOOKUP_DEADLINE_MS, DEFAULT_SAVE_DEADLINE_MS, REQUEST_BODY_MAX_BYTES } from '@formancy/data-core'
import type { HostIdentity, IdentityVerifier } from '@formancy/data-identity'
import Fastify, { LogController } from 'fastify'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { actionDeadlineProblem, DEFAULT_ACTION_DEADLINE_MS } from './action-deadline.js'
import { DEFAULT_BULK_DEADLINE_MS } from './bulk-deadline.js'
import { CONFIGURATION_ID_MAX_LENGTH } from './config-store.js'
import type { ConfigurationStore } from './config-store.js'
import type { ConnectionRegistry } from './connections.js'
import { crossOrigin, originsProblem } from './cors.js'
import { faultForLog, INTERNAL } from './fault.js'
import { lookupDeadlineProblem } from './lookup-deadline.js'
import { PATH_NOT_PLAIN, plainPath } from './paths.js'
import { DEFAULT_RATE_LIMIT, rateLimited } from './rate-limit.js'
import { saveDeadlineProblem } from './save-deadline.js'
import { adminRoutes } from './routes/admin.js'
import type { AdminOptions } from './routes/admin.js'
import { runtimeRoutes } from './routes/runtime.js'
import type { RuntimeOptions } from './routes/runtime.js'
import { clientAddress, trustedProxiesProblem } from './trusted-proxies.js'

export interface DataServerOptions {
  verifyIdentity: IdentityVerifier
  /**
   * Fastify's logger: `true` for standard output, or a stream to write its
   * lines to. Off by default in tests; the composition root turns it on.
   */
  logger?: boolean | { stream: { write: (line: string) => void } }
  /**
   * Requests per client address per window, on every route but `/health`.
   *
   * Default 600 a minute (`DEFAULT_RATE_LIMIT`). Generous on purpose: a lookup
   * is a request per pause in typing. What it is for is the other case:
   * somebody replaying tokens at the verifier as fast as the network allows.
   * The runnable server reads `FORMANCY_DATA_RATE_LIMIT` for it (main.ts).
   * The client address is the peer's, unless `trustedProxies` names it:
   * behind a reverse proxy it does not name, every client shares the
   * proxy's address and one bucket, which the setting raises and does not
   * split. An IPv6 client is counted by its /64.
   */
  rateLimit?: { max: number; timeWindowMs: number }
  /**
   * The proxies whose X-Forwarded-For is believed (0071): IP addresses and
   * CIDR ranges, checked as `FORMANCY_DATA_TRUSTED_PROXIES` is, so `*`, a
   * hop count, an empty entry or a range written with an interface's
   * address stops the server here. A request whose peer is in the list is
   * counted by the rate limiter and named in the log by the address Fastify
   * reads from X-Forwarded-For: from the right, the first address not in
   * the list. One that is not an IP address is not believed. Empty or
   * absent, nothing is trusted and every request is its peer's. Fastify's
   * request.host and request.protocol then follow X-Forwarded-Host and
   * X-Forwarded-Proto from a listed peer too; nothing here reads either.
   */
  trustedProxies?: readonly string[]
  /**
   * Whether a key set file failed its last read again (0251, 0256). Absent,
   * `/health` answers as before. True, it stays 200 and says
   * `identityKeysStale: true`, so a probe that treats 503 as down does not
   * restart a server that is still serving; the previous set still verifies
   * tokens.
   */
  identityKeysStale?: () => boolean
  /**
   * The administrator's plane: connections, discovery, proposals, publication
   * and drift. Absent, none of those routes exist — a server without a store
   * answers 404 for them rather than pretending. Its audit sink is required:
   * every request that reaches one of its routes is an event (0033).
   *
   * `publisherRoles` puts publication under review (0065): nobody publishes
   * or imports directly, an administrator submits a draft and a holder of
   * one of these roles who did not submit it approves it, and restoring is
   * a publisher's. Each must be one of `adminRoles`. Absent, there is no
   * review; the runnable server reads `FORMANCY_DATA_PUBLISHER_ROLES` for it
   * (main.ts).
   *
   * `browseRoles` names who may read any table or view of a connection, a
   * page of rows at a time (0099). Each must be one of `adminRoles`.
   * Absent, nobody browses; the runnable server reads
   * `FORMANCY_DATA_BROWSE_ROLES` for it.
   */
  admin?: {
    registry: ConnectionRegistry
    store: ConfigurationStore
    adminRoles: readonly string[]
    publisherRoles?: readonly string[]
    browseRoles?: readonly string[]
    audit: AdminOptions['audit']
  }
  /**
   * The runtime plane: published forms, their records and their lookups, for
   * the host application's people. Absent, none of those routes exist.
   *
   * `origins`: the origins a page may call these routes from, each exactly
   * as a browser sends `Origin` -- `https://app.example`, or plain HTTP on
   * localhost, 127.0.0.1 or [::1] -- checked as `FORMANCY_DATA_CORS_ORIGINS`
   * is, so a wildcard, a pattern or `null` stops the server here (0060).
   * Empty or absent, nothing is offered across origins. The administrator's
   * plane has no such list: it answers no other origin.
   *
   * `lookupDeadlineMs`: how long one lookup statement may run, counted from
   * when the adapter is asked for it -- so a wait for a pooled connection
   * counts, and reading the form and opening its connection do not -- before
   * the server stops it: a search is then answered `503 lookup-timeout`, and
   * a resolve, or a membership check inside a write, `503 unavailable`
   * (0061). A whole number from 1 to 2147483647, or the server is not built.
   * Default `DEFAULT_LOOKUP_DEADLINE_MS`, derived from the published
   * performance figures; the runnable server reads
   * `FORMANCY_DATA_LOOKUP_DEADLINE_MS` for it (main.ts).
   *
   * `saveDeadlineMs`: how long a save of a record with its rows may wait
   * for a lock, and after which none of its steps starts -- past it the
   * save is rolled back and answered `503 unavailable` (0155). A whole
   * number from 1 to 2147483647, or the server is not built. Default
   * `DEFAULT_SAVE_DEADLINE_MS`, measured; the runnable server reads
   * `FORMANCY_DATA_SAVE_DEADLINE_MS` for it, and refuses to start where a
   * SQL Server connection is allowed and twice it is not below mssql's
   * request timeout (`saveDeadlineFit`). That fit is the runnable server's
   * check alone: here only the whole number is, so an embedder whose
   * registry has a SQL Server connection holds its deadline to it.
   *
   * `actionDeadlineMs`: how long a run of an action may take before the
   * database stops it -- PostgreSQL's statement timeout before each of its
   * statements, to what remains of it, and SQL Server's request timeout for
   * its one batch, half of it the lock's own bound (0160) -- answered
   * `503 action-timeout` on PostgreSQL, rolled back, and `502
   * unknown-outcome` on SQL Server, where it may have committed (0161). A
   * whole number from 1 to 2147483647, or the server is not built. Default
   * `DEFAULT_ACTION_DEADLINE_MS`, 15 s, chosen and not measured; the
   * runnable server reads `FORMANCY_DATA_ACTION_DEADLINE_MS` for it.
   *
   * `bulkDeadlineMs`: how long a request that deletes (0173) or changes
   * (0175) the chosen records of a page, or creates a page of a file's
   * lines (0183), may go on sending them, checked before each record or
   * line and never during one: every one after it is answered not sent. A whole
   * number from 1 to 2147483647, or the server is not built. Default
   * `DEFAULT_BULK_DEADLINE_MS`, 14 s, chosen and not measured; the runnable
   * server reads `FORMANCY_DATA_BULK_DEADLINE_MS` for it.
   */
  runtime?: {
    registry: ConnectionRegistry
    store: ConfigurationStore
    audit?: NonNullable<RuntimeOptions['audit']>
    origins?: readonly string[]
    lookupDeadlineMs?: number
    saveDeadlineMs?: number
    actionDeadlineMs?: number
    bulkDeadlineMs?: number
  }
}

/** The largest request body accepted: data-core's, so a client that cuts a file's lines into pages counts against it too (0183). */
const BODY_LIMIT = REQUEST_BODY_MAX_BYTES

declare module 'fastify' {
  interface FastifyRequest {
    identity?: HostIdentity
  }
}

/**
 * A request as the log names it: its method and the route that answered it,
 * never the path, the query or the Host header it was sent with. Those are
 * whatever a caller typed, token or none -- a connection string pasted where
 * a connection's name goes, a password in a query -- and the log is the
 * stream the audit trail is written to, read by whoever runs the collector
 * (0033). Fastify's default writes the URL and the Host as sent.
 */
function requestForLog(request: FastifyRequest) {
  const address = clientAddress(request)
  // The socket's port is the peer's: beside an address a trusted proxy
  // forwarded it would be the proxy's connection, so it is left out (0071).
  const port = address === request.socket.remoteAddress ? request.socket.remotePort : undefined
  return { method: request.method, route: request.routeOptions.url ?? null, remoteAddress: address, ...(port === undefined ? {} : { remotePort: port }) }
}

/** Fastify's request lines, but for its 404 line, which names the path it was sent: here, a 404 is named by its method. */
class RouteOnlyLog extends LogController {
  override routeNotFound(request: FastifyRequest): void {
    if (this.isLogDisabled(request)) return
    request.log.info({ req: request }, 'no route matches')
  }
}

/** The status an error asks for where it is one a server may answer with; 500 otherwise, as for whatever was thrown that is no error. */
function statusOf(error: unknown): number {
  const status = typeof error === 'object' && error !== null ? (error as { statusCode?: unknown }).statusCode : undefined
  return typeof status === 'number' && Number.isInteger(status) && status >= 400 && status <= 599 ? status : 500
}

/**
 * The answer to an error no route caught. Fastify's own refusals of a
 * request -- a body that is no JSON, or too large, a request past the rate
 * limit -- go on as Fastify answers them. Anything else is a fault: a stored
 * version edited by hand, a file system's error, an adapter's statement the
 * database will not have. Its message is written for the operator and may
 * name a path, a table or a host, which Fastify's default would send to
 * whoever asked: here the client gets one sentence, and the log what
 * `faultForLog` keeps of it.
 */
async function uncaught(error: unknown, request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
  const status = statusOf(error)
  // The limiter's refusal is a body already, made where the limiter is registered: only an Error is Fastify's to make one of.
  if (status < 500) return error instanceof Error ? reply.send(error) : reply.code(status).send(error)
  request.log.error({ req: request, err: faultForLog(error) }, 'a request failed in the server')
  return reply.code(status).send({ code: 'internal', message: INTERNAL })
}

function bearer(request: FastifyRequest): string | undefined {
  const header = request.headers.authorization
  if (header === undefined) return undefined
  const match = /^Bearer ([A-Za-z0-9._~+/=-]+)$/.exec(header)
  return match?.[1]
}

/**
 * The HTTP surface, as far as it exists.
 *
 * The administrator's plane is registered when the server is given a store,
 * a connection registry and the roles that administer. The record and lookup
 * routes arrive with the operations they call: a route that answered before
 * the adapters behind it could would be a documented-but-inert endpoint, which
 * is the failure this repository refuses.
 *
 * `GET /v1/whoami` is for the person wiring a host application in: it returns
 * exactly the identity the server derived from the host's token, so a wrong
 * issuer, audience or claim mapping is visible before any form depends on it.
 */
export async function createDataServer(options: DataServerOptions): Promise<FastifyInstance> {
  // Checked before anything is built, as main.ts checks the setting: a list
  // nobody could have meant does not start a server that grants it. A copy
  // is checked and granted, since building awaits before the grants are
  // made, and an embedder's array changed meanwhile would be granted
  // unchecked.
  const given = options.runtime?.origins ?? []
  const listed: unknown = given
  const origins = Array.isArray(listed) ? Object.freeze([...given]) : given
  const refused = originsProblem(origins)
  if (refused !== undefined) throw new Error(refused)
  // The deadline by the variable's rule (lookup-deadline.ts): 0 or a value
  // past what a timer holds refuses every lookup at once, and a fraction or
  // NaN makes Node's timer throw on every lookup and every write with a
  // lookup field, so either stops the server here instead.
  const lookupDeadlineMs = options.runtime?.lookupDeadlineMs ?? DEFAULT_LOOKUP_DEADLINE_MS
  const deadlineRefused = lookupDeadlineProblem('runtime.lookupDeadlineMs', lookupDeadlineMs)
  if (deadlineRefused !== undefined) throw new Error(deadlineRefused)
  // A save's by its variable's rule (save-deadline.ts): the planner throws on anything else, at every save.
  const saveDeadlineMs = options.runtime?.saveDeadlineMs ?? DEFAULT_SAVE_DEADLINE_MS
  const saveRefused = saveDeadlineProblem('runtime.saveDeadlineMs', saveDeadlineMs)
  if (saveRefused !== undefined) throw new Error(saveRefused)
  // A run's by its variable's rule (action-deadline.ts): a fraction or NaN would reach every run's statement timeout, 0 would refuse every run.
  const actionDeadlineMs = options.runtime?.actionDeadlineMs ?? DEFAULT_ACTION_DEADLINE_MS
  const actionRefused = actionDeadlineProblem('runtime.actionDeadlineMs', actionDeadlineMs)
  if (actionRefused !== undefined) throw new Error(actionRefused)
  // A request's over chosen records by the lookup deadline's rule (bulk-deadline.ts): 0 would answer every record not sent.
  const bulkDeadlineMs = options.runtime?.bulkDeadlineMs ?? DEFAULT_BULK_DEADLINE_MS
  const bulkRefused = lookupDeadlineProblem('runtime.bulkDeadlineMs', bulkDeadlineMs)
  if (bulkRefused !== undefined) throw new Error(bulkRefused)
  // The proxies by the setting's rule (trusted-proxies.ts, 0071): a list
  // that would believe every client about itself stops the server here. A
  // copy is checked and handed to Fastify, as the origins are.
  const offered = options.trustedProxies ?? []
  const proxyList: unknown = offered
  const trustedProxies = Array.isArray(proxyList) ? Object.freeze([...offered]) : offered
  const proxiesRefused = trustedProxiesProblem(trustedProxies)
  if (proxiesRefused !== undefined) throw new Error(proxiesRefused)

  const logger = options.logger ?? false
  const app = Fastify({
    logger: logger === false ? false : { serializers: { req: requestForLog }, ...(logger === true ? {} : { stream: logger.stream }) },
    logController: new RouteOnlyLog(),
    bodyLimit: BODY_LIMIT,
    // The longest path parameter is a form id, and the router's default of
    // 100 refused the store's longer ones with 414 before any route ran: a
    // form could be proposed and never published. Lookup sources and
    // connection ids are shorter.
    routerOptions: { maxParamLength: CONFIGURATION_ID_MAX_LENGTH },
    // Absent unless proxies are named: Fastify then reads no X-Forwarded-*
    // header at all, as before 0071.
    ...(trustedProxies.length === 0 ? {} : { trustProxy: [...trustedProxies] }),
  })

  app.setErrorHandler(uncaught)

  // Nothing this server answers may be kept by a cache (0037). A form id may
  // end in `.js` or `.css`, which a CDN caches by extension, and a cache that
  // does not treat Authorization as private would hand one person's form or
  // record to the next. Set on every answer that runs the hooks, refusals
  // and errors included, and over anything a route set: a route that wanted
  // to be cached would be a decision, not a header. What is written before
  // any hook -- the router's 400 for an escape that does not decode and its
  // 414, the 503 while closing, what Node's parser refuses -- carries none,
  // and holds no form or record.
  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('cache-control', 'no-store')
    return payload
  })

  // Global, unlike formancy's server, where the management plane is
  // authenticated by its own sessions: every route here except /health is
  // reachable by anybody holding a browser and does work before refusing.
  // Counted by the address the log names (trusted-proxies.ts), masked as the
  // limiter's own default key is: an IPv6 client by its /64.
  const limit = options.rateLimit ?? DEFAULT_RATE_LIMIT
  await app.register(rateLimit, {
    global: true,
    max: limit.max,
    timeWindow: limit.timeWindowMs,
    keyGenerator: (request) => normalizeIP(clientAddress(request)),
    // Fastify's own body for a 429, and what its sentence is made of beside it.
    errorResponseBuilder: (_request, { statusCode, after }) => ({ statusCode, error: 'Too Many Requests', ...rateLimited(after) }),
  })

  // A path a proxy could read differently from the router is answered here,
  // before any route's work (paths.ts, 0037): before a plane's hooks, before
  // the token is read, before the audit's own onRequest. A route that
  // matched still writes its plane's one event, by this status, since the
  // plane's onSend and onResponse run for any answer its route gives (0033).
  // The limiter puts its hook on each route, and a route's own hooks run
  // after every hook added here, so it would never see this refusal: it is
  // asked here instead, and a request it has counted is not counted again.
  // `request.url` is the target as sent: Fastify reads it from the raw
  // request, and nothing here rewrites URLs.
  const counted = app.rateLimit()
  app.addHook('onRequest', async (request, reply) => {
    if (plainPath(request.url)) return undefined
    await counted.call(app, request, reply)
    return reply.code(400).send(PATH_NOT_PLAIN)
  })

  // Across origins (cors.ts, 0060): before every route, so its hooks cover
  // /health, /v1/whoami and both planes. With no origin listed it adds no
  // route and no header, and still refuses a token-bearing request a
  // browser marks cross-site, which only a grant cached under an earlier
  // list, or added by some other component, would let a browser send.
  crossOrigin(app, { origins })

  const authenticate = async (request: FastifyRequest): Promise<HostIdentity | undefined> => {
    const token = bearer(request)
    if (token === undefined) return undefined
    const outcome = await options.verifyIdentity(token)
    if (!outcome.ok) {
      // Logged without the token: the reason is jose's code or a sentence.
      request.log.info({ reason: outcome.reason }, 'host identity refused')
      return undefined
    }
    return outcome.identity
  }

  // An orchestrator polls this every few seconds; limiting it would mark a
  // healthy server unhealthy exactly when it is busiest.
  app.get('/health', { config: { rateLimit: false } }, async (_request, _reply) => {
    if (options.identityKeysStale?.() === true) {
      return { status: 'ok', identityKeysStale: true }
    }
    return { status: 'ok' }
  })

  app.get('/v1/whoami', async (request, reply) => {
    const identity = await authenticate(request)
    if (identity === undefined) {
      return reply.code(401).header('www-authenticate', 'Bearer').send({ code: 'unauthenticated', message: 'A valid host token is required.' })
    }
    return identity
  })

  if (options.admin !== undefined) {
    await app.register(adminRoutes, { ...options.admin, authenticate })
  }

  if (options.runtime !== undefined) {
    const {
      origins: _offered,
      lookupDeadlineMs: _checked,
      saveDeadlineMs: _saveChecked,
      actionDeadlineMs: _actionChecked,
      bulkDeadlineMs: _bulkChecked,
      ...runtime
    } = options.runtime
    await app.register(runtimeRoutes, { ...runtime, authenticate, lookupDeadlineMs, saveDeadlineMs, actionDeadlineMs, bulkDeadlineMs })
  }

  return app
}
