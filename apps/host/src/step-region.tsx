import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactElement, RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { FormEngine } from '@formancy/core'
import { useAfterRender } from './after-render.js'
import { SAVE_OUT } from './deletion.js'
import { headingOf } from './heading.js'
import { stateOf } from './moves.js'
import { focusField } from './pane-reach.js'
import { t } from './say.js'
import { passOverSecondPress } from './second-press.js'
import { SAVING } from './session.js'
import type { Session } from './session.js'
import { stepAnswer, stepLabel, stepLead, stepQuestion, stepSaid, stepsFrom } from './state-step.js'
import type { StateStep, StateSteps, StepPlace } from './state-step.js'

/** What a pane's record offers now, as one value: its steps, the state it stands in, whether a save would carry other work with a step, and whether a save is out. */
interface StepsNow {
  steps: StateSteps | null
  stands: string | null
  carries: boolean
  saving: boolean
}

/** The state `session`'s record is stored in, while its form holds the same one: null for a new record, and once another is chosen in the select, which is Save's to take. */
function standsIn(session: Session, engine: FormEngine): string | null {
  const { moves } = session.definition
  if (moves === null || session.state().record === undefined) return null
  const stored = stateOf(moves, session.saved().answers)
  if (stored === null || stored === undefined) return null
  return stateOf(moves, { [moves.field]: engine.getFieldSnapshot([moves.field]).value }) === stored ? stored : null
}

/**
 * The steps `session`'s form offers now: on a saved record alone, while its
 * state field is one the person may write -- a reader's form and an ended
 * version draw it disabled (drawn-copies.ts) -- and still holds the state
 * the record is stored in.
 */
export function stepsNow(session: Session, engine: FormEngine): StateSteps | null {
  const { moves } = session.definition
  if (moves === null || standsIn(session, engine) === null) return null
  const { disabled, readOnly } = engine.getFieldSnapshot([moves.field])
  return disabled || readOnly ? null : stepsFrom(moves, engine.schema(), session.saved().answers)
}

/** `listener` told of every change of the form, the session and its rows, which `stepsNow` and what its words rest on are read from. */
function watch(session: Session, engine: FormEngine, listener: () => void): () => void {
  const offs = [engine.subscribe(listener), session.watch(listener)]
  return () => {
    for (const off of offs) off()
  }
}

/**
 * The place a renderer keeps for the steps of `session`'s form, handed to
 * `at`; undefined where no state is held to moves. There from the first step
 * the form offers, for as long as the form is open: what is said of the last
 * step is said there, in a state that has none.
 */
export function stepPlace(session: Session, engine: FormEngine, at: StepPlace['at']): StepPlace | undefined {
  const { moves } = session.definition
  if (moves === null) return undefined
  let shown = false
  return {
    field: moves.field,
    at,
    shown: () => (shown ||= stepsNow(session, engine) !== null),
    watch: (listener) => watch(session, engine, listener),
  }
}

/** `stepsNow` and what its words rest on, read again at every change of them; the page draws again only where one of them says something else. */
function useStepsNow(session: Session, engine: FormEngine): StepsNow {
  const subscribe = useCallback((listener: () => void) => watch(session, engine, listener), [engine, session])
  const said = useSyncExternalStore(subscribe, () =>
    JSON.stringify({
      steps: stepsNow(session, engine),
      stands: standsIn(session, engine),
      carries: session.carries(),
      saving: session.isSaving(),
    } satisfies StepsNow),
  )
  return JSON.parse(said) as StepsNow
}

