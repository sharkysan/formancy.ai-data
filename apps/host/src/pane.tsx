import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactElement } from 'react'
import type { FormEngine } from '@formancy/core'
import type { FormRecord } from '@formancy/data-client'
import { useAfterRender } from './after-render.js'
import { AngularForm } from './angular-mount.js'
import { focusField, told, usePaneReach } from './pane-reach.js'
import type { SaveFrom } from './pane-reach.js'
import { useGuardContext } from './guard.js'
import { LastSaveContext } from './last-save-line.js'
import { RENDERER_NAMES } from './leave.js'
import type { LeaveRequest } from './leave.js'
import type { LookupOffer } from './lookup-opens.js'
import { ReactForm } from './react-form.js'
import { t } from './say.js'
import { ServerDid } from './server-did.js'
import { SAVED, SAVING } from './session.js'
import type { SaveResult, Session, Submitted } from './session.js'
import { useSteadyOffer } from './steady-offer.js'
import { stepPlace, StepRegion } from './step-region.js'
import { TAKEN_BACK } from './take-back.js'
import { UnknownNotice } from './unknown-notice.js'
import { DECLINED_BY, NoticeHeading } from './words.js'

/** What the notice says beside the server's sentence after a stale save: the draft is not lost. */
export const DRAFT_KEPT = 'Your changes are still in the form.'

/** What the saved line says once "Load the saved record" has replaced the draft. */
export const DISCARDED = 'Loaded the saved record. Your changes were discarded.'
const LOADED = 'Loaded the saved record.'

/** What the saved line says once Keep my line changes has read the record again (0155). */
export const KEPT = 'Read the record again at its new version. The changes to its rows are kept, each at the version it was read at: press Save to store them.'

/** What it says once Keep my line changes has read the record again over what was typed into it, which the person said to discard (0155). */
export const KEPT_DISCARDED =
  'Read the record again at its new version, and discarded what you typed into it. The changes to its rows are kept, each at the version it was read at: press Save to store them.'

/** What the saved line's colour repeats: the server's answer, a save still out, or a refusal (UX-SPEC §5.11). */
type Kind = 'answer' | 'pending' | 'refused'

/**
 * What a save opened, and the how-manyth notice it is: a new one is drawn afresh, never over the last one's state. `keep`: a stale save of rows
 * alone, whose changes can be kept (0155). `quiet`: a save the grid sent leaving its row (0179), whose notice takes no keyboard from the grid.
 */
type Notice = { kind: 'stale' | 'refused' | 'declined' | 'unknown'; message: string; n: number; keep?: true; quiet?: true }

