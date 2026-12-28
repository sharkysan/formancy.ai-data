import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { recordKey } from '@formancy/data-client'
import type { DataClient } from '@formancy/data-client'
import { useAfterRender } from './after-render.js'
import type { ChildForm, ParentOpen } from './children.js'
import { paneEntry, useGuardContext, useRegistered } from './guard.js'
import type { PaneEntry } from './guard.js'
import type { Said } from './leave.js'
import { startedSaid } from './opened-said.js'
import { useOpening } from './opening.js'
import { Pane } from './pane.js'
import { renderersOf } from './panes.js'
import type { RendererChoice } from './prefs.js'
import { t, tSaid } from './say.js'
import { createSession } from './session.js'
import type { SaveResult } from './session.js'
import { Words } from './words.js'

/** What the section holds: nothing yet, a new row, or its one row. */
type Held = null | { kind: 'new' } | { kind: 'record'; token: string }

/** Where finding the record's row stands. */
type Finding = { kind: 'waiting' } | { kind: 'asking' } | { kind: 'none' } | { kind: 'found' } | { kind: 'refused'; message: string }

/**
 * A child form that is a section of the open record (0109): the one row of
 * it that references the record, in the child form's own forms, with no
 * grid -- the menu says it has at most one. Listed with the record as its
 * parent and a limit of one when the section mounts, then read and opened
 * as any child row is; with none, Add starts a new row preset with the
 * record, which the save creates. The section is mounted again for every
 * record, so what it holds is that record's.
 *
 * Its sessions are its own, keyed `<child form>~<field>`, as a child
 * section's are, and the guard counts their work. It offers no delete: the
 * child form's own page deletes a row (0053). Whether it is shown at all is
 * the workspace's, by the record as stored (`section.ts`). It is drawn in
 * the record's own tab (0142), which a refused save or New shows first
 * (`onTab`) when another tab hides it.
 */
