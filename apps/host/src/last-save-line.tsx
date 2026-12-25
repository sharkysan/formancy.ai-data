import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import type { ReactElement } from 'react'
import type { DataClient } from '@formancy/data-client'
import { useGuardContext, useRegistered } from './guard.js'
import { createLastSave } from './last-save.js'
import type { LastSave, Offer } from './last-save.js'
import { ServerDid } from './server-did.js'
import { CHECK_IT_WENT, UNDO_WAITS } from './take-back.js'
import { Words } from './words.js'

/** The open form's last save (0217), which each pane tells of its own: none for a pane drawn alone. */
export const LastSaveContext = createContext<LastSave | null>(null)

/** The last save of a form, for as long as the form is open: its panes are those the guard knows, and the guard asks about an Undo out or lost. */
export function useLastSave(client: DataClient): LastSave {
  const { registry } = useGuardContext()
  const last = useMemo(() => createLastSave({ client, sessions: () => registry.entries().flatMap(({ session }) => session ?? []) }), [client, registry])
  useRegistered(useMemo(() => [last.entry], [last]))
  return last
}

/** A list of `formId`'s records on the page, which `reload` reads again where an Undo changed a record no form drawn holds. */
export function useListed(last: LastSave | null, formId: string, reload: () => void): void {
  const now = useRef(reload)
  now.current = reload
  useEffect(() => last?.lists({ formId, reload: () => now.current() }), [last, formId])
}

/** What each button is called. */
const DOES: Readonly<Record<Offer, string>> = { undo: 'Undo', check: CHECK_IT_WENT, load: 'Load the saved record' }

/**
 * The line under a form's list that says what was saved last, with Undo
 * until the next thing is done (0217): "Saved Order `k1:63`." Its words are
 * a live region that is there before it speaks, politely, each sentence a
 * new element; the button is in it, so that who hears the line hears that
 * it offers one, and is described by it for who comes to it by Tab.
 *
 * Undo is `aria-disabled` while it waits, never gone, as everything here
 * that cannot be pressed yet is (0029). It takes no press the browser
 * counts as the second of a double press (`detail`): the line may arrive
 * under a pointer that has just pressed Save. A button that goes with the
 * keyboard on it leaves it on the line itself, from which the next Tab goes
 * on.
 */
export function LastSaveLine(): ReactElement | null {
  const last = useContext(LastSaveContext)
  return last === null ? null : <Line last={last} />
}

function Line({ last }: { last: LastSave }): ReactElement {
  const { said, kind, n, save, offer, waits } = useSyncExternalStore(last.subscribe, last.now)
  const id = useId()
  const line = useRef<HTMLDivElement>(null)
  /** Whether the keyboard is on the line: a button taken away with it says nothing, so what the line heard last is what holds. */
  const held = useRef(false)
  useLayoutEffect(() => {
    if (held.current && (document.activeElement === null || document.activeElement === document.body)) line.current?.focus({ preventScroll: true })
  }, [n])
  const quiet = said.length === 0
  return (
    <div
      className="last-save"
      data-said={quiet ? undefined : ''}
      {...(quiet ? {} : { role: 'group', 'aria-label': 'Last save' })}
      tabIndex={-1}
      ref={line}
      onFocus={() => {
        held.current = true
      }}
      onBlur={() => {
        held.current = false
      }}
    >
      <p role="status" aria-label="Last save" className="status" data-kind={kind === 'refused' ? 'refused' : 'answer'}>
        <span id={`${id}-said`}>
          {kind === 'stored' && !quiet ? (
            <ServerDid said={n}>
              <Words said={said} />
            </ServerDid>
          ) : (
            <span key={n}>
              <Words said={said} />
            </span>
          )}
        </span>
        {offer === null ? null : (
          <>
            {' '}
            <button
              key={`${offer} ${String(save)}`}
              type="button"
              className="button"
              aria-disabled={waits ? 'true' : undefined}
              aria-describedby={waits && offer === 'undo' ? `${id}-said ${id}-waits` : `${id}-said`}
              // The second press of a double press moves no focus either: the first left the keyboard where it belongs.
              onMouseDown={(press) => {
                if (press.detail > 1) press.preventDefault()
              }}
              onClick={(press) => {
                if (press.detail <= 1) last.press(offer)
              }}
            >
              {DOES[offer]}
            </button>
          </>
        )}
      </p>
      {waits && offer === 'undo' ? (
        <span id={`${id}-waits`} hidden>
          {UNDO_WAITS}
        </span>
      ) : null}
    </div>
  )
}
