/**
 * The caller's AbortSignal, as much of it as an adapter reads: what stops a
 * lookup's statement (0061) and a list's (0198). Spelled out because
 * data-core is built with no DOM and no Node types (formancy.ai 0008); the
 * platform's `AbortSignal` is assignable to it, and that is what the server
 * passes.
 */
export interface StatementSignal {
  readonly aborted: boolean
  /** What the caller aborted with: a statement that stopped rejects with exactly this. */
  readonly reason: unknown
  addEventListener(type: 'abort', listener: () => void, options?: { once?: boolean }): void
  removeEventListener(type: 'abort', listener: () => void): void
}

/**
 * The signal of a caller that never gives up: a save's read of the rows it
 * is about to change, which goes on after its browser left as the save does
 * (0031). Named, so that a statement nothing can stop is somebody's decision
 * and never a signal that was forgotten. Frozen, because every such read
 * shares it.
 */
export const NEVER_STOPPED: StatementSignal = Object.freeze({
  aborted: false,
  reason: undefined,
  addEventListener: () => {},
  removeEventListener: () => {},
})
