import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactElement } from 'react'
import { createPortal } from 'react-dom'
import type { FormEngine } from '@formancy/core'
import { useAfterRender } from './after-render.js'
import { SAVE_OUT } from './deletion.js'
import { headingOf } from './heading.js'
import { stateOf } from './moves.js'
import { focusField } from './pane-reach.js'
import { passOverSecondPress } from './second-press.js'
import { SAVING } from './session.js'
import type { Session } from './session.js'
import { stepAnswer, stepLabel, stepLead, stepQuestion, stepsFrom } from './state-step.js'
import type { StateStep, StateSteps } from './state-step.js'

/** What a pane's record offers now, as one value: its steps, whether a save would carry other work with one, and whether a save is out. */
interface StepsNow {
  steps: StateSteps | null
  carries: boolean
  saving: boolean
}

/**
 * The steps `session`'s form offers now: on a saved record alone, while its
 * state field is one the person may write -- a reader's form and an ended
 * version draw it disabled (drawn-copies.ts) -- and still holds the state
 * the record is stored in. A state chosen in the select is Save's to take.
 */
export function stepsNow(session: Session, engine: FormEngine): StateSteps | null {
  const { moves } = session.definition
  if (moves === null || session.state().record === undefined) return null
  const stored = session.saved().answers
  const steps = stepsFrom(moves, engine.schema(), stored)
  if (steps === null) return null
  const { disabled, readOnly, value } = engine.getFieldSnapshot([moves.field])
  return disabled || readOnly || stateOf(moves, { [moves.field]: value }) !== stateOf(moves, stored) ? null : steps
}

/** `stepsNow` and what its words rest on, read again at every change of the form, the session and its rows; the page draws again only where one of them says something else. */
function useStepsNow(session: Session, engine: FormEngine): StepsNow {
  const subscribe = useCallback(
    (listener: () => void) => {
      const offs = [engine.subscribe(listener), session.watch(listener)]
      return () => {
        for (const off of offs) off()
      }
    },
    [engine, session],
  )
  const said = useSyncExternalStore(subscribe, () =>
    JSON.stringify({ steps: stepsNow(session, engine), carries: session.carries(), saving: session.isSaving() } satisfies StepsNow),
  )
  return JSON.parse(said) as StepsNow
}

/**
 * A record's next step beside its state (0213): a button for each move the
 * person may make from where the record is, and the question its press
 * asks. Drawn by the page into the element each renderer keeps for it under
 * the state's control (`StepPlace`), so the two renderers show one thing;
 * on the paper, where the theme dresses it and the page adds no rule, so
 * the words stand apart by spaces and paragraphs alone.
 *
 * Asked as a delete is (0053): in place, with no overlay, the keyboard on
 * the question, the next Tab on Keep it and never on the answer that takes
 * the step, Escape as Keep it, the keyboard then back on the button. The
 * question is under the button, which does not move, but the browser may
 * scroll it into view under the pointer: so the second press of a double
 * press does nothing wherever it lands, and leaves the keyboard on the
 * question (second-press.ts), and an answer takes no press the browser
 * counts as a second one (`detail`). While
 * another save of the record is out the answer says so and waits; while the
 * step's own is, both answers do nothing and the question stays where it
 * is, so a second press lands on nothing that moved up under it.
 *
 * `onStep` is the pane's: it saves, and says what a save says. The keyboard
 * then goes to the state's control, or back to the button where the step
 * was not taken -- unless a notice or the error summary has it by then.
 */
export function StepRegion({
  session,
  engine,
  place,
  named,
  idBase,
  onStep,
}: {
  session: Session
  engine: FormEngine
  /** The element the renderer keeps for it, in the paper. */
  place: HTMLElement
  /** The ids that name the pane: the question is named by them and its own words. */
  named: string
  idBase: string
  /** Take a step: the state field set to `answer`, and the form saved. Settles once the save is answered, or was not sent. */
  onStep: (field: string, answer: string | number) => Promise<void>
}): ReactElement {
  const now = useStepsNow(session, engine)
  /** The state asked about, while its question is on the page. */
  const [asked, setAsked] = useState<string | null>(null)
  /** What was offered as the step was taken, drawn until its save is answered: the form holds the new state by then, and offers nothing. */
  const [taken, setTaken] = useState<StepsNow | null>(null)
  const { steps, carries, saving } = taken ?? now
  const step = steps?.steps.find(({ to }) => to === asked)
  const sending = taken !== null
  const waits = !sending && saving
  const region = useRef<HTMLDivElement>(null)
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const after = useAfterRender()
  /** How to stop passing over the second press of the double press that asked. */
  const passing = useRef<(() => void) | null>(null)
  useEffect(() => () => passing.current?.(), [])

  /** The keyboard given back once the question is gone with it: to the step's button, or, no longer offered, to the state's control. */
  const back = (field: string, to: string): void =>
    after(() => {
      if (document.activeElement !== null && document.activeElement !== document.body) return
      const button = buttons.current.get(to)
      if (button === undefined) focusField(engine, field)
      else button.focus()
    })

  // No longer offered -- the state chosen in the select, or moved by another save -- the question goes, and is not there again when the step is.
  const gone = asked !== null && step === undefined
  useEffect(() => {
    if (gone) setAsked(null)
  }, [gone])

  const ask = (to: string): void => {
    if (sending) return
    passing.current?.()
    passing.current = passOverSecondPress()
    setAsked(to)
    after(() => region.current?.focus())
  }

  const keep = (field: string, to: string): void => {
    if (sending) return
    setAsked(null)
    back(field, to)
  }

  const take = async (field: string, { to, answer }: StateStep): Promise<void> => {
    if (sending || waits) return
    setTaken(now)
    try {
      await onStep(field, answer)
    } finally {
      setTaken(null)
      setAsked(null)
      back(field, to)
    }
  }

  if (steps === null) return createPortal(null, place)
  const { field, from } = steps
  return createPortal(
    <>
      {steps.steps.map(({ to, label }) => (
        <Fragment key={to}>
          <button
            type="button"
            ref={(element) => {
              if (element === null) buttons.current.delete(to)
              else buttons.current.set(to, element)
            }}
            onClick={() => ask(to)}
          >
            {stepLabel(label, carries)}
          </button>{' '}
        </Fragment>
      ))}
      {step === undefined ? null : (
        <div
          role="region"
          aria-labelledby={`${named} ${idBase}-question`}
          aria-describedby={`${idBase}-lead`}
          tabIndex={-1}
          ref={region}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || event.defaultPrevented || sending) return
            event.preventDefault()
            keep(field, step.to)
          }}
        >
          <p id={`${idBase}-question`}>
            <strong>{stepQuestion(step.label, carries)}</strong>
          </p>
          <p id={`${idBase}-lead`}>{stepLead(headingOf(session.definition, field), from, step.label, carries)}</p>
          {/* Said as it changes; the step's own save is said on the pane's line, so here it is only read. */}
          <p role="status" id={`${idBase}-status`}>
            {waits ? SAVE_OUT : ''}
          </p>
          {sending ? <p>{SAVING}</p> : null}
          <button type="button" aria-disabled={sending ? 'true' : undefined} onClick={() => keep(field, step.to)}>
            Keep it
          </button>{' '}
          <button
            type="button"
            aria-disabled={sending || waits ? 'true' : undefined}
            aria-describedby={waits ? `${idBase}-status` : undefined}
            onClick={(event) => {
              if (event.detail <= 1) void take(field, step)
            }}
          >
            {stepAnswer(step.label, carries)}
          </button>
        </div>
      )}
    </>,
    place,
  )
}
