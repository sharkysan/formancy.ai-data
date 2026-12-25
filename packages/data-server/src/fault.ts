/*
 * An error nobody expected, as the log holds it and as a client is told of it.
 *
 * Its message is written for the operator: it may name a path of the store, a
 * table or a host. And a driver hangs fields of its own on an error, the
 * statement and its values among them, which a logger that copies an error's
 * fields would write down with it.
 */

/** What a client is told of a fault no route answers for. Whether a write among them was stored nobody here can say, and data-client takes a 500 so (0031). */
export const INTERNAL = "This could not be completed; the operator's log says why."

/** `error` for the log: its name, its code, its message and its stack, and no other field it carries. */
export function faultForLog(error: unknown): { name: string; code?: string; message: string; stack?: string } {
  if (!(error instanceof Error)) return { name: typeof error, message: String(error) }
  const { code } = error as { code?: unknown }
  return {
    name: error.name,
    ...(typeof code === 'string' ? { code } : {}),
    message: error.message,
    ...(error.stack === undefined ? {} : { stack: error.stack }),
  }
}