/**
 * One renderer's half of the page: a region named by its heading, the saved
 * line, the notice a refused save opens, and the form on white paper in
 * Blueprint. A save the deployment declined (0156) opens the same notice,
 * its reason verbatim and a line saying the words are the database's own;
 * one whose reason names a field puts it there, and the saved line says
 * whose words they are.
 *
 * The engine is the session's, read through `useSyncExternalStore`, and
 * everything below the saved line is keyed by how many times the session has
 * opened one: Load, New and "Load the saved record" start that part again --
 * a new engine, and in Angular a new application -- and a save, which keeps
 * the engine, does not. One that moved the record's state has the form
 * offer what that state does, in place (0220): the engine is the same to
 * everything here, and what of the paper is the same is left as it is.
 *
 * What a save the server answered says -- "Saved.", "Created record …" --
 * is drawn in the room's teal for a moment (0146), a state's move among
 * them, which is a save of its field (0127); a save still out, a refusal
 * and the pane's own words are not.
 *
 * The saved line is the pane's, outside that key, because a live region is
 * heard when its text changes, not when it arrives already holding some: the
 * one that says the draft was discarded, or what a replaced form's save
 * answered, must be there before it speaks. What it said is kept with the
 * generation it was said for, so a new form starts with an empty line.
 *
 * Given an `offer`, each lookup the server names forms for offers Open
 * beside its box and under its field, in the paper (0141, 0157). The
 * renderers are handed one offer while its Opens say the same, a press
 * read through a ref
 * (steady-offer.ts), so neither redraws a field for a render of the page,
 * nor Angular starts again.
 *
 * A save of the record with its rows (0155) that was stale at the record,
 * its own answers unchanged, offers Keep my line changes beside Load the
 * saved record: the record read again at its new version, every row's
 * change kept at the version it was read at, the keyboard on the pane's
 * heading. A refusal about a row is said on the line alone: the rows' tab
 * takes the keyboard to it. Both ask the guard first, as anything that
 * drops work does (0047): Keep my line changes reads the record again over
 * whatever was typed into this pane since it was saved -- while the save
 * was out, or since the notice -- and Load the saved record, there or in
 * the unknown notice, drops every change its rows hold, which sit in
 * another tab and are easily forgotten. Kept editing, nothing moves, and
 * the keyboard is back on the button.
 *
 * Where the record's tabs hide the pane (0142), a refused save's notice,
 * or the renderer's summary of a refused answer, which take the keyboard,
 * show its tab first (`onShow`): nothing hidden takes the keyboard, and a
 * refusal said there is heard by nobody.
 *
 * A record grid's open row is this pane's draft (0179), and its save is
 * the pane's own (pane-reach.ts): sent as Save sends it and said on this
 * line, a stale or a lost one opening this notice -- which takes no
 * keyboard from the grid, whose line says what to do -- and every save
 * this pane answers, from either, told to the grid. F2 on a cell the form
 * edits puts the keyboard on that field here, its tab shown first.
 *
 * What it saved is said outside it too, with an Undo (0217,
 * last-save-line.tsx), which this pane tells of each save of its own; once
 * one is taken back, this line no longer says "Saved.", and its owner hears
 * the Undo as the second save it is.
 *
 * A saved record whose state its person may move to one or two others
 * offers each as a button under the state's control, in the paper (0213,
 * step-region.tsx): drawn by the page into an element the renderer keeps
 * for it, and saved as Save saves -- at once where they may move it straight
 * back, else once its question is answered (0220).
 */
