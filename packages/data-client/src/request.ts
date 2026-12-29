/*
 * What a request is before it is sent and its answer's body once it is read:
 * how a name and a base become a route, and what of a body is JSON. No
 * token and no status, which are client.ts's.
 */

export const INVALID_NAME = 'A form or lookup name that is empty, "." or ".." cannot address a route.'

/**
 * `name` as one path segment, or undefined when it cannot be one. `fetch`
 * resolves `.` and `..` before sending, so they would address a different
 * route; an empty segment would address the route above.
 */
export function pathSegment(name: string): string | undefined {
  if (name === '' || name === '.' || name === '..') return undefined
  return encodeURIComponent(name)
}

/** The query a GET asks a form's names in `language` by (0242), or none. */
export const languageQuery = (language: string | undefined): string => (language === undefined ? '' : `?language=${encodeURIComponent(language)}`)

/** The body as JSON, or undefined when it is not JSON or could not be read. An abort while reading rethrows. */
export async function bodyOf(response: Response, signal: AbortSignal | undefined): Promise<unknown> {
  let text: string
  try {
    text = await response.text()
  } catch (error) {
    if (signal?.aborted === true) throw error
    return undefined
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}

export interface Request {
  method: 'GET' | 'POST'
  /** The names that become one segment each; the route is built only when every one can. */
  names: readonly string[]
  /** The route, from the names as segments, in order. */
  route: (segments: readonly string[]) => string
  body?: Record<string, unknown>
  signal?: AbortSignal | undefined
  /** Sent beside the token and the content type: a write's id. */
  headers?: Record<string, string>
}

/**
 * The base without the slashes it ends in, by walking back from the end.
 * `/\/+$/` did the same and CodeQL flagged it (js/polynomial-redos): on a
 * base of many slashes not at the end, the anchored pattern backtracks.
 */
export function withoutTrailingSlashes(base: string): string {
  let end = base.length
  while (end > 0 && base[end - 1] === '/') end -= 1
  return base.slice(0, end)
}
