import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { atRisk } from './leave.js'
import type { LeaveRequest, PaneWork, Said, Work } from './leave.js'
import type { Renderer, Session } from './session.js'

/*
 * The guard over every way of leaving a form (0047), as the workspace holds
 * it: a registry of every pane's session -- the record's and each child
 * section's, mounted or not -- and of each deletion (0053), and one pending
 * question. leave.ts decides which panes a request drops; this asks them
 * what they hold, and waits for the person when any would lose something.
 *
 * A save that is out is answered in a moment, and then nothing is lost
 * (0223): a request of the person's whose panes hold nothing but saves out
 * asks nothing. It is held, and carried out once they are answered -- or
 * asked about then, where one was not stored, or something was typed since
 * it was sent. Made again after `PATIENCE`, it is asked about at once: the
 * person sees that nothing has happened, and the question lets them leave
 * without the answer.
 */

/** How long a held request made again is the same press, a double one or an eager one, and not the person asking what is keeping it: in milliseconds. */
export const PATIENCE = 1000

/**
 * One pane's session as the guard knows it -- or a deletion of the record or
 * of a child row (0053), which no renderer draws (`renderer: null`).
 */
export interface PaneEntry {
  /** `master` for the record's panes, or a child section's key. */
  owner: string
  renderer: Renderer | null
  /** The pane's session, whose form an Undo of its record's last save goes into (0217); none for what no pane draws. */
  session?: Session
  /** How the notice names the pane's record: "Order 1003", "New Order line". */
  name: () => Said
  /** What leaving it would lose, now. */
  work: () => Work | null
  /** Drop what it holds: Discard and continue. */
  discard: () => void
  /** Close what waits for the person and holds nothing: a delete's confirmation, which another request of the person's closes (0053). */
  close?: () => void
}

/** A session's pane as the guard knows it. */
export function paneEntry(owner: string, session: Session, name: () => Said): PaneEntry {
  return { owner, renderer: session.renderer, session, name, work: () => session.work(), discard: () => session.discard() }
}

export interface Registry {
  /** Adds the pane, and returns how to remove it. */
  add(entry: PaneEntry): () => void
  /** Every pane, the record's first, then each child's in the order they were added. */
  entries(): PaneEntry[]
}

/** The forms -- panes a renderer draws, not deletions -- that `request` would drop with work in them, as they are now: what a delete's confirmation names (0053). */
export function formsAtRisk(registry: Registry, request: LeaveRequest): PaneWork[] {
  return atRisk(
    request,
    registry
      .entries()
      .filter((pane) => pane.renderer !== null)
      .map((pane) => ({ owner: pane.owner, renderer: pane.renderer, name: pane.name(), work: pane.work() })),
  )
}

/** Whether all that `risky` would lose is saves out in panes that say when they are answered. */
const savesOnly = (risky: readonly RiskyPane[]): boolean =>
  risky.length > 0 && risky.every((pane) => pane.work === 'saving' && pane.entry.session !== undefined)

/** The same request made again: the same kind, of the same record or form. */
const sameRequest = (a: LeaveRequest, b: LeaveRequest): boolean => JSON.stringify(a) === JSON.stringify(b)

export function createRegistry(): Registry {
  const held = new Set<PaneEntry>()
  return {
    add(entry) {
      held.add(entry)
      return () => held.delete(entry)
    },
    entries: () => [...held].sort((a, b) => Number(b.owner === 'master') - Number(a.owner === 'master')),
  }
}

/** A pane a request would drop with work in it, and what the guard asks of it. */
type RiskyPane = PaneWork & { entry: PaneEntry }

/** A request waiting for the person: what it is, the panes it would drop that hold work, and what each answer does. */
export interface Pending {
  request: LeaveRequest
  risky: RiskyPane[]
  /** Carries the request out; `discarded` says whether work was dropped for it. */
  proceed: (discarded: boolean) => void
  /** Gives the keyboard back to what asked. */
  back: () => void
  /** Undoes what the request did before it was asked -- Back moved the address -- whether kept from or replaced. */
  cancel: () => void
  /** The how-manyth question this is: a second request replaces the first, and takes the focus again. */
  n: number
}