export function Pane({
  session,
  owner,
  title,
  level = 4,
  idBase,
  namedBy,
  onAnswer,
  onLoaded,
  offer,
  onShow,
}: {
  session: Session
  /** The guard's name for the pane's record (0047): `master`, a child section's key, or a Drill down level's -- what Keep my line changes asks about. */
  owner: string
  title: string
  /** The heading's level: under the detail's h3, or a child row's h5 (0047). */
  level?: 4 | 6
  /** What the pane's element ids start with: the session's namespace, unique on the page. */
  idBase: string
  /** A child row's heading, which names its panes first, so no two regions share a name. */
  namedBy?: string
  /** A save the server answered with a record: the workspace shows it in its grid -- asked from the form's Save, or from the grid leaving its row (0179). */
  onAnswer?: (result: SaveResult, from: SaveFrom) => void
  /** The stored record replaced the draft, by "Load the saved record": the workspace shows what is stored, as after a save. */
  onLoaded?: () => void
  /** Open under each lookup of the record (0141); none under a child row's rail. */
  offer?: LookupOffer
  /** The pane's tab shown, where the record's tabs hide it: true when it was hidden, and is drawn on the next render (0142). */
  onShow?: (() => boolean) | undefined
}): ReactElement {
  const { engine, generation } = useSyncExternalStore(session.subscribe, session.opened)
  const steady = useSteadyOffer(offer)
  const name = RENDERER_NAMES[session.renderer]
  const headingId = `pane-${idBase}-${session.renderer}`
  const Heading = level === 4 ? 'h4' : 'h6'
  const heading = useRef<HTMLHeadingElement>(null)
  // The generation "Load the saved record" opened, so the new part can say so
  // and the keyboard can go somewhere deliberate rather than to the page.
  const [reloaded, setReloaded] = useState<number | null>(null)
  const [line, setLine] = useState<{ generation: number; text: string; kind: Kind; said: number | null }>({ generation, text: '', kind: 'answer', said: null })
  /** How many saves the line has said the server answered: each is drawn in teal anew (0146). */
  const saves = useRef(0)
  // Said for the form on screen when it is said: a save answered after Load
  // or New is the replaced form's, and the new form's line is where it goes.
  const say = useCallback(
    (text: string, kind: Kind = 'answer', stored = false) => {
      if (stored) saves.current += 1
      setLine({ generation: session.opened().generation, text, kind, said: stored ? saves.current : null })
    },
    [session],
  )

  useEffect(() => {
    if (reloaded === generation) heading.current?.focus()
  }, [reloaded, generation])

  /** The stored record replaces the draft: said on the line, with what was `typed` into it gone, and the keyboard on the heading. */
  const loaded = useCallback(
    (typed: boolean) => {
      setReloaded(session.opened().generation)
      say(t(typed ? DISCARDED : LOADED))
      onLoaded?.()
    },
    [session, say, onLoaded],
  )

  const guard = useGuardContext()
  /**
   * `run` once the guard lets `request` through (0047) -- at once where it
   * is null or drops no work -- with whether work was dropped for it; its
   * sentence, or null where it ran clean or the person kept editing, which
   * gives the keyboard back to the button that asked.
   */
  const asked = (request: LeaveRequest | null, run: (discarded: boolean) => Promise<string | null>): Promise<string | null> =>
    new Promise((resolve) => {
      if (request === null) {
        void run(false).then(resolve)
        return
      }
      const at = document.activeElement
      guard.ask(
        request,
        (discarded) => void run(discarded).then(resolve),
        () => {
          if (at instanceof HTMLElement && at.isConnected) at.focus()
          resolve(null)
        },
      )
    })
  /** Load the saved record where the record's rows are saved with it (0155): their changes go too, so the guard names them first. */
  const reloadRows = (): LeaveRequest | null => {
    const rows = session.rowOwners()
    const record = session.state().record
    return rows.length === 0 || record === undefined ? null : { kind: 'reload-rows', record, rows }
  }

  return (
    <section className="pane" aria-labelledby={namedBy === undefined ? headingId : `${namedBy} ${headingId}`}>
      <div className="pane-top">
        <Heading id={headingId} className="pane-heading" tabIndex={-1} ref={heading}>
          {name}
        </Heading>
        <p role="status" className="saved" data-kind={line.kind} data-plain={line.text === t(SAVED) ? '' : undefined}>
          {line.generation !== generation ? '' : line.said === null ? line.text : <ServerDid said={line.said}>{line.text}</ServerDid>}
        </p>
      </div>
      <PaneBody
        key={generation}
        session={session}
        engine={engine}
        name={name}
        title={title}
        headingId={headingId}
        named={namedBy === undefined ? headingId : `${namedBy} ${headingId}`}
        noticeLevel={level}
        say={say}
        offer={steady}
        onAnswer={onAnswer}
        onReload={() =>
          asked(reloadRows(), async (discarded) => {
            const typed = discarded || session.carries()
            const problem = await session.reload()
            if (problem === null) loaded(typed)
            return problem
          })
        }
        onLoad={(record) =>
          void asked(reloadRows(), async (discarded) => {
            const typed = discarded || session.carries()
            session.loadStored(record)
            loaded(typed)
            return null
          })
        }
        onKeep={() =>
          asked({ kind: 'keep-rows', owner, record: session.state().record ?? '', by: session.renderer }, async (discarded) => {
            const problem = await session.keepRows()
            if (problem === null) {
              setReloaded(session.opened().generation)
              say(t(discarded ? KEPT_DISCARDED : KEPT))
            } else if (discarded) {
              // The notice went with the form discarded: the line says it.
              say(problem, 'refused')
            }
            return problem
          })
        }
        onShow={onShow}
      />
    </section>
  )
}