/**
 * A record's next step beside its state (0213): a button for each move the
 * person may make from where the record is. Drawn by the page into the
 * element each renderer keeps for it under the state's control
 * (`StepPlace`), so the two renderers show one thing; on the paper, where
 * the theme dresses it and the page adds no rule, so the words stand apart
 * by spaces and paragraphs alone.
 *
 * **A step they may move straight back is taken by its one press** (0220):
 * its save has an Undo (0217). One they may not is asked about first, and so
 * is any step while another save of the record is out, since the question is
 * where the page says that it waits.
 *
 * Asked as a delete is (0053): in place, with no overlay, the keyboard on
 * the question, the next Tab on Keep it and never on the answer that takes
 * the step, Escape as Keep it, the keyboard then back on the button. While
 * another save is out the answer says so and waits.
 *
 * **One press takes one step.** While its save is out everything stays where
 * it is and does nothing, so a second press lands on nothing that moved up.
 * The second press of a double press does nothing wherever it lands, on a
 * question the browser scrolled into view or on the step the record offers
 * next, in the same place (second-press.ts), nor does one whose first press
 * was elsewhere (`detail`), nor a key held down.
 *
 * **What a step does is said under the buttons**, so that nothing a pointer
 * is on moves for it: "Saving…" while its save is out, which the pane says
 * too, off the screen of a phone; then "Marked as placed.", for as long as
 * it is true -- until the state is chosen anew, the save taken back, or the
 * record opened again. Both are heard on the pane's line, so here they are
 * only read; and the sentence is a place for the keyboard once its button
 * has gone -- on the state's select, Arrow Down would move the record on.
 *
 * `onStep` is the pane's: it saves, and says what a save says. A step that
 * was not stored leaves the keyboard on its button, unless a notice or the
 * error summary has it by then.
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
  /** What was drawn as the step was taken, until its save is answered: the form holds the new state meanwhile, and offers nothing. */
  const [taken, setTaken] = useState<StepsNow | null>(null)
  /** The last step stored, and the field it moved. */
  const [stored, setStored] = useState<(Pick<StateStep, 'to' | 'label'> & { field: string }) | null>(null)
  const { steps, stands, carries, saving } = taken ?? now
  const step = steps?.steps.find(({ to }) => to === asked)
  const sending = taken !== null
  /** What is said under the buttons: a step's own save out, but for one its question says it of; or the step last stored, while that is true. */
  const said = sending && step === undefined ? t(SAVING) : stored !== null && stored.to === stands ? stepSaid(stored.label) : null
  const region = useRef<HTMLDivElement>(null)
  const sentence = useRef<HTMLParagraphElement>(null)
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const after = useAfterRender()
  /** How to stop passing over the second press of a double press. */
  const passing = useRef<(() => void) | null>(null)
  const passOver = (): void => {
    passing.current?.()
    passing.current = passOverSecondPress()
  }
  useEffect(() => () => passing.current?.(), [])

  /** The keyboard given back once what held it has gone: to the step's button, or, no longer offered, to what is said under it, or to the state's control. */
  const back = useCallback(
    (field: string, to: string): void =>
      after(() => {
        if (document.activeElement !== null && document.activeElement !== document.body) return
        const at = buttons.current.get(to) ?? sentence.current
        if (at === null) focusField(engine, field)
        else at.focus()
      }),
    [after, engine],
  )

  // No longer offered -- the state chosen in the select, or moved by another save -- the question goes, and is not there again when the step is.
  const gone = asked !== null && step === undefined
  useEffect(() => {
    if (gone) setAsked(null)
  }, [gone])

  // No longer true, the sentence goes the same way.
  useEffect(() => {
    if (stored === null || stored.to === stands) return
    setStored(null)
    back(stored.field, stored.to)
  }, [stored, stands, back])

  const keep = (field: string, to: string): void => {
    if (sending) return
    setAsked(null)
    back(field, to)
  }

  const take = async (field: string, { to, answer, label }: StateStep): Promise<void> => {
    if (sending || saving) return
    passOver()
    setTaken(now)
    try {
      await onStep(field, answer)
    } finally {
      setTaken(null)
      setAsked(null)
      if (standsIn(session, engine) === to) setStored({ field, to, label })
      back(field, to)
    }
  }

  /** A step's button pressed, the browser counting it as the `count`th press there: a second one began elsewhere, on a row or on Save, before the button was. */
  const press = (field: string, pressed: StateStep, count: number): void => {
    if (sending || count > 1) return
    if (!pressed.returns || saving) {
      passOver()
      setAsked(pressed.to)
      after(() => region.current?.focus())
    } else {
      // The other step's question goes, or it would say that its own is being saved; and Safari gives a button pressed with the mouse no keyboard.
      setAsked(null)
      buttons.current.get(pressed.to)?.focus()
      void take(field, pressed)
    }
  }

  return createPortal(
    <>
      {steps?.steps.map((each) => (
        <Fragment key={each.to}>
          <button
            type="button"
            aria-disabled={sending ? 'true' : undefined}
            ref={(element) => {
              if (element === null) buttons.current.delete(each.to)
              else buttons.current.set(each.to, element)
            }}
            // A key held down is one press: the Enter still down from Keep it, which gave the keyboard back here, would take the step.
            onKeyDown={(event) => {
              if (event.repeat && event.key === 'Enter') event.preventDefault()
            }}
            onClick={(event) => press(steps.field, each, event.detail)}
          >
            {stepLabel(each.label, carries)}
          </button>{' '}
        </Fragment>
      ))}
      {said === null ? null : (
        <p tabIndex={-1} ref={sentence}>
          {said}
        </p>
      )}
      {steps === null || step === undefined ? null : (
        <StepQuestion
          step={step}
          lead={stepLead(headingOf(session.definition, steps.field), steps.from, step, carries)}
          carries={carries}
          sending={sending}
          waits={!sending && saving}
          named={named}
          idBase={idBase}
          region={region}
          onKeep={() => keep(steps.field, step.to)}
          onTake={() => void take(steps.field, step)}
        />
      )}
    </>,
    place,
  )
}

/** The question before a step, under its button. */
function StepQuestion({
  step,
  lead,
  carries,
  sending,
  waits,
  named,
  idBase,
  region,
  onKeep,
  onTake,
}: {
  step: StateStep
  lead: string
  carries: boolean
  /** The step's own save is out: neither answer does anything. */
  sending: boolean
  /** Another save of the record is out: the answer that takes the step says so and does nothing. */
  waits: boolean
  named: string
  idBase: string
  region: RefObject<HTMLDivElement | null>
  onKeep: () => void
  onTake: () => void
}): ReactElement {
  return (
    <div
      role="region"
      aria-labelledby={`${named} ${idBase}-question`}
      aria-describedby={`${idBase}-lead`}
      tabIndex={-1}
      ref={region}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented || sending) return
        event.preventDefault()
        onKeep()
      }}
    >
      <p id={`${idBase}-question`}>
        <strong>{stepQuestion(step.label, carries)}</strong>
      </p>
      <p id={`${idBase}-lead`}>{lead}</p>
      {/* Said as it changes; the step's own save is said on the pane's line, so here it is only read. */}
      <p role="status" id={`${idBase}-status`}>
        {waits ? t(SAVE_OUT) : ''}
      </p>
      {sending ? <p>{t(SAVING)}</p> : null}
      <button type="button" aria-disabled={sending ? 'true' : undefined} onClick={onKeep}>
        {t('Keep it|and mark nothing')}
      </button>{' '}
      <button
        type="button"
        aria-disabled={sending || waits ? 'true' : undefined}
        aria-describedby={waits ? `${idBase}-status` : undefined}
        onClick={(event) => {
          if (event.detail <= 1) onTake()
        }}
      >
        {stepAnswer(step.label, carries)}
      </button>
    </div>
  )
}
