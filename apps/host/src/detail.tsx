import { useState } from 'react'
import type { ReactElement, ReactNode, RefObject } from 'react'
import type { ActionFlow } from './action-flow.js'
import { ActionButtons, ActionRegion } from './action-region.js'
import type { Said } from './leave.js'
import type { Layout } from './layout.js'
import type { LookupOffer } from './lookup-opens.js'
import { Pane } from './pane.js'
import type { SaveFrom } from './pane-reach.js'
import { renderersOf } from './panes.js'
import type { RendererChoice } from './prefs.js'
import { SAVE_OUT } from './deletion.js'
import { saysOpened } from './leave.js'
import { t, tNodes, tSaid } from './say.js'
import type { SaveResult, Session } from './session.js'
import { Words } from './words.js'

/** What the detail shows: nothing yet, a new record, or a saved one by its token. */
/** What the detail holds: nothing, a new record, a record, or the next version of one (0115). */
export type MasterOpen = null | { kind: 'new' } | { kind: 'record'; token: string } | { kind: 'next'; of: string }

/**
 * The detail (UX-SPEC §5.10, §5.11): the open record's heading, the way back
 * to its row, Duplicate record where the form offers a copy (0107), each
 * action the form offers this person and its region in place (0162), Delete
 * record where it offers delete and its confirmation in place (0053), a
 * status line, and last the demo's controls -- the renderer switch and
 * opening by token -- behind one disclosure (0146); then the record's form
 * in the renderers chosen, which `body` places among the tabs of its child
 * sections (0142).
 *
 * Only the chosen renderer's form is mounted (the person's decision of
 * 2026-10-10); "Both" draws them side by side where there is room for two
 * papers and stacked where there is not. Every session stays, mounted or
 * not, and the unsaved-changes guard asks before a switch hides one that
 * holds work.
 */