/** A request waiting for the saves out in the panes it would drop, which asks nothing yet (0223). */
interface Held extends Omit<Pending, 'risky' | 'n'> {
  /** When the person first made it. */
  since: number
  /** Stops listening to the saves it waits for. */
  release: () => void
}

export interface Guard {
  /**
   * Carry out `request`, which the person made, now, or once they say to
   * discard what it would drop. A request already waiting is replaced, and
   * cancelled first; a delete's confirmation, which holds nothing, closes
   * (0053). Where nothing but saves out would be dropped, it is held until
   * they are answered (0223).
   */
  ask: (request: LeaveRequest, proceed: (discarded: boolean) => void, back: () => void, cancel?: () => void) => void
  /**
   * `ask`, for a request an answer makes -- a read come back, a record
   * created in a pane -- which closes no confirmation: the person asked for
   * nothing, and may be answering one. `cancel`, as `ask`'s, is told when
   * the question is replaced by another before it is answered, and on
   * Keep editing. One that would drop nothing is carried out beside a held
   * request, which stays the person's latest.
   */
  askOnAnswer(request: LeaveRequest, proceed: (discarded: boolean) => void, back: () => void, cancel?: () => void): void
  pending: Pending | null
  /** How many requests the person has made: another count is a later request than one made at this one (0223). */
  asks: () => number
  /** Whether a request is waiting now, for the person or for a save's answer: read when an answer arrives late, outside a render. */
  waiting(): boolean
  /**
   * Run `then` once no request waits: at once when none does, otherwise
   * once the one waiting is answered -- Keep editing, or Discard and
   * continue once it is carried out -- or, held, is carried out. For an answer no request
   * of the person's made, which a question about something else must not
   * drop: the record read again after an action ran over it (0162).
   */
  afterWaiting(then: () => void): void
  keep: () => void
  discard: () => void
  registry: Registry
}

