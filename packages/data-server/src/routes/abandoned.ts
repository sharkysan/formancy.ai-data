import type { FastifyReply, FastifyRequest } from 'fastify'

/** A read's signal, a lookup's (0061) or a page of records' (0198), aborted when its client leaves before the answer, and the call that stops listening. */
export interface Abandonment {
  readonly signal: AbortSignal
  /** Removes the listeners: called once the route has its answer, whichever way. */
  settle(): void
}

/** What the signal is aborted with: an AbortError, so a route tells it from a database's failure by identity. */
const LEFT = 'The client closed the connection before the answer.'

/**
 * Whether the browser gave up on this request before it was answered (0061).
 *
 * Two events say so, measured on Fastify 5.12.5 with Node 24 and Node 22 on
 * 2026-10-14: the response's `close` before it finished writing, and the
 * socket's `close`. The socket is needed for a request pipelined behind
 * another, whose response has no socket of its own until the answer before
 * it is written: on Node 22 such a response emits no `close` when the
 * connection goes (on Node 24 it does), as audit.ts found for its event. Two
 * events that look as if they say so do not: the request's `close` fires as
 * soon as its body is read, and Fastify's `onRequestAbort` never runs once
 * it was. A socket already destroyed has gone already.
 *
 * `settle()` removes both listeners: a keep-alive socket carries request
 * after request, and would otherwise gather one per request.
 */
export function abandonment(request: FastifyRequest, reply: FastifyReply): Abandonment {
  const controller = new AbortController()
  const response = reply.raw
  const socket = request.raw.socket
  const gone = (): void => {
    if (!response.writableFinished) controller.abort(new DOMException(LEFT, 'AbortError'))
  }
  response.once('close', gone)
  socket.once('close', gone)
  if (socket.destroyed) gone()
  return {
    signal: controller.signal,
    settle() {
      response.off('close', gone)
      socket.off('close', gone)
    },
  }
}

/** What a client that left is answered, with 499: nobody reads it, and it exists so the trail's event for the request says what happened (0023, 0033). */
export const LEFT_REFUSAL = {
  code: 'abandoned',
  message: 'The client closed the connection before the answer; the database was told to stop the statement.',
} as const

/**
 * What `read` answers, or `undefined` where its client left and it was
 * stopped (0198): an adapter then rejects with the signal's own reason,
 * which is told by identity, so that a failure of the database's is never
 * taken for a client that left.
 */
export async function unlessLeft<T extends object>(abandoned: Abandonment, read: (signal: AbortSignal) => Promise<T>): Promise<T | undefined> {
  const { signal } = abandoned
  try {
    return await read(signal)
  } catch (error) {
    if (signal.aborted && error === signal.reason) return undefined
    throw error
  }
}
