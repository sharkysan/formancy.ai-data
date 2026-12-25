/*
 * The live demo's Worker in numbers, in one place: where it is served, how
 * long a visitor's server outlives their last request, how many run at once
 * and how long a start may take. scripts/live-demo.test.mjs holds PREFIX and
 * MAX_INSTANCES to apps/live-demo/wrangler.json's routes and container, and
 * the sentences the Worker answers with are derived from these, so neither
 * the config nor what a visitor reads can drift from what the code does.
 */

/** The path of formancy.ai the demo is, without its last slash: its Worker is routed at this and everything below it. */
export const PREFIX = '/data/demo'

/**
 * How long a visitor's container keeps running once their Durable Object
 * is inactive, which is what setInactivityTimeout sets: long enough to read
 * a record without losing one's changes, short enough to free one of
 * MAX_INSTANCES: five minutes since 0221, ten before. How long after the
 * visitor's last request that ends was read in Cloudflare's documentation,
 * not measured.
 */
export const IDLE_MINUTES = 5

/**
 * How many visitors' containers run at once at most: wrangler.json's
 * max_instances, a budget and not a measurement (0070 says what ten cost).
 */
export const MAX_INSTANCES = 10

/**
 * How many of them one internet connection may hold (0227): a few colleagues
 * or browsers at once, and not all of them. Chosen, not measured.
 */
export const MAX_PER_CONNECTION = 3

/** How often a server in use says that it is: a visitor's requests within a minute of the last time told say nothing. */
export const PLACE_TOLD_MS = 60_000

/**
 * How long a place counts as held after its server was last heard to be in
 * use (0221): the idle time, the 140 s at most after a last request until
 * Cloudflare calls a Durable Object inactive, which is when that time starts
 * (read in its documentation, 0070), and what a use may have gone untold. A
 * server that says it stopped frees its place then.
 */
export const PLACE_HELD_MS = IDLE_MINUTES * 60_000 + 140_000 + PLACE_TOLD_MS

/**
 * How long a start may take before it counts as failed: from start() to the
 * server's /health answering 200. About twice the slowest of sixteen
 * starts `pnpm test:live-demo` measured at basic's share under Docker
 * quotas on the workstation on 2026-10-17, 14,176 ms (5,456 ms the
 * fastest; the eight slower ones with another session's SQL Server
 * container on the same engine), and about six times the 4.8-5.3 s of the
 * image's own measurements of 2026-10-16 (deploy/demo/Dockerfile's
 * header); Cloudflare documents 1-3 s more for a cold start. A start on a
 * Docker engine busy with other suites' containers took about 31 s, past
 * it (0070). Doubled to 60 s for Cloudflare (0087): on the first deploy,
 * 2026-10-19, no container ran within 30 s in six sign-ins out of six, and
 * a start Cloudflare has no instance for is started again, which a
 * reporter of cloudflare/containers#262 saw succeed after about 20 s.
 * Every start now says in the live log how long it took, which is what
 * this is to be set from.
 */
export const START_DEADLINE_MS = 60_000

/** How often a start asks /health whether the server answers yet. */
export const POLL_MS = 250

/**
 * How long a visitor's server runs at most, in use or not (0225): an hour
 * from its start, which is also how long a token is good for (token.ts).
 * One request every few minutes would otherwise hold one of MAX_INSTANCES
 * for as long as somebody sends it. An alarm ends the server then and
 * deletes its key, so nothing about a visitor outlives the hour.
 */
export const SERVER_MINUTES = 60

/** The most a sign-in's body may be: `{"persona":"…"}` is a few dozen bytes. */
export const SIGN_IN_BYTES = 1024