export function useGuard(): Guard {
  const registry = useMemo(createRegistry, [])
  const [pending, setShown] = useState<Pending | null>(null)
  // Read by the answers, which must act once: a state updater may be run twice.
  const current = useRef<Pending | null>(null)
  const held = useRef<Held | null>(null)
  const setPending = useCallback((next: Pending | null) => {
    current.current = next
    setShown(next)
  }, [])
  /** The held request no longer waits: taken, for whoever carries it out, asks about it or gives it up. */
  const unhold = useCallback((): Held | null => {
    const now = held.current
    held.current = null
    now?.release()
    return now
  }, [])
  const asked = useRef(0)
  const made = useRef(0)
  /** What waits for the person's answer to the request waiting, in the order it came. */
  const queued = useRef<Array<() => void>>([])
  /** Once nothing waits, what waited for that runs. */
  const settled = useCallback(() => {
    if (current.current !== null || held.current !== null) return
    const now = queued.current
    queued.current = []
    for (const then of now) then()
  }, [])

  /** Every pane the registry holds that `request` would drop with work in it, as it is now. */
  const atRiskNow = useCallback(
    (request: LeaveRequest) =>
      atRisk(
        request,
        registry.entries().map((entry) => ({ owner: entry.owner, renderer: entry.renderer, name: entry.name(), work: entry.work(), entry })),
      ) as RiskyPane[],
    [registry],
  )

  const askOnAnswer = useCallback(
    (request: LeaveRequest, proceed: (discarded: boolean) => void, back: () => void, cancel: () => void = () => {}) => {
      const risky = atRiskNow(request)
      // An answer's, dropping nothing, while the person's own waits for a save: a record created is the detail's before they leave it (0223).
      if (risky.length === 0 && held.current !== null) {
        proceed(false)
        return
      }
      // Replaced: the person asked for something else, so what the waiting
      // request already did -- Back moved the address -- is undone first.
      const replaced = current.current ?? unhold()
      current.current = null
      replaced?.cancel()
      if (risky.length === 0) {
        setPending(null)
        proceed(false)
        settled()
        return
      }
      asked.current += 1
      setPending({ request, risky, proceed, back, cancel, n: asked.current })
    },
    [atRiskNow, setPending, settled, unhold],
  )

  /** `asks` held until the saves out in the panes `first` names are answered: then carried out, or asked about where something would still be lost. */
  const hold = useCallback(
    (asks: Omit<Held, 'release'>, first: readonly RiskyPane[]) => {
      let due: ReturnType<typeof setTimeout> | undefined
      let offs: Array<() => void> = []
      const release = (): void => {
        clearTimeout(due)
        due = undefined
        for (const off of offs) off()
      }
      const listen = (risky: readonly RiskyPane[]): void => {
        // Decided once the pane has done with the answer, not as it is heard: a record created is every pane's by then.
        const heard = (): void => {
          due ??= setTimeout(decide, 0)
        }
        offs = risky.flatMap(({ entry }) => (entry.session === undefined ? [] : [entry.session.subscribe(heard)]))
      }
      const decide = (): void => {
        const risky = atRiskNow(asks.request)
        release()
        if (savesOnly(risky)) {
          listen(risky)
          return
        }
        held.current = null
        askOnAnswer(asks.request, asks.proceed, asks.back, asks.cancel)
      }
      held.current = { ...asks, release }
      listen(first)
    },
    [askOnAnswer, atRiskNow],
  )

  // A held request goes with the workspace: signed out or closed, nothing is left to carry it out in.
  useEffect(() => () => void unhold(), [unhold])

  const ask = useCallback(
    (request: LeaveRequest, proceed: (discarded: boolean) => void, back: () => void, cancel: () => void = () => {}) => {
      // Another request of the person's closes a delete's confirmation,
      // which holds nothing: nothing is deleted, and the request goes on
      // through the guard (0053).
      for (const entry of registry.entries()) entry.close?.()
      made.current += 1
      const now = performance.now()
      const before = unhold()
      const again = before !== null && sameRequest(before.request, request)
      const since = again ? before.since : now
      const risky = atRiskNow(request)
      before?.cancel()
      if (current.current === null && savesOnly(risky) && now - since < PATIENCE) hold({ request, proceed, back, cancel, since }, risky)
      else askOnAnswer(request, proceed, back, cancel)
    },
    [askOnAnswer, atRiskNow, hold, registry, unhold],
  )

  const asks = useCallback(() => made.current, [])

  const waiting = useCallback(() => current.current !== null || held.current !== null, [])

  const afterWaiting = useCallback(
    (then: () => void) => {
      queued.current.push(then)
      settled()
    },
    [settled],
  )

  const keep = useCallback(() => {
    const now = current.current ?? unhold()
    setPending(null)
    now?.cancel()
    now?.back()
    settled()
  }, [setPending, settled, unhold])

  const discard = useCallback(() => {
    const now = current.current
    if (now === null) return
    // Work typed while the notice was up is named before it is dropped: the
    // question is asked again, with every form at risk now.
    const risky = atRiskNow(now.request)
    if (risky.some((pane) => !now.risky.some((listed) => listed.entry === pane.entry))) {
      asked.current += 1
      setPending({ ...now, risky, n: asked.current })
      return
    }
    setPending(null)
    for (const pane of risky) pane.entry.discard()
    // Saved while the question was up: nothing was dropped, and nothing is said to be.
    now.proceed(risky.length > 0)
    settled()
  }, [atRiskNow, setPending, settled])

  return { ask, askOnAnswer, pending, asks, waiting, afterWaiting, keep, discard, registry }
}

export const GuardContext = createContext<Guard | null>(null)

export function useGuardContext(): Guard {
  const guard = useContext(GuardContext)
  if (guard === null) throw new Error('a pane outside the workspace has no guard')
  return guard
}

/** Registers `entries` with the workspace's guard while the component that owns them is mounted. */
export function useRegistered(entries: readonly PaneEntry[]): void {
  const { registry } = useGuardContext()
  useEffect(() => {
    const removes = entries.map((entry) => registry.add(entry))
    return () => {
      for (const remove of removes) remove()
    }
  }, [registry, entries])
}
