import { createApp, h } from 'vue'
import type { FormEngine } from '@formancy/core'
import { FormancyForm, FormancyProvider, optionsSourcesKey } from '@formancy/vue'
import type { OptionsSources } from '@formancy/vue'

/**
 * Put the Vue renderer in `host`, over `engine`, and return how to remove it
 * (0246).
 *
 * An application for each preview, as the Angular ones are, in an element of
 * its own: Vue empties the element it mounts into, and the paper is React's.
 * Written with `h` and not as a `.vue` file, since there is nothing here but
 * the package's own two components, and the page's build needs no compiler
 * for one more kind of file. The layout is the document's own, read from the
 * engine, so all three renderers draw the same arrangement and a difference
 * on screen is a difference of renderer.
 */
export function mountVuePreview(host: HTMLElement, engine: FormEngine, sources: OptionsSources): () => void {
  const root = document.createElement('formancy-data-vue-preview')
  const layout = engine.schema().layouts?.[0]?.name
  const app = createApp({
    render: () => h(FormancyProvider, { engine }, () => h(FormancyForm, { ...(layout === undefined ? {} : { layout }), submitLabel: 'Validate' })),
  })
  app.provide(optionsSourcesKey, sources)
  // A render that throws reaches the pane, which says so; Vue would write it to the console and leave the paper blank.
  let failed: Error | undefined
  app.config.errorHandler = (error) => (failed ??= error instanceof Error ? error : new Error(String(error)))
  host.append(root)
  app.mount(root)
  if (failed !== undefined) {
    app.unmount()
    root.remove()
    throw failed
  }
  return () => {
    app.unmount()
    root.remove()
  }
}
