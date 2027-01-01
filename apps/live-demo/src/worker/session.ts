/*
 * The live demo's session (0070): the personas a visitor may sign in as,
 * and the one request that starts a visitor's server -- a POST from the
 * demo's own page naming one of them. What a Durable Object answers a
 * sign-in with is said here too, so the Worker and anything that stands in
 * for its Durable Object answer the page alike.
 *
 * Each answer is in the `language` its request asks in (0244), English
 * unless told; a code is the same in every one.
 */
import type { DemoLanguage } from '../language.js'
import { describedIn, listed, PERSONAS } from '../personas.js'
import type { Persona } from '../personas.js'
import type { TokenClaims } from '../token.js'
import { connectionFull, demoFull, jsonAnswer, startFailed } from './answers.js'
import { instanceCookie } from './cookie.js'
import { IDLE_MINUTES, MAX_PER_CONNECTION, SERVER_MINUTES, SIGN_IN_BYTES } from './limits.js'
import { fullSaid } from './places.js'
import type { Full, PlacesNow } from './places.js'

/** What the page lists: each persona with the sentence that says what their role grants. */
export interface PersonaCard {
  id: string
  name: string
  description: string
}

/** `GET /data/demo/session`: who a visitor may be, how long their server outlives their last request and how long it runs at most (0225), how many one connection may have (0227), how many places are free (0221), null where the count did not say, and what to read where none is for this visitor. */
export interface SessionIndex {
  personas: PersonaCard[]
  idleMinutes: number
  serverMinutes: number
  connectionServers: number
  free: number | null
  full: string | null
}

/** What a Durable Object answers a sign-in with: a token for the persona, or that nothing was started: no place was free, or a start failed. */
export type SignInResult = { ok: true; token: string; expiresAt: number } | { ok: false; full?: Full }

export type SignInRequest = { ok: true; persona: Persona } | { ok: false; answer: Response }

export function sessionIndex(places: PlacesNow | null, language: DemoLanguage = 'en'): SessionIndex {
  const full = places?.full ?? null
  return {
    personas: PERSONAS.map((persona) => ({ id: persona.id, name: persona.name, description: describedIn(persona, language) })),
    idleMinutes: IDLE_MINUTES,
    serverMinutes: SERVER_MINUTES,
    connectionServers: MAX_PER_CONNECTION,
    free: places?.free ?? null,
    full: full === null ? null : fullSaid(full, language),
  }
}

/** What a persona's token says: their id as its subject, their roles and their tenant, which the server reads and nothing else. */
export function claimsFor(persona: Persona): TokenClaims {
  return { subject: persona.id, roles: persona.roles, tenant: persona.tenant }
}

export function personaById(id: string): Persona | undefined {
  return PERSONAS.find((persona) => persona.id === id)
}

/** A refusal of a sign-in: its code, and its sentence in each language. */
type SignInRefusal = { code: string } & Readonly<Record<DemoLanguage, string>>

const CROSS_ORIGIN: SignInRefusal = {
  code: 'cross-origin-refused',
  en: "A demo server is started only from the demo's own page, and this request did not come from it, so nothing was started.",
  de: 'Ein Demo-Server startet nur von der Seite der Demo aus. Diese Anfrage kam nicht von dort, deshalb wurde nichts gestartet.',
}
const MALFORMED: SignInRefusal = {
  code: 'malformed',
  en: `A sign-in is a JSON object naming one persona, {"persona": "<id>"}, in at most ${String(SIGN_IN_BYTES)} bytes.`,
  de: `Eine Anmeldung ist ein JSON-Objekt, das eine Person nennt, {"persona": "<id>"}, mit höchstens ${String(SIGN_IN_BYTES)} Bytes.`,
}
const NAMES = PERSONAS.map((persona) => persona.name)
const UNKNOWN: SignInRefusal = {
  code: 'unknown-persona',
  en: `The demo has no such person: sign in as ${listed(NAMES, 'or')}.`,
  de: `Diese Person gibt es in der Demo nicht: Melden Sie sich als ${listed(NAMES, 'oder')} an.`,
}

/**
 * Whether `request` comes from the demo's own page: its Origin is the
 * request's own, its body is declared JSON -- which a form on another site
 * cannot send without a preflight this Worker never grants -- and the
 * browser marks it same-origin. A request with no `Sec-Fetch-Site` is
 * refused: every browser the live demo is for sends it (0260).
 */
function fromThePage(request: Request): boolean {
  const declared = request.headers.get('content-type') ?? ''
  const at = declared.indexOf(';')
  const type = (at === -1 ? declared : declared.slice(0, at)).trim().toLowerCase()
  const site = request.headers.get('sec-fetch-site')
  return request.headers.get('origin') === new URL(request.url).origin && type === 'application/json' && site === 'same-origin'
}

/** The body as UTF-8 text, or undefined past `limit` bytes or for bytes that are not UTF-8: read no further than the limit, and the rest cancelled. */
async function bodyText(request: Request, limit: number): Promise<string | undefined> {
  if (request.body === null) return ''
  // The Workers types read a body as `any` chunks; a request body's are bytes.
  const reader = request.body.getReader() as ReadableStreamDefaultReader<Uint8Array>
  const chunks: Uint8Array[] = []
  let length = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.byteLength
    if (length > limit) {
      await reader.cancel()
      return undefined
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(length)
  let at = 0
  for (const chunk of chunks) {
    bytes.set(chunk, at)
    at += chunk.byteLength
  }
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes)
  } catch {
    return undefined
  }
}

/** The one key of a sign-in's body, or undefined for anything else. */
function personaNamed(text: string): string | undefined {
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return undefined
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return undefined
  const keys = Object.keys(body)
  const persona = (body as Record<string, unknown>)['persona']
  return keys.length === 1 && typeof persona === 'string' ? persona : undefined
}

/**
 * A sign-in, judged before anything is started: from the page, then a body
 * of at most SIGN_IN_BYTES that is `{ "persona": <id> }`, then a persona
 * the demo has. Each refusal is the Worker's own answer.
 */
export async function readSignIn(request: Request, language: DemoLanguage = 'en'): Promise<SignInRequest> {
  const refused = (status: number, refusal: SignInRefusal): SignInRequest => ({
    ok: false,
    answer: jsonAnswer(status, { code: refusal.code, message: refusal[language] }),
  })
  if (!fromThePage(request)) return refused(403, CROSS_ORIGIN)
  const text = await bodyText(request, SIGN_IN_BYTES)
  const id = text === undefined ? undefined : personaNamed(text)
  if (id === undefined) return refused(400, MALFORMED)
  const persona = personaById(id)
  return persona === undefined ? refused(400, UNKNOWN) : { ok: true, persona }
}

/**
 * The page's answer to a sign-in: the token and when it expires, with the
 * instance cookie when the Worker `made` the name for this request; or,
 * when nothing started, the start failure and no cookie, since there is
 * nothing to come back to.
 */
export function signInAnswer(result: SignInResult, made?: string, language: DemoLanguage = 'en'): Response {
  if (!result.ok) {
    if (result.full === undefined) return startFailed(language)
    const said = fullSaid(result.full, language)
    return result.full.yours === true ? connectionFull(said) : demoFull(said)
  }
  return jsonAnswer(200, { token: result.token, expiresAt: result.expiresAt }, made === undefined ? {} : { 'Set-Cookie': instanceCookie(made) })
}