function PaneBody({
  session,
  engine,
  name,
  title,
  headingId,
  named,
  noticeLevel,
  say,
  offer,
  onAnswer,
  onReload,
  onLoad,
  onKeep,
  onShow,
}: {
  session: Session
  engine: FormEngine
  name: string
  title: string
  headingId: string
  /** The ids that name the pane: a notice is named by them and its own heading. */
  named: string
  noticeLevel: 4 | 6
  /** `stored`: the server saved or created the record, which the line says in teal for a moment. */
  say: (text: string, kind?: Kind, stored?: boolean) => void
  offer: LookupOffer | undefined
  onAnswer: ((result: SaveResult, from: SaveFrom) => void) | undefined
  onReload: () => Promise<string | null>
  onLoad: (record: FormRecord) => void
  /** Keep my line changes (0155): null when the record was read again; otherwise the server's sentence. */
  onKeep: () => Promise<string | null>
  onShow: (() => boolean) | undefined
}): ReactElement {
  const lastSave = useContext(LastSaveContext)
  const [notice, setNotice] = useState<Notice | null>(null)
  const opened = useRef(0)
  const open = (kind: Notice['kind'], message: string, keep = false, quiet = false): void => {
    opened.current += 1
    setNotice({ kind, message, n: opened.current, ...(keep ? { keep: true as const } : {}), ...(quiet ? { quiet: true as const } : {}) })
  }
  const [sheet, setSheet] = useState<HTMLFormElement | null>(null)
  // Where the steps of the record's state are drawn (0213).
  const [stepsIn, setStepsIn] = useState<HTMLElement | null>(null)
  const place = useMemo(() => stepPlace(session, engine, setStepsIn), [session, engine])
  const noticeRef = useRef<HTMLDivElement>(null)
  const noticeId = `${headingId}-notice`

  // The pane's tab, as of the last render: a save's answer comes later.
  const toShow = useRef(onShow)
  toShow.current = onShow
  const after = useAfterRender()

  // A refused save takes the keyboard to what was refused, the way the
  // renderers' error summary does: focused, not announced as an alert, which
  // would say it twice (formancy.ai's ErrorSummary and ResumeNotice). In a
  // tab another hides, once the tab is shown (0142).
  useEffect(() => {
    if (notice === null || notice.quiet === true) return
    const focus = (): void => noticeRef.current?.focus()
    if (toShow.current?.() === true) after(focus)
    else focus()
  }, [notice, after])

  /**
   * What a save's answer does to this part of the pane. It may arrive after
   * this part is gone -- Load or New replaced the form -- when only the
   * pane's line is still there to say it.
   */
  function show(result: SaveResult | null, from: SaveFrom): void {
    if (result?.kind === 'busy' || result?.kind === 'replaced' || result?.kind === 'held') {
      // About another press, or another form: the notice, if any, is still this form's.
      // A press that sent nothing is refused; a replaced form's answer is an answer.
      say(result.message, result.kind === 'replaced' ? 'answer' : 'refused')
      return
    }
    if (result?.kind === 'stale' || result?.kind === 'refused' || result?.kind === 'declined' || result?.kind === 'unknown') {
      say('')
      open(result.kind, result.message, result.kind === 'stale' && result.keep === true, from === 'grid')
      return
    }
    // About a row saved with the record (0155): its tab takes the keyboard there, and this line says nothing was saved.
    if (result?.kind === 'rows') {
      setNotice(null)
      say(`${t('Not saved.')} ${result.message}`, 'refused')
      return
    }
    setNotice(null)
    if (result?.kind === 'saved' || result?.kind === 'created') onAnswer?.(result, from)
    if (result?.kind === 'saved') lastSave?.saved(session)
    // A refused selection is said on its field and in the error summary,
    // which takes the focus -- its tab shown first, where one hides it --
    // and this line says only that nothing was saved.
    if (result?.kind === 'invalid') {
      // From the grid the keyboard stays there, on the first invalid cell it shows (use-grid-edit.ts).
      if (from === 'form') toShow.current?.()
      say(`${t('Not saved.')} ${result.message}${result.declined === true ? ` ${t(DECLINED_BY)}` : ''}`, 'refused')
    } else say(result === null ? '' : result.message, 'answer', result?.kind === 'saved' || result?.kind === 'created')
  }

  async function submit(outcome: Submitted, from: SaveFrom = 'form'): Promise<SaveResult | null> {
    // The line changes as soon as a save is sent, so the answer is heard even
    // when its words are the last save's: "Saved." twice in a row is no change
    // to a live region, and nothing would be said.
    if (outcome.ok) say(t(SAVING), 'pending')
    const result = await session.save(outcome)
    show(result, from)
    told(session, result, from)
    return result
  }

  /** The form submitted as its Save submits it, by something else that saves: a grid's row (0179), or a step (0213). */
  const submitted = useCallback((): Submitted => (engine.submit().ok ? { ok: true, data: engine.value() } : { ok: false }), [engine])

  /**
   * A step of the record's state (0213): the state set in the form and the
   * form submitted, so that what goes, and what each answer does, are what
   * choosing it and pressing Save send and do. Where nothing was sent --
   * the form refused its answers, or a row's did, or Save is held -- the
   * form is put back as it was: a state left moved in it would be stored by
   * the next Save, which nobody asked about.
   */
  async function step(field: string, answer: string | number): Promise<void> {
    const before = structuredClone(engine.value())
    const out = session.isSaving()
    engine.setValue([field], answer)
    const answered = submit(submitted())
    if (out || !session.isSaving()) engine.setValue([], before)
    await answered
  }

  // What a record grid's open row asks of this pane (0179): its save, sent as Save sends it, and a field of its form.
  const submitNow = useRef(submit)
  submitNow.current = submit
  // And what an Undo does here (0217).
  const restoredNow = useRef(onAnswer)
  restoredNow.current = onAnswer
  const loadNow = useRef(reload)
  loadNow.current = reload
  const reach = useMemo(
    () => ({
      save: () => submitNow.current(submitted(), 'grid'),
      goTo: (field: string) => {
        const focus = (): void => focusField(engine, field)
        if (toShow.current?.() === true) after(focus)
        else focus()
      },
      restored: (first: boolean) => {
        say('')
        if (first) restoredNow.current?.({ kind: 'saved', message: t(TAKEN_BACK) }, 'form')
      },
      load: () => void loadNow.current(),
    }),
    [engine, after, submitted, say],
  )
  usePaneReach(session, reach)

  async function reload(): Promise<void> {
    const problem = await onReload()
    if (problem !== null) open('refused', problem)
  }

  async function keep(): Promise<void> {
    const problem = await onKeep()
    if (problem !== null) open('refused', problem)
  }

  return (
    <>
      {notice?.kind === 'unknown' ? (
        // Keyed by the notice: a second unknown save is another save, whose
        // check, confirmation and focus start again rather than inherit the first's.
        <UnknownNotice
          key={notice.n}
          session={session}
          message={notice.message}
          label={`${named} ${noticeId}`}
          noticeId={noticeId}
          noticeLevel={noticeLevel}
          noticeRef={noticeRef}
          onLoad={onLoad}
        />
      ) : notice === null ? null : (
        <div role="region" aria-labelledby={`${named} ${noticeId}`} tabIndex={-1} ref={noticeRef} className="notice" data-kind={notice.kind}>
          <NoticeHeading level={noticeLevel} id={noticeId}>
            {t('Not saved')}
          </NoticeHeading>
          <p className="notice-text">{notice.message}</p>
          {notice.kind === 'declined' ? <p className="notice-text">{t(DECLINED_BY)}</p> : null}
          {notice.kind === 'stale' ? (
            <>
              <p className="notice-text">{t(DRAFT_KEPT)}</p>
              {notice.keep === true ? (
                <div className="notice-actions">
                  <button type="button" className="button" onClick={() => void keep()}>
                    {t('Keep my line changes')}
                  </button>
                  <button type="button" className="button" onClick={() => void reload()}>
                    {t('Load the saved record')}
                  </button>
                </div>
              ) : (
                <button type="button" className="button" onClick={() => void reload()}>
                  {t('Load the saved record')}
                </button>
              )}
            </>
          ) : null}
        </div>
      )}
      <form
        className="sheet"
        aria-label={t('{title}, {renderer}', { title, renderer: name })}
        data-formancy-theme="blueprint"
        noValidate
        onSubmit={(event) => event.preventDefault()}
        ref={setSheet}
      >
        {session.renderer === 'react' ? (
          <ReactForm engine={engine} sources={session.sources} offer={offer} step={place} onSubmit={(outcome) => void submit(outcome)} />
        ) : (
          <AngularForm sheet={sheet} engine={engine} sources={session.sources} offer={offer} step={place} onSubmit={(outcome) => void submit(outcome)} />
        )}
      </form>
      {stepsIn === null ? null : <StepRegion session={session} engine={engine} place={stepsIn} named={named} idBase={`${headingId}-step`} onStep={step} />}
    </>
  )
}
