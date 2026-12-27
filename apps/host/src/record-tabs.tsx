import { useRef } from 'react'
import type { ReactElement, ReactNode } from 'react'
import type { DataClient } from '@formancy/data-client'
import { ChildSection } from './children.js'
import type { ChildForm, ParentOpen } from './children.js'
import type { Said } from './leave.js'
import { OneChild } from './one-child.js'
import type { RendererChoice } from './prefs.js'
import { isTogether } from './save-set.js'
import type { SaveSet } from './save-set.js'
import { sectionShown } from './section.js'
import { TabList } from './tab-list.js'
import type { TabEntry } from './tab-list.js'
import { childTabs, RECORD_TAB } from './tabs.js'
import { TogetherSection } from './together.js'
import { useAfterRender } from './after-render.js'
import type { Drill } from './use-drill.js'
import { Words } from './words.js'

/**
 * What a record's tabs are for (0142), as `RecordTabs`' `record`: another
 * record starts them again on its own tab, but the record a new one's save
 * created is that one, stored, and its rows' tab may be where the person is
 * typing while the save was out (0155). `created()`, called as that record
 * is opened, says the next one is it.
 */
export function useTabStart(open: { kind: string } | null): { start: unknown; created: () => void } {
  const createdHere = useRef(false)
  const held = useRef<{ open: { kind: string } | null; start: unknown }>({ open, start: open })
  if (held.current.open !== open) {
    const same = createdHere.current && held.current.open?.kind === 'new'
    held.current = { open, start: same ? held.current.start : open }
    createdHere.current = false
  }
  return {
    start: held.current.start,
    created: () => {
      createdHere.current = true
    },
  }
}

/**
 * A record and its child forms, in tabs beside it (0142): the record's own
 * tab, named as its heading names it, holds its panes and the sections of
 * it (0109), each shown while the record as stored holds its condition's
 * answer; then one tab per other child the menu names, in the menu's
 * order, holding that child's section and grid (0047). A record with no
 * such child draws no tabs, and no record -- `parent` null -- none either.
 *
 * Drawn for the open record and for every Drill down level below it (0090),
 * whose sections are owned under the level (`ownerBase`, `childIdBase`).
 * Where `drilling`, a section's row goes a level down from `level`. A
 * section's deletion asking something while its tab or its view is hidden
 * shows both before it takes the keyboard; a refused save's notice in a pane
 * of a hidden tab, and a row opened by Enter whose read lands there, show
 * that tab. Another `record`, by identity,
 * starts again on the record's tab (`TabList`'s `start`).
 *
 * A child whose rows are saved with the record (0155) is drawn as its
 * rows held for the record's Save (together.tsx), from `saveSet`, whose
 * Go to Save shows the record's tab and puts the keyboard on the first
 * Save of its panes.
 */
export function RecordTabs({
  client,
  childForms,
  record,
  heading,
  headingId,
  idBase,
  childIdBase = 'child',
  ownerBase = '',
  parentNoun,
  parent,
  stored,
  renderer,
  refit,
  onShow,
  drill,
  level,
  drilling,
  saveSet,
  end = null,
  under = null,
  children,
}: {
  client: DataClient
  childForms: readonly ChildForm[]
  /** What the tabs are for: the record the detail or the level holds now. */
  record: unknown
  /** The record's heading, which its tab says, and the heading's id, which names the row. */
  heading: Said
  headingId: string
  /** What the tabs' and panels' ids start with. */
  idBase: string
  /** What the sections' element ids start with: `child` at level 1. */
  childIdBase?: string
  /** What the sections' owners start with: a Drill down level's (`drillBase`), or nothing at level 1. */
  ownerBase?: string
  parentNoun: string
  parent: ParentOpen | null
  /** The record as stored, which a section's condition is read from (0109); null for a new one. */
  stored: Readonly<Record<string, unknown>> | null
  renderer: RendererChoice
  refit: number
  /** The record's view or level shown, where the layout hides it: true when it was hidden. */
  onShow: () => boolean
  drill: Drill
  /** The level the record is at: 1 for the open record. */
  level: number
  drilling: boolean
  /** The rows of the record's together children, held for its Save (0155). */
  saveSet: SaveSet
  /** What is done with the record, at the end of the row of its tabs where there is one (0239). */
  end?: ReactNode
  /** What a press there asks, under that row. */
  under?: ReactNode
  /** The record's own panes, given how to show the record's tab, which a pane's refused save shows first. */
  children: (show: () => boolean) => ReactNode
}): ReactElement {
  const below = parent?.kind === 'record' ? parent.token : 'new'
  const after = useAfterRender()
  /** The record's tab shown, as its panel was last drawn with it. */
  const showRecord = useRef<(() => boolean) | null>(null)
  /** Go to Save: the record's tab, and the keyboard on the first Save its panes draw; nothing is sent. */
  const goToSave = (): void => {
    showRecord.current?.()
    after(() => document.getElementById(`${idBase}-panel-0`)?.querySelector<HTMLElement>('form.sheet [data-formancy-part="submit"]')?.focus())
  }
  const sections = (show: () => boolean): ReactNode =>
    parent === null
      ? null
      : childForms.map((form, index) =>
          form.child.one && sectionShown(form.child, stored) ? (
            <OneChild
              key={`${form.child.form}~${form.child.field} ${below}`}
              client={client}
              form={form}
              index={index}
              parentNoun={parentNoun}
              parent={parent}
              renderer={renderer}
              ownerBase={ownerBase}
              idBase={childIdBase}
              onTab={show}
            />
          ) : null,
        )
  const tabs: TabEntry[] = [
    {
      key: RECORD_TAB,
      name: <Words said={heading} />,
      panel: (show) => {
        showRecord.current = show
        return (
          <>
            {children(show)}
            {sections(show)}
          </>
        )
      },
    },
    ...(parent === null
      ? []
      : childTabs(childForms).map(({ key, form, index, twice, name }): TabEntry => ({
          key,
          name,
          panel: (show) =>
            isTogether(form) ? (
              <TogetherSection
                key={key}
                client={client}
                form={form}
                index={index}
                parentNoun={parentNoun}
                parent={parent}
                heading={heading}
                renderer={renderer}
                saveSet={saveSet}
                refit={refit}
                ownerBase={ownerBase}
                idBase={childIdBase}
                onTab={show}
                goToSave={goToSave}
              />
            ) : (
              <ChildSection
                key={`${key} ${below}`}
                client={client}
                form={form}
                index={index}
                twice={twice}
                parentNoun={parentNoun}
                parent={parent}
                renderer={renderer}
                refit={refit}
                ownerBase={ownerBase}
                idBase={childIdBase}
                onShow={() => {
                  const tabHidden = show()
                  const viewHidden = onShow()
                  return tabHidden || viewHidden
                }}
                onTab={show}
                levels={drill.levels}
                drill={
                  drilling && parent.kind === 'record'
                    ? drill.section({ level, owner: `${ownerBase}${key}`, form, parentNoun, parent: parent.token })
                    : undefined
                }
              />
            ),
          ...(isTogether(form) ? { eager: true } : {}),
        }))),
  ]
  return <TabList idBase={idBase} labelledBy={headingId} start={record} tabs={tabs} end={end} under={under} />
}