export function OneChild({
  client,
  form,
  index,
  parentNoun,
  parent,
  renderer,
  ownerBase = '',
  idBase = 'child',
  onTab,
}: {
  client: DataClient
  form: ChildForm
  index: number
  parentNoun: string
  parent: ParentOpen
  renderer: RendererChoice
  ownerBase?: string
  idBase?: string
  /** The record's tab shown, where another hides it: true when it was hidden (0142). */
  onTab?: () => boolean
}): ReactElement {
  const { child, menu, definition } = form
  const owner = `${ownerBase}${child.form}~${child.field}`
  const { ask } = useGuardContext()
  const after = useAfterRender()
  const addButton = useRef<HTMLButtonElement>(null)
  const detailHeading = useRef<HTMLHeadingElement>(null)
  const [held, setHeld] = useState<Held>(null)
  const [finding, setFinding] = useState<Finding>(parent.kind === 'record' ? { kind: 'asking' } : { kind: 'waiting' })
  const [line, setLine] = useState<Said>([])
  const heldRef = useRef<Held>(null)
  heldRef.current = held

  const title = menu.title
  const headingId = `${idBase}-${String(index)}-heading`
  const canCreate = menu.operations.includes('create') && definition.operations.includes('create')

  const sessions = useMemo(
    () =>
      (['react', 'angular'] as const).map((which) =>
        createSession({ client, formId: child.form, definition, renderer: which, namespace: owner, fixed: [child.field] }),
      ),
    [client, child.form, child.field, definition, owner],
  )
  const entries = useMemo<PaneEntry[]>(
    () =>
      sessions.map((session) =>
        paneEntry(owner, session, (): Said => {
          const now = heldRef.current
          return now?.kind === 'record' ? tSaid('{title} {record}', { title, record: { record: now.token } }) : tSaid('New {title}', { title })
        }),
      ),
    [sessions, owner, title],
  )
  useRegistered(entries)
  const opening = useOpening({ client, formId: child.form, form: definition.form, owner, sessions })

  // The record's row, if it has one: asked once, for this record, when the section mounts.
  const parentToken = parent.kind === 'record' ? parent.token : null
  useEffect(() => {
    if (parentToken === null) return undefined
    const controller = new AbortController()
    void client.list(child.form, { parent: { field: child.field, record: parentToken }, limit: 1 }, controller.signal).then(
      (page) => {
        if (controller.signal.aborted) return
        if (!page.ok) return setFinding({ kind: 'refused', message: page.message })
        const token = page.value.rows[0]?.record ?? null
        if (token === null) return setFinding({ kind: 'none' })
        opening.read({ kind: 'child-row', owner, record: token }, token, false, {
          opened: (now) => {
            setHeld({ kind: 'record', token: now.token })
            setFinding({ kind: 'found' })
          },
          refused: (message) => setFinding({ kind: 'refused', message }),
          back: () => setFinding({ kind: 'none' }),
        })
      },
      () => undefined,
    )
    return () => controller.abort()
    // The section is mounted again for every record; nothing else asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the section is mounted again for every record and level, so its owner is fixed; its definition never changes while it is mounted, since Workspace keys FormView by the opened entry's id and openForm passes through the asking state, which unmounts the view; so the mount's opening, which reads only its sessions, a ref and the guard's stable callbacks, is current
  }, [client, child.form, child.field, parentToken])

  function startNew(): void {
    if (parentToken === null) return
    ask(
      { kind: 'child-new', owner, title },
      (discarded) => {
        opening.replaced()
        for (const session of sessions) session.start({ [child.field]: parentToken })
        setHeld({ kind: 'new' })
        setLine(startedSaid(title, parentNoun, parentToken, discarded))
        onTab?.()
        after(() => detailHeading.current?.focus())
      },
      () => addButton.current?.focus(),
    )
  }

  /** A row created here is the section's (opening.ts); a save of it says so in its own pane. */
  function answered(result: SaveResult, from: (typeof sessions)[number]): void {
    opening.answered(result, from, (now) => {
      setHeld({ kind: 'record', token: now.token })
      setFinding({ kind: 'found' })
      setLine(tSaid('Created {record}.', { record: { record: now.token } }))
    })
  }

  const said: string =
    finding.kind === 'waiting'
      ? t('{title} is added once this {parent} is saved.', { title, parent: parentNoun })
      : finding.kind === 'asking'
        ? t('Loading {title}.', { title })
        : finding.kind === 'refused'
          ? finding.message
          : finding.kind === 'none' && held === null
            ? canCreate
              ? t('This {parent} has no {title} yet.', { parent: parentNoun, title })
              : t('This {parent} has no {title}.', { parent: parentNoun, title })
            : ''

  return (
    <section className="child one-child" aria-labelledby={headingId}>
      <div className="section-head">
        <h4 id={headingId} className="child-heading" tabIndex={-1}>
          {title}
        </h4>
        {canCreate && finding.kind === 'none' && held === null ? (
          <button type="button" className="button" ref={addButton} onClick={startNew}>
            {t('Add {title}', { title })}
          </button>
        ) : null}
      </div>
      {said === '' ? null : (
        <p role="status" className="status" data-kind={finding.kind === 'refused' ? 'refused' : finding.kind === 'asking' ? 'loading' : 'answer'}>
          {said}
        </p>
      )}
      {held === null ? null : (
        <div className="child-detail">
          <div className="title-row">
            <h5 id={`${headingId}-detail`} className="child-detail-heading" tabIndex={-1} ref={detailHeading}>
              <Words said={held.kind === 'record' ? tSaid('{title} {record}', { title, record: { record: held.token } }) : tSaid('New {title}', { title })} />
            </h5>
          </div>
          <p role="status" className="status quiet-line">
            <Words said={line} />
          </p>
          <div className="panes" data-count={renderersOf(renderer).length}>
            {sessions
              .filter((session) => renderersOf(renderer).includes(session.renderer))
              .map((session) => (
                <Pane
                  key={session.renderer}
                  session={session}
                  owner={owner}
                  title={held.kind === 'record' ? t('{title} {record}', { title, record: recordKey(held.token) }) : t('New {title}', { title })}
                  level={6}
                  idBase={owner}
                  namedBy={`${headingId}-detail`}
                  onAnswer={(result) => answered(result, session)}
                  onShow={onTab}
                />
              ))}
          </div>
        </div>
      )}
    </section>
  )
}
