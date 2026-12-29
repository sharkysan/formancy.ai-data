/*
 * The live demo's Worker, as a function of a request and the visitor's
 * instance (0070). On Cloudflare the instance is the visitor's Durable
 * Object, and through it their container (worker.ts); whatever stands in
 * for Cloudflare elsewhere -- a key and the real server on one machine --
 * can be the instance instead. Either way the routing, the refusals, the
 * cookie and the headers are these.
 */
import { languageOf } from '../language.js'
import type { DemoLanguage } from '../language.js'
import { forwardedRequest, forwardFailed, jsonAnswer, methodNotAllowed, notFound, notRunning, pageSafe } from './answers.js'
import { connectionOf } from './connection.js'
import { instanceNameOf, newInstanceName } from './cookie.js'
import { routeOf } from './routes.js'
import { readSignIn, sessionIndex, signInAnswer } from './session.js'
import type { SignInResult } from './session.js'
import type { PlacesNow } from './places.js'

/** A visitor's own server, as the Worker reaches it. */
export interface DemoInstance {
  /** Starts the server when none runs, unless `connection` has as many as one may (0227), and signs a token for `persona` with the key it runs with. */
  signIn(persona: string, connection?: string): Promise<SignInResult>
  /** The request sent to the running server; the server's not-running answer when none runs. Never starts one. */
  fetch(request: Request): Promise<Response>
}

/** The instance of `name`: the same name, the same instance. */
export type InstanceNamed = (name: string) => DemoInstance

/** How the demo's places stand for a visitor, by their instance's name, or none yet (0221). */
export type PlacesLook = (name: string | undefined) => Promise<PlacesNow>

/** The list of people, and whether a place is free; one that cannot be asked is no reason to turn anybody away. */
async function index(request: Request, places: PlacesLook, language: DemoLanguage): Promise<Response> {
  const now = await places(instanceNameOf(request.headers.get('cookie'))).catch(() => null)
  return jsonAnswer(200, sessionIndex(now, language))
}

/** The connection `request` came from, by the header Cloudflare writes over whatever a client sent; undefined where nothing wrote it. */
function connectionNamed(request: Request): string | undefined {
  const address = request.headers.get('cf-connecting-ip')?.trim()
  return address === undefined || address === '' ? undefined : connectionOf(address)
}

async function signIn(request: Request, named: InstanceNamed, language: DemoLanguage): Promise<Response> {
  const read = await readSignIn(request, language)
  if (!read.ok) return read.answer
  const known = instanceNameOf(request.headers.get('cookie'))
  const name = known ?? newInstanceName()
  let result: SignInResult
  try {
    result = await named(name).signIn(read.persona.id, connectionNamed(request))
  } catch {
    // The Durable Object itself failed: nothing was started for this visitor.
    result = { ok: false }
  }
  return signInAnswer(result, known === undefined ? name : undefined, language)
}

async function forward(request: Request, path: string, named: InstanceNamed, language: DemoLanguage): Promise<Response> {
  const name = instanceNameOf(request.headers.get('cookie'))
  if (name === undefined) return notRunning(language)
  let answer: Response
  try {
    answer = await named(name).fetch(forwardedRequest(request, path))
  } catch {
    return forwardFailed()
  }
  return pageSafe(answer)
}

/**
 * The Worker's answer to `request`: the session's list from constants, with
 * whether a place is free; a sign-in on the instance the visitor's cookie names, or on a new one; the
 * runtime plane's request forwarded to that instance; and its own 404 and
 * 405 for anything else. Only a sign-in reaches an instance's start, and
 * only a sign-in or a request whose cookie has the shape of the Worker's
 * names reaches an instance at all; a name of that shape a client wrote
 * itself reaches an instance of its own (cookie.ts). What it says itself is
 * in the language the address asks in (0244).
 */
export async function handle(request: Request, named: InstanceNamed, places: PlacesLook): Promise<Response> {
  const url = new URL(request.url)
  const language = languageOf(url)
  const route = routeOf(request.method, url)
  switch (route.kind) {
    case 'session-index':
      return index(request, places, language)
    case 'sign-in':
      return signIn(request, named, language)
    case 'forward':
      return forward(request, route.path, named, language)
    case 'method-not-allowed':
      return methodNotAllowed(route.allow)
    case 'not-found':
      return notFound()
  }
}
