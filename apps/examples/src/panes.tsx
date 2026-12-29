import { useEffect, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import type { FormEngine } from '@formancy/core'
import { FormancyForm, FormancyProvider, OptionsSourcesProvider } from '@formancy/react'
import type { OptionsSources } from '@formancy/react'

interface PaneProps {
  /** The element id of the form's heading, which names the pane together with the renderer. */
  tableId: string
  /** `schema.table`, for the form landmark's name. */
  table: string
  engine: FormEngine
  /** The host's lists, by the name a document gives. The same map for each renderer. */
  sources: OptionsSources
}

/**
 * One renderer's part: a named region, and the form on white paper in Blueprint.
 *
 * The region is named by the form's heading and the renderer's, so a screen
 * reader moving by landmark -- and a test -- can say which preview it
 * means. The paper is a `<form>` of the page's own, `noValidate` so the
 * browser's bubbles never stand in for the engine's errors, and each renderer
 * gets its own, so no two share a radio group's form owner.
 */
function Pane({
  tableId,
  table,
  renderer,
  children,
  sheet,
}: {
  tableId: string
  table: string
  renderer: 'React' | 'Angular' | 'Vue'
  children?: ReactNode
  sheet?: (element: HTMLFormElement | null) => void
}): ReactElement {
  const headingId = `${tableId}-${renderer.toLowerCase()}`
  return (
    <section className="pane" aria-labelledby={`${tableId} ${headingId}`}>
      <h3 id={headingId}>{renderer}</h3>
      <form
        className="sheet"
        aria-label={`${table}, ${renderer} preview`}
        data-formancy-theme="blueprint"
        noValidate
        onSubmit={(event) => event.preventDefault()}
        ref={sheet}
      >
        {children}
      </form>
    </section>
  )
}

/** The document under `@formancy/react`. */
export function ReactPane({ tableId, table, engine, sources }: PaneProps): ReactElement {
  // The document's own arrangement, as the other previews read it, so all
  // draw the same layout and a difference on screen is the renderer's.
  const layout = engine.schema().layouts?.[0]?.name
  return (
    <Pane tableId={tableId} table={table} renderer="React">
      <OptionsSourcesProvider value={sources}>
        <FormancyProvider engine={engine}>
          <FormancyForm {...(layout === undefined ? {} : { layout })} submitLabel="Validate" />
        </FormancyProvider>
      </OptionsSourcesProvider>
    </Pane>
  )
}

/** Puts a renderer that is no React component in a pane's paper, and gives back how to remove it. */
type Mount = (host: HTMLElement, engine: FormEngine, sources: OptionsSources) => (() => void) | Promise<() => void>

/**
 * The same document under a renderer of another framework, as a React
 * component: `load` fetches what mounts it.
 *
 * React owns the paper and nothing inside it: the framework mounts into a
 * child. Loading and bootstrapping are asynchronous and effects are not, so an
 * unmount that arrives first -- StrictMode does exactly that -- marks the late
 * mount to tear itself down instead of leaving an orphan application over a
 * stale engine.
 */
function MountedPane({
  tableId,
  table,
  engine,
  sources,
  renderer,
  load,
}: PaneProps & { renderer: 'Angular' | 'Vue'; load: () => Promise<Mount> }): ReactElement {
  const [sheet, setSheet] = useState<HTMLFormElement | null>(null)
  const [problem, setProblem] = useState<string | undefined>(undefined)

  useEffect(() => {
    if (sheet === null) return undefined
    let cancelled = false
    let unmount: (() => void) | undefined

    load()
      .then((mount) => mount(sheet, engine, sources))
      .then((teardown) => {
        if (cancelled) teardown()
        else unmount = teardown
      })
      .catch((error: unknown) => {
        if (cancelled) return
        // Shown where the form would have been. A blank part of the page is
        // the failure this pane exists to make visible.
        setProblem(error instanceof Error ? error.message : String(error))
      })

    return () => {
      cancelled = true
      unmount?.()
    }
  }, [sheet, engine, sources, load])

  return (
    <Pane tableId={tableId} table={table} renderer={renderer} sheet={setSheet}>
      {problem === undefined ? null : (
        <p role="alert" className="problem">
          The {renderer} renderer did not start: {problem}
        </p>
      )}
    </Pane>
  )
}

// Each loaded when its first preview mounts rather than with the page: the
// React part and the notes paint without waiting for another framework, and
// the bundle splits where the frameworks meet.
const loadAngular = async (): Promise<Mount> => (await import('./angular-bootstrap.js')).mountAngularPreview
const loadVue = async (): Promise<Mount> => (await import('./vue-preview.js')).mountVuePreview

/** The document under `@formancy/angular`. */
export const AngularPane = (props: PaneProps): ReactElement => <MountedPane {...props} renderer="Angular" load={loadAngular} />

/** The document under `@formancy/vue` (0246). */
export const VuePane = (props: PaneProps): ReactElement => <MountedPane {...props} renderer="Vue" load={loadVue} />