export function Detail({
  formTitle,
  formId,
  open,
  line,
  layout,
  canCreate,
  hidden,
  headingRef,
  onBack,
  onClose,
  closeRef,
  renderer,
  demoTools,
  tabbed,
  sessions,
  onAnswer,
  onLoaded,
  canDuplicate,
  duplicateRef,
  onDuplicate,
  canChange,
  changeRef,
  onChange,
  canDelete,
  saving,
  deleteRef,
  onDelete,
  deleteRegion,
  running,
  offer,
  body,
}: {
  formTitle: string
  formId: string
  open: MasterOpen
  line: { said: Said; kind: 'answer' | 'refused' }
  layout: Layout
  canCreate: boolean
  hidden: boolean
  headingRef: RefObject<HTMLHeadingElement | null>
  onBack: () => void
  /** Close, where closing gives the list the room (0235): the everyday page, side by side. */
  onClose: (() => void) | null
  closeRef: RefObject<HTMLButtonElement | null>
  renderer: RendererChoice
  /** The demo's controls (0146), last in the header; null on the everyday page, whose Display holds them (0239). */
  demoTools: ReactNode
  /** The everyday page (0239): `tabs` where the record has tabs, whose row is its title and holds what is done with it, `title` where it has none; null on the classic page. */
  tabbed: 'tabs' | 'title' | null
  sessions: readonly Session[]
  /** A save a pane answered: asked from its Save, or from the grid leaving the record's row (0179). */
  onAnswer: (result: SaveResult, session: Session, from: SaveFrom) => void
  /** A pane's "Load the saved record" replaced its draft with what is stored. */
  onLoaded: (session: Session) => void
  /** The form offers this person a copy (0107): Duplicate record in the header of an open record. */
  canDuplicate: boolean
  duplicateRef: RefObject<HTMLButtonElement | null>
  onDuplicate: () => void
  /** The open record is an open version this person may change from a date (0115): Change from a date in its header. */
  canChange: boolean
  changeRef: RefObject<HTMLButtonElement | null>
  onChange: () => void
  /** The form offers this person delete (0053): Delete record in the header of an open record. */
  canDelete: boolean
  /** A save of the record is out: Delete record waits for its answer. */
  saving: boolean
  deleteRef: RefObject<HTMLButtonElement | null>
  onDelete: () => void
  /** The delete's confirmation, right after the row that holds Delete record: the header's, or that of the tabs. */
  deleteRegion: ReactNode
  /** The record's actions (0162): a button each in the header of an open record, and a run's region under it. */
  running: ActionFlow
  /** Open under each lookup of the record (0141). */
  offer: LookupOffer
  /** What follows the header: the record's panes, drawn given how to show the record's tab, in that tab beside its child sections' (record-tabs.tsx), the heading that names it, what stands at the end of the tabs' row, and what a press there asks. */
  body: (panes: (show: () => boolean) => ReactElement, heading: Said, end: ReactNode, under: ReactNode) => ReactNode
}): ReactElement {
  const separate = layout === 'separate'
  const shown = renderersOf(renderer)
  // No form is drawn before there is a record to draw (0233): empty and hidden, each asked its lookups for a page nobody could see.
  const [begun, setBegun] = useState(open !== null)
  if (open !== null && !begun) setBegun(true)
  const heading: Said =
    open === null
      ? tSaid('No record open')
      : open.kind === 'new'
        ? tSaid('New record')
        : open.kind === 'next'
          ? tSaid('Next version of {record}', { record: { record: open.of } })
          : tSaid('{title} {record}', { title: formTitle, record: { record: open.token } })

  const compact = tabbed !== null
  /** On the row of the record's tabs; in Separate views the way back has a row, and they stand on it. */
  const inRow = tabbed === 'tabs' && open !== null && !separate
  const back = (
    <>
      {/* In Drill down the trail is the way back (0090); Close takes the keyboard to the row itself (0235). */}
      {layout !== 'drill' && (separate || (open?.kind === 'record' && onClose === null)) ? (
        <button type="button" className={separate ? 'button back' : 'button quiet back'} onClick={onBack}>
          {separate ? (
            <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16">
              <path d="M10 3.5 5.5 8 10 12.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : null}
          {separate ? <span>{tNodes('Back {place}', { place: <span className="back-to">{t('to the records')}</span> })}</span> : t('Go to its row')}
        </button>
      ) : null}
    </>
  )
  // On the everyday page a button stands by its record's name, and says what it does alone: what it does it to is heard.
  const tools = (
    <>
      {canDuplicate && open?.kind === 'record' ? (
        <button type="button" className="button" aria-label={compact ? t('Duplicate record') : undefined} ref={duplicateRef} onClick={onDuplicate}>
          {compact ? t('Duplicate') : t('Duplicate record')}
        </button>
      ) : null}
      {canChange && open?.kind === 'record' ? (
        <button type="button" className="button" ref={changeRef} onClick={onChange}>
          {t('Change from a date')}
        </button>
      ) : null}
      {open?.kind === 'record' ? <ActionButtons flow={running} /> : null}
      {canDelete && open?.kind === 'record' ? (
        // An outline in --invalid, never a fill: the one control here that cannot be taken back.
        <button
          type="button"
          className="button danger"
          aria-label={compact ? t('Delete record') : undefined}
          ref={deleteRef}
          aria-disabled={saving ? 'true' : undefined}
          aria-describedby={saving ? 'detail-delete-waits' : undefined}
          onClick={onDelete}
        >
          {compact ? t('Delete') : t('Delete record')}
        </button>
      ) : null}
      {saving ? (
        <span id="detail-delete-waits" hidden>
          {t(SAVE_OUT)}
        </span>
      ) : null}
    </>
  )
  const close =
    onClose === null || open === null ? null : (
      <button type="button" className="button quiet detail-close" aria-label={t('Close record')} title={t('Close record')} ref={closeRef} onClick={onClose}>
        <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16">
          <path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      </button>
    )

  const asked = (
    <>
      {deleteRegion}
      <ActionRegion flow={running} idBase="detail-action" />
    </>
  )

  return (
    <section className="detail" data-compact={compact ? '' : undefined} id="detail" aria-labelledby="detail-heading" hidden={hidden}>
      <div className="panel detail-head" data-empty={open === null ? '' : undefined}>
        <div className="title-row">
          <h3 id="detail-heading" className={tabbed === 'tabs' && open !== null ? 'record-name unseen' : 'section-heading'} tabIndex={-1} ref={headingRef}>
            <Words said={heading} />
          </h3>
          {inRow ? null : back}
          {inRow ? null : tools}
        </div>
        {inRow ? null : close}
        {inRow ? null : asked}
        <p role="status" className={compact && line.kind === 'answer' && saysOpened(line.said) ? 'unseen' : 'status quiet-line'} data-kind={line.kind}>
          <Words said={line.said} />
        </p>
        {open === null ? (
          <div className="empty-detail">
            <p>{canCreate ? t('Choose a row under Records, or press New record.') : t('Choose a row under Records.')}</p>
            <p className="keys">
              {tNodes('{space} opens a row. {enter} opens it and moves here.', { space: <kbd>{t('Space')}</kbd>, enter: <kbd>{t('Enter')}</kbd> })}
            </p>
          </div>
        ) : null}
        {demoTools}
      </div>
      {body(
        (show) => (
          <div className="panes" data-count={shown.length} hidden={open === null}>
            {sessions
              .filter((session) => begun && shown.includes(session.renderer))
              .map((session) => (
                <Pane
                  key={session.renderer}
                  session={session}
                  owner="master"
                  title={formTitle}
                  idBase={formId}
                  onAnswer={(result, from) => onAnswer(result, session, from)}
                  onLoaded={() => onLoaded(session)}
                  offer={offer}
                  onShow={show}
                />
              ))}
          </div>
        ),
        heading,
        inRow ? (
          <span className="record-tools">
            {back}
            {tools}
            {close}
          </span>
        ) : null,
        inRow ? asked : null,
      )}
    </section>
  )
}
